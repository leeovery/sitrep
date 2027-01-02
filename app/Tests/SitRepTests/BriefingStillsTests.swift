import AppKit
import Foundation
@testable import SitRep
@testable import SitRepCore
@testable import SitRepEdge
import SitRepMenu
@testable import SitRepPanel
import SitRepTestSupport
import Testing

/// Briefings drawn by the app's own code beside an ask's and a turn's of the same kind, for a person to compare: the
/// panel with a row of each, awake, away and snoozed; the closed notch, dark and in each of its lights; and the menu
/// bar's glyph and its menu's rows, light and dark. Only when `SITREP_STILLS` names a folder for them, so a run of the
/// tests writes nothing.
@MainActor
@Suite(.backstop, .enabled(if: stills != nil))
struct BriefingStillsTests {
    private static let frameMS = 1000.0 / 60
    private static let minute = 60_000
    /// The wall clock the stills are drawn at, ms: Wednesday 18 November 2026, 10:30 UTC.
    private static let now = 1_794_997_800_000.0
    private static let settings = EdgeSettings()
    private static let edge = ScreenEdge(
        frame: CGRect(origin: .zero, size: ReadmeDesktop.screen),
        visible: CGRect(
            x: 0, y: 0, width: ReadmeDesktop.screen.width, height: ReadmeDesktop.screen.height - ReadmeDesktop.menuBar
        ),
        edge: .left, along: settings.along
    )
    private static let setting = NotchRun.Setting(
        stage: edge.stage, mirror: edge.mirror(wide: true), style: settings.style, reducesMotion: false, takesKeys: false
    )

    // MARK: The panel

    @Test func aBriefingsRowAlone() throws {
        try Self.panel([Self.row("sr-nw0001", "Help desk redesign", "Northwind", briefings: ["Load test landed"])], "1-row-alone")
    }

    /// Every row of Needs you: an ask alone, with one briefing, several with several; one briefing, two and one away
    /// among them; and a turn here and away; each section's eyebrow over its rows, Snoozed's three open.
    @Test func everyRowBesideAnAsksAndATurns() throws {
        try Self.panel(Self.everyRow, asleep: Self.everyAsleep, "2-every-row")
    }

    /// An ask's row alone, then a turn's, to set beside a briefing's.
    @Test(arguments: [WatchLine.Kind.ask, .yourTurn])
    func anAsksRowAloneAndATurns(kind: WatchLine.Kind) throws {
        let line = WatchLine.Row.Line(
            "line:k1", kind, ask: kind == .ask ? "k1" : nil, first: "Load test landed", since: Self.ago(4)
        )
        let row = WatchLine.Row(session: "sr-nw0001", name: "Help desk redesign", projectName: "Northwind", lines: [line])

        try Self.panel([row], "1-row-alone-\(kind.rawValue)")
    }

    private static let everyRow = [
        row("sr-nw0001", "Help desk redesign", "Northwind", asks: 3, briefings: ["Inbox study landed", "Two more"]),
        row("sr-ct0001", "Shift schedules", "Contoso", asks: 1, briefings: ["Rota import landed"]),
        row("sr-fb0001", "Invoice ledger", "Fabrikam", asks: 2),
        row("sr-lw0001", "Data import", "Litware", isAway: true, asks: 1, briefings: ["Dry run landed"]),
        row("sr-ts0001", "Onboarding flow", "Tailspin", briefings: ["Palette study landed"]),
        row("sr-wg0001", "Mobile app", "Woodgrove", briefings: ["Load test landed", "Crash reports compared"]),
        row("sr-nw0002", "Reply templates", "Northwind", isAway: true, briefings: ["Export formats compared", "Costs measured"]),
        row("sr-ct0002", "Clock-in kiosk", "Contoso", turn: "Try the sign-in"),
        row("sr-fb0002", "Payment reminders", "Fabrikam", isAway: true, turn: "Pick the welcome copy"),
    ]

    private static let everyAsleep = [
        asleep("sr-ts0002", "Help centre search", "Tailspin", [.ask, .ask]),
        asleep("sr-wg0002", "Push alerts", "Woodgrove", [.ask, .briefing]),
        asleep("sr-lw0002", "Address cleanup", "Litware", [.briefing, .briefing]),
        asleep("sr-nw0003", "Ticket tags", "Northwind", [.briefing]),
        asleep("sr-ct0003", "Holiday rules", "Contoso", [.yourTurn]),
    ]

