import Foundation

/// An answer to an ask of a session, or its ignore, as `sitrep answer` takes it, with what the ask wanted as Lee saw
/// it, which the CLI refuses should the ask want something else by the time it writes; or an answer to a briefing
/// (`Briefings.swift`), which wants nothing.
public struct Answering: Sendable, Hashable {
    /// The ask's id, or the briefing's.
    public let item: String
    public let session: String
    public let answer: Answer
    /// Nil for a briefing.
    public let wants: Board.Ask.Wants?

    public init(_ answer: Answer, to ask: String, of session: String, wanting wants: Board.Ask.Wants) {
        self.init(answer, item: ask, of: session, wants: wants)
    }

    init(_ answer: Answer, item: String, of session: String, wants: Board.Ask.Wants?) {
        self.item = item
        self.session = session
        self.answer = answer
        self.wants = wants
    }
}

/// An ask or a briefing of a session, by their ids, no two of a session's alike.
public struct ItemOf: Hashable, Sendable {
    public let session: String
    public let item: String

    public init(session: String, item: String) {
        self.session = session
        self.item = item
    }

    public init(_ answering: Answering) {
        self.init(session: answering.session, item: answering.item)
    }
}

/// An answer held before it goes, which Undo takes back: when it was held, and when it goes, on the wall clock.
public struct HeldAnswer: Sendable, Equatable {
    public let answering: Answering
    public let heldAt: Date
    public let goesAt: Date
}

/// What an answer tells as it goes: held, which the asks panel's sending line counts down; taken back by Undo; gone
/// to the CLI, the hold run out or sent at once; then what the CLI made of it.
public enum AnswerNews: Sendable, Equatable {
    case held(HeldAnswer)
    case undone(Answering)
    case went(Answering)
    case ended(Answering, WriteAnswer)
}

/// Lee's answers from the asks panel (DESIGN, "Answering from the panel"). Each is held `goesAfter` before it goes, so
/// Undo can take it back with nothing written; once held it goes whatever the panel does meanwhile, closed or moved to
/// another row. One is held at a time: the asks panel takes no other while it is, and one asked to be held meanwhile is
/// refused. His explains from it go at once, with no hold, as they decide nothing (DESIGN, "Explaining an ask"), as his
/// Brief me of a briefing does. A refusal from the CLI posts a banner in its words.
@MainActor
public final class Answers {
    /// How long an answer is held before it goes.
    public static let goesAfter = Duration.seconds(2)

    /// Each answer's news, as it is held, taken back, goes, and ends.
    public var heard: (AnswerNews) -> Void = { _ in }
    /// The answer held, nil while none is.
    public private(set) var held: HeldAnswer?

    private let answer: @MainActor (Answering) async -> WriteAnswer
    private let explaining: @MainActor (ItemOf) async -> WriteAnswer
    private let post: @MainActor (Banner) -> Void
    private let board: @MainActor () -> Board?
    private let sleep: @Sendable (Duration) async throws -> Void
    private let now: () -> Date
    private var holding: Task<Void, Never>?
    /// The ask or the briefing whose answer is held, named as the board showed it as it was held.
    private var heldNamed: ItemNamed?
    /// The answers and explains gone to the CLI that it is not yet done with, each by its place in the order they
    /// went.
    private var sends: [Int: Task<WriteAnswer, Never>] = [:]
    private var nextSend = 0

    /// Whether an answer is held, or an answer or an explain gone to the CLI and not yet written or refused: quitting
    /// waits on it.
    public var isAnswering: Bool { held != nil || !sends.isEmpty }

