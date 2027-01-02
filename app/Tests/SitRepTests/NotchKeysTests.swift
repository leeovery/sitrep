import AppKit
@testable import SitRep
@testable import SitRepCore
@testable import SitRepEdge
import SitRepMenu
import SitRepPanel
import SitRepTestSupport
import Testing

/// The notch's keys on the Mac (DESIGN, "Keys"): the tap made as the panel opens where macOS gives the leave, on while
/// the panel is out or one of its menus is open and off at rest; the panel taking no keys without the leave or under
/// secure input, read again as macOS turns the tap off for input it can't see; a snooze menu on its own taking its
/// digits and `z`, the row's menu keeping AppKit's keys; the keys the tap hands on acting as their clicks; and the tap
/// told `⌘Z` is the panel's while the asks panel's sending line shows. No tap is real here: the Mac is the test's own.
@MainActor
@Suite(.backstop)
struct NotchKeysTests {
    // MARK: The tap

    @Test func theTapIsMadeAsThePanelOpensAndIsOnOnlyWhileItIsOut() throws {
        let world = KeysWorld(), keys = NotchKeys(world.mac)

        keys.follow(isOut: false, holding: .none)
        #expect(world.taps.isEmpty)

        keys.follow(isOut: true, holding: .none)
        let tap = try #require(world.taps.first)

        #expect(tap.isOn && keys.allowed)
        keys.follow(isOut: true, holding: .panel(hold: 1))
        #expect(tap.snapshot == .panel(hold: 1))
        // in, it decides by nothing, though the run has yet to step past the hold
        keys.follow(isOut: false, holding: .panel(hold: 1))
        #expect(!tap.isOn && tap.snapshot == KeySnapshot.none)

        keys.follow(isOut: true, holding: .none)
        #expect(world.taps.count == 1 && tap.isOn)
    }

    /// An open without the leave lets the tap go, so it is never on without it; one with the leave makes another.
    @Test func anOpenWithoutTheLeaveLetsGoOfTheTap() throws {
        let world = KeysWorld(), keys = NotchKeys(world.mac)

        keys.follow(isOut: true, holding: .none)
        try #require(keys.tap != nil)
        keys.follow(isOut: false, holding: .none)

        world.isTrusted = false
        keys.follow(isOut: true, holding: .panel(hold: 1))
        #expect(keys.tap == nil && !keys.allowed)

        world.isTrusted = true
        keys.follow(isOut: false, holding: .none)
        keys.follow(isOut: true, holding: .none)
        #expect(world.taps.count == 2 && keys.tap === world.taps.last && keys.allowed)
    }

    /// The screens sleeping, the screen locking with the display awake, as at ⌃⌘Q, the screen saver starting, or the
    /// session going to another user, tells the notch to let go of the keys.
    @Test func theScreensSleepingTheScreenLockingTheScreenSaverOrTheSessionGoingLetsGoOfTheKeys() {
        let world = KeysWorld(), keys = NotchKeys(world.mac)
        var away = 0

        keys.onAway = { away += 1 }
        world.workspace.post(name: NSWorkspace.screensDidSleepNotification, object: nil)
        world.workspace.post(name: NSWorkspace.sessionDidResignActiveNotification, object: nil)
        world.distributed.post(name: NotchKeys.screenIsLocked, object: nil)
        world.distributed.post(name: NotchKeys.screenSaverStarted, object: nil)
        #expect(away == 4)
    }

    /// Secure input turning on, as the lock screen's password field or a sudo prompt takes it, lets go of the keys,
    /// read as the pointer moves or as macOS turns the tap off for it; on already, or on as the panel opens, where no
    /// hold has begun, it lets go of nothing more.
    @Test func secureInputTurningOnLetsGoOfTheKeys() throws {
        let world = KeysWorld(), keys = NotchKeys(world.mac)
        var away = 0

        keys.onAway = { away += 1 }
        world.isSecure = true
        keys.follow(isOut: true, holding: .none)
        keys.pointerMoved()
        #expect(away == 0)

        world.isSecure = false
        keys.pointerMoved()
        world.isSecure = true
        keys.pointerMoved()
        #expect(away == 1)

        world.isSecure = false
        keys.pointerMoved()
        world.isSecure = true
        try #require(world.taps.first).offForInput()
        #expect(away == 2)
    }

    /// Gone, the keys leave the centres they observed: the workspace's two and the distributed centre's lock and screen
    /// saver.
    @Test func goneTheKeysLeaveTheirCentres() {
        let workspace = CountingCentre(), distributed = CountingCentre()
        var mac = KeysWorld().mac

        mac.workspace = workspace
        mac.distributed = distributed

        var keys: NotchKeys? = NotchKeys(mac)

        #expect(keys != nil)
        keys = nil
        #expect(workspace.removed == 2 && distributed.removed == 2)
    }