    private static func ago(_ minutes: Int) -> Int { Int(now) - minutes * minute }

    /// A session's row as core gives it: its asks', else its briefings', else its turn's.
    private static func row(
        _ id: String, _ name: String, _ project: String, isAway: Bool = false, asks: Int = 0, briefings: [String] = [],
        turn: String? = nil
    ) -> WatchLine.Row {
        let asked = (0 ..< asks).map { place in
            WatchLine.Row.Line("ask:\(id):k\(place)", .ask, ask: "k\(place)", first: "Approve it", since: ago(4 + place))
        }
        let landed = briefings.enumerated().map { place, words in
            WatchLine.Row.Line(
                "briefing:\(id):b\(place)", .briefing, briefing: "b\(place)", first: .init(lead: words), since: ago(6 + place)
            )
        }
        let stopped = turn.map { [WatchLine.Row.Line("turn:\(id)", .yourTurn, first: .init(lead: $0), since: ago(12))] }

        return WatchLine.Row(
            session: id, isAway: isAway, name: name, projectName: project, lines: stopped ?? (asks > 0 ? asked : landed),
            briefings: briefings.count
        )
    }

    private static func asleep(
        _ id: String, _ name: String, _ project: String, _ kinds: [WatchLine.SnoozedKind]
    ) -> WatchLine.SnoozedRow {
        WatchLine.SnoozedRow(session: id, name: name, projectName: project, lines: kinds.enumerated().map { place, kind in
            WatchLine.SnoozedRow.Line(
                "\(kind.rawValue):\(id):\(place)", kind, ask: kind == .ask ? "k\(place)" : nil,
                briefing: kind == .briefing ? "b\(place)" : nil, first: "Approve it", since: ago(90 + place),
                wakesAt: Int(now) + 150 * minute
            )
        })
    }

    private static func heard(_ rows: [WatchLine.Row], asleep: [WatchLine.SnoozedRow] = []) -> LastBoard {
        var last = LastBoard()

        _ = last.hear(.line(WatchLine(rows: rows, snoozed: asleep).text), at: .now)
        return last
    }

    /// The board's panel poured out at the notch under the pointer, every section open.
    private static func panel(_ rows: [WatchLine.Row], asleep: [WatchLine.SnoozedRow] = [], _ name: String) throws {
        let folding = Folding(), run = NotchRun(at: 0, in: setting, folding: folding, measure: AsksMeasure.drawn)
        let home = CGPoint(x: 4, y: setting.stage.notchY)

        BoardSection.allCases.forEach { folding.set($0, folded: false) }
        _ = run.show(PanelBoard(heard(rows, asleep: asleep)), NotchRun.Moment(time: 0, pointer: nil, setting: setting))
        while run.time < 5000, run.phase != .open || run.frame.isMoving {
            let time = run.time + frameMS

            run.step(NotchRun.Moment(time: time, pointer: home, pointerAt: time, setting: setting))
        }
        try #require(run.phase == .open)

        let shown = run.frame.outline.boundingBox

        try shoot(run, CGRect(x: 0, y: shown.minY - 20, width: shown.maxX + 24, height: shown.height + 40), name)
    }

    // MARK: The light

    /// The notch closed and settled: nothing needing Lee, then an ask, a briefing and a turn waiting, each at the same
    /// moment of its breath.
    @Test(arguments: [WatchLine.Kind.working, .ask, .briefing, .yourTurn])
    func theClosedNotchsLight(kind: WatchLine.Kind) throws {
        let run = NotchRun(at: 0, in: Self.setting)
        let row = WatchLine.Row(lines: [.init("line:k1", kind, first: "What it says", since: Self.ago(4))])

        _ = run.show(PanelBoard(Self.heard([row])), NotchRun.Moment(time: 0, pointer: nil, setting: Self.setting))
        for frame in 1 ... 300 {
            run.step(NotchRun.Moment(time: Double(frame) * Self.frameMS, pointer: nil, setting: Self.setting))
        }
        try #require(run.phase == .closed)
        try Self.shoot(
            run, CGRect(x: 0, y: Self.setting.stage.notchY - 90, width: 90, height: 180), "3-light-\(kind.rawValue)"
        )
    }