    /// `answer` runs an answer through the CLI, and `explain` an explain; `post` posts a refusal's banner, naming the
    /// ask or the briefing as `board`, the last one heard, shows it as the answer is held or sent, or the explain sent;
    /// `sleep` waits out the hold and `now` tells the wall clock: the tests' clocks, in place of the real ones.
    public init(
        answer: @escaping @MainActor (Answering) async -> WriteAnswer,
        explain: @escaping @MainActor (ItemOf) async -> WriteAnswer,
        post: @escaping @MainActor (Banner) -> Void,
        board: @escaping @MainActor () -> Board? = { nil },
        sleep: @escaping @Sendable (Duration) async throws -> Void = { try await Task.sleep(for: $0) },
        now: @escaping () -> Date = Date.init
    ) {
        self.answer = answer
        explaining = explain
        self.post = post
        self.board = board
        self.sleep = sleep
        self.now = now
    }

    /// Holds the answer `goesAfter`, then sends it, unless Undo takes it back first; whether it is held, which it is not
    /// while another is.
    @discardableResult
    public func hold(_ answering: Answering) -> Bool {
        guard held == nil else {
            return false
        }

        let heldAt = now()
        let held = HeldAnswer(
            answering: answering, heldAt: heldAt, goesAt: heldAt.addingTimeInterval(Self.goesAfter / .seconds(1))
        )

        let named = naming(ItemOf(answering))

        self.held = held
        heldNamed = named
        holding = Task { [sleep] in
            guard (try? await sleep(Self.goesAfter)) != nil, !Task.isCancelled else {
                return
            }

            self.release()
            self.run(answering, named: named)
        }
        heard(.held(held))
        return true
    }

    /// Takes back the answer held, which then never goes; nothing while none is.
    public func undo() {
        guard let held else {
            return
        }

        holding?.cancel()
        release()
        heard(.undone(held.answering))
    }

    /// Lee's Brief me, an answer with no hold, sent now: gone at once, so the asks panel shows its briefing no more,
    /// unless the CLI refuses it. What the CLI made of it, for what follows it to say whether it was taken.
    @discardableResult
    public func send(_ answering: Answering) -> Task<WriteAnswer, Never> {
        run(answering, named: naming(ItemOf(answering)))
    }

    /// Lee's explain of an ask, sent now: it tells no news, as the ask still waits on Lee, and a refusal from the CLI,
    /// as for an ask closed meanwhile, posts "Not explained", naming the ask as the board showed it as it was sent.
    public func explain(_ ask: ItemOf) {
        let named = naming(ask)

        send {
            let written = await self.explaining(ask)

            if case let .refused(why) = written {
                self.post(.unexplained(why, of: named ?? self.naming(ask)))
            }
            return written
        }
    }

    /// Every answer seen through, as quitting does, which cancels none: the one held sent now, its hold cut short;
    /// back once the CLI is done with it and with every answer and explain gone before, each within the CLI's own time
    /// limit, or at once with none.
    public func finish() async {
        if let held {
            let named = heldNamed

            holding?.cancel()
            release()
            run(held.answering, named: named)
        }
        while let send = sends.values.first {
            _ = await send.value
        }
    }

    /// The ask or the briefing, as the board names it now; nil where it holds it no more.
    private func naming(_ item: ItemOf) -> ItemNamed? {
        board()?.naming(item.item, of: item.session)
    }

    /// Sent, its refusal naming what it was to as `named` has it, as the board showed it when it was held or sent; else
    /// as the board shows it by the time the CLI refuses, as for one held before SitRep had heard a board.
    @discardableResult
    private func run(_ answering: Answering, named: ItemNamed?) -> Task<WriteAnswer, Never> {
        heard(.went(answering))
        return send {
            let written = await self.answer(answering)

            if case let .refused(why) = written {
                self.post(answering.answer.refusal(why, of: named ?? self.naming(ItemOf(answering))))
            }
            self.heard(.ended(answering, written))
            return written
        }
    }

    /// A run of the CLI, kept until it is done, so quitting waits on it: what it came to.
    @discardableResult
    private func send(_ run: @escaping @MainActor () async -> WriteAnswer) -> Task<WriteAnswer, Never> {
        let send = nextSend
        let sent = Task {
            defer { sends[send] = nil }
            return await run()
        }

        nextSend += 1
        sends[send] = sent
        return sent
    }

    private func release() {
        held = nil
        heldNamed = nil
        holding = nil
    }
}
