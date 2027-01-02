import AppKit
@testable import SitRep
import SitRepMenu
import SitRepPanel
import SitRepTestSupport
import Testing

/// The menu's session rows as the status menu sets them: a working row's arc turning while the menu is open with a
/// working row in it, from its frames drawn once; an away ask's hollow ring; and the line under a row's title kept
/// showing as its title, its time and its arc are set again. Each image read from its pixels at 2×.
@MainActor
@Suite(.backstop)
struct MenuRowsTests {
    private static let working = Session(
        id: "sr-work01", project: Sample.project, kind: .working, title: Sample.writing.title,
        code: Sample.writing.code, sub: Sample.place, since: 0
    )
    private static func asking(away: Bool) -> Session {
        Session(
            id: "sr-ask001", project: Sample.project, name: "Session", kind: .needs, away: away,
            lines: [Session.Line(title: Sample.needsYou, since: 0)], sub: Sample.project
        )
    }

    private static let yourTurn = Session(
        id: "sr-turn01", project: Sample.project, kind: .turn, title: "Your turn to review", sub: Sample.place, since: 0
    )

    // MARK: The arc

    /// Thirty frames, the first the still one, each turning the arc a step further clockwise from the top, so shown in
    /// turn they go round once in a second's thirty steps.
    @Test func theArcsFramesTurnItClockwiseAStepAtATime() throws {
        #expect(MenuImages.arc.count == MenuTurn.frames)
        #expect(MenuTurn.frames == 30)

        let start = try Self.arcAngle(MenuImages.arc[0])

        // from the top round to the right: the quarter's middle up and to the right, y running down
        #expect(abs(Self.turned(from: -45, to: start)) < 3)
        for frame in [1, 7, 15, 22, 29] {
            let angle = try Self.arcAngle(MenuImages.arc[frame])

            #expect(abs(Self.turned(from: start + 12 * Double(frame), to: angle)) < 3)
        }
    }

    @Test func aWorkingRowShowsTheFrameItsTurnHasReached() {
        let item = NSMenuItem()

        MenuWords.row(item, Self.working, age: "2m", now: 0, isHighlighted: false, turn: 7)
        #expect(item.image === MenuImages.arc[7])
        #expect(MenuImages.mark(Self.working) === MenuImages.arc[0])
    }

    /// Its frame is the clock's, as every arc's turn is (`Arc.phase`): a second's thirty steps, round again each
    /// second, so the menu's arcs turn in step with the panel's.
    @Test func theFrameIsTheClocksPlaceInASecond() {
        #expect(MenuTurn.frame(at: 1000) == 0)
        #expect(MenuTurn.frame(at: 1000.5) == 15)
        #expect(MenuTurn.frame(at: 1000 + 7.5 / 30) == 7)
        #expect(MenuTurn.frame(at: 1001.999) == 29)
        #expect(Arc.phase(every: 1.2, at: 1000.9) == 1000.9.truncatingRemainder(dividingBy: 1.2))
    }

    /// Open with a working row in it, it turns; closed, it stops, its arcs still again at the first frame.
    @Test func itTurnsWhileTheMenuIsOpenWithAWorkingRow() {
        let (menu, entries) = Self.menu(Self.working, Self.asking(away: false))
        let turn = MenuTurn(menu)

        turn.follow(entries, isOpen: true, reducesMotion: false)
        #expect(turn.isTurning)

        turn.step(at: 1000.5)
        #expect(menu.item(at: 0)?.image === MenuImages.arc[15])

        turn.stop()
        #expect(!turn.isTurning)
        #expect(turn.frame == 0)
        #expect(menu.item(at: 0)?.image === MenuImages.arc[0])
    }

    /// With no working row, nothing runs, open or not: the timer starts only for an arc to turn.
    @Test func withNoWorkingRowItNeverStarts() {
        let (menu, entries) = Self.menu(Self.asking(away: false), Self.yourTurn)
        let turn = MenuTurn(menu)

        turn.follow(entries, isOpen: true, reducesMotion: false)
        #expect(!turn.isTurning)
    }

    /// Drawn again as rows come and go while it is open: a working row come starts it, the last one gone stops it,
    /// and the menu drawn closed stops it too.
    @Test func itStartsAndStopsAsWorkingRowsComeAndGo() {
        let (menu, withWorking) = Self.menu(Self.working, Self.asking(away: false))
        let without = Array(withWorking.dropFirst())
        let turn = MenuTurn(menu)

        turn.follow(without, isOpen: true, reducesMotion: false)
        #expect(!turn.isTurning)
        turn.follow(withWorking, isOpen: true, reducesMotion: false)
        #expect(turn.isTurning)
        turn.follow(without, isOpen: true, reducesMotion: false)
        #expect(!turn.isTurning)
        turn.follow(withWorking, isOpen: true, reducesMotion: false)
        turn.follow(withWorking, isOpen: false, reducesMotion: false)
        #expect(!turn.isTurning)
    }