    private static func shoot(_ run: NotchRun, _ cut: CGRect, _ name: String) throws {
        let surface = NotchSurface()

        surface.appearance = NSAppearance(named: .darkAqua)
        surface.frame = CGRect(origin: .zero, size: edge.window(wide: true).size)
        surface.draw(run, in: setting, mirror: edge.mirror(wide: true), now: now)
        surface.drawLight(run, at: run.time, reducesMotion: false)
        try write(EdgeShot(surface, cut: cut).shoot(turned: Running.at(0.3)).png(), name)
    }

    private static func write(_ png: Data, _ name: String) throws {
        let folder = try #require(stills)

        try FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true)
        try png.write(to: folder.appending(path: "\(name).png"))
    }

    // MARK: The menu

    /// The glyph in the menu bar in each state, and under it the menu's heading and rows, Shift schedules' under the
    /// pointer, each row in the view the menu shows it in.
    @Test(.enabled(if: ShownItem.isReachable), arguments: [NSAppearance.Name.aqua, .darkAqua])
    func theMenuBarItemAndItsMenu(appearance: NSAppearance.Name) throws {
        let isDark = appearance == .darkAqua, now = Self.now
        let board = MenuBoard(Self.heard(Self.everyRow + [Self.working])), menu = NSMenu()
        let heading = try #require(board.heading), sessions = board.items.compactMap(\.session)

        menu.showsStateColumn = false
        menu.addItem(.sectionHeader(title: heading))
        for session in sessions {
            let item = NSMenuItem(title: "", action: #selector(NSApplication.terminate(_:)), keyEquivalent: "")

            MenuWords.row(
                item, session, age: session.ageText(at: now), now: now, isHighlighted: session.id == Self.pointedAt
            )
            menu.addItem(item)
        }

        let row = CGSize(width: 340, height: 44), bar = 30.0
        let canvas = NSView(frame: CGRect(x: 0, y: 0, width: row.width, height: bar + row.height * Double(menu.items.count)))

        canvas.appearance = NSAppearance(named: appearance)
        canvas.wantsLayer = true
        canvas.layer?.backgroundColor = CGColor(gray: isDark ? 0.16 : 0.95, alpha: 1)
        for (place, glyph) in [MenuBoard.Glyph.rest, .lit(.ask), .lit(.briefing), .lit(.turn)].enumerated() {
            let view = NSImageView(image: MenuImages.glyph(glyph, ink: isDark ? .white : .black))

            view.frame = CGRect(x: 14 + Double(place) * 32, y: canvas.bounds.height - 24, width: 18, height: 18)
            canvas.addSubview(view)
        }

        let shown = try menu.items.indices.map { try #require(ShownItem(menu, at: $0)) }

        for (place, item) in shown.enumerated() {
            item.view.removeFromSuperview()
            item.view.frame.origin = CGPoint(x: 0, y: canvas.bounds.height - bar - row.height * Double(place + 1))
            canvas.addSubview(item.view)
        }

        let pointed = try #require(sessions.firstIndex { $0.id == Self.pointedAt }) + 1, under = NSView()

        shown[pointed].highlight(true)
        under.wantsLayer = true
        under.layer?.backgroundColor = NSColor.controlAccentColor.cgColor
        under.layer?.cornerRadius = 8
        under.frame = shown[pointed].view.frame.insetBy(dx: 5, dy: 0)
        canvas.addSubview(under, positioned: .below, relativeTo: nil)

        let window = NSWindow(contentRect: canvas.frame, styleMask: [.borderless], backing: .buffered, defer: true)

        window.isReleasedWhenClosed = false
        window.appearance = canvas.appearance
        window.contentView = canvas
        defer { window.close() }
        canvas.layoutSubtreeIfNeeded()

        let bitmap = try Drawn(canvas).bitmap

        try Self.write(#require(bitmap.representation(using: .png, properties: [:])), isDark ? "4-menu-dark" : "4-menu-light")
    }

    private static let pointedAt = "sr-ct0001"
    private static let working = WatchLine.Row(
        session: "sr-nw0004", name: "Ticket search", projectName: "Northwind",
        lines: [.init("work:sr-nw0004", .working, first: .init(lead: "Running ", mono: "tests"), since: ago(3))]
    )
}

/// Where the stills go.
private let stills = ProcessInfo.processInfo.environment["SITREP_STILLS"].map(URL.init(fileURLWithPath:))