    /// Without the leave there is no tap and the panel takes no keys; a leave given while SitRep runs works from the next
    /// open.
    @Test func withoutTheLeaveThereIsNoTapUntilAnOpenAfterItIsGiven() {
        let world = KeysWorld(), keys = NotchKeys(world.mac)

        world.isTrusted = false
        keys.follow(isOut: true, holding: .none)
        #expect(world.taps.isEmpty && !keys.allowed)

        world.isTrusted = true
        keys.follow(isOut: true, holding: .none)
        #expect(world.taps.isEmpty && !keys.allowed)
        keys.follow(isOut: false, holding: .none)
        keys.follow(isOut: true, holding: .none)
        #expect(world.taps.count == 1 && keys.allowed)
    }

    /// While a window holds secure input, as Ghostty does at a password prompt, the panel takes no keys: read as the
    /// panel opens, as the pointer moves on it, and as macOS turns the tap off for input it can't see.
    @Test func underSecureInputThePanelTakesNoKeysUntilItIsReadAgain() throws {
        let world = KeysWorld(), keys = NotchKeys(world.mac)

        world.isSecure = true
        keys.follow(isOut: true, holding: .none)
        #expect(!keys.allowed)

        world.isSecure = false
        keys.pointerMoved()
        #expect(keys.allowed)

        world.isSecure = true
        try #require(world.taps.first).offForInput()
        #expect(!keys.allowed)
    }

    /// A snooze menu shown on its own takes its digits and `z`, the tap on for it though the panel is in; the row's
    /// menu keeps AppKit's keys alone; closed, the panel's hold is what the tap decides by again.
    @Test func aSnoozeMenuOnItsOwnTakesItsKeysAndTheRowsMenuKeepsAppKits() throws {
        let world = KeysWorld(), keys = NotchKeys(world.mac)
        let menu = SnoozeMenu.forRow(offering: SnoozeSettings(), at: Date(), in: WakeTime.calendar) { _ in }

        keys.follow(isOut: true, holding: .panel(hold: 3))
        keys.follow(isOut: false, holding: .none)

        let tap = try #require(world.taps.first)

        keys.shows(menu)
        #expect(tap.isOn && tap.snapshot == .menu(choices: menu.choiceItems.count))
        keys.menuClosed()
        #expect(!tap.isOn && tap.snapshot == KeySnapshot.none)

        keys.follow(isOut: true, holding: .panel(hold: 3))
        keys.showsRowMenu()
        #expect(tap.snapshot == .menu(choices: nil))
        keys.menuClosed()
        #expect(tap.snapshot == .panel(hold: 3))
    }

    @Test func aDigitTheTapHandsOnChoosesTheSnoozeMenusChoice() throws {
        let world = KeysWorld(), keys = NotchKeys(world.mac)
        var untils: [Date?] = []
        let now = Date()
        let menu = SnoozeMenu.forRow(offering: SnoozeSettings(), at: now, in: WakeTime.calendar) { untils.append($0) }

        _ = NSApplication.shared
        keys.follow(isOut: true, holding: .none)
        keys.shows(menu)
        try #require(world.taps.first).heard(.choose(menu.choiceItems.count))
        #expect(untils == [nil])

        keys.menuClosed()
        try #require(world.taps.first).heard(.choose(1))
        #expect(untils == [nil])
    }

    /// Keys handed on faster than the main thread woke make one choice at most: a second digit, or a digit after `z`,
    /// does nothing.
    @Test(arguments: [[KeyAction.choose(1), .choose(2)], [.closeMenu, .choose(1)]])
    func aSnoozeMenuTakesOneChoiceOrCloseAlone(_ actions: [KeyAction]) throws {
        let world = KeysWorld(), keys = NotchKeys(world.mac)
        var untils: [Date?] = []
        let menu = SnoozeMenu.forRow(offering: SnoozeSettings(), at: Date(), in: WakeTime.calendar) { untils.append($0) }

        _ = NSApplication.shared
        keys.follow(isOut: true, holding: .none)
        keys.shows(menu)
        for action in actions {
            try #require(world.taps.first).heard(action)
        }
        #expect(untils.count == (actions.first == .closeMenu ? 0 : 1))
    }

    /// The panel's keys go to the notch with the hold the tap ended with each, if any, and whether it is a held key's
    /// repeat; a let-go with its hold.
    @Test func thePanelsKeysAndALetGoGoToTheNotch() throws {
        let world = KeysWorld(), keys = NotchKeys(world.mac)
        var heard: [String] = []

        keys.onKey = { heard.append("\($0) ending \($1.map(String.init) ?? "none")\($2 ? " again" : "")") }
        keys.onLetGo = { heard.append("let go of \($0)") }
        keys.follow(isOut: true, holding: .panel(hold: 1))

        let tap = try #require(world.taps.first)

        tap.heard(.panel(.down))
        tap.heard(.panel(.right, again: true))
        tap.heard(.panel(.open, ends: 1))
        tap.heard(.letGo(hold: 1))
        #expect(heard == ["down ending none", "right ending none again", "open ending 1", "let go of 1"])
    }

