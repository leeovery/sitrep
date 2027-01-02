import Foundation
@testable import SitRepCore
@testable import SitRepEdge
import SitRepPanel
import SitRepTestSupport
import Testing

/// Needs you at the edge as Lee decided it on 13 November 2026: its count is the asks and stops waiting and the
/// sessions at his turn alike; the notch's light is orange while an ask waits, else blue while a turn does, and keeps
/// its colour as it goes out; and the notch's pulse comes for a new ask and for a session moving into his turn, each
/// as he set it, never for a turn there as SitRep starts, and once for each turn.
@MainActor
@Suite(.backstop)
struct NeedsYouTests {
    private static func ask(_ id: String = "sr-a") -> WatchLine.Row {
        WatchLine.Row(
            session: id, name: "Plan", projectName: "Trey Research",
            lines: [.init("ask:\(id):k1", .ask, first: "Approve the plan", since: 1_792_445_000_000)]
        )
    }

    private static func turn(_ id: String = "sr-t", ended since: Int = 1_792_445_100_000) -> WatchLine.Row {
        WatchLine.Row(
            session: id, name: id, projectName: "Litware",
            lines: [.init("turn:\(id)", .yourTurn, first: "Built it", since: since)]
        )
    }

    private static func working(_ id: String = "sr-w") -> WatchLine.Row {
        WatchLine.Row(
            session: id, name: id, projectName: "BlueYonder",
            lines: [.init("work:\(id)", .working, first: "Running", since: 1_792_445_000_000)]
        )
    }

    /// The boards these lines make, heard in turn by one run, each its own, with these pulses.
    private static func boards(_ lines: [[WatchLine.Row]], pulses: Set<Announced> = [.ask]) -> [PanelBoard] {
        var last = LastBoard()

        return lines.map { rows in
            _ = last.hear(.line(WatchLine(rows: rows).text), at: .now)
            return PanelBoard(last, pulses: pulses)
        }
    }

    private static func board(_ rows: WatchLine.Row...) -> PanelBoard {
        boards([rows])[0]
    }

    // MARK: The count

