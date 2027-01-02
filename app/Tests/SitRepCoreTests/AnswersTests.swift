import Foundation
@testable import SitRepCore
import SitRepTestSupport
import Testing

/// Lee's answers (DESIGN, "Answering from the panel"): the asks panel's held two seconds, Undo taking it back with
/// nothing written, one held at a time; a refusal from the CLI posted as "Not answered" in its words. His explains
/// (DESIGN, "Explaining an ask"): sent at once, telling no news, a refusal posted as "Not explained". On a clock the
/// test moves, and a CLI that runs nothing.
@MainActor
@Suite(.backstop)
struct AnswersTests {
    private static let heldAt = Date(timeIntervalSince1970: 1_792_486_181)
    private static let approve = Answering(.words("Approve"), to: "k1", of: "sr-4t2kq8", wanting: .yes)
    private static let ignore = Answering(.ignore, to: "k2", of: "sr-4t2kq8", wanting: .single)
    private static let explain = ItemOf(session: "sr-4t2kq8", item: "k1")

    @Test func aHeldAnswerGoesTwoSecondsOn() async {
        let (answers, clock, cli) = Self.made()

        #expect(answers.hold(Self.approve))
        await until(turns: 100_000) { clock.sleeps == [.seconds(2)] }

        let held = HeldAnswer(answering: Self.approve, heldAt: Self.heldAt, goesAt: Self.heldAt.addingTimeInterval(2))

        #expect(answers.held == held)
        #expect(cli.news == [.held(held)])
        #expect(cli.ran.isEmpty, "nothing runs within the hold")

        clock.pass(Answers.goesAfter)
        await until(turns: 100_000) { cli.news.count == 3 }

        #expect(cli.ran == [Self.approve])
        #expect(cli.news == [.held(held), .went(Self.approve), .ended(Self.approve, .written)])
        #expect(answers.held == nil)
        #expect(cli.banners.isEmpty)
    }

    /// The clock holds a cancelled sleep until it is passed, so only the sender's own check keeps an answer taken back
    /// from going.
    @Test func undoWithinTheHoldTakesItBackAndNothingIsWritten() async {
        let (answers, clock, cli) = Self.made()

        answers.hold(Self.ignore)
        await until(turns: 100_000) { clock.sleeps.count == 1 }
        answers.undo()

        #expect(answers.held == nil)
        clock.pass(Answers.goesAfter)
        await Self.settle()
        #expect(cli.ran.isEmpty)
        #expect(cli.news.dropFirst() == [.undone(Self.ignore)])
    }

    /// The hold has run out but its task has not yet run: Undo still takes it back.
    @Test func undoAsTheHoldRunsOutTakesItBackAndNothingIsWritten() async {
        let (answers, clock, cli) = Self.made()

        answers.hold(Self.ignore)
        await until(turns: 100_000) { clock.sleeps.count == 1 }
        clock.pass(Answers.goesAfter)
        answers.undo()
        await Self.settle()

        #expect(cli.ran.isEmpty)
        #expect(cli.news.dropFirst() == [.undone(Self.ignore)])
    }

    /// A listener taking it back as it hears it held takes it back.
    @Test func undoOnHearingItHeldTakesItBackAndNothingIsWritten() async {
        let (answers, clock, cli) = Self.made()

        answers.heard = { news in
            cli.news.append(news)
            if case .held = news {
                answers.undo()
            }
        }
        answers.hold(Self.ignore)
        await until(turns: 100_000) { clock.sleeps.count == 1 }
        clock.pass(Answers.goesAfter)
        await Self.settle()

        #expect(cli.ran.isEmpty)
        #expect(cli.news.dropFirst() == [.undone(Self.ignore)])
        #expect(answers.held == nil)
    }

    @Test func undoWithNothingHeldDoesNothing() async {
        let (answers, _, cli) = Self.made()

        answers.undo()

        #expect(cli.news.isEmpty)
    }

    /// Gone, it is past taking back: Undo tells nothing.
    @Test func undoOnceItHasGoneTellsNothing() async {
        let (answers, clock, cli) = Self.made()

        answers.hold(Self.approve)
        await until(turns: 100_000) { clock.sleeps.count == 1 }
        clock.pass(Answers.goesAfter)
        await until(turns: 100_000) { cli.news.count == 3 }
        answers.undo()

        #expect(cli.ran == [Self.approve])
        #expect(cli.news.count == 3)
        #expect(!cli.news.contains(.undone(Self.approve)))
    }

