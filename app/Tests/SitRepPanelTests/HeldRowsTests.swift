@testable import SitRepPanel
import SitRepTestSupport
import Testing

/// Core orders the rows; the panel decides only when a new order shows: at once while it is in, and once it is in
/// again after it was out.
@Suite(.backstop)
struct HeldRowsTests {
    private static let sessions = Item.prototype.compactMap(\.session)

    private static func ids(_ rows: HeldRows) -> [String] { rows.shown.map(\.id) }

    private static func by(_ ids: String...) -> [Session] {
        ids.map { id in sessions.first { $0.id == id }! }
    }

    /// Needs you together at the top: none of them after a row of another section.
    private static func needsYouIsTogether(_ rows: HeldRows) -> Bool {
        rows.shown.prefix(while: \.needsLee).count == rows.shown.count(where: \.needsLee)
    }

    /// Held while the panel is out, then this board taken.
    private static func held(_ shown: [Session], taking board: [Session]) -> HeldRows {
        var rows = HeldRows()
        rows.take(shown)
        rows.hold(true)
        rows.take(board)
        return rows
    }

    private static func away(_ session: Session, _ isAway: Bool = true) -> Session {
        var session = session
        session.away = isAway
        return session
    }

    private static func answered(_ session: Session) -> Session {
        var session = session
        session.kind = .turn
        session.lines[0].title = "Your turn"
        return session
    }

    @Test func whileThePanelIsInTheRowsShowInCoresOrderAtOnce() {
        var rows = HeldRows()
        rows.take(Self.by("s1", "s2", "s3"))

        let changed = rows.take(Self.by("s3", "s1", "s2"))

        #expect(changed)
        #expect(Self.ids(rows) == ["s3", "s1", "s2"])
    }

    @Test func theSameBoardAgainChangesNothing() {
        var rows = HeldRows()
        rows.take(Self.by("s1", "s2"))

        let changed = rows.take(Self.by("s1", "s2"))

        #expect(!changed)
    }

    @Test func whileItIsOutARowCoreMovesKeepsItsPlace() {
        var rows = HeldRows()
        rows.take(Self.by("s1", "s2", "s3"))
        rows.hold(true)

        let changed = rows.take(Self.by("s3", "s1", "s2"))

        #expect(!changed)
        #expect(Self.ids(rows) == ["s1", "s2", "s3"])
    }

    /// Working to on its own work is a change within a section, Working: in place.
    @Test func whileItIsOutAChangedRowChangesInPlace() {
        var rows = HeldRows()
        rows.take(Self.by("s1", "s2", "s3", "s4", "s5"))
        rows.hold(true)
        var waiting = Self.by("s4")[0]
        waiting.kind = .onItsWork
        waiting.lines[0].title = "Waiting on "
        waiting.lines[0].subject = "3 agents"

        let changed = rows.take(Self.by("s1", "s2", "s3", "s5") + [waiting])

        #expect(changed)
        #expect(rows.shown == Self.by("s1", "s2", "s3") + [waiting] + Self.by("s5"))
    }

    /// Working to your turn crosses from one section to the one above it: the row leaves its place in Working for one
    /// among Needs you's turns, under the turn the panel's order has above it, or at their top.
    @Test func whileItIsOutARowWhoseTurnEndsTakesItsPlaceAmongTheTurns() {
        var rows = HeldRows()
        rows.take(Self.by("s1", "s3", "s6", "s4", "s5"))
        rows.hold(true)

        rows.take(Self.by("s1", "s3") + [Self.answered(Self.by("s5")[0])] + Self.by("s6", "s4"))

        #expect(Self.ids(rows) == ["s1", "s3", "s5", "s6", "s4"])
        #expect(HeldRows.Part(rows.shown[2]) == HeldRows.Part(Self.by("s3")[0]))
    }