    @Test func underReducedMotionItNeverStarts() {
        let (menu, entries) = Self.menu(Self.working)
        let turn = MenuTurn(menu)

        turn.follow(entries, isOpen: true, reducesMotion: true)
        #expect(!turn.isTurning)
        #expect(turn.frame == 0)
    }

    /// A step sets only the working rows' images; every other row's is left as it was set.
    @Test func aStepSwapsOnlyTheWorkingRowsArcs() {
        let (menu, entries) = Self.menu(Self.asking(away: false), Self.working, Self.yourTurn)
        let others = [0, 2].map { menu.item(at: $0)?.image }
        let turn = MenuTurn(menu)

        turn.follow(entries, isOpen: true, reducesMotion: false)
        turn.step(at: 1000.5)
        #expect(menu.item(at: 1)?.image === MenuImages.arc[15])
        #expect(menu.item(at: 0)?.image === others[0] && menu.item(at: 2)?.image === others[1])
        turn.stop()
    }

    /// A menu of these sessions' rows, set as the status menu sets them, and its entries.
    private static func menu(_ sessions: Session...) -> (NSMenu, [MenuEntry]) {
        let menu = NSMenu()
        let entries = sessions.map { MenuEntry.row($0) }

        for session in sessions {
            let item = NSMenuItem()

            MenuWords.row(item, session, age: "2m", now: 0, isHighlighted: false)
            menu.addItem(item)
        }
        return (menu, entries)
    }

    /// The arc's quarter, its strokes' middle as an angle from the image's centre, y down, so the angles run
    /// clockwise.
    private static func arcAngle(_ image: NSImage, sourceLocation: SourceLocation = #_sourceLocation) throws -> Double {
        let bitmap = try Self.drawn(image, sourceLocation: sourceLocation)
        let arc = (0 ..< 32).flatMap { y in (0 ..< 32).map { (x: $0, y: y) } }.filter { at in
            (bitmap.colorAt(x: at.x, y: at.y)?.alphaComponent ?? 0) > 0.4
        }
        let x = arc.map { Double($0.x) + 0.5 - 16 }.reduce(0, +), y = arc.map { Double($0.y) + 0.5 - 16 }.reduce(0, +)

        try #require(!arc.isEmpty, sourceLocation: sourceLocation)
        return atan2(y, x) * 180 / .pi
    }

    /// How far round from one angle to another, the short way, in degrees.
    private static func turned(from one: Double, to other: Double) -> Double {
        let turn = (other - one).truncatingRemainder(dividingBy: 360)

        return turn > 180 ? turn - 360 : turn < -180 ? turn + 360 : turn
    }

    // MARK: The away ask

    /// An ask no window holds: the needs dot's 7 across, hollow, its 1.5 ring in the needs orange, no glow outside it;
    /// not a template image, as the dot is not, so a disabled item does not grey it to nothing.
    @Test func anAwayAsksMarkIsAHollowOrangeRingWithNoGlow() throws {
        let ring = MenuImages.mark(Self.asking(away: true))
        let dot = MenuImages.mark(Self.asking(away: false))
        let drawn = try Self.drawn(ring), lit = try Self.drawn(dot)
        let edge = try #require(drawn.colorAt(x: 16, y: 10)?.usingColorSpace(.sRGB))

        #expect(!ring.isTemplate)
        #expect(edge.alphaComponent > 0.9 && edge.redComponent > 0.8 && edge.blueComponent < 0.4)
        #expect((drawn.colorAt(x: 16, y: 16)?.alphaComponent ?? 1) < 0.05)
        #expect((drawn.colorAt(x: 16, y: 7)?.alphaComponent ?? 1) < 0.05)
        // the dot's glow reaches where the ring draws nothing
        #expect((lit.colorAt(x: 16, y: 7)?.alphaComponent ?? 0) > 0.05)
    }