    // MARK: The notch

    private static let display = NotchAsksWindowTests.display
    private static let helpDesk = "needs:sr-nw0001", asleep = "snoozed:sr-ct0002"

    /// Help desk redesign of Northwind in Needs you, asking a yes the asks panel answers, and Shift schedules of
    /// Contoso in Snoozed.
    private static func board(briefings: [WatchLine.Briefing] = []) -> PanelBoard {
        let at = Int(Date().timeIntervalSince1970 * 1000)
        let rows = [
            WatchLine.Row(
                session: "sr-nw0001", name: "Help desk redesign", projectName: "Northwind",
                lines: [.init("ask:sr-nw0001:k1", .ask, ask: "k1", first: "Ship it?", since: at - 240_000)],
                briefings: briefings.count
            ),
        ]
        let snoozed = [
            WatchLine.SnoozedRow(
                session: "sr-ct0002", name: "Shift schedules", projectName: "Contoso",
                lines: [.init("ask:sr-ct0002:k1", ask: "k1", first: "Map the rota?", wakesAt: at + 3_600_000)]
            ),
        ]
        let projects = [
            WatchLine.Project(name: "Northwind", sessions: [
                WatchLine.Session(id: "sr-nw0001", name: "Help desk redesign", state: .needsYou, asks: [
                    WatchLine.Ask(id: "k1", wants: .yes, yes: "Ship", title: "Ship it?"),
                ], briefingItems: briefings),
            ]),
        ]
        var last = LastBoard()

        _ = last.hear(
            .line(WatchLine(at: at, rows: rows, snoozed: snoozed, projects: projects).text),
            at: Date(timeIntervalSince1970: Double(at) / 1000)
        )
        return PanelBoard(last)
    }

    /// A notch on the far-off display over the board, Snoozed unfolded, its panel opened by the pointer held on the
    /// notch, frame by frame, until it is at rest; on the left edge unless `side` says.
    private static func opened(
        _ world: KeysWorld, on side: EdgeSettings.Edge = .left, briefings: [WatchLine.Briefing] = []
    ) throws -> (NotchController, ScreenEdge, () -> Double) {
        var settings = EdgeSettings()

        settings.edge = side

        let folding = Folding(), edge = ScreenEdge(display, settings)

        folding.set(.snoozed, folded: false)

        let notch = Self.notch(settings, folding: folding, world: world)

        notch.isShown = true
        notch.show(board(briefings: briefings))
        world.clock.frames(for: 3000, until: { isOpen(notch) }) { time in
            notch.step(at: time, pointer: CGPoint(x: 3, y: edge.stage.notchY))
        }
        try #require(notch.run.phase == .open)
        return (notch, edge, world.clock.frame)
    }

    /// A notch on the far-off display, its keys and its clock this Mac's.
    private static func notch(
        _ settings: EdgeSettings = EdgeSettings(), folding: Folding = Folding(), world: KeysWorld
    ) -> NotchController {
        NotchController(settings, on: display, folding: folding, keys: world.mac, clock: { world.clock.now }) {
            SnoozeSettings()
        }
    }

    private static func isOpen(_ notch: NotchController) -> Bool {
        notch.run.phase == .open && !notch.run.frame.isMoving
    }

    /// A row's words on the stage.
    private static func words(_ key: String, _ run: NotchRun) throws -> CGPoint {
        let panel = try #require(run.frame.panel), index = try #require(run.list.index(of: key))
        let row = run.list.content.laidFrame(index)

        return CGPoint(x: panel.frame.minX + row.minX + 60, y: panel.frame.minY + row.midY - run.scroll)
    }

    /// The tap is told what the panel holds as each frame draws: the hover's hold as the panel comes open, and nothing
    /// once the pointer moves off it.
    @Test func eachFrameTellsTheTapWhatThePanelHolds() throws {
        let world = KeysWorld(), (notch, _, next) = try Self.opened(world)

        defer { notch.window.close() }

        let tap = try #require(world.taps.first)

        #expect(tap.isOn && tap.snapshot == .panel(hold: 1))
        notch.step(at: next(), pointer: CGPoint(x: 1300, y: 491))
        #expect(tap.snapshot == KeySnapshot.none)
    }