    /// The parts' order: Needs you's asks, then its briefings, then its turns, then Working, on its own work among it,
    /// then Snoozed, its asks, briefings and turns as one.
    @Test func aRowsPlaceIsHeldInItsPart() {
        let part = { (kind: Session.Kind) in
            var session = Self.by("s1")[0]

            session.kind = kind
            return HeldRows.Part(session)
        }
        let parts = [Session.Kind.needs, .briefing, .turn, .working, .snoozed].map(part)

        #expect(parts.map(\.section) == [.needsYou, .needsYou, .needsYou, .working, .snoozed])
        #expect(parts.map(\.need) == [.ask, .briefing, .turn, nil, nil])
        #expect(parts == parts.reversed().sorted())
        #expect(part(.onItsWork) == part(.working))
        #expect(part(.snoozedBriefing) == part(.snoozed) && part(.snoozedTurn) == part(.snoozed))
        #expect(BoardSection.allCases.sorted() == [.needsYou, .working, .snoozed])
    }

    /// A place is held within its section: a row coming to need Lee, from your turn or from working, leaves its place
    /// for one in needs you, under the needs you core has above it, so needs you stays together over the hairline.
    @Test(arguments: ["s3", "s4"])
    func whileItIsOutARowComingToNeedLeeTakesItsPlaceInNeedsYou(id: String) {
        var rows = HeldRows()
        rows.take(Self.by("s1", "s2", "s3", "s4", "s5"))
        rows.hold(true)
        var asking = Self.by(id)[0]
        asking.kind = .needs
        asking.lines[0].title = "Approve the plan"
        let rest = Self.by("s3", "s4", "s5").filter { $0.id != id }

        rows.take(Self.by("s1") + [asking] + Self.by("s2") + rest)

        #expect(Self.ids(rows) == ["s1", id, "s2"] + rest.map(\.id))
        #expect(Self.needsYouIsTogether(rows))
    }

    /// A needs you whose asks are answered leaves its place there, the first or one between, for its place among the
    /// turns, at their top where the panel's order has none above it there: the asks stay together over them.
    @Test(arguments: ["s1", "s2"])
    func whileItIsOutANeedsYouAnsweredLeavesNeedsYouTogether(id: String) {
        var rows = HeldRows()
        rows.take(Self.by("s1", "s2", "s7", "s3", "s4"))
        rows.hold(true)
        var answered = Self.by(id)[0]
        answered.kind = .turn
        answered.lines[0].title = "Your turn"
        let needs = Self.by("s1", "s2", "s7").filter { $0.id != id }

        rows.take(needs + [answered] + Self.by("s3", "s4"))

        #expect(Self.ids(rows) == needs.map(\.id) + [id, "s3", "s4"])
        #expect(Self.needsYouIsTogether(rows))
    }

    /// A row is its session: one gaining a line, as a second ask comes, is the same row, changed in its place.
    @Test func whileItIsOutARowGainingALineKeepsItsPlace() {
        var rows = HeldRows()
        rows.take(Self.by("s1", "s2", "s3"))
        rows.hold(true)
        var asked = Self.by("s2")[0]
        asked.lines.insert(Session.Line(title: "An older ask", since: asked.since - 60_000), at: 0)

        let changed = rows.take([asked] + Self.by("s1", "s3"))

        #expect(changed)
        #expect(Self.ids(rows) == ["s1", "s2", "s3"])
        #expect(rows.shown[1].lines.count == 2)
    }

    /// Each section is held on its own: s1 going away, which core sorts last in needs you, keeps its place there, and a
    /// your turn new to the board comes in at the top of the rest, where core has nothing above it, never under s1.
    @Test func whileItIsOutANewRowAmongTheRestComesInThereThoughNeedsYouMoved() {
        let s1 = Self.away(Self.by("s1")[0])

        let rows = Self.held(Self.by("s1", "s2", "s3"), taking: Self.by("s2") + [s1] + Self.by("s6", "s3"))

        #expect(Self.ids(rows) == ["s1", "s2", "s6", "s3"])
        #expect(Self.needsYouIsTogether(rows))
    }