    /// Its click carries it on (stage 8), so macOS draws it enabled: its words keep the disabled ink of their own, as the
    /// panel's dim, but under the pointer, where the highlight's ink takes over.
    @Test func anAwayRowsWordsAreInTheDisabledInkButUnderThePointer() {
        let ink = { (isHighlighted: Bool) -> NSColor? in
            let item = NSMenuItem()

            MenuWords.describe(item, Self.asking(away: true), now: 0, isHighlighted: isHighlighted)
            return item.attributedTitle?.attribute(.foregroundColor, at: 0, effectiveRange: nil) as? NSColor
        }

        #expect(ink(false) == .disabledControlTextColor)
        #expect(ink(true) == nil)
    }

    /// The image drawn at 2× into a clear bitmap, its top row first.
    private static func drawn(
        _ image: NSImage, sourceLocation: SourceLocation = #_sourceLocation
    ) throws -> NSBitmapImageRep {
        let bitmap = try #require(NSBitmapImageRep(
            bitmapDataPlanes: nil, pixelsWide: 32, pixelsHigh: 32, bitsPerSample: 8, samplesPerPixel: 4, hasAlpha: true,
            isPlanar: false, colorSpaceName: .deviceRGB, bytesPerRow: 0, bitsPerPixel: 0
        ), sourceLocation: sourceLocation)

        bitmap.size = image.size
        NSGraphicsContext.saveGraphicsState()
        NSGraphicsContext.current = NSGraphicsContext(bitmapImageRep: bitmap)
        image.draw(in: NSRect(origin: .zero, size: image.size))
        NSGraphicsContext.restoreGraphicsState()
        return bitmap
    }

    // MARK: The lane

    /// The open menu shows every row's mark, which says what the row waits on, as it shows its words: macOS 27 hides a
    /// menu's images by default.
    @Test(.enabled(if: ShownItem.isReachable)) func theOpenMenuShowsEveryRowsMark() throws {
        let (menu, entries) = Self.menu(
            Self.working, Self.asking(away: false), Self.asking(away: true), Self.briefed(), Self.yourTurn
        )

        for place in entries.indices {
            #expect(try #require(ShownItem(menu, at: place)).showsImage, "row \(place)")
        }
    }

    /// So it shows Show's tick, its lane held empty beside the others, each command's symbol, and a warning's.
    @Test(.enabled(if: ShownItem.isReachable)) func theOpenMenuShowsShowsTickTheCommandsSymbolsAndAWarnings() throws {
        let sets: [(NSMenuItem) -> Void] = [
            { MenuWords.command($0, "Notch", MenuImages.tick(true)) },
            { MenuWords.command($0, "Nothing", MenuImages.tick(false)) },
            { MenuWords.command($0, "Settings…", MenuImages.symbol("gearshape")) },
            { MenuWords.warn($0, MenuBoard.unreadTitle, subtitle: "sitrep watch ended with status 1") },
        ]
        let menu = NSMenu()

        for set in sets {
            let item = NSMenuItem()

            set(item)
            menu.addItem(item)
        }
        for place in sets.indices {
            #expect(try #require(ShownItem(menu, at: place)).showsImage, "item \(place)")
        }
    }

    // MARK: Briefings

    /// Two asks waiting with three briefings, here or away.
    private static func briefed(away: Bool = false) -> Session {
        Session(
            id: "sr-nw0001", project: "Northwind", name: "Help desk redesign", kind: .needs, away: away,
            lines: ["k1", "k2"].map { Session.Line(ask: $0, title: "Approve the layout", since: 0) }, briefingsBeside: 3,
            sub: "Northwind"
        )
    }

    /// The briefings' count last, in the colour of their mark: its asks' quiet before it; dimmed on an away row, whose
    /// words are; and the highlight's ink under the pointer.
    @Test func aRowsBriefingsAreCountedLastInTheirColour() {
        let inks = { (session: Session, isHighlighted: Bool) -> (words: String?, landed: NSColor?) in
            let item = NSMenuItem()

            MenuWords.describe(item, session, now: 0, isHighlighted: isHighlighted)
            let title = item.attributedTitle

            return (title?.string, title.flatMap { words in
                words.attribute(.foregroundColor, at: words.length - 1, effectiveRange: nil) as? NSColor
            })
        }
        let here = inks(Self.briefed(), false), away = inks(Self.briefed(away: true), false)

        #expect(here.words == "Help desk redesign 2 3")
        #expect(here.landed == MenuImages.colour(of: .briefing))
        #expect(away.landed == MenuImages.colour(of: .briefing).withAlphaComponent(Away.dimming(true)))
        #expect(inks(Self.briefed(), true).landed == nil)
    }

    /// The colour alone says which count is which, so a row counting briefings has both in words in its tooltip, though
    /// its title is whole; a row counting none has a tooltip only where it is cut.
    @Test func aRowCountingBriefingsSaysSoInItsTooltip() {
        let tooltip = { (session: Session) in
            let item = NSMenuItem()

            MenuWords.describe(item, session, now: 0, isHighlighted: false)
            return item.toolTip
        }
        var without = Self.briefed()

        without.briefingsBeside = 0
        #expect(tooltip(Self.briefed()) == "Help desk redesign: 2 asks, 3 briefings\nNorthwind")
        #expect(tooltip(without) == nil)
    }

    // MARK: Read aloud

    /// What an item says to VoiceOver, as macOS answers it: the row in words, its time and the line under its title, set
    /// again with each of them, and as the pointer comes and goes.
    @Test func aRowReadsAloudInWordsWithItsTimeAndTheLineUnderIt() {
        let item = NSMenuItem()

        MenuWords.row(item, Self.briefed(), age: "4m", now: 0, isHighlighted: false)
        #expect(item.accessibilityTitle() == "Help desk redesign: 2 asks, 3 briefings, 4m, Northwind")
        MenuWords.time(item, Self.briefed(), age: "5m", now: 0)
        #expect(item.badge?.stringValue == "5m")
        #expect(item.accessibilityTitle() == "Help desk redesign: 2 asks, 3 briefings, 5m, Northwind")
        MenuWords.describe(item, Self.working, now: 0, isHighlighted: true)
        #expect(item.accessibilityTitle() == "\(Self.working.menuTitle(at: 0)), 5m, \(Sample.place)")
    }

    // MARK: The line under the title

    /// Set again with the words it has, as each move of the pointer sets the rows it leaves and reaches, a row's title
    /// is left alone: on macOS 26 a title set, even to the one it has, blanks the line under it in the menu as it
    /// shows, and the line set again as it was puts nothing back.
    @available(macOS 15, *)
    @Test func aRowSetAgainAsItWasKeepsItsTitle() {
        let item = Recorded()

        MenuWords.row(item, Self.asking(away: false), age: "1h", now: 0, isHighlighted: false)
        item.sets = []
        MenuWords.describe(item, Self.asking(away: false), now: 0, isHighlighted: true)
        #expect(item.sets == ["subtitle \(Sample.project)"])
    }

    /// A working row under the pointer takes its title's grey off, which sets its title: the line under it is taken
    /// off and put back after, so it shows again, at rest and under the pointer alike.
    @available(macOS 15, *)
    @Test func aRowWhoseTitleChangesHasItsLinePutBackAfter() {
        let item = Recorded()

        MenuWords.row(item, Self.working, age: "2m", now: 0, isHighlighted: false)
        item.sets = []
        MenuWords.describe(item, Self.working, now: 0, isHighlighted: true)
        #expect(item.sets == ["title", "subtitle nil", "subtitle \(Sample.place)"])
        #expect(item.subtitle == Sample.place)
    }

    /// The line under a row's title as the open menu shows it, in the view it makes for the row, kept as the row's
    /// time and arc are set again, each as an open menu passes it on, the two on the one row in the one pass: the
    /// status menu sets them while open and never sets the line again after. A title set, as the view is told of it,
    /// does blank the line, so the view read here is one that shows the loss.
    @Test(.enabled(if: ShownItem.isReachable)) func aRowsTimeAndArcSetAgainKeepTheLineUnderItsTitle() throws {
        let (menu, _) = Self.menu(Self.working, Self.asking(away: false))
        let shown = try #require(ShownItem(menu, at: 0))
        let item = try #require(menu.item(at: 0))

        #expect(shown.words.contains(Sample.place))
        for round in 0 ..< 3 {
            shown.set(item, badge: NSMenuItemBadge(string: "\(round)m"))
            shown.set(item, image: MenuImages.arc[round + 1])
        }
        #expect(shown.words.contains(Sample.place))
        shown.highlight(true)
        shown.set(item, image: MenuImages.arc[9])
        shown.highlight(false)
        #expect(shown.words.contains(Sample.place))

        shown.set(item, title: NSAttributedString(string: "Reading "))
        #expect(!shown.words.contains(Sample.place))
    }

    /// A menu item that notes each title and line under it set on it, in order.
    @available(macOS 15, *)
    private final class Recorded: NSMenuItem {
        var sets: [String] = []

        override var attributedTitle: NSAttributedString? {
            get { super.attributedTitle }
            set {
                sets.append("title")
                super.attributedTitle = newValue
            }
        }

        override var subtitle: String? {
            get { super.subtitle }
            set {
                sets.append("subtitle \(newValue ?? "nil")")
                super.subtitle = newValue
            }
        }
    }
}
