import Foundation
@testable import SitRepCore
import SitRepTestSupport
import Testing

/// Lee's answers to a briefing (`.ledger/specs/briefings.md`, "The three answers"): Brief me gone at once, with no
/// hold, its run waited on as SitRep quits; Seen it and Ignore held two seconds as an ask's answer is; each refused in
/// a banner of its own, naming the briefing; and the banner of a Brief me taken whose jump opened nothing. On a CLI
/// that runs nothing.
@MainActor
@Suite(.backstop)
struct BriefingAnswersTests {
    private static let session = "sr-nw0001", place = "Northwind · Help desk redesign"
    private static let heldAt = Date(timeIntervalSince1970: 1_792_486_181)

    private static func answering(_ answer: BriefingAnswer) -> Answering {
        Answering(answer, briefing: "b1", of: session)
    }

    private static func board() throws -> Board {
        let session = WatchLine.Session(
            id: session, name: "Help desk redesign", briefingItems: [WatchLine.Briefing(title: "Load test landed")]
        )
        let row = WatchLine.Row(
            session: session.id, name: "Help desk redesign",
            lines: [.init("briefing:\(session.id):b1", .briefing, briefing: "b1", first: "Load test landed")]
        )

        return try Board.read(WatchLine(rows: [row], projects: [WatchLine.Project(sessions: [session])]).text)
    }

    // MARK: Brief me

    /// Gone at once, once, with nothing held for Undo to take back.
    @Test func briefMeGoesAtOnceWithNothingHeld() async {
        let world = World()
        let sent = world.answers.send(Self.answering(.brief))

        #expect(world.news == [.went(Self.answering(.brief))])
        #expect(world.answers.held == nil)
        #expect(await sent.value == .written)
        #expect(world.ran == [Self.answering(.brief)])
        #expect(world.news == [.went(Self.answering(.brief)), .ended(Self.answering(.brief), .written)])
        #expect(world.banners.isEmpty)
    }

    @Test(arguments: [
        (BriefingAnswer.brief, "Not briefed"), (.seen, "Not marked seen"), (.ignore, "Not ignored"),
    ])
    func anAnswerRefusedSaysWhichNamingTheBriefingAndJumpsToItsSession(
        _ answer: BriefingAnswer, title: String
    ) async throws {
        let world = World(.refused("b1 is already closed."), board: try Self.board())
        let sent = await world.answers.send(Self.answering(answer)).value

        #expect(sent == .refused("b1 is already closed."))
        #expect(world.news.last == .ended(Self.answering(answer), .refused("b1 is already closed.")))
        #expect(world.banners == [Banner(
            title: title, subtitle: Self.place, body: "“Load test landed” is already closed.", work: Self.session
        )])
    }

    @Test func quittingWaitsOnABriefMeTheCLIIsNotDoneWith() async {
        let world = World(), sent = world.answers.send(Self.answering(.brief))

        #expect(world.answers.isAnswering)
        await world.answers.finish()
        #expect(world.ran == [Self.answering(.brief)] && !world.answers.isAnswering)
        #expect(await sent.value == .written)
    }

    // MARK: Seen it, and Ignore

    @Test(arguments: [BriefingAnswer.seen, .ignore])
    func seenItAndIgnoreAreHeldTwoSecondsForUndo(_ answer: BriefingAnswer) async {
        let world = World()

        #expect(world.answers.hold(Self.answering(answer)))
        #expect(world.answers.held?.goesAt == Self.heldAt.addingTimeInterval(2))
        world.answers.undo()
        world.clock.pass(Answers.goesAfter)
        await world.answers.finish()
        #expect(world.ran.isEmpty)
        #expect(world.news.last == .undone(Self.answering(answer)))
    }

    // MARK: Brief me's jump opening nothing

    private nonisolated static let inChat = "Claude will brief you in that session's chat."
    private nonisolated static let carriedOn = "Claude will brief you once that session is carried on."

    /// That it was sent and what becomes of it, then why nothing opened, for each jump that opens nothing: in the
    /// session's chat where a live window holds it, else once it is carried on.
    @Test(arguments: [true, false])
    func aBriefMeWhoseJumpOpenedNothingSaysItWasSentAndWhatHappensThenWhy(isHeld: Bool) {
        let why = "Mobile app is not on screen.", becomes = isHeld ? Self.inChat : Self.carriedOn

        for (answer, reason) in [
            (JumpAnswer.refused(why), why), (.unopened(why), why), (.unanswered, "The Mac is too busy to jump."),
        ] {
            #expect(answer.banner(briefMeTo: Self.place, isHeld: isHeld) == Banner(
                title: "Brief me sent", subtitle: Self.place, body: "\(becomes) \(reason)", work: nil
            ))
        }
    }

    /// A window that stopped answering, or a Claude suspended in its own, briefs no one until the session is carried
    /// on, though the board still has its window live; and the Brief me sent, nothing says to try again.
    @Test func aBriefMeToAWindowWithNoClaudeAnsweringSaysItWaitsAndNeverToTryAgain() {
        let suspended = "Mobile app is suspended in this window: type fg to bring it back."

        #expect(JumpAnswer.stoppedAnswering("Mobile app").banner(briefMeTo: nil, isHeld: true)?.body
            == "\(Self.carriedOn) Mobile app's window has just stopped answering.")
        #expect(JumpAnswer.jumpedSaying(suspended).banner(briefMeTo: nil, isHeld: true)?.body
            == "\(Self.carriedOn) \(suspended)")
    }

    /// Pressed on its own, the same jump says to try again, as it did.
    @Test func aJumpToAWindowThatStoppedAnsweringSaysToTryAgainAndHandsTheFrontBack() {
        let stopped = JumpAnswer.stoppedAnswering("Mobile app")

        #expect(stopped.banner == .unopened("Mobile app's window has just stopped answering: try again in a moment."))
        #expect(stopped.handsBack)
    }

    @Test func aBriefMeWhoseJumpLandedPostsNoBanner() {
        for answer in [JumpAnswer.jumped, .openable, .opened, .opening, .stopped] {
            #expect(answer.banner(briefMeTo: Self.place, isHeld: true) == nil)
        }
    }

    // MARK: The double

    /// Answers over a CLI answering every run as given, what it ran, the news told and the banners posted kept.
    @MainActor
    private final class World {
        let clock = TestClock(passing: [], holdsCancelled: true)
        private(set) var ran: [Answering] = []
        private(set) var news: [AnswerNews] = []
        private(set) var banners: [Banner] = []
        private var made: Answers?

        var answers: Answers { made! }

        init(_ written: WriteAnswer = .written, board: Board? = nil) {
            let clock = clock
            let answers = Answers(
                answer: { [weak self] in
                    self?.ran.append($0)
                    return written
                },
                explain: { _ in written }, post: { [weak self] in self?.banners.append($0) }, board: { board },
                sleep: { try await clock.sleep(for: $0) }, now: { heldAt }
            )

            answers.heard = { [weak self] in self?.news.append($0) }
            made = answers
        }
    }
}
