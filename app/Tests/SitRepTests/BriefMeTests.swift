import Foundation
@testable import SitRep
@testable import SitRepCore
import SitRepTestSupport
import Testing

/// Brief me from the asks panel (`BriefMe`), over the real clicks and answers: sent at once and its session jumped to;
/// a jump that opened nothing saying it was sent, what becomes of it, and why, in one banner; a refusal in its own, the
/// jump going all the same and saying only why; and a jump that landed posting none.
@MainActor
@Suite(.backstop)
struct BriefMeTests {
    private static let session = "sr-nw0001"
    private static let brief = Answering(.brief, briefing: "b1", of: session)
    /// As an opening gives it, asking for the click again.
    private nonisolated static let notRunning = JumpAnswer.unopened(JumpReason(
        notRunningWords, once: "SitRep opens a window only in a Ghostty already running."
    ))
    private nonisolated static let notRunningWords =
        "SitRep opens a window only in a Ghostty already running. Open Ghostty, then click Help desk redesign again."

    @Test func itIsSentOnceAndItsSessionJumpedTo() async {
        let world = World(.jumped)

        world.press()
        await until(turns: 100_000) { world.answered == [.jumped] }
        await world.answers.finish()

        #expect(world.sent == [Self.brief] && world.jumps == [Self.session])
        #expect(world.banners.isEmpty)
    }

    /// By whether the jump found its Claude, over the board's word; by the board's where it didn't find out. Never to
    /// click again.
    @Test(arguments: [(true, false, true), (false, true, false), (nil, true, true), (nil, false, false)])
    func aJumpThatOpenedNothingSaysItWasSentThenWhyInOneBanner(found: Bool?, isHeld: Bool, inChat: Bool) async {
        let refused = Self.notRunning.finding(claude: found), world = World(refused, isHeld: isHeld)
        let becomes = inChat
            ? "Claude will brief you in that session's chat." : "Claude will brief you once that session is carried on."

        world.press()
        await until(turns: 100_000) { !world.banners.isEmpty }

        #expect(world.banners == [Banner(
            title: "Brief me sent", subtitle: "Northwind · Help desk redesign",
            body: "\(becomes) SitRep opens a window only in a Ghostty already running.", work: nil
        )])
        #expect(world.answered == [refused])
    }

    /// The jump's news waits on the CLI's, so it never says sent of one refused.
    @Test func aRefusalPostsItsBannerAndTheJumpGoesAllTheSameSayingOnlyWhy() async {
        let world = World(Self.notRunning, writing: .refused("b1 is already closed."))

        world.press()
        await until(turns: 100_000) { world.banners.count == 2 }

        #expect(world.jumps == [Self.session])
        #expect(world.banners == [
            Banner(
                title: "Not briefed", subtitle: "Northwind · Help desk redesign",
                body: "“Load test landed” is already closed.", work: Self.session
            ),
            .unopened(Self.notRunningWords),
        ])
    }

    /// Lee's click on the row joining the same jump: one banner, in the Brief me's words.
    @Test func aClickJoiningItsJumpPostsNoSecondBanner() async {
        let world = World(Self.notRunning)

        world.press()
        world.click()
        await until(turns: 100_000) { world.answered.count == 2 && !world.banners.isEmpty }

        #expect(world.answered == [Self.notRunning, Self.notRunning])
        #expect(world.banners.map(\.title) == ["Brief me sent"])
    }

    /// The next jump's failure is its own again.
    @Test func aLaterJumpSaysItsOwnWords() async {
        let world = World(Self.notRunning)

        world.press()
        await until(turns: 100_000) { world.banners.count == 1 }
        world.click()
        await until(turns: 100_000) { world.banners.count == 2 }

        #expect(world.banners.last == .unopened(Self.notRunningWords))
    }

    /// The real answers and clicks, the CLI answering as `writing` and every jump as given, over a board whose session
    /// has one briefing, a live window holding it where `isHeld`.
    @MainActor
    private final class World {
        private(set) var sent: [Answering] = []
        private(set) var jumps: [String] = []
        private(set) var banners: [Banner] = []
        private(set) var answered: [JumpAnswer] = []
        private var briefMe: BriefMe?
        private var clicks: Clicks?
        private var made: Answers?

        /// Its `finish` comes back once every answer sent is written.
        var answers: Answers { made! }

        init(_ jumped: JumpAnswer, writing: WriteAnswer = .written, isHeld: Bool = true) {
            let board = try? Self.board(isHeld: isHeld)
            let post: @MainActor (Banner) -> Void = { [weak self] in self?.banners.append($0) }
            let answers = Answers(
                answer: { [weak self] in
                    self?.sent.append($0)
                    return writing
                },
                explain: { _ in writing }, post: post, board: { board }
            )
            let clicks = Clicks(jump: { [weak self] session in
                self?.jumps.append(session)
                return { jumped == .jumped ? .answered(jumped) : .openable { jumped } }
            }, post: post)

            made = answers
            self.clicks = clicks
            briefMe = BriefMe(answers: answers, jump: {
                clicks.click($0, telling: $1, answered: $2, handBack: {})
            }, board: { board })
        }

        func press() {
            briefMe?.sent(brief) { [weak self] in self?.answered.append($0) }
        }

        func click() {
            clicks?.click(session, answered: { [weak self] in self?.answered.append($0) }, handBack: {})
        }

        private static func board(isHeld: Bool) throws -> Board {
            let item = WatchLine.Session(
                id: session, name: "Help desk redesign", briefingItems: [WatchLine.Briefing(title: "Load test landed")]
            )
            let row = WatchLine.Row(
                session: session, name: "Help desk redesign",
                lines: [.init("briefing:\(session):b1", .briefing, briefing: "b1", first: "Load test landed")]
            )

            return try Board.read(WatchLine(
                rows: [row], projects: [WatchLine.Project(sessions: [item])],
                windows: isHeld ? [WatchLine.Window(session: session)] : []
            ).text)
        }
    }
}