    /// Lee's path, 27 November 2026: the hover onto the notch, the pointer held against the screen's edge as AppKit
    /// gives it, opens the panel, the pointer resting through the pour with no event since; the tap is told the panel
    /// holds the keys, and `↓` lights the first row. On either edge, the right's pointer within a point of it, in either
    /// style, with motion or without. A key the panel doesn't take then lets the hold go, and the pointer pushed on
    /// against the edge, a move AppKit hears that leaves it where it was, holds the keys again.
    @Test(arguments: [EdgeSettings.Edge.left, .right], [
        (NotchStyle.meniscus, false), (.meniscus, true), (.card, false), (.card, true),
    ])
    func theHoverAgainstTheScreensEdgeHoldsTheKeys(side: EdgeSettings.Edge, look: (NotchStyle, Bool)) throws {
        let world = KeysWorld(), (notch, edge, settings, pinned) = Self.againstTheEdge(side, look, world)

        defer { notch.window.close() }
        notch.isShown = true
        notch.show(Self.board())
        for _ in 0 ..< 10 {
            notch.step(at: world.clock.frame())
        }
        notch.mouseLocation = { pinned }
        notch.heard(clickElsewhere: false)
        world.clock.frames(for: 3000, until: { Self.isOpen(notch) }) { notch.step(at: $0) }

        let tap = try #require(world.taps.first), stage = try #require(edge.stagePoint(pinned))

        try #require(notch.run.phase == .open && notch.run.frame.shape.contains(stage))
        #expect(notch.run.holdsKeys && tap.snapshot == .panel(hold: 1))

        notch.heard(.down)

        let first = notch.run.list.content.entries.first(where: \.jumps)?.item.key

        #expect(notch.run.lit(in: .on(edge, settings)).flatMap { notch.run.list.item($0)?.key } == first)

        notch.keys.onLetGo(1)
        notch.step(at: world.clock.frame())
        try #require(tap.snapshot == KeySnapshot.none)
        notch.heard(clickElsewhere: false)
        notch.step(at: world.clock.frame())
        #expect(tap.snapshot == .panel(hold: 2))
    }

    /// The pointer moved onto the notch, against the screen's edge, while a full-screen app hid it, unheard: the notch
    /// shown again opens under it, but no hover opened it, so it holds nothing until the pointer moves. On either
    /// edge, in either style.
    @Test(arguments: [EdgeSettings.Edge.left, .right], [NotchStyle.meniscus, .card])
    func aPanelOpeningAsTheNotchShowsAgainHoldsNothingUntilAMove(side: EdgeSettings.Edge, style: NotchStyle) throws {
        let world = KeysWorld(), (notch, _, _, pinned) = Self.againstTheEdge(side, (style, false), world)

        defer { notch.window.close() }
        notch.isShown = true
        notch.show(Self.board())
        for _ in 0 ..< 10 {
            notch.step(at: world.clock.frame())
        }
        notch.isShown = false
        notch.mouseLocation = { pinned }
        notch.isShown = true
        world.clock.frames(for: 3000, until: { Self.isOpen(notch) }) { notch.step(at: $0) }

        let tap = try #require(world.taps.first)

        try #require(notch.run.phase == .open, "the notch shown again opened under the pointer")
        #expect(!notch.run.holdsKeys && tap.snapshot == KeySnapshot.none)

        notch.mouseLocation = { CGPoint(x: pinned.x, y: pinned.y - 2) }
        notch.heard(clickElsewhere: false)
        notch.step(at: world.clock.frame())
        #expect(notch.run.holdsKeys && tap.snapshot == .panel(hold: 1))
    }

    /// A notch on the far-off display, on this edge in this style and motion, its pointer at the screen's middle, and
    /// where AppKit has the pointer held against the edge on the notch: at x = 0 on the left, a point in on the right.
    private static func againstTheEdge(
        _ side: EdgeSettings.Edge, _ look: (NotchStyle, Bool), _ world: KeysWorld
    ) -> (NotchController, ScreenEdge, EdgeSettings, CGPoint) {
        var settings = EdgeSettings()

        settings.edge = side
        (settings.style, settings.reducesMotion) = look

        let edge = ScreenEdge(Self.display, settings)
        let notch = Self.notch(settings, world: world)
        let pinned = CGPoint(
            x: side == .left ? edge.frame.minX : edge.frame.maxX - 1, y: edge.frame.maxY - edge.stage.notchY
        )

        notch.mouseLocation = { CGPoint(x: edge.frame.midX, y: edge.frame.midY) }
        return (notch, edge, settings, pinned)
    }

    /// `⏎` or `o` on a row, as the tap reads it, then `⏎` within the jump: the tap ends the hold as it takes the first,
    /// and is told at once that the panel holds nothing, before a frame draws, so the second goes through to the window
    /// jumped to, and the pointer moving on the draining panel starts no hold.
    @Test(arguments: [TapKey(code: KeyCode.enter), TapKey(code: 31, typed: "o")])
    func returnWithinAJumpGoesThrough(_ jumping: TapKey) throws {
        let world = KeysWorld(), (notch, _, next) = try Self.opened(world)
        let tap = try #require(world.taps.first), enter = TapKey(code: KeyCode.enter)
        var jumps: [String] = []

        defer { notch.window.close() }
        notch.onJump = { session, _ in jumps.append(session) }

        var pointer = try Self.words(Self.helpDesk, notch.run)

        notch.step(at: next(), pointer: pointer)
        try #require(tap.snapshot == .panel(hold: 1))

        let went = tap.read(jumping)

        guard case let .take(.panel(key, ends: 1, again: false)) = went else {
            Issue.record("the tap ended no hold with \(jumping): \(went)")
            return
        }
        notch.heard(key, ending: 1, pointer: pointer)
        #expect(tap.snapshot == KeySnapshot.none)
        #expect(tap.read(enter) == .pass)
        #expect(jumps == ["sr-nw0001"])

        notch.step(at: next(), pointer: pointer)
        #expect(notch.run.frame.panel?.pressed == Self.helpDesk)
        for _ in 0 ..< 120 where notch.run.frame.panel?.pressed != nil {
            pointer.y += 1
            notch.step(at: next(), pointer: pointer)
            #expect(tap.snapshot == KeySnapshot.none)
        }
    }

