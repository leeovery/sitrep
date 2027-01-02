import Foundation
@testable import SitRepCore
import SitRepTestSupport
import Testing

/// Lee's answers to a briefing (`.ledger/specs/built/briefings.md`, "The three answers"): Brief me gone at once, with
/// no hold, its run waited on as SitRep quits; Seen it and Ignore held two seconds as an ask's answer is; each refused
/// in a banner of its own, naming the briefing; and the banner of a Brief me taken whose jump opened nothing. On a CLI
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
        (BriefingAnswer.brief, "Not briefed"), (.putAway(.seen), "Not marked seen"), (.putAway(.ignore), "Not ignored"),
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

    @Test(arguments: [BriefingAnswer.putAway(.seen), .putAway(.ignore)])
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
    private nonisolated static let why: JumpReason = "Mobile app is not on screen."

    private static func body(_ answer: JumpAnswer, isHeld: Bool) -> String? {
        answer.banner(briefMeTo: place, isHeld: isHeld)?.body
    }

    /// That it was sent and what becomes of it, then why nothing opened, for each jump that opens nothing: in its chat
    /// or once carried on by whether the jump found its Claude, whatever the board says; and by the board, a live window
    /// holding it or none, where the jump didn't look or couldn't tell.
    @Test(
        arguments: [JumpAnswer.refused(why), .unopened(why), .jumpedSaying(why)],
        [
            (true, true, inChat), (true, false, inChat), (false, true, carriedOn), (false, false, carriedOn),
            (nil, true, inChat), (nil, false, carriedOn),
        ] as [(found: Bool?, isHeld: Bool, becomes: String)]
    )
    func aBriefMeWhoseJumpOpenedNothingSaysWhatBecomesOfIt(
        _ answer: JumpAnswer, _ row: (found: Bool?, isHeld: Bool, becomes: String)
    ) {
        #expect(answer.finding(claude: row.found).banner(briefMeTo: Self.place, isHeld: row.isHeld) == Banner(
            title: "Brief me sent", subtitle: Self.place, body: "\(row.becomes) \(Self.why.words)", work: nil
        ))
    }

    /// One with no answer in time gives no reason, so found nothing out.
    @Test func aBriefMeWhoseJumpGaveNoAnswerGoesByTheBoard() {
        #expect(Self.body(.unanswered, isHeld: true) == "\(Self.inChat) The Mac is too busy to jump.")
        #expect(Self.body(.unanswered, isHeld: false) == "\(Self.carriedOn) The Mac is too busy to jump.")
    }

    /// A reason asking for the click again is given without that, as a Brief me is not to be pressed again; a click's
    /// own banner says it in full, whatever the jump found.
    @Test func onlyAClicksBannerAsksForTheClickAgain() {
        let again = JumpAnswer.unopened(JumpReason("It stopped: try again in a moment.", once: "It stopped."))
            .finding(claude: false)

        #expect(Self.body(again, isHeld: true) == "\(Self.carriedOn) It stopped.")
        #expect(again.banner == .unopened("It stopped: try again in a moment."))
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
