import Foundation
@testable import SitRepCore
@testable import SitRepEdge
import SitRepLines
@testable import SitRepPanel
import SitRepTestSupport
import Testing

/// Briefings at the edge (`.ledger/specs/built/briefings.md`, "The Mac app"), over what the real CLI printed
/// (`Lines.briefings`): their rows in Needs you between the asks and the turns, and in Snoozed; what each says; how
/// many wait, apart; the light, an ask's first, then a briefing's, then a turn's; and one landing quietly.
@MainActor
@Suite(.backstop)
struct BriefingRowsEdgeTests {
    /// The boards `watch`'s three lines make, heard in order by one run.
    private static let boards: [PanelBoard] = {
        var last = LastBoard()

        return Lines.briefings.map { line in
            _ = last.hear(.line(line), at: .now)
            return PanelBoard(last, pulses: [.ask, .turn])
        }
    }()

    private static func session(_ id: String, on board: PanelBoard = boards[0]) throws -> Session {
        try #require((board.sessions + board.snoozed).first { $0.id == id })
    }

    // MARK: Its rows

    /// The ask, then the briefings here, then the away one, then the turn; and Data import's asleep.
    @Test func theBriefingsRowsComeBetweenTheAsksAndTheTurns() {
        let board = Self.boards[0]

        #expect(board.sessions.map(\.id) == ["sr-nw0001", "sr-ct0001", "sr-ts0001", "sr-fa0001", "sr-wg0001"])
        #expect(board.sessions.map(\.kind) == [.needs, .briefing, .briefing, .briefing, .turn])
        #expect(board.sessions.map(\.away) == [false, false, false, true, false])
        #expect(board.snoozed.map(\.kind) == [.snoozedBriefing])
    }

    /// Contoso's two say the newest's words and how many wait, none of them as asks; Tailspin's one its words alone;
    /// each its project and session beneath.
    @Test func aRowOfBriefingsSaysItsNewestAndHowManyWhereSeveralWait() throws {
        let two = try Self.session("sr-ct0001"), one = try Self.session("sr-ts0001")

        #expect(two.headline.title == "Import dry run landed" && two.headline.more == nil && two.landed == "2")
        #expect(one.headline.title == "Palette study landed" && one.headline.more == nil && one.landed == nil)
        #expect(two.asks.isEmpty && !two.needsLee)
        #expect(one.sub == one.project + " · " + one.name)
    }

    /// With no window holding its session, its words name neither its session nor its project, so the line beneath does,
    /// as a held one's; the row away all the same. An away ask's, titled by its session, says no window holds it.
    @Test func anAwayRowOfBriefingsNamesItsProjectAndSessionBeneath() throws {
        let away = try Self.session("sr-fa0001")
        let asking = WatchLine.Row(
            session: "sr-0", isAway: true, name: "Mobile app", projectName: "Woodgrove",
            lines: [.init("ask:sr-0:k1", .ask, ask: "k1", first: "Approve the layout")]
        )
        var last = LastBoard()

        _ = last.hear(.line(WatchLine(rows: [asking]).text), at: .now)
        #expect(away.away && away.headline.title == "Export formats compared")
        #expect(away.sub == "Fabrikam · Invoice ledger")
        #expect(PanelBoard(last).sessions.map(\.sub) == [WatchLine.awayLine])
    }

    /// An ask's row keeps its name and its asks' count, its one briefing told after them: its lines are its asks alone.
    @Test func anAsksRowKeepsItsNameAndTellsItsBriefingsApart() throws {
        let row = try Self.session("sr-nw0001")

        #expect(row.headline.title == row.name && row.headline.more == nil)
        #expect(row.lines.count == 1 && row.asks.count == 1)
        #expect(row.landed == "1")
    }

    @Test func aSnoozedRowOfBriefingsIsNamedAsAnyAsleepAndSaysWhenItWakes() throws {
        let row = try Self.session("sr-tw0001")

        #expect(row.headline.title == "Data import" && row.headline.more == nil && row.landed == nil)
        #expect(row.wakesAt != nil && row.asks.isEmpty)
    }