    /// The screens sleeping lets go of the keys, so what is typed on coming back goes to the window in front.
    @Test func theScreensSleepingLetsGoOfThePanelsKeys() throws {
        let world = KeysWorld(), (notch, _, next) = try Self.opened(world)
        let tap = try #require(world.taps.first)

        defer { notch.window.close() }
        notch.step(at: next(), pointer: try Self.words(Self.helpDesk, notch.run))
        try #require(tap.snapshot == .panel(hold: 1))
        world.workspace.post(name: NSWorkspace.screensDidSleepNotification, object: nil)
        #expect(!notch.run.holdsKeys && tap.snapshot == KeySnapshot.none)
    }

    @Test func underSecureInputTheNotchsPanelHoldsNothing() throws {
        let world = KeysWorld()

        world.isSecure = true

        let (notch, _, next) = try Self.opened(world)

        defer { notch.window.close() }
        notch.step(at: next(), pointer: try Self.words(Self.helpDesk, notch.run))
        #expect(!notch.run.holdsKeys)
    }

    /// `o` jumps to the lit row's window as its click does; `z` on a row in Snoozed wakes its session; `esc` closes the
    /// panel, and the tap goes off once it is in.
    @Test func theKeysActAsTheirClicks() throws {
        let world = KeysWorld(), (notch, _, next) = try Self.opened(world)
        var jumped: [String] = [], woken: [String] = []

        defer { notch.window.close() }
        notch.onJump = { target, _ in jumped.append(target) }
        notch.onWake = { woken.append($0) }

        let asleep = try Self.words(Self.asleep, notch.run)

        notch.step(at: next(), pointer: asleep)
        notch.heard(.snooze, pointer: asleep)
        #expect(woken == ["sr-ct0002"])

        let helpDesk = try Self.words(Self.helpDesk, notch.run)

        notch.step(at: next(), pointer: helpDesk)
        notch.heard(.open, ending: 1, pointer: helpDesk)
        #expect(jumped == ["sr-nw0001"])

        let closing = try Self.opened(world)

        defer { closing.0.window.close() }
        let point = try Self.words(Self.helpDesk, closing.0.run)

        closing.0.step(at: closing.2(), pointer: point)
        closing.0.heard(.escape, pointer: point)
        for _ in 0 ..< 120 where closing.0.run.phase != .closed {
            closing.0.step(at: closing.2(), pointer: point)
        }
        #expect(closing.0.run.phase == .closed)
        #expect(world.taps.last?.isOn == false)
    }

    /// On the asks panel `1` answers with its row and `⌘Z` takes the answer back, as their clicks do; the tap is told
    /// `⌘Z` is the panel's while the sending line shows, and not once the beat after it goes has passed. The same
    /// wherever the notch's clock stands beside the Mac's, far behind it or far ahead: the news is timed by the clock the
    /// frames step by, and never by the Mac's, which runs on past them while it is busy.
    @Test(arguments: [0, 1e12])
    func onTheAsksPanelADigitAnswersAndCommandZUndoes(clockAt start: Double) throws {
        let world = KeysWorld(clock: NotchClock(at: start)), (notch, _, next) = try Self.opened(world)
        let tap = try #require(world.taps.first), undo = TapKey(code: 6, typed: "z", flags: .maskCommand)
        let ship = Answering(.words("Ship"), to: "k1", of: "sr-nw0001", wanting: .yes)
        var answered: [Answering] = [], undone = 0

        defer { notch.window.close() }
        notch.onAnswer = { answered.append($0) }
        notch.onUndo = { undone += 1 }

        let pointer = try Self.words(Self.helpDesk, notch.run)

        notch.step(at: next(), pointer: pointer)
        notch.heard(.right, pointer: pointer)
        notch.heard(.digit(1), pointer: pointer)
        #expect(answered == [ship])

        let now = Date()

        // the news comes with the real pointer, off the far-off display: the test's comes back onto the row after it
        notch.heard(.held(HeldAnswer(answering: ship, heldAt: now, goesAt: now.addingTimeInterval(2))))
        notch.step(at: next(), pointer: pointer)
        try #require(notch.run.asksShown?.sending != nil)
        guard case .panel(_, undoes: true, _, _, _, _, _) = tap.snapshot else {
            Issue.record("the tap was not told the sending line undoes: \(tap.snapshot)")
            return
        }
        #expect(tap.read(undo) == .take(.panel(.undo)))
        notch.heard(.undo, pointer: pointer)
        #expect(undone == 1)

        notch.heard(.undone(ship))
        for _ in 0 ... Int(AsksPanel.settle / NotchClock.frameMS) {
            notch.step(at: next(), pointer: pointer)
        }
        guard case let .panel(hold, undoes: false, _, _, _, _, _) = tap.snapshot else {
            Issue.record("the tap was still told the sending line undoes: \(tap.snapshot)")
            return
        }
        #expect(tap.read(undo) == .letGo(hold: hold))
    }