    /// Core orders needs you anew, s7 first, as s1 is answered: the asks keep their held order, and s1 comes in at the
    /// top of the turns, where the panel's order has nothing above it there.
    @Test func whileItIsOutAnAnsweredRowComesInAmongTheRestThoughNeedsYouMoved() {
        let s1 = Self.answered(Self.by("s1")[0])

        let rows = Self.held(Self.by("s1", "s2", "s7", "s3", "s4"), taking: Self.by("s7", "s2") + [s1] + Self.by("s3", "s4"))

        #expect(Self.ids(rows) == ["s2", "s7", "s1", "s3", "s4"])
        #expect(Self.needsYouIsTogether(rows))
    }

    /// A session new to the board that core puts first among the rest comes in at their top, though core's needs you
    /// above it is in another order than the one held.
    @Test func whileItIsOutANewRowCorePutsFirstAmongTheRestComesInAtTheirTop() {
        let rows = Self.held(Self.by("s1", "s2", "s3"), taking: Self.by("s2", "s1", "s6", "s3"))

        #expect(Self.ids(rows) == ["s1", "s2", "s6", "s3"])
        #expect(Self.needsYouIsTogether(rows))
    }

    /// s7's window comes back, which core sorts first in needs you, while s2 is answered and comes first among the
    /// rest: needs you keeps its held order, and s2 comes in at the top of the rest.
    @Test func whileItIsOutAnAwayRowReturningAsAnotherCrossesKeepsNeedsYouTogether() {
        let s7 = Self.away(Self.by("s7")[0], false), s2 = Self.answered(Self.by("s2")[0])

        let rows = Self.held(Self.by("s1", "s2", "s7", "s3"), taking: [s7] + Self.by("s1") + [s2] + Self.by("s3"))

        #expect(Self.ids(rows) == ["s1", "s7", "s2", "s3"])
        #expect(Self.needsYouIsTogether(rows))
    }

    // MARK: An ask and a briefing

    private static func row(_ id: String, _ kind: Session.Kind, beside briefings: Int = 0) -> Session {
        Session(
            id: id, project: "Northwind", kind: kind,
            lines: [Session.Line(ask: kind == .needs ? "k1" : nil, title: "\(id) says so", since: 0)],
            briefingsBeside: briefings, sub: "Northwind"
        )
    }

    /// Two asks, two briefings and a turn.
    private static let waiting = [
        row("a1", .needs, beside: 1), row("a2", .needs), row("b1", .briefing), row("b2", .briefing), row("t1", .turn),
    ]

    /// Closed and opened again, the rows as the panel's order has them.
    private static func reopened(_ rows: HeldRows) -> [String] {
        var rows = rows

        rows.hold(false)
        rows.hold(true)
        return ids(rows)
    }

    /// Its last ask gone with a briefing waiting, a row stays where it is, a briefing's now, rows between it and its new
    /// place; the next opening has it in its place.
    @Test func whileItIsOutARowWhoseLastAskGoesKeepsItsPlaceUntilThePanelCloses() {
        let asks = Self.waiting, now = Self.row("a1", .briefing)
        let rows = Self.held(asks, taking: [asks[1], now] + asks[2...])

        #expect(rows.shown == [now] + asks[1...])
        #expect(Self.reopened(rows) == ["a2", "a1", "b1", "b2", "t1"])
    }

    /// An ask landing on a row of briefings, it stays where it is, an ask's now.
    @Test func whileItIsOutARowOfBriefingsAnAskLandsOnKeepsItsPlaceUntilThePanelCloses() {
        let was = Self.waiting, now = Self.row("b2", .needs, beside: 1)
        let rows = Self.held(was, taking: [now] + was[...2] + [was[4]])

        #expect(rows.shown == was[...2] + [now, was[4]])
        #expect(Self.reopened(rows) == ["b2", "a1", "a2", "b1", "t1"])
    }