    /// Lee's "11 need you": three sessions with asks, one holding two, make 4, and seven others at his turn 7, working
    /// none of it. Each session is one row: one at his turn with asks waiting is its asks' row, as core gives it, so
    /// its turn counts nothing.
    @Test func needYouCountsTheAsksAndTheTurnsEachSessionOneRow() {
        let held = WatchLine.Row(
            session: "sr-a", name: "Plan", projectName: "Trey Research",
            lines: [
                .init("ask:sr-a:k1", .ask, first: "One", since: 1_792_445_000_000),
                .init("ask:sr-a:k2", .ask, first: "Two", since: 1_792_445_000_001),
            ]
        )
        let asks = [held] + ["sr-b", "sr-c"].map { id in
            WatchLine.Row(
                session: id, name: id, projectName: "Trey Research",
                lines: [.init("ask:\(id):k1", .ask, first: "One", since: 1_792_445_000_000)]
            )
        }
        let turns = (1 ... 7).map { Self.turn("sr-t\($0)") }
        var last = LastBoard()

        _ = last.hear(.line(WatchLine(rows: asks + turns + [Self.working()]).text), at: .now)
        let board = PanelBoard(last)

        #expect(board.head.title == "11 need you")
        #expect(board.sessions.filter { $0.section == .needsYou }.map(\.kind) == Array(repeating: .needs, count: 3)
            + Array(repeating: .turn, count: 7))
        #expect(Self.board(Self.turn(), Self.working()).head.title == "1 needs you")
        #expect(Self.board(Self.working()).head.title == "All clear")
    }

    // MARK: The light

    @Test func theLightIsOrangeWhileAnAskWaitsElseBlueWhileATurnDoesElseOut() {
        #expect(Self.board(Self.ask(), Self.turn(), Self.working()).need == .ask)
        #expect(Self.board(Self.turn(), Self.working()).need == .turn)
        #expect(Self.board(Self.working()).need == nil)
        #expect(Self.board(Self.turn()).needsLee && !Self.board(Self.working()).needsLee)
    }

    /// Lit by a turn, the light is blue; an ask turns it orange; and going out it keeps the colour it last had.
    @Test func theNotchsLightTakesItsColourFromWhatLitItAndKeepsItGoingOut() {
        let run = NotchRun(at: 1000, in: Self.setting)
        let moment = NotchRun.Moment(time: 1000, pointer: nil, setting: Self.setting)
        let shown = Self.boards([[Self.turn()], [Self.ask(), Self.turn()], [Self.turn()], [Self.working()]])

        #expect(run.lightNeed == .ask)
        _ = run.show(shown[0], moment)
        #expect(run.lightNeed == .turn)
        _ = run.show(shown[1], moment)
        #expect(run.lightNeed == .ask)
        _ = run.show(shown[2], moment)
        _ = run.show(shown[3], moment)
        #expect(run.lightNeed == .turn)
    }

    private static let setting = NotchRun.Setting(
        stage: Stage(height: 982, visibleTop: 24, visibleBottom: 982, notchY: 491), mirror: .identity,
        style: .meniscus, reducesMotion: false
    )

    // MARK: The pulse

    /// What the notch is told, board by board, each after the one before, the first after none.
    private static func told(_ lines: [[WatchLine.Row]], pulses: Set<Announced>) -> [[String]] {
        let shown = boards(lines, pulses: pulses)

        return zip([PanelBoard()] + shown, shown).map { last, board in
            let notch = Told()

            board.tell(notch, after: last)
            return notch.told
        }
    }

    /// A session moving into Lee's turn from working pulses the notch while that pulse is on; with it off, the turn
    /// lights the notch with no pulse.
    @Test(arguments: [(Set<Announced>([.turn]), "newAsk"), (Set<Announced>([.ask]), "needsLeeQuietly")])
    func aSessionMovingIntoLeesTurnPulsesTheNotchWhileThatPulseIsOn(pulses: Set<Announced>, told: String) {
        #expect(Self.told([[Self.working("sr-t")], [Self.turn()]], pulses: pulses) == [[], [told]])
    }

    /// A turn already there on the first board lights the notch with no pulse, and the same turn on the boards after
    /// it pulses nothing, nor does it again as its session comes back to it from an ask.
    @Test func noPulseForATurnThereAtTheStartNorTwiceForOneTurn() {
        let told = Self.told(
            [[Self.turn()], [Self.turn(), Self.working()], [Self.ask("sr-t")],
             [Self.turn()]],
            pulses: [.turn]
        )

        #expect(told == [["needsLeeQuietly"], [], [], []])
    }

    /// A new ask pulses the notch while its pulse is on, as it always did; off, it lights the notch with none.
    @Test(arguments: [(Set<Announced>([.ask]), "newAsk"), (Set<Announced>(), "needsLeeQuietly")])
    func aNewAskPulsesTheNotchWhileItsPulseIsOn(pulses: Set<Announced>, told: String) {
        let notch = Told()
        var last = LastBoard()

        _ = last.hear(.line(WatchLine(rows: [Self.working()]).text), at: .now)
        let before = PanelBoard(last, pulses: pulses)
        let asked = WatchLine(rows: [Self.ask(), Self.working()], new: ["ask:sr-a:k1"]).text

        _ = last.hear(.line(asked), at: .now)
        PanelBoard(last, pulses: pulses).tell(notch, after: before)

        #expect(notch.told == [told])
    }

    /// Told again as what this Mac shows changes, a board brings no pulse of its own.
    @Test func aBoardToldAgainPulsesNothing() {
        let shown = Self.boards([[Self.working("sr-t")], [Self.turn()]], pulses: [.turn])

        #expect(!shown[1].newTurns.isEmpty && shown[1].retold.newTurns.isEmpty)
    }
}