    /// `e` on the asks panel, as the tap reads it, explains the ask it shows and jumps to its session, as a click on
    /// Explain does: the tap ends the hold as it takes it, so the key typed after it goes through to the window jumped
    /// to.
    @Test func onTheAsksPanelEExplainsAndJumpsAndTheNextKeyGoesThrough() throws {
        let world = KeysWorld(), (notch, _, next) = try Self.opened(world)
        let tap = try #require(world.taps.first)
        var explained: [ItemOf] = [], jumped: [String] = []

        defer { notch.window.close() }
        notch.onExplain = { explained.append($0) }
        notch.onJump = { target, _ in jumped.append(target) }

        let pointer = try Self.words(Self.helpDesk, notch.run)

        notch.step(at: next(), pointer: pointer)
        notch.heard(.right, pointer: pointer)
        notch.step(at: next(), pointer: pointer)
        try #require(notch.run.asksShown != nil)
        guard case .panel(_, undoes: false, explains: true, _, _, _, _) = tap.snapshot else {
            Issue.record("the tap was not told e is Explain: \(tap.snapshot)")
            return
        }

        let went = tap.read(TapKey(code: 14, typed: "e"))

        guard case let .take(.panel(.explain, ends: hold?, again: false)) = went else {
            Issue.record("the tap ended no hold with e: \(went)")
            return
        }
        notch.heard(.explain, ending: hold, pointer: pointer)
        #expect(explained == [ItemOf(session: "sr-nw0001", item: "k1")])
        #expect(jumped == ["sr-nw0001"])
        #expect(tap.snapshot == KeySnapshot.none)
        #expect(tap.read(TapKey(code: 31, typed: "o")) == .pass)
    }

    /// `1` on a briefing's page, as the tap reads it, is its Brief me: sent once and its session jumped to, as a click
    /// does, the tap ending the hold as it takes it, so the key typed after it goes through to the window jumped to.
    /// On the ask before it, `1` ends no hold.
    @Test func onABriefingOneBriefsAndJumpsAndTheNextKeyGoesThrough() throws {
        let world = KeysWorld(), (notch, _, next) = try Self.opened(world, briefings: [WatchLine.Briefing()])
        let tap = try #require(world.taps.first)
        var briefed: [Answering] = [], jumped: [String] = []

        defer { notch.window.close() }
        notch.onBriefMe = { answering, _ in briefed.append(answering) }
        notch.onJump = { target, _ in jumped.append(target) }

        let pointer = try Self.words(Self.helpDesk, notch.run)

        notch.step(at: next(), pointer: pointer)
        notch.heard(.right, pointer: pointer)
        notch.step(at: next(), pointer: pointer)
        #expect(tap.read(TapKey(code: 18, typed: "1")) == .take(.panel(.digit(1))))
        #expect(tap.read(TapKey(code: 18, typed: "1", stroke: .up)) == .take(nil))

        notch.heard(.right, pointer: pointer)
        notch.step(at: next(), pointer: pointer)
        try #require(notch.run.asksShown?.item.briefing != nil)

        let went = tap.read(TapKey(code: 18, typed: "1"))

        guard case let .take(.panel(.digit(1), ends: hold?, again: false)) = went else {
            Issue.record("the tap ended no hold with a briefing's 1: \(went)")
            return
        }
        notch.heard(.digit(1), ending: hold, pointer: pointer)
        #expect(briefed == [Answering(.brief, briefing: "b1", of: "sr-nw0001")])
        #expect(jumped.isEmpty, "the jump is the Brief me's own, which says it was sent")
        #expect(tap.snapshot == KeySnapshot.none)
        #expect(tap.read(TapKey(code: 31, typed: "o")) == .pass)
    }

    /// The arrows step along the line out from the notch on whichever edge it stands: `→` opens the asks panel and `←`
    /// closes it from its first ask on the left edge, the other way round on the right.
    @Test(arguments: [EdgeSettings.Edge.left, .right])
    func theArrowsStepOutFromTheNotchOnItsEdge(_ side: EdgeSettings.Edge) throws {
        let world = KeysWorld(), (notch, _, next) = try Self.opened(world, on: side)
        let pointer = try Self.words(Self.helpDesk, notch.run)
        let (outward, back): (PanelKey, PanelKey) = side == .left ? (.right, .left) : (.left, .right)

        defer { notch.window.close() }
        notch.step(at: next(), pointer: pointer)
        try #require(notch.run.holdsKeys)
        notch.heard(back, pointer: pointer)
        #expect(notch.run.asksShown == nil)
        notch.heard(outward, pointer: pointer)
        #expect(notch.run.asksShown?.row == Self.helpDesk && notch.run.asksShown?.pointsLeft == (side == .right))
        notch.heard(back, pointer: pointer)
        #expect(notch.run.asksShown == nil && notch.run.phase == .open)
    }