    /// A row held among the asks though a briefing's now, a new ask still comes in among them and a new briefing among
    /// the briefings, below every row held among the asks; and the held row stays as later boards come.
    @Test func whileItIsOutNewRowsComeInAmongTheirOwnBesideARowHeldAmongOthers() {
        let was = Self.waiting, held = Self.row("a1", .briefing)
        let ask = Self.row("a3", .needs), briefing = Self.row("b3", .briefing)
        var rows = Self.held(was, taking: [was[1], held] + was[2...])

        rows.take([was[1], ask, briefing, held] + was[2...])
        #expect(Self.ids(rows) == ["a1", "a2", "a3", "b3", "b1", "b2", "t1"])
        rows.take([ask, was[1], held, briefing] + was[2...])
        #expect(Self.ids(rows) == ["a1", "a2", "a3", "b3", "b1", "b2", "t1"])
    }

    /// Its turn's row is another than its ask's or its briefing's, so it takes its place among the turns at once.
    @Test func whileItIsOutABriefingsRowThatComesToItsTurnTakesItsPlaceAmongTheTurns() {
        let was = Self.waiting
        let rows = Self.held(was, taking: was[...1] + [was[3], Self.row("b1", .turn), was[4]])

        #expect(Self.ids(rows) == ["a1", "a2", "b2", "b1", "t1"])
    }

    @Test func whileItIsOutARowGoneLeaves() {
        var rows = HeldRows()
        rows.take(Self.by("s1", "s2", "s3"))
        rows.hold(true)

        rows.take(Self.by("s3", "s1"))

        #expect(Self.ids(rows) == ["s1", "s3"])
    }

    /// Within its section: s7 under s1 in needs you, s6 under s3 in Your turn.
    @Test func whileItIsOutANewRowComesInUnderTheRowCoreHasAboveIt() {
        var rows = HeldRows()
        rows.take(Self.by("s1", "s2", "s3"))
        rows.hold(true)

        rows.take(Self.by("s1", "s7", "s2", "s3", "s6"))

        #expect(Self.ids(rows) == ["s1", "s7", "s2", "s3", "s6"])
    }

    @Test func whileItIsOutANewRowCoreHasFirstComesInFirst() {
        var rows = HeldRows()
        rows.take(Self.by("s2", "s3"))
        rows.hold(true)

        rows.take(Self.by("s1", "s3", "s2"))

        #expect(Self.ids(rows) == ["s1", "s2", "s3"])
    }

    @Test func asItGoesInTheRowsTakeCoresOrder() {
        var rows = HeldRows()
        rows.take(Self.by("s1", "s2", "s3"))
        rows.hold(true)
        rows.take(Self.by("s3", "s1", "s2"))

        let changed = rows.hold(false)

        #expect(changed)
        #expect(Self.ids(rows) == ["s3", "s1", "s2"])
    }

    @Test func goingInWithNothingChangedChangesNothing() {
        var rows = HeldRows()
        rows.take(Self.by("s1", "s2"))
        rows.hold(true)

        let changed = rows.hold(false)

        #expect(!changed)
    }

    /// A session's asks asleep and its turn snoozed are two rows in Snoozed, both held while the panel is out.
    @Test func aSessionsAsksAndItsTurnInSnoozedAreTwoRows() {
        let asks = Session(id: "s9", project: "Tailspin", kind: .snoozed, ask: "k1", title: "Review the plan", sub: "", since: 1)
        let turn = Session(id: "s9", project: "Tailspin", kind: .snoozedTurn, title: "Stage 2 is in", sub: "", since: 2)
        let rows = Self.held([asks, turn], taking: [turn, asks])

        #expect(rows.shown.map(Item.key(of:)) == ["snoozed:s9", "snoozedTurn:s9"])
    }
}
