import AppKit
@testable import SitRep
@testable import SitRepCore
import SitRepPanel
import SitRepTestSupport
import Testing

/// A row's right-click menu on the card (Paper's boards F, G and I): Jump to the window, away too; then Snooze, its
/// times still to come and Until it moves, on a Needs you row, its asks' or its turn's, or Wake now on a row in
/// Snoozed; neither on a row of stops alone. A snooze puts off the row's session, naming the asks the row showed as it
/// was drawn (13 November 2026).
@MainActor
@Suite(.backstop)
struct RowMenuTests {
    /// Friday 23 October 2026, 14:00 in London.
    private static let now = Date(timeIntervalSince1970: 1_792_760_400)
    /// The turn a your-turn row shows, ended at 13:12:07.5, ms.
    private static let ended = 1_792_757_527.5 * 1000
    private static let london: Calendar = {
        var calendar = Calendar(identifier: .gregorian)

        calendar.timeZone = TimeZone(identifier: "Europe/London")!
        return calendar
    }()

    /// What each choice was asked for, in the order chosen, and the asks each snooze named, and when it wakes.
    private final class Heard {
        var said: [String] = []
        var named: [[String]] = []
        var untils: [Date?] = []
    }

    /// The row's menu opened at `opened`, Friday at 14:00 unless told otherwise, its Snooze as `settings` set it, the
    /// defaults unless told otherwise.
    private static func menu(
        _ row: RowMenu.Row, _ heard: Heard, at opened: Date = now, offering settings: SnoozeSettings = SnoozeSettings()
    ) -> NSMenu {
        RowMenu.make(
            for: row, at: opened, in: london, offering: settings,
            RowMenu.Actions(
                jump: { heard.said.append("jump") },
                snooze: { heard.said.append("snooze"); heard.named.append($0); heard.untils.append($1) },
                wake: { heard.said.append("wake") }
            )
        )
    }

    private static func titles(_ menu: NSMenu) -> [String] {
        menu.items.map { $0.isSeparatorItem ? "—" : $0.title }
    }

    private static func choices(_ menu: NSMenu) -> [String?] {
        menu.items.map { $0.isSeparatorItem ? "—" : $0.attributedTitle?.string }
    }

    @Test func aRowOfStopsAloneOffersJumpAlone() throws {
        let heard = Heard()
        let menu = Self.menu(RowMenu.Row(asks: nil, isSnoozed: false), heard)

        #expect(Self.titles(menu) == ["Jump to the window"])
        #expect(menu.items.map(\.isEnabled) == [true])

        try menu.choose(0)
        #expect(heard.said == ["jump"])
    }

    /// An away row's Jump carries its session on, as its click does (stage 8): its menu is any row's.
    @Test func anAwayRowsMenuIsAnyRowsItsJumpEnabled() throws {
        let line = Session.Line(ask: "k1", title: "Review the plan", since: 0)
        let away = Session(id: "sr-4t2kq8", project: "Tailspin", kind: .needs, away: true, lines: [line], sub: "Tailspin")
        let heard = Heard()
        let menu = Self.menu(RowMenu.Row(away), heard)

        #expect(RowMenu.Row(away) == RowMenu.Row(asks: ["k1"], isSnoozed: false))
        #expect(menu.items.first?.isEnabled == true)

        try menu.choose(0)
        #expect(heard.said == ["jump"])
    }

    /// A row of briefings offers Snooze naming nothing, as a turn's does, and its row in Snoozed wakes: no briefing's
    /// id reaches the command.
    @Test(arguments: [(Session.Kind.briefing, false), (.turn, false), (.snoozedBriefing, true), (.snoozedTurn, true)])
    func aRowOfBriefingsOffersWhatATurnsDoesNamingNoAsk(kind: Session.Kind, isSnoozed: Bool) {
        let line = Session.Line(briefing: kind == .briefing ? "b1" : nil, title: "Load test landed", since: 0)
        let session = Session(id: "sr-nw0001", project: "Northwind", kind: kind, lines: [line], sub: "Northwind")

        #expect(RowMenu.Row(session) == RowMenu.Row(asks: [], isSnoozed: isSnoozed))
    }

    /// Snooze's own menu, opened on Friday at 14:00.
    private static func snoozeMenu() -> SnoozeMenu {
        SnoozeMenu(offering: SnoozeSettings(), at: now, in: london) { _ in }
    }