    /// A menu holding the card has the keys: as the row's right-click menu opens, the asks panel is drawn without its
    /// keycaps before the menu tracks, so no number shows beside the menu's own.
    @Test func aMenuHoldingTheCardDrawsTheAsksPanelWithoutKeycaps() throws {
        let world = KeysWorld(), (notch, edge, next) = try Self.opened(world)
        let pointer = try Self.words(Self.helpDesk, notch.run)

        defer { notch.window.close() }
        notch.step(at: next(), pointer: pointer)
        notch.heard(.right, pointer: pointer)
        notch.step(at: next(), pointer: pointer)
        try #require(notch.surface.scene?.asks?.keycaps == true)

        let onScreen = edge.screenRect(CGRect(origin: pointer, size: .zero)).origin
        let menu = try #require(notch.surface.pointer.menu(onScreen))

        notch.menuWillOpen(menu)
        #expect(notch.surface.scene?.asks?.keycaps == false)
    }

    // MARK: The shortcut

    /// A notch on the far-off display over the board, at rest closed, shown unless `isShown` says.
    private static func closed(_ world: KeysWorld, isShown: Bool = true) -> NotchController {
        let notch = Self.notch(world: world)

        notch.isShown = isShown
        notch.show(board())
        return notch
    }

    /// Hidden, as under Nothing or a full-screen app, the notch takes no shortcut, for the menu bar's menu to open.
    @Test func hiddenTheNotchTakesNoShortcut() {
        let world = KeysWorld(), notch = Self.closed(world, isShown: false)

        defer { notch.window.close() }
        #expect(!notch.summon())
        #expect(notch.run.phase == .closed && world.taps.isEmpty)
    }

    /// The shortcut reads the leave and makes the tap before the panel opens, so the tap holds every key from the
    /// shortcut on, before a frame draws; the shortcut again closes it and lets the keys go.
    @Test func theShortcutOpensThePanelHoldingEveryKeyAtOnce() throws {
        let world = KeysWorld(), notch = Self.closed(world)

        defer { notch.window.close() }
        #expect(notch.summon())
        #expect(notch.run.phase == .opening)

        let tap = try #require(world.taps.first)

        #expect(tap.isOn && tap.snapshot == .panel(hold: 1, takesAll: true))
        #expect(tap.read(TapKey(code: 0, typed: "a")) == .take(nil))
        #expect(tap.read(TapKey(code: 0, typed: "a", stroke: .up)) == .take(nil))

        #expect(notch.summon())
        #expect(notch.run.phase == .closing && tap.snapshot == KeySnapshot.none)
    }

    /// The tap lets the shortcut's own chord through, ending no hold, for macOS to hand SitRep.
    @Test func theTapLetsTheShortcutsChordThrough() throws {
        let world = KeysWorld(), notch = Self.closed(world)

        defer { notch.window.close() }
        notch.hotKey(KeyChord.controlOptionS.tapChord)
        #expect(notch.summon())

        let tap = try #require(world.taps.first)

        #expect(tap.read(TapKey(code: 1, typed: "s", flags: [.maskControl, .maskAlternate])) == .pass)
        #expect(tap.snapshot == KeySnapshot.panel(hold: 1, takesAll: true).passing(KeyChord.controlOptionS.tapChord))
    }

    /// Should the tap hand on a chord as the hot key's press comes, the chord closing the panel first, the hot key
    /// finds it closing and leaves it so: it never opens again.
    @Test func theShortcutAfterAChordClosedThePanelLeavesItClosing() throws {
        let world = KeysWorld(), notch = Self.closed(world)

        defer { notch.window.close() }
        #expect(notch.summon())
        try #require(world.taps.first).heard(.letGo(hold: 1))
        try #require(notch.run.phase == .closing)
        #expect(notch.summon())
        #expect(notch.run.phase == .closing && !notch.run.holdsKeys)
    }

    /// Hidden as it shows the shortcut's panel, the notch closes it and lets the keys go; shown again, it goes on in,
    /// never out by itself.
    @Test func hiddenMidShortcutThePanelClosesAndStaysClosed() throws {
        let world = KeysWorld(), notch = Self.closed(world)

        defer { notch.window.close() }
        #expect(notch.summon())
        notch.isShown = false
        #expect(!notch.run.isOut && !notch.run.holdsKeys)
        #expect(try #require(world.taps.first).snapshot == KeySnapshot.none)

        notch.isShown = true
        world.clock.frames(for: 1000) { time in
            notch.step(at: time)
            #expect(notch.run.phase != .open && notch.run.phase != .opening)
        }
        #expect(notch.run.phase == .closed)
    }