    /// While one is held the asks panel takes no other: the second is refused, unheld and never sent; once the first
    /// has gone, another is held.
    @Test func anAnswerHeldWhileAnotherIsIsRefused() async {
        let (answers, clock, cli) = Self.made()

        answers.hold(Self.approve)
        await until(turns: 100_000) { clock.sleeps.count == 1 }

        #expect(!answers.hold(Self.ignore))
        #expect(answers.held?.answering == Self.approve)
        #expect(cli.news.count == 1, "the refused one tells nothing")

        clock.pass(Answers.goesAfter)
        await until(turns: 100_000) { cli.ran.count == 1 }
        #expect(cli.ran == [Self.approve])
        #expect(answers.hold(Self.ignore))
    }

    /// Quitting sends the answer held at once, its hold cut short, and is back only once the CLI is done with it; the
    /// hold running out after sends nothing more.
    @Test func finishingSendsTheAnswerHeldAtOnceAndIsBackOnceTheCLIIsDone() async {
        let (answers, clock, cli) = Self.made()

        answers.hold(Self.approve)
        await until(turns: 100_000) { clock.sleeps.count == 1 }
        #expect(answers.isAnswering)
        await answers.finish()

        #expect(!answers.isAnswering)
        #expect(cli.ran == [Self.approve])
        #expect(cli.news.dropFirst() == [.went(Self.approve), .ended(Self.approve, .written)])

        clock.pass(Answers.goesAfter)
        await Self.settle()
        #expect(cli.ran == [Self.approve])
    }

    @Test func withNothingHeldOrGoingFinishingSendsNothing() async {
        let (answers, _, cli) = Self.made()

        #expect(!answers.isAnswering)
        await answers.finish()

        #expect(cli.ran.isEmpty)
        #expect(cli.news.isEmpty)
    }

    /// An answer whose hold ran out just before quitting, gone to the CLI and not yet written, is waited on: quitting
    /// is back only once the CLI is done with it.
    @Test func finishingWaitsOnAnAnswerTheCLIIsNotDoneWith() async {
        let gate = Gate()
        let (answers, clock, cli) = Self.made(gate: gate)
        var finished = false

        answers.hold(Self.approve)
        await until(turns: 100_000) { clock.sleeps.count == 1 }
        clock.pass(Answers.goesAfter)
        await until(turns: 100_000) { gate.waiting == 1 }
        #expect(answers.held == nil && answers.isAnswering)

        let finishing = Task {
            await answers.finish()
            finished = true
        }

        await Self.settle()
        #expect(!finished)
        gate.open()
        await finishing.value
        #expect(cli.ran == [Self.approve] && !answers.isAnswering)
    }

    /// The hold running out as quitting begins: the answer goes once, and quitting waits on it.
    @Test func theHoldRunningOutAsFinishingBeginsSendsItOnce() async {
        let gate = Gate()
        let (answers, clock, cli) = Self.made(gate: gate)

        answers.hold(Self.approve)
        await until(turns: 100_000) { clock.sleeps.count == 1 }
        clock.pass(Answers.goesAfter)

        let finishing = Task { await answers.finish() }

        await until(turns: 100_000) { gate.waiting == 1 }
        gate.open()
        await finishing.value
        await Self.settle()
        #expect(cli.ran == [Self.approve])
        #expect(cli.news.filter { $0 == .went(Self.approve) }.count == 1)
        #expect(!answers.isAnswering)
    }

    @Test func aRefusalPostsNotAnsweredInTheCLIsWords() async {
        let why = "k1 is answered already: its answer is on its way."
        let (answers, clock, cli) = Self.made(answering: .refused(why))

        answers.hold(Self.approve)
        await until(turns: 100_000) { clock.sleeps.count == 1 }
        clock.pass(Answers.goesAfter)
        await until(turns: 100_000) { cli.news.count == 3 }

        #expect(cli.banners == [Banner(title: "Not answered", subtitle: nil, body: why, work: nil)])
        #expect(cli.news.last == .ended(Self.approve, .refused(why)))
    }

    // MARK: Explain