    /// Every row offers the same: Snooze's times by default, each with when it wakes, then after a separator Until it
    /// moves, with no time, on a row of asks, its Claude working or not, as on a your-turn row, which names no ask.
    /// Each snoozes until the time it shows, none for Until it moves.
    @Test(arguments: [["k1", "k3"], []])
    func aRowOffersSnoozeItsFiveTimesThenUntilItMoves(asks: [String]) throws {
        let heard = Heard()
        let menu = Self.menu(RowMenu.Row(asks: asks, isSnoozed: false), heard)
        let snooze = try #require(menu.items.last?.submenu)

        #expect(Self.titles(menu) == ["Jump to the window", "—", "Snooze"])
        #expect(Self.choices(snooze) == [
            "In an hour\t15:00", "Later today\t17:00", "Tonight\t18:00", "Tomorrow\t09:00",
            "Next week\tMon 09:00", "—", "Until it moves",
        ])

        try snooze.choose(0)
        try snooze.choose(2)
        try snooze.choose(3)
        try snooze.choose(6)
        #expect(heard.said == ["snooze", "snooze", "snooze", "snooze"])
        #expect(heard.named == [asks, asks, asks, asks])
        #expect(heard.untils == [
            Self.now.addingTimeInterval(60 * 60), Self.evening(), Self.now.addingTimeInterval(19 * 60 * 60), nil,
        ])
    }

    /// One ask's Snooze, as the asks panel's Snooze ▾ offers it: the times alone, each with when it wakes, as the pane
    /// offers one ask's; no Until it moves. Each snoozes until the time it shows.
    @Test func anAsksSnoozeOffersTheTimesAloneNoUntilItMoves() throws {
        var untils: [Date] = []
        let snooze = SnoozeMenu.forAsk(offering: SnoozeSettings(), at: Self.now, in: Self.london) { untils.append($0) }

        #expect(Self.choices(snooze) == [
            "In an hour\t15:00", "Later today\t17:00", "Tonight\t18:00", "Tomorrow\t09:00", "Next week\tMon 09:00",
        ])

        try snooze.choose(0)
        try snooze.choose(2)
        #expect(untils == [Self.now.addingTimeInterval(60 * 60), Self.evening()])
    }

    /// 18:00 on Friday 23 October 2026 in London, and so many seconds after.
    private static func evening(_ seconds: TimeInterval = 0) -> Date {
        now.addingTimeInterval(4 * 60 * 60 + seconds)
    }

    /// Tonight is offered until 18:00: at 17:59 it is, from 18:00 it is not, the rest standing in their order.
    @Test func fromSixTonightIsNotOffered() throws {
        let opened = { (at: Date) in
            let menu = Self.menu(RowMenu.Row(asks: ["k1"], isSnoozed: false), Heard(), at: at)

            return Self.choices(try #require(menu.items.last?.submenu))
        }

        #expect(try opened(Self.evening(-60)).contains("Tonight\t18:00"))
        #expect(try opened(Self.evening()) == [
            "In an hour\t19:00", "Later today\t21:00", "Tomorrow\t09:00", "Next week\tMon 09:00", "—",
            "Until it moves",
        ])
    }

    /// An item hands on the time it showed, worked out as the menu opened, whenever it is chosen: a menu opened at
    /// 17:59 snoozes Tonight until 18:00, and In an hour until 18:59, though chosen later.
    @Test func anItemSnoozesUntilTheTimeItShowedAsTheMenuOpened() throws {
        let heard = Heard()
        let menu = Self.menu(RowMenu.Row(asks: ["k1"], isSnoozed: false), heard, at: Self.evening(-60))
        let snooze = try #require(menu.items.last?.submenu)

        #expect(Array(Self.choices(snooze).prefix(3)) == ["In an hour\t18:59", "Later today\t20:59", "Tonight\t18:00"])
        try snooze.choose(2)
        try snooze.choose(0)
        #expect(heard.untils == [Self.evening(), Self.evening(-60).addingTimeInterval(60 * 60)])
    }

    /// Settings of Lee's: In an hour and Tomorrow off, Later today an hour on, Tonight at 20:30, This weekend on Sunday
    /// at 10:00, Next week on Friday at 08:30.
    static let leesOwn: SnoozeSettings = {
        var settings = SnoozeSettings()

        settings.inAnHour.isOn = false
        settings.tomorrow.isOn = false
        settings.laterToday.hours = 1
        settings.tonight.at = TimeOfDay(hour: 20, minute: 30)
        settings.thisWeekend = .init(isOn: true, day: .sunday, at: TimeOfDay(hour: 10))
        settings.nextWeek = .init(isOn: true, day: .friday, at: TimeOfDay(hour: 8, minute: 30))
        return settings
    }()

    /// Snooze offers what Lee set, in their order, those he switched off left out, each with the time it wakes as he
    /// timed it, and snoozes until that time; Until it moves stays, after its separator.
    @Test func snoozeOffersTheChoicesAsLeeSetThem() throws {
        let heard = Heard()
        let menu = Self.menu(RowMenu.Row(asks: ["k1"], isSnoozed: false), heard, offering: Self.leesOwn)
        let snooze = try #require(menu.items.last?.submenu)
        let london = { (day: Int, hour: Int, minute: Int) in
            Self.london.date(from: DateComponents(year: 2026, month: 10, day: day, hour: hour, minute: minute))!
        }

        #expect(Self.choices(snooze) == [
            "Later today\t15:00", "Tonight\t20:30", "This weekend\tSun 10:00", "Next week\tFri 08:30", "—",
            "Until it moves",
        ])

        for item in 0 ..< 4 {
            try snooze.choose(item)
        }
        #expect(heard.untils == [
            Self.now.addingTimeInterval(60 * 60), london(23, 20, 30), london(25, 10, 0), london(30, 8, 30),
        ])
    }

    /// With every choice switched off, Snooze offers Until it moves alone, with no separator over it.
    @Test func everyChoiceOffLeavesUntilItMovesAlone() throws {
        var off = SnoozeSettings()

        SnoozeChoice.allCases.forEach { off.set($0, on: false) }

        let menu = Self.menu(RowMenu.Row(asks: [], isSnoozed: false), Heard(), offering: off)

        #expect(Self.choices(try #require(menu.items.last?.submenu)) == ["Until it moves"])
    }

    @Test(arguments: [["k1"], []])
    func aSnoozedRowOffersWakeNow(asks: [String]) throws {
        let heard = Heard()
        let menu = Self.menu(RowMenu.Row(asks: asks, isSnoozed: true), heard)

        #expect(Self.titles(menu) == ["Jump to the window", "—", "Wake now"])

        try menu.choose(2)
        #expect(heard.said == ["wake"])
    }

    /// The times sit on one right tab stop past the longest name, dim, and brighter on the one highlighted; Until it
    /// moves, past the separator, its name alone.
    @Test func theTimesSitAtTheRightBrighterHighlighted() throws {
        let snooze = Self.snoozeMenu()
        let timed = Array(snooze.items.prefix(5))
        let stops = try timed.map { item in
            try #require(item.attributedTitle?.attribute(.paragraphStyle, at: 0, effectiveRange: nil) as? NSParagraphStyle)
        }
        let ink = { (item: NSMenuItem) in
            item.attributedTitle?.attribute(.foregroundColor, at: item.attributedTitle!.length - 1, effectiveRange: nil) as? NSColor
        }

        #expect(Set(stops.map(\.tabStops)).count == 1)
        #expect(stops[0].tabStops.map(\.alignment) == [.right])
        expectEvery(timed) { ink($0) == SnoozeMenu.dim }
        #expect(ink(snooze.items[6]) == nil)

        snooze.menu(snooze, willHighlight: snooze.items[2])
        #expect(timed.map(ink) == [SnoozeMenu.dim, SnoozeMenu.dim, SnoozeMenu.lit, SnoozeMenu.dim, SnoozeMenu.dim])
    }

    /// Past the separator, which takes no title of its own, Until it moves is its name alone, highlighted or not: no
    /// tab, and no time.
    @Test func untilItMovesIsDrawnWithNoTabAndNoTime() {
        let snooze = Self.snoozeMenu()
        let separator = snooze.items[5], moves = snooze.items[6]

        #expect(separator.isSeparatorItem && separator.attributedTitle == nil)
        for lit in [nil, moves] {
            snooze.menu(snooze, willHighlight: lit)
            #expect(moves.attributedTitle?.string == "Until it moves")
        }
    }

    /// The card's row offers what it shows: its asks, a window's stops aside, on Needs you and in Snoozed; on a turn's
    /// row, Snooze or Wake now naming no ask; on a row of stops alone, neither.
    @Test func theCardsRowOffersWhatItShows() {
        let lines = [
            Session.Line(ask: "k1", title: "Review the plan", since: 0),
            Session.Line(title: "Allow Bash", code: "gh pr create", since: 1),
        ]
        let needs = Session(id: "sr-4t2kq8", project: "Tailspin", kind: .needs, lines: lines, sub: "Tailspin")
        let stops = Session(id: "sr-4t2kq8", project: "Tailspin", kind: .needs, lines: [lines[1]], sub: "Tailspin")
        let asleep = Session(id: "sr-4t2kq8", project: "Tailspin", kind: .snoozed, lines: [lines[0]], sub: "Tailspin", wakesAt: 9)
        let turn = Session(
            id: "sr-4t2kq8", project: "Tailspin", kind: .turn, title: "Stage 2 is in", sub: "Tailspin", since: Self.ended
        )
        let turnAsleep = Session(
            id: "sr-4t2kq8", project: "Tailspin", name: "Finish the Tailspin migration", kind: .snoozedTurn,
            lines: turn.lines, sub: "Tailspin"
        )

        #expect(RowMenu.Row(needs) == RowMenu.Row(asks: ["k1"], isSnoozed: false))
        #expect(RowMenu.Row(stops) == RowMenu.Row(asks: nil, isSnoozed: false))
        #expect(RowMenu.Row(asleep) == RowMenu.Row(asks: ["k1"], isSnoozed: true))
        #expect(RowMenu.Row(turn) == RowMenu.Row(asks: [], isSnoozed: false))
        #expect(RowMenu.Row(turnAsleep) == RowMenu.Row(asks: [], isSnoozed: true))
    }

    // MARK: Keys

    /// Each choice's key equivalent, the separator aside.
    private static func keys(_ menu: NSMenu) -> [String] {
        menu.items.filter { !$0.isSeparatorItem }.map(\.keyEquivalent)
    }

    /// Shown on its own, as `z` on a row shows it or Snooze ▾, a snooze menu numbers its choices 1 to 9 in order,
    /// Until it moves among them, each its key pressed alone (DESIGN, "Keys").
    @Test func onItsOwnASnoozeMenuNumbersItsChoices() {
        let row = SnoozeMenu.forRow(offering: SnoozeSettings(), at: Self.now, in: Self.london) { _ in }
        let ask = SnoozeMenu.forAsk(offering: SnoozeSettings(), at: Self.now, in: Self.london) { _ in }

        #expect(Self.choices(row) == Self.choices(Self.snoozeMenu()))
        #expect(Self.keys(row) == ["1", "2", "3", "4", "5", "6"])
        #expect(Self.keys(ask) == ["1", "2", "3", "4", "5"])
        expectEvery(row.choiceItems + ask.choiceItems) { $0.keyEquivalentModifierMask.isEmpty }
        #expect(row.choiceItems.count == 6 && ask.choiceItems.count == 5)
    }

    /// As the row's menu's Snooze it numbers nothing, since a submenu's key equivalents fire from its menu.
    @Test func asTheRowsMenusSnoozeItNumbersNothing() throws {
        let menu = Self.menu(RowMenu.Row(asks: ["k1"], isSnoozed: false), Heard())
        let snooze = try #require(menu.items.last?.submenu)

        #expect(Self.keys(snooze) == ["", "", "", "", "", ""])
        #expect(Self.keys(menu) == ["", ""])
    }

    /// A digit the tap hands on chooses that choice, Until it moves among them, as a click on it does; past the last,
    /// nothing.
    @Test func aNumberChoosesItsChoice() {
        var untils: [Date?] = []
        let row = SnoozeMenu.forRow(offering: SnoozeSettings(), at: Self.now, in: Self.london) { untils.append($0) }

        _ = NSApplication.shared
        row.choose(number: 1)
        row.choose(number: 6)
        row.choose(number: 7)
        row.choose(number: 0)
        #expect(untils == [Self.now.addingTimeInterval(60 * 60), nil])
    }
}