    /// A click in another of SitRep's windows, as Settings or the menu bar item, closes the panel; one in the notch's
    /// own window doesn't.
    @Test func aClickInAnotherOfSitRepsWindowsClosesThePanel() {
        let world = KeysWorld(), notch = Self.closed(world)
        let other = NSWindow(contentRect: .zero, styleMask: [], backing: .buffered, defer: true)

        defer { notch.window.close() }
        #expect(notch.summon())
        notch.clicked(in: notch.window)
        #expect(notch.run.isOut && notch.run.holdsKeys)
        notch.clicked(in: other)
        #expect(notch.run.phase == .closing && !notch.run.holdsKeys)
    }

    /// `→`, `1` and `⏎` or `o` typed faster than the main thread wakes: the tap reads the last before the answer shows,
    /// so it ends the hold, and the panel, hearing it once the sending line shows, follows it, closing; it never holds
    /// what the tap passes through.
    @Test(arguments: [(TapKey(code: KeyCode.enter), PanelKey.enter), (TapKey(code: 31, typed: "o"), .open)])
    func returnOrOTheTapEndedTheHoldWithClosesThePanelThoughTheMainThreadWasBusy(
        _ jumping: TapKey, _ key: PanelKey
    ) throws {
        let world = KeysWorld(), notch = Self.closed(world)
        let ship = Answering(.words("Ship"), to: "k1", of: "sr-nw0001", wanting: .yes)
        var answered: [Answering] = []

        defer { notch.window.close() }
        notch.onAnswer = { answered.append($0) }
        #expect(notch.summon())

        let tap = try #require(world.taps.first)
        let outward = tap.read(TapKey(code: KeyCode.right))

        tap.heard(try #require(outward.action))

        let one = tap.read(TapKey(code: 18, typed: "1")), open = tap.read(jumping)

        #expect(open == .take(.panel(key, ends: 1)))
        tap.heard(try #require(one.action))
        #expect(answered == [ship])

        let now = Date()

        notch.heard(.held(HeldAnswer(answering: ship, heldAt: now, goesAt: now.addingTimeInterval(2))))
        try #require(notch.run.asksShown?.sending != nil)
        tap.heard(try #require(open.action))
        #expect(notch.run.phase == .closing && !notch.run.holdsKeys && tap.snapshot == KeySnapshot.none)
    }

    /// The screen saver starting lets go of the shortcut's keys, so the key that dismisses it reaches no panel: the
    /// panel stays open, holding nothing.
    @Test func theScreenSaverStartingLetsGoOfTheShortcutsKeys() throws {
        let world = KeysWorld(), notch = Self.closed(world)

        defer { notch.window.close() }
        #expect(notch.summon())
        try #require(notch.run.holdsKeys)
        world.distributed.post(name: NotchKeys.screenSaverStarted, object: nil)
        #expect(!notch.run.holdsKeys && notch.run.isOut)
        #expect(try #require(world.taps.first).snapshot == KeySnapshot.none)
    }

    /// Without the leave, or under secure input, the panel opens holding nothing, each key going to the window in front.
    @Test(arguments: [(false, false), (true, true)])
    func withoutTheLeaveOrUnderSecureInputTheShortcutsPanelHoldsNothing(isTrusted: Bool, isSecure: Bool) {
        let world = KeysWorld()

        world.isTrusted = isTrusted
        world.isSecure = isSecure

        let notch = Self.closed(world)

        defer { notch.window.close() }
        #expect(notch.summon())
        #expect(notch.run.phase == .opening && !notch.run.holdsKeys)
        #expect(world.taps.allSatisfy { $0.snapshot == KeySnapshot.none })
    }

    /// `z` on a Needs you row offers the row's Snooze times numbered, a choice snoozing its session, naming the asks the
    /// row showed, as the row's menu's Snooze does.
    @Test func theRowsSnoozeMenuSnoozesItsSessionNamingItsAsks() throws {
        let world = KeysWorld(), (notch, _, _) = try Self.opened(world)
        var snoozed: [(String, [String], Date?)] = []

        defer { notch.window.close() }
        notch.onSnooze = { snoozed.append(($0, $1, $2)) }

        let session = try #require(notch.run.list.index(of: Self.helpDesk).flatMap { notch.run.list.item($0)?.session })
        let menu = notch.snoozeMenu(for: session)

        _ = NSApplication.shared
        #expect(menu.choiceItems.first?.keyEquivalent == "1")
        menu.choose(number: menu.choiceItems.count)
        #expect(snoozed.map(\.0) == ["sr-nw0001"] && snoozed.map(\.1) == [["k1"]] && snoozed.map(\.2) == [nil])
    }
}

/// A centre counting the observers taken off it.
private final class CountingCentre: NotificationCenter, @unchecked Sendable {
    private(set) var removed = 0

    override func removeObserver(_ observer: Any) {
        removed += 1
        super.removeObserver(observer)
    }
}