    /// Two briefings asleep: how many in their own count, as awake, and its name, like any row asleep.
    @Test func severalBriefingsAsleepAreCounted() {
        let lines = ["b1", "b2"].map { (id: String) in
            WatchLine.SnoozedRow.Line("briefing:sr-0:\(id)", .briefing, briefing: id, first: "Load test landed", wakesAt: nil)
        }
        let asleep = Self.board(asleep: [WatchLine.SnoozedRow(session: "sr-0", name: "Mobile app", lines: lines)]).snoozed[0]

        #expect(asleep.headline.title == "Mobile app" && asleep.headline.more == nil && asleep.landed == "2")
    }

    // MARK: The counts

    /// One ask, five briefings, one of them beside the ask, and one turn: "7 need you", and each apart on the eyebrow,
    /// counted from the rows as the head is; Snoozed's one in none of them, in its own one figure.
    @Test func whatNeedsLeeIsCountedWholeInTheHeadAndApartOnTheEyebrow() {
        let board = Self.boards[0]
        let eyebrows = Item.card(board.sessions + board.snoozed, folds: CardFolds()).compactMap { item in
            if case let .eyebrow(eyebrow) = item { eyebrow } else { nil }
        }

        #expect(board.head.title == "7 need you")
        #expect(eyebrows.map(\.section) == [.needsYou, .snoozed])
        #expect(eyebrows.map(\.counts) == [
            [
                Eyebrow.Count(1, need: .ask), Eyebrow.Count(5, need: .briefing), Eyebrow.Count(1, need: .turn),
            ],
            [Eyebrow.Count(1)],
        ])
        #expect(eyebrows[0].counts.total == 7)
    }

    // MARK: The light

    private static func row(_ kind: WatchLine.Kind, _ id: String) -> WatchLine.Row {
        WatchLine.Row(session: id, lines: [.init("line:\(id)", kind, first: "What it says")])
    }

    private static func board(_ kinds: WatchLine.Kind..., asleep: [WatchLine.SnoozedRow] = []) -> PanelBoard {
        var last = LastBoard()
        let rows = kinds.enumerated().map { row($1, "sr-\($0)") }

        _ = last.hear(.line(WatchLine(rows: rows, snoozed: asleep).text), at: .now)
        return PanelBoard(last)
    }

    /// An ask, a permission prompt or a question first, then a briefing, then a turn; working lights nothing.
    @Test func theLightIsAnAsksThenABriefingsThenATurns() {
        for stop in [WatchLine.Kind.ask, .permission, .question] {
            #expect(Self.board(stop, .briefing, .yourTurn, .working).need == .ask)
        }
        #expect(Self.board(.briefing, .yourTurn, .working).need == .briefing)
        #expect(Self.board(.yourTurn, .working).need == .turn)
        #expect(Self.board(.working).need == nil)
    }

    /// The boards drawn by hand, the README's among them, light and count as the real ones do.
    @Test func aBoardDrawnByHandLightsAndCountsAsARealOne() {
        let real = Self.boards[0], drawn = PanelBoard(rows: real.sessions, asks: [:])
        let withoutAsks = PanelBoard(rows: real.sessions.filter { $0.need != .ask }, asks: [:])

        #expect(drawn.need == real.need && drawn.head.title == real.head.title)
        #expect(withoutAsks.need == .briefing && withoutAsks.head.title == "5 need you")
    }

    /// Snoozed, a briefing lights nothing and needs Lee for nothing, until its session wakes.
    @Test func aBriefingAsleepLightsAndCountsNothing() {
        let asleep = WatchLine.SnoozedRow(session: "sr-z", lines: [
            .init("briefing:sr-z:b1", .briefing, briefing: "b1", first: "Load test landed", wakesAt: nil),
        ])
        let board = Self.board(.working, asleep: [asleep])

        #expect(board.need == nil && !board.needsLee)
        #expect(board.head.title == "All clear")
        #expect(board.snoozed.count == 1)
    }

    // MARK: Landing

    private static func told(_ board: PanelBoard, after last: PanelBoard) -> [String] {
        let notch = Told()

        board.tell(notch, after: last)
        return notch.told
    }

    /// Landing where nothing needed Lee, it lights the notch as a turn does with its pulse off, every pulse on; landing
    /// where something already did, it tells the notch nothing.
    @Test func aBriefingLandsQuietly() {
        var last = LastBoard()
        let boards = [[Self.row(.working, "sr-a")], [Self.row(.briefing, "sr-a")]].map { rows in
            _ = last.hear(.line(WatchLine(rows: rows).text), at: .now)
            return PanelBoard(last, pulses: Set(Announced.allCases))
        }

        #expect(Self.told(boards[1], after: boards[0]) == ["needsLeeQuietly"])
        #expect(Self.boards[1].sessions.first { $0.id == "sr-wg0001" }?.kind == .briefing)
        #expect(Self.told(Self.boards[1], after: Self.boards[0]).isEmpty)
        #expect(Self.boards[1].new.isEmpty)
    }

    private static let setting = NotchRun.Setting(
        stage: Stage(height: 982, visibleTop: 24, visibleBottom: 982, notchY: 491), mirror: .identity,
        style: .meniscus, reducesMotion: false
    )

    /// The run over a board with this row landing on it from one working, and how far the notch stands out of the edge
    /// at each frame of the 3 seconds after.
    private static func landed(_ kind: WatchLine.Kind, new: [String] = []) -> (run: NotchRun, depths: [CGFloat]) {
        var last = LastBoard()
        let run = NotchRun(at: 0, in: setting)
        let lines = [WatchLine(rows: [row(.working, "sr-a")]), WatchLine(rows: [row(kind, "sr-a")], new: new)]

        for line in lines {
            _ = last.hear(.line(line.text), at: .now)
            _ = run.show(PanelBoard(last), NotchRun.Moment(time: 0, pointer: nil, setting: setting))
        }

        var depths: [CGFloat] = []

        for frame in 1 ... 180 {
            run.step(NotchRun.Moment(time: Double(frame) * 1000 / 60, pointer: nil, setting: setting))
            depths.append(run.frame.outline.boundingBox.width)
        }
        return (run, depths)
    }

    /// The notch grows for a briefing exactly as for a turn, frame by frame, where a new ask swells past it; and it
    /// opens for neither.
    @Test func theNotchGrowsForABriefingAsForATurnAndNeverSwells() throws {
        let briefing = Self.landed(.briefing), turn = Self.landed(.yourTurn)
        let ask = Self.landed(.ask, new: ["line:sr-a"])

        #expect(briefing.run.lightNeed == .briefing)
        #expect(briefing.depths == turn.depths)
        #expect(try #require(ask.depths.max()) > #require(briefing.depths.max()) + 1)
        #expect(briefing.run.phase == .closed)
    }

    /// Landing with the panel out and Needs you folded, it washes no row and unfolds nothing, where a new ask does
    /// both.
    @Test func aBriefingWashesAndUnfoldsNothing() {
        let landing = { (kind: WatchLine.Kind, new: [String]) -> (washed: Set<String>, isFolded: Bool) in
            var last = LastBoard()
            let folding = Folding(), run = NotchRun(at: 0, in: Self.setting, folding: folding)
            let home = CGPoint(x: 4, y: Self.setting.stage.notchY)
            let moment = { NotchRun.Moment(time: $0, pointer: home, pointerAt: $0, setting: Self.setting) }

            _ = last.hear(.line(WatchLine(rows: [Self.row(.working, "sr-a")]).text), at: .now)
            _ = run.show(PanelBoard(last), moment(0))
            for frame in 1 ... 180 {
                run.step(moment(Double(frame) * 1000 / 60))
            }
            folding.set(.needsYou, folded: true)
            _ = last.hear(.line(WatchLine(rows: [Self.row(kind, "sr-a")], new: new).text), at: .now)

            let washed = run.show(PanelBoard(last), moment(3100))

            #expect(run.phase == .open)
            return (washed, run.folded.sections.contains(.needsYou))
        }
        let briefing = landing(.briefing, []), ask = landing(.ask, ["line:sr-a"])

        #expect(briefing.washed.isEmpty && briefing.isFolded)
        #expect(ask.washed == ["needs:sr-a"] && !ask.isFolded)
    }

    /// The run with the panel out over this board of Needs you, then told the next: the rows washed, and each row's frame
    /// before and after, by its key.
    private static func changed(
        from was: [WatchLine.Row], to now: [WatchLine.Row], new: [String]
    ) -> (washed: Set<String>, before: [String: CGRect], after: [String: CGRect], kinds: [Session.Kind]) {
        var last = LastBoard()
        let run = NotchRun(at: 0, in: setting), home = CGPoint(x: 4, y: setting.stage.notchY)
        let moment = { NotchRun.Moment(time: $0, pointer: home, pointerAt: $0, setting: setting) }
        let frames = {
            Dictionary(uniqueKeysWithValues: run.list.content.items.indices.map { index in
                (run.list.content.items[index].key, run.list.content.drawnFrame(index))
            })
        }

        _ = last.hear(.line(WatchLine(rows: was).text), at: .now)
        _ = run.show(PanelBoard(last), moment(0))
        for frame in 1 ... 180 {
            run.step(moment(Double(frame) * 1000 / 60))
        }

        let before = frames()

        _ = last.hear(.line(WatchLine(rows: now, new: new).text), at: .now)

        let washed = run.show(PanelBoard(last), moment(3020))

        run.step(moment(3040))
        #expect(run.phase == .open)
        return (washed, before, frames(), run.list.content.items.compactMap { $0.session?.kind })
    }

    /// With the panel out, a row whose last ask goes with its briefing waiting, and one of briefings an ask lands on,
    /// change where they are, no row moving under the pointer, rows between them; and the new ask washes there.
    @Test func withThePanelOutAnAsksRowAndABriefingsChangeIntoEachOtherInPlace() {
        let asks = ["sr-0", "sr-1"].map { Self.row(.ask, $0) }, landed = ["sr-2", "sr-3"].map { Self.row(.briefing, $0) }
        let was = asks + landed
        let answered = Self.changed(from: was, to: [asks[1], Self.row(.briefing, "sr-0")] + landed, new: [])
        let asked = Self.changed(
            from: was, to: [Self.row(.ask, "sr-3")] + asks + [landed[0]], new: ["line:sr-3"]
        )

        #expect(answered.before.count == 5 && answered.before == answered.after)
        #expect(answered.kinds == [.briefing, .needs, .briefing, .briefing])
        #expect(answered.washed.isEmpty)
        #expect(asked.before == asked.after)
        #expect(asked.kinds == [.needs, .needs, .briefing, .needs])
        #expect(asked.washed == ["needs:sr-3"])
    }

    // MARK: Its key

    /// The ask answered with its briefing waiting, its row is the one it was, so what is open beside it stays; the
    /// briefing answered too, its turn's row is another.
    @Test func aRowKeepsItsKeyFromItsAskToItsBriefingAndNotToItsTurn() {
        let key = { (kind: WatchLine.Kind) in Self.board(kind).sessions.map { Item.line($0).key } }

        #expect(key(.ask) == key(.briefing))
        #expect(key(.briefing) != key(.yourTurn))
    }

    /// The same in Snoozed, where its turn's row may stand beside its asks'.
    @Test func aSnoozedRowsKeyIsItsAsksAndItsBriefingsAlike() {
        let key = { (kind: WatchLine.SnoozedKind) in
            let line = WatchLine.SnoozedRow.Line("line:sr-0", kind, first: "Words", wakesAt: nil)
            let row = WatchLine.SnoozedRow(session: "sr-0", lines: [line])

            return Self.board(asleep: [row]).snoozed.map { Item.line($0).key }
        }

        #expect(key(.ask) == key(.briefing))
        #expect(key(.briefing) != key(.yourTurn))
    }

    // MARK: Snoozing

    /// A row of briefings snoozes as a turn's does, naming no ask, and so no briefing.
    @Test func aRowOfBriefingsSnoozesNamingNothing() throws {
        #expect(try Self.session("sr-ct0001").snoozes && Self.session("sr-ct0001").asks.isEmpty)
        #expect(try Self.session("sr-tw0001").snoozes)
    }
}
