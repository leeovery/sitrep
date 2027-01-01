import Foundation
@testable import SitRepCore
@testable import SitRepEdge
import SitRepLines
import SitRepPanel
import SitRepTestSupport
import Testing

/// Briefings at the edge, over what the real CLI printed (`Lines.briefings`): the panel draws no row of them yet, among
/// the rows or in Snoozed, never one as an ask or a turn, and nothing of an ask's row, the light or the head's count
/// changes for one.
@Suite(.backstop)
struct BriefingRowsEdgeTests {
    /// `watch`'s lines up to this one, heard in order.
    private static func board(upTo place: Int) -> PanelBoard {
        var last = LastBoard()

        for line in Lines.briefings.prefix(place + 1) {
            _ = last.hear(.line(line), at: .now)
        }
        return PanelBoard(last)
    }

    @Test func aRowOfBriefingsIsLeftOutAmongTheRowsAndInSnoozed() {
        let board = Self.board(upTo: 0)

        #expect(board.sessions.map(\.id) == ["sr-nw0001", "sr-wg0001"])
        #expect(board.sessions.map(\.kind) == [.needs, .turn])
        #expect(board.sessions.map(\.lines.count) == [1, 1])
        #expect(board.snoozed.isEmpty)
    }

    /// One ask and one turn: orange, and "2 need you".
    @Test func aBriefingCountsNowhereOnThePanelYet() {
        let board = Self.board(upTo: 0)

        #expect(board.head.title == "2 need you")
        #expect(board.need == .ask)
    }

    /// Landing on the one session at Lee's turn, it takes that row away and tells the notch nothing.
    @Test func aBriefingLandingTellsTheNotchNothing() {
        let told = Told()

        Self.board(upTo: 1).tell(told, after: Self.board(upTo: 0))
        #expect(told.told.isEmpty)
        #expect(Self.board(upTo: 1).sessions.map(\.id) == ["sr-nw0001"])
        #expect(Self.board(upTo: 1).new.isEmpty)
    }

    /// Briefings alone light nothing yet.
    @Test func aBoardOfBriefingsAloneIsUnlitAndEmpty() {
        var last = LastBoard()
        let row = WatchLine.Row(lines: [.init("briefing:sr-nw0001:b1", .briefing, briefing: "b1", first: "Load test landed")])

        _ = last.hear(.line(WatchLine(rows: [row]).text), at: .now)

        let board = PanelBoard(last)

        #expect(last.board?.head.briefings == 1)
        #expect(!board.needsLee && board.isEmpty)
        #expect(board.head.title == "All clear")
    }
}
