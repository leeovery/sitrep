import Foundation
@testable import SitRep
@testable import SitRepCore
@testable import SitRepEdge
@testable import SitRepPanel
import SitRepTestSupport
import Testing

/// A briefing's page on the asks panel, shot as the asks' own stills are, to read beside them: the pointer on a row of
/// briefings' arrow; the page alone, and with the panel holding the keys; among its session's asks, the current dot in
/// the briefings' colour, and mid-slide from the last ask, the two feet cross-fading; Seen it held, its Undo in the
/// foot; a permission prompt's row opened to it, what the prompt asks over its title, and a long one's with a question;
/// and the page on the right edge. Only when `SITREP_STILLS` names a folder for them, so a run of the tests writes
/// nothing.
@MainActor
@Suite(.backstop, .enabled(if: stills != nil))
struct BriefingPageStillsTests {
    private typealias Asks = AsksPanelStillsTests

    private nonisolated static let ledger = "needs:\(BriefingsLine.ledger)", mobile = "needs:\(BriefingsLine.mobile)"
    private nonisolated static let shifts = "needs:\(BriefingsLine.shifts)"

    @Test func thePointerOnARowOfBriefingsArrow() throws {
        let run = try Asks.opened(Asks.setting, on: Self.briefings)

        try Asks.shoot(run, pointer: try Asks.arrow(Self.shifts, run), as: "b1-row-arrow")
    }

    @Test(arguments: [false, true])
    func aBriefingsPageAlone(holdsKeys: Bool) throws {
        let setting = holdsKeys ? Asks.keys : Asks.setting, run = try Asks.opened(setting, on: Self.briefings)

        try Asks.open(Self.shifts, run, setting)
        try #require(run.asksShown?.pages == 1 && run.asksShown?.item.briefing != nil)
        try Asks.shoot(run, pointer: try Asks.onTitle(run), as: "b2-page-alone\(holdsKeys ? "-keys" : "")", in: setting)
    }

    @Test func aBriefingsPageAmongAsks() throws {
        let run = try Self.onFirstBriefing(Asks.keys)

        Asks.step(run, for: 1500, pointer: try Asks.onTitle(run), Asks.keys)
        try Asks.shoot(run, pointer: try Asks.onTitle(run), as: "b3-among-asks", in: Asks.keys)
    }

    @Test func aBriefingsPageSlidingInFromTheLastAsk() throws {
        let run = try Self.onFirstBriefing(Asks.keys)

        try #require(run.asksShown?.beside?.item.ask != nil)
        try Asks.shoot(run, pointer: try Asks.onTitle(run), as: "b4-sliding-in", in: Asks.keys)
    }

    /// Held 800ms before, so its ring has 60% to run.
    @Test func seenItHeld() throws {
        let run = try Asks.opened(Asks.setting, on: Self.briefings)
        let at = Date(timeIntervalSince1970: Asks.now / 1000 - 0.8)
        let held = HeldAnswer(
            answering: Answering(.putAway(.seen), briefing: "b1", of: BriefingsLine.shifts), heldAt: at,
            goesAt: at.addingTimeInterval(2)
        )

        try Asks.open(Self.shifts, run)
        run.heard(.held(held), Self.moment(run, try Asks.onTitle(run), Asks.setting))
        try Asks.shoot(run, pointer: try Asks.onTitle(run), as: "b5-seen-held")
    }

    @Test(arguments: [(Self.ledger, "b6-prompt"), (Self.mobile, "b7-long-prompt-and-question")])
    func aPromptsRowOpenedToItsBriefing(_ row: String, name: String) throws {
        let run = try Asks.opened(Asks.setting, on: Self.briefings)

        try Asks.open(row, run)
        try Asks.shoot(run, pointer: try Asks.onTitle(run), as: name)
    }

    @Test func onTheRightEdgeABriefingsPageAmongAsks() throws {
        let edge = Asks.edge(.right), setting = Asks.setting(on: edge, takesKeys: true)
        let run = try Self.onFirstBriefing(setting)

        Asks.step(run, for: 1500, pointer: try Asks.onTitle(run, setting), setting)
        try Asks.shoot(run, pointer: try Asks.onTitle(run, setting), as: "b8-right-among-asks", on: edge, in: setting)
    }

    @Test func onTheRightEdgeThePointerOnARowOfBriefingsArrow() throws {
        let edge = Asks.edge(.right), setting = Asks.setting(on: edge)
        let run = try Asks.opened(setting, on: Self.briefings)

        try Asks.shoot(run, pointer: try Asks.arrow(Self.shifts, run, setting), as: "b9-right-row-arrow", on: edge)
    }

    /// Help desk redesign's asks panel stepped by its keys past its two asks, its first briefing starting to slide in.
    private static func onFirstBriefing(_ setting: NotchRun.Setting) throws -> NotchRun {
        let run = try Asks.opened(setting, on: briefings), outward: PanelKey = setting.mirror.a < 0 ? .left : .right

        try Asks.open(Asks.helpDesk, run, setting)
        for _ in 0 ..< 2 {
            Asks.step(run, for: 1500, pointer: try Asks.onTitle(run, setting), setting)
            try #require(run.key(outward, moment(run, try Asks.onTitle(run, setting), setting)) == .asks)
        }
        try #require(run.asksShown?.page == 2 && run.asksShown?.item.briefing != nil)
        return run
    }

    private static func moment(_ run: NotchRun, _ pointer: CGPoint, _ setting: NotchRun.Setting) -> NotchRun.Moment {
        NotchRun.Moment(time: run.time + Asks.frameMS, pointer: pointer, setting: setting)
    }

    private static var briefings: PanelBoard {
        var last = LastBoard()

        _ = last.hear(
            .line(BriefingsLine.line(at: Int(Asks.now)).text), at: Date(timeIntervalSince1970: Asks.now / 1000)
        )
        return PanelBoard(last)
    }
}

/// Where the stills go.
private let stills = ProcessInfo.processInfo.environment["SITREP_STILLS"].map(URL.init(fileURLWithPath:))
