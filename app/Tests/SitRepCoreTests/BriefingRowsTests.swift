import Foundation
@testable import SitRepCore
import SitRepLines
import SitRepTestSupport
import Testing

/// What `watch` says of the sessions' briefings, from what the real CLI printed (`Lines.briefings`): a count beside an
/// ask's lines, else a row of them carrying its session's turn; asleep with their session in Snoozed; counted apart in
/// the head; and never new.
@Suite(.backstop)
struct BriefingRowsTests {
    private static func line(_ place: Int) throws -> Board {
        try Board.read(Lines.briefings[place])
    }

    /// The row of a session on the first line.
    private static func row(of session: String) throws -> Board.Row {
        try #require(try line(0).rows.first { $0.session == session })
    }

    /// 1 January 2027 at 12:00 in London, less these minutes.
    private static func ago(_ minutes: Double) -> Date {
        at(1_798_804_800_000 - minutes * 60000)
    }

    @Test func theRowsOfBriefingsSitBetweenTheAsksAndTheTurns() throws {
        let board = try Self.line(0)

        #expect(board.rows.map(\.section) == [.needsYou, .briefing, .briefing, .briefing, .yourTurn])
        #expect(board.rows.map(\.session) == ["sr-nw0001", "sr-ct0001", "sr-ts0001", "sr-fa0001", "sr-wg0001"])
        #expect(board.rows.map(\.briefings) == [1, 2, 1, 1, 0])
    }

    /// The ask's row needs Lee as it would with no briefing; the head counts its one line, and every briefing apart.
    @Test func anAsksRowCountsItsBriefingsBesideItsLinesAndTheHeadCountsThemApart() throws {
        let asking = try Self.row(of: "sr-nw0001")
        let board = try Self.line(0)

        #expect(asking.needsLee)
        #expect(asking.lines.map(\.kind) == [.ask])
        #expect(asking.turn == nil)
        #expect(board.head.needYou == 1)
        #expect(board.head.briefings == 5)
    }

    @Test func aRowOfBriefingsHoldsEachTheNewestFirstAndIsNoneThatNeedsLee() throws {
        let row = try Self.row(of: "sr-ct0001")

        #expect(!row.needsLee)
        #expect(row.lines.map(\.kind) == [.briefing, .briefing])
        #expect(row.lines.map(\.id) == ["briefing:sr-ct0001:b2", "briefing:sr-ct0001:b1"])
        #expect(row.lines.map(\.briefing) == ["b2", "b1"])
        #expect(row.lines.map(\.ask) == [nil, nil])
        #expect(row.lines.map(\.first.lead) == ["Import dry run landed", "Load test results landed"])
        #expect(row.since == Self.ago(12))
    }

    /// Contoso's window is working since 11:45; Tailspin's turn ended at 11:50, and what Claude left is its words;
    /// Fabrikam's session is away, with no turn to carry.
    @Test func aRowOfBriefingsCarriesItsSessionsTurn() throws {
        let working = try #require(try Self.row(of: "sr-ct0001").turn)
        let ended = try #require(try Self.row(of: "sr-ts0001").turn)
        let away = try Self.row(of: "sr-fa0001")

        #expect(working.kind == .working && working.since == Self.ago(15))
        #expect(ended.kind == .yourTurn && ended.since == Self.ago(10))
        #expect(ended.first.lead == "Pick the welcome copy")
        #expect(away.isAway && away.turn == nil)
    }

    @Test func aSessionAsleepWithBriefingsAloneIsInSnoozedByThemAndInNoCount() throws {
        let board = try Self.line(0)
        let asleep = try #require(board.snoozed.first)

        #expect(asleep.session == "sr-tw0001" && asleep.isAway)
        #expect(asleep.lines.map(\.kind) == [.briefing])
        #expect(asleep.lines.map(\.briefing) == ["b1"])
        #expect(asleep.isOfBriefings && !asleep.isTurn)
        #expect(asleep.wakesAt == Self.ago(-60))
        #expect(!board.rows.contains { $0.session == asleep.session })
    }

    /// A briefing posted into Woodgrove's session makes its row one of briefings, new on no line.
    @Test func aBriefingLandingIsNeverNew() throws {
        let board = try Self.line(1)

        #expect(board.rows[1].session == "sr-wg0001" && board.rows[1].section == .briefing)
        #expect(board.head.briefings == 6 && board.head.needYou == 1)
        #expect(board.new.isEmpty && board.newRows.isEmpty)
    }

    /// Tailspin's one briefing, a Brief me on its way to it, waits on Lee no more.
    @Test func aBriefMeOnItsWayLeavesTheSessionTheRowOfItsTurn() throws {
        let board = try Self.line(2)
        let row = try #require(board.rows.last)

        #expect(row.session == "sr-ts0001" && row.section == .yourTurn)
        #expect(row.briefings == 0 && row.turn == nil)
        #expect(board.head.briefings == 5)
    }
}