    /// An explain decides nothing: it goes to the CLI at once, with no hold to undo, and tells no news, as its ask
    /// still waits on Lee; nothing is held meanwhile, so an answer is held after it.
    @Test func anExplainGoesAtOnceAndTellsNoNews() async {
        let (answers, clock, cli) = Self.made()

        answers.explain(Self.explain)
        await until(turns: 100_000) { cli.explained.count == 1 }

        #expect(cli.explained == [Self.explain])
        #expect(clock.sleeps.isEmpty && answers.held == nil)
        #expect(cli.news.isEmpty && cli.ran.isEmpty && cli.banners.isEmpty)
        #expect(answers.hold(Self.approve))
    }

    /// A refusal, as for an ask closed meanwhile, posts "Not explained" in the CLI's words, naming the ask as the board
    /// showed it as the explain went, a click jumping to its session.
    @Test func aRefusedExplainPostsNotExplainedNamingTheAsk() async throws {
        let box = BoardBox(try Self.board(WatchLine.Ask(id: "k1", title: "Pick the export format"), row: .needsYou))
        let gate = Gate()
        let (answers, _, cli) = Self.made(answering: .refused("k1 is already closed."), gate: gate) { box.board }

        answers.explain(Self.explain)
        await until(turns: 100_000) { gate.waiting == 1 }
        box.board = nil
        gate.open()
        await until(turns: 100_000) { cli.banners.count == 1 }

        #expect(cli.banners == [Banner(
            title: "Not explained", subtitle: "Northwind · Ledger export",
            body: "“Pick the export format” is already closed.", work: "sr-4t2kq8"
        )])
        #expect(cli.news.isEmpty)
    }

    @Test func aRefusedExplainOfAnAskNoBoardNamesPostsTheCLIsWords() async {
        let why = "k1 is already closed."
        let (answers, _, cli) = Self.made(answering: .refused(why))

        answers.explain(Self.explain)
        await until(turns: 100_000) { cli.banners.count == 1 }

        #expect(cli.banners == [Banner(title: "Not explained", subtitle: nil, body: why, work: nil)])
    }

    /// Quitting waits on an explain the CLI is not done with, as on an answer gone.
    @Test func finishingWaitsOnAnExplainTheCLIIsNotDoneWith() async {
        let gate = Gate()
        let (answers, _, cli) = Self.made(gate: gate)
        var finished = false

        answers.explain(Self.explain)
        await until(turns: 100_000) { gate.waiting == 1 }
        #expect(answers.isAnswering)

        let finishing = Task {
            await answers.finish()
            finished = true
        }

        await Self.settle()
        #expect(!finished)
        gate.open()
        await finishing.value
        #expect(cli.explained == [Self.explain] && !answers.isAnswering)
    }

    // MARK: A refusal, named

    /// A refusal names the ask by its title, under its project and session, a click jumping there: named as the board
    /// showed it as the answer was held, though the ask has left it by the time the CLI refuses.
    @Test func aRefusalNamesTheAskAsTheBoardShowedItAsTheAnswerWasHeld() async throws {
        let box = BoardBox(try Self.board(WatchLine.Ask(id: "k1", title: "Pick the export format"), row: .needsYou))
        let (answers, clock, cli) = Self.made(answering: .refused("k1 is already closed.")) { box.board }

        answers.hold(Self.approve)
        await until(turns: 100_000) { clock.sleeps.count == 1 }
        box.board = nil
        clock.pass(Answers.goesAfter)
        await until(turns: 100_000) { cli.banners.count == 1 }

        #expect(cli.banners == [Banner(
            title: "Not answered", subtitle: "Northwind · Ledger export",
            body: "“Pick the export format” is already closed.", work: "sr-4t2kq8"
        )])
    }

    /// Its whole session snoozed, the ask has no row in Needs you: its row in Snoozed names its place.
    @Test func aRefusalForAnAskOfASnoozedSessionNamesItsPlace() async throws {
        let board = try Self.board(WatchLine.Ask(id: "k1", title: "Pick the export format"), row: .snoozed)
        let (answers, clock, cli) = Self.made(answering: .refused("k1 is already closed."), board: board)

        answers.hold(Self.approve)
        await until(turns: 100_000) { clock.sleeps.count == 1 }
        clock.pass(Answers.goesAfter)
        await until(turns: 100_000) { cli.banners.count == 1 }

        #expect(cli.banners.map(\.subtitle) == ["Northwind · Ledger export"])
        #expect(cli.banners.map(\.body) == ["“Pick the export format” is already closed."])
    }

    /// Held before SitRep had heard a board, as by a press that started it: named as the board shows it by the time
    /// the CLI refuses.
    @Test func aRefusalForAnAnswerHeldBeforeAnyBoardNamesTheAskAsTheBoardShowsItThen() async throws {
        let box = BoardBox(nil)
        let (answers, clock, cli) = Self.made(answering: .refused("k1 is already closed.")) { box.board }

        answers.hold(Self.approve)
        await until(turns: 100_000) { clock.sleeps.count == 1 }
        box.board = try Self.board(WatchLine.Ask(id: "k1", title: "Pick the export format"), row: .needsYou)
        clock.pass(Answers.goesAfter)
        await until(turns: 100_000) { cli.banners.count == 1 }

        #expect(cli.banners.map(\.body) == ["“Pick the export format” is already closed."])
        #expect(cli.banners.map(\.work) == ["sr-4t2kq8"])
    }

    /// A board whose session `sr-4t2kq8`, Northwind's Ledger export, holds this one ask, with its Needs you row, or
    /// none.
    private static func board(_ ask: WatchLine.Ask, row: Row = .nowhere) throws -> Board {
        let session = WatchLine.Session(id: "sr-4t2kq8", asks: [ask])
        let line = WatchLine.Row.Line("ask:sr-4t2kq8:k1", .ask, ask: "k1", first: "Pick")
        let asleep = WatchLine.SnoozedRow.Line("ask:sr-4t2kq8:k1", ask: "k1", first: "Pick", wakesAt: nil)
        let rows = row == .needsYou ? [WatchLine.Row(session: "sr-4t2kq8", lines: [line])] : []
        let snoozed = row == .snoozed ? [WatchLine.SnoozedRow(session: "sr-4t2kq8", lines: [asleep])] : []
        let watched = WatchLine(rows: rows, snoozed: snoozed, projects: [WatchLine.Project(sessions: [session])])

        return try Board.read(watched.text)
    }

    /// Where the session's row stands on the board, if anywhere.
    enum Row {
        case nowhere, needsYou, snoozed
    }

    private static func made(
        answering written: WriteAnswer = .written, gate: Gate? = nil, board: Board?
    ) -> (Answers, TestClock, CLI) {
        made(answering: written, gate: gate) { board }
    }

    /// Answers on a clock the test moves, to a CLI answering as given, at once or, through `gate`, once it opens, the
    /// board as `board` gives it.
    private static func made(
        answering written: WriteAnswer = .written, gate: Gate? = nil,
        board: @escaping @MainActor () -> Board? = { nil }
    ) -> (Answers, TestClock, CLI) {
        let clock = TestClock(passing: [], holdsCancelled: true)
        let cli = CLI(written)
        let answers = Answers(
            answer: { answering in
                await gate?.pass()
                return cli.run(answering)
            },
            explain: { ask in
                await gate?.pass()
                return cli.explain(ask)
            },
            post: { cli.banners.append($0) }, board: board, sleep: { try await clock.sleep(for: $0) },
            now: { heldAt }
        )

        answers.heard = { cli.news.append($0) }
        return (answers, clock, cli)
    }

    /// Lets every task run that would.
    private static func settle() async {
        for _ in 0 ..< 1000 {
            await Task.yield()
        }
    }
}

/// The board as the app last heard it, which the test moves on.
@MainActor
private final class BoardBox {
    var board: Board?

    init(_ board: Board?) {
        self.board = board
    }
}

/// A CLI answering every run as given, and what it heard: the answers run, the asks explained, the news told, and the
/// banners posted.
@MainActor
private final class CLI {
    private let written: WriteAnswer
    private(set) var ran: [Answering] = []
    private(set) var explained: [ItemOf] = []
    var news: [AnswerNews] = []
    var banners: [Banner] = []

    init(_ written: WriteAnswer) {
        self.written = written
    }

    func run(_ answering: Answering) -> WriteAnswer {
        ran.append(answering)
        return written
    }

    func explain(_ ask: ItemOf) -> WriteAnswer {
        explained.append(ask)
        return written
    }
}

/// A CLI's run held until the test lets it through: how many wait, and the way through for every one.
@MainActor
private final class Gate {
    private var through: [CheckedContinuation<Void, Never>] = []
    private var isOpen = false

    var waiting: Int { through.count }

    func pass() async {
        guard !isOpen else {
            return
        }

        await withCheckedContinuation { through.append($0) }
    }

    func open() {
        isOpen = true
        through.forEach { $0.resume() }
        through = []
    }
}
