import AppKit
@testable import SitRep
@testable import SitRepCore
@testable import SitRepEdge
import SitRepPanel
import SitRepTestSupport
import Testing

/// The row's arrow and the asks panel in black, as Paper's boards E2, F, H3 and A2 draw them: the arrow soft on the
/// row's lift, lit #34343B with its chevron white, pointing away from the screen's edge, turned back while its asks
/// panel is open, turning in 0.2 seconds or at once under Reduce motion; the asks panel's black, its hairline and its
/// shadow, its page dots, its title and age, its answers' rows, their words alone, Claude's pick in lilac with its tag
/// after its words, each lighter under the pointer, a words ask with none, its foot's Explain and Open in Claude for
/// every ask, Explain fitting beside Snooze ▾, and Snooze ▾ only while Snooze offers a time; each answer's number in a
/// keycap at its right end while the panel holds the keys, its words wrapping alike with or without; and while an
/// answer is held, its row white with its check in its keycap's room, the countdown's arc half run out a second in, and
/// Undo. A multi-choice's options, as board A of "Multi-choice asks" draws them, each led by its box, empty or ticked,
/// the keys' focus lifting its row, its Send line under them, which gives way while its answer is held, its ticked
/// rows white and their boxes ink.
@MainActor
@Suite(.backstop)
struct AsksPanelDrawnTests {
    private static let soft: UInt32 = 0x98989F, white: UInt32 = 0xF5F5F7, faint: UInt32 = 0x5C5C63

    /// Whether the pixel under a point, as stored, is this colour, to within 3 levels of 8 bits in each channel.
    private static func shows(_ hex: UInt32, at point: CGPoint, in drawn: Drawn) -> Bool {
        drawn.stored(at: point).map { isClose($0, hex) } ?? false
    }

    /// Whether the brightest pixel in `rect`, as stored, is this colour: words' and strokes' full colour.
    private static func brightest(_ hex: UInt32, in rect: CGRect, of drawn: Drawn, within: CGFloat = 3) -> Bool {
        let step = 1 / drawn.scale
        let points = stride(from: rect.minY, to: rect.maxY, by: step).flatMap { y in
            stride(from: rect.minX, to: rect.maxX, by: step).map { CGPoint(x: $0, y: y) }
        }

        return points.compactMap(drawn.stored).max { $0.lightness < $1.lightness }.map { isClose($0, hex, within) }
            ?? false
    }

    /// Whether the darkest pixel in `rect`, as stored, is this colour: words' and strokes' full colour on white.
    private static func darkest(_ hex: UInt32, in rect: CGRect, of drawn: Drawn, within: CGFloat = 3) -> Bool {
        let step = 1 / drawn.scale
        let points = stride(from: rect.minY, to: rect.maxY, by: step).flatMap { y in
            stride(from: rect.minX, to: rect.maxX, by: step).map { CGPoint(x: $0, y: y) }
        }

        return points.compactMap(drawn.stored).min { $0.lightness < $1.lightness }.map { isClose($0, hex, within) }
            ?? false
    }

    /// A colour at an alpha out of 255 laid over an opaque one, as Core Animation lays a fill over what is under it.
    private static func over(_ hex: UInt32, _ alpha: UInt32, on base: UInt32) -> UInt32 {
        let a = Double(alpha) / 255

        return [16, 8, 0].reduce(0) { blended, shift in
            let top = Double(hex >> shift & 0xFF), under = Double(base >> shift & 0xFF)

            return blended | UInt32((a * top + (1 - a) * under).rounded()) << shift
        }
    }

    private static func isClose(_ colour: NSColor, _ hex: UInt32, _ within: CGFloat = 3) -> Bool {
        let wanted = [hex >> 16 & 0xFF, hex >> 8 & 0xFF, hex & 0xFF].map { CGFloat($0) }
        let got = [colour.redComponent, colour.greenComponent, colour.blueComponent].map { $0 * 255 }

        return zip(got, wanted).allSatisfy { abs($0 - $1) <= within }
    }

    // MARK: The row's arrow

    private static let row = CGSize(width: 344, height: 30)

    /// A Needs you row lifted under the pointer, its arrow unlit or lit, pointing right or left, turned or not.
    private static func arrowed(isLit: Bool, pointsLeft: Bool = false, isTurned: Bool = false) throws -> Drawn {
        let row = arrowRow()

        row.isHighlighted = true
        row.arrow = SessionRow.Arrow(isLit: isLit, pointsLeft: pointsLeft, isTurned: isTurned)
        return try Drawn(row.layer)
    }

    private static func arrowRow() -> SessionRow {
        let session = Session(
            id: "sr-nw0001", project: "Northwind", name: "Help desk redesign", kind: .needs, ask: "k1",
            title: "Thread replies, or keep them flat?", sub: "Northwind", since: 0
        )

        return SessionRow(session, size: Self.row)
    }

    private static var arrowBox: CGRect { RowArrow.box(in: row) }

    @Test func unlitTheArrowIsASoftChevronOnTheRowsLift() throws {
        let drawn = try Self.arrowed(isLit: false), box = Self.arrowBox

        #expect(Self.brightest(Self.soft, in: box, of: drawn))
        #expect(Self.shows(0x141416, at: CGPoint(x: box.minX + 4, y: box.midY), in: drawn))
    }

    @Test func litTheArrowIsFilledItsChevronWhite() throws {
        let drawn = try Self.arrowed(isLit: true), box = Self.arrowBox

        #expect(Self.brightest(Self.white, in: box, of: drawn))
        #expect(Self.shows(0x34343B, at: CGPoint(x: box.minX + 4, y: box.midY), in: drawn))
    }

    /// Its chevron's tip toward the asks panel: right on the left edge, left on the right.
    @Test func itsChevronPointsAwayFromTheEdge() throws {
        let right = try Self.arrowed(isLit: true), left = try Self.arrowed(isLit: true, pointsLeft: true)

        #expect(Self.tip(of: right, in: Self.arrowBox) == .right)
        #expect(Self.tip(of: left, in: RowArrow.box(in: Self.row, pointsLeft: true)) == .left)
    }

    /// Turned, while its asks panel is open, it points back the other way, on either edge: ‹ on the left, › on the
    /// right.
    @Test func turnedItsChevronPointsBack() throws {
        let right = try Self.arrowed(isLit: true, isTurned: true)
        let left = try Self.arrowed(isLit: true, pointsLeft: true, isTurned: true)

        #expect(Self.tip(of: right, in: Self.arrowBox) == .left)
        #expect(Self.tip(of: left, in: RowArrow.box(in: Self.row, pointsLeft: true)) == .right)
    }

    private enum Tip {
        case left, right
    }

    /// Which way the chevron drawn in a box points: the side of its middle it is brighter on.
    private static func tip(of drawn: Drawn, in box: CGRect) -> Tip {
        let light = { (dx: CGFloat) in drawn.pixel(at: CGPoint(x: box.midX + dx, y: box.midY))?.lightness ?? 0 }

        return light(1.5) > light(-1.5) ? .right : .left
    }

    /// On the right edge the arrow takes the dot's place at the row's left end, 26 by 26 on the dot's middle, the dot
    /// hidden while it shows, its time and its words where they were; on the left edge it takes the time's place, the
    /// dot showing.
    @Test func onTheRightEdgeTheArrowTakesTheDotsPlaceAndTheTimeStays() throws {
        let row = Self.arrowRow(), layout = SessionRowLayout(size: Self.row, project: 60)
        let dot = CGRect(x: layout.mark.x - 6, y: layout.mark.y - 6, width: 12, height: 12)
        let words = CGRect(x: layout.title.minX, y: 0, width: 80, height: Self.row.height)

        row.isHighlighted = true
        row.showAge(at: 4 * 60_000)

        let before = try Drawn(row.layer)

        row.arrow = SessionRow.Arrow(isLit: true, pointsLeft: true)

        let after = try Drawn(row.layer), box = try #require(row.arrowLayer?.box.frame)

        #expect(box == RowArrow.box(in: Self.row, pointsLeft: true))
        #expect(box.size == CGSize(width: 26, height: 26) && box.midX == layout.mark.x && box.midY == layout.mark.y)
        #expect(Double(layout.mark.x) == RowArrow.dotSlot)
        #expect(Self.shows(0x34343B, at: CGPoint(x: box.minX + 3, y: box.midY), in: after))
        let dotBefore = try before.brightest(in: dot), dotAfter = try after.brightest(in: dot)

        #expect(Self.isOrange(dotBefore) && !Self.isOrange(dotAfter))
        #expect(after.pixels(in: layout.age) == before.pixels(in: layout.age))
        #expect(after.pixels(in: words) == before.pixels(in: words))

        row.arrow = SessionRow.Arrow(isLit: true, pointsLeft: false)

        let dotLeftEdge = try Drawn(row.layer).brightest(in: dot)

        #expect(row.arrowLayer?.box.frame == Self.arrowBox)
        #expect(Self.isOrange(dotLeftEdge))
    }

    /// Whether a colour is the asks' orange, as a Needs you row's dot draws it, not the white, grey or black of the
    /// arrow and the row.
    private static func isOrange(_ colour: NSColor) -> Bool {
        colour.redComponent > 0.8 && colour.blueComponent < 0.5
    }

    /// The chevron's turns, as the render server runs them: half a turn in 0.2 seconds as its asks panel opens, and
    /// back as it closes, from where it showed; none under Reduce motion, nor as the arrow first shows turned.
    @Test func itTurnsInAFifthOfASecondOrAtOnceUnderReduceMotion() throws {
        let row = Self.arrowRow(), lit = SessionRow.Arrow(isLit: true, pointsLeft: false)
        let turning = { (row: SessionRow) in
            row.arrowLayer?.chevron.animation(forKey: SessionRow.turnKey) as? CABasicAnimation
        }

        row.arrow = SessionRow.Arrow(isLit: true, pointsLeft: false, isTurned: true)
        #expect(turning(row) == nil)
        row.arrow = lit
        let back = try #require(turning(row))

        #expect(back.keyPath == "transform.rotation.z" && back.duration == 0.2)
        #expect(back.fromValue as? Double == .pi && back.toValue as? Double == 0)

        let opening = Self.arrowRow()

        opening.arrow = lit
        opening.arrow = SessionRow.Arrow(isLit: true, pointsLeft: false, isTurned: true)
        #expect(turning(opening)?.fromValue as? Double == 0 && turning(opening)?.toValue as? Double == .pi)

        let still = Self.arrowRow()

        still.arrow = lit
        still.arrow = SessionRow.Arrow(isLit: true, pointsLeft: false, isTurned: true, turnsAtOnce: true)
        #expect(turning(still) == nil)
        #expect(still.arrowLayer?.chevron.value(forKeyPath: SessionRow.turnKey) as? Double == .pi)
    }

    // MARK: The asks panel

    private static let helpDesk = Session(
        id: "sr-nw0001", project: "Northwind", name: "Help desk redesign", kind: .needs, title: "", sub: "Northwind",
        since: 0
    )
    private static let choice = PanelAsk(
        id: "k1", title: "Thread replies, or keep them flat?", wants: .single, answers: ["Threaded", "Flat"],
        recommended: ["Threaded"],
        since: 0
    )
    private static let words = PanelAsk(id: "k1", title: "Say what an empty rota should read", wants: .words, since: 0)
    /// Claude's pick, long enough to wrap to a second line, its tag after its words there.
    private static let longPick = PanelAsk(
        id: "k1", title: "Thread replies, or keep them flat?", wants: .single,
        answers: ["Thread replies under the message they answer, folded after three", "Flat"],
        recommended: ["Thread replies under the message they answer, folded after three"], since: 0
    )
    /// Claude's pick's lilac, #B1B9F9: its row's fill at 20% and border at 36% over the black, and lifted 28% and 50%.
    private static let lilac: UInt32 = 0xB1B9F9, tag: UInt32 = 0x9AA2EE
    /// Where the asks panel stands in the picture, with room round it for its shadow.
    private static let margin = 40.0

    /// The asks panel drawn over grey, so its shadow shows, a second after `sending` was held where one is, its
    /// answers showing their keycaps where it has `keycaps`, its asks lying right to left where it `pointsLeft`, a
    /// multi-choice's rows `ticked` and the keys' `focus` on one of its stops.
    private static func drawn(
        _ ask: PanelAsk = choice, page: Int = 0, pages: Int = 2, sending: Sending? = nil, hover: AsksPart? = nil,
        offersSnooze: Bool = true, keycaps: Bool = false, pointsLeft: Bool = false, ticked: [Int] = [],
        focus: AsksPart? = nil
    ) throws -> (Drawn, AsksShown) {
        var asks = shown(
            ask, page: page, pages: pages, sending: sending, hover: hover, offersSnooze: offersSnooze, keycaps: keycaps,
            pointsLeft: pointsLeft
        )

        asks.ticked = ticked
        asks.focus = focus

        let layout = asks.layout
        let panel = AsksPanelLayer(), picture = CALayer()

        picture.frame = CGRect(x: 0, y: 0, width: layout.size.width + 2 * margin, height: layout.height + 2 * margin)
        panel.show(asks, mirror: .identity, now: 4 * 60_000 + (sending.map { $0.heldAt - 4 * 60_000 + 1000 } ?? 0))
        picture.addSublayer(panel.layer)
        return (try Drawn(picture, over: CGColor(srgbRed: 0.38, green: 0.38, blue: 0.38, alpha: 1)), asks)
    }

    /// The asks panel as shown in the picture, at its margin.
    private static func shown(
        _ ask: PanelAsk = choice, page: Int = 0, pages: Int = 2, sending: Sending? = nil, hover: AsksPart? = nil,
        offersSnooze: Bool = true, keycaps: Bool = false, pointsLeft: Bool = false
    ) -> AsksShown {
        let layout = AsksLayout(.ask(ask), measure: AsksMeasure.drawn, offersSnooze: offersSnooze)

        return AsksShown(
            row: "needs:sr-nw0001", session: helpDesk, item: .ask(ask), page: page,
            needs: Array(repeating: .ask, count: pages), layout: layout,
            frame: CGRect(origin: CGPoint(x: margin, y: margin), size: layout.size), sending: sending, hover: hover,
            keycaps: keycaps, pointsLeft: pointsLeft
        )
    }

    /// A box of the asks panel's own, in the picture.
    private static func placed(_ box: CGRect) -> CGRect {
        box.offsetBy(dx: margin, dy: margin)
    }

    /// The black, and its hairline, white at 15% over it.
    @Test func itIsThePanelsBlackWithAHairline() throws {
        let (drawn, asks) = try Self.drawn(), frame = asks.frame

        #expect(Self.shows(0x000000, at: CGPoint(x: frame.midX, y: frame.minY + 6), in: drawn))
        #expect(Self.shows(0x262626, at: CGPoint(x: frame.midX, y: frame.minY + 0.25), in: drawn))
    }

    /// A submenu's two shadows: 14 down blurred 36 at 65%, and 4 toward the list blurred 12 at 50%, across the other
    /// way on the right edge. Read off its layers, as `render(in:)` casts a shadow up where the screen casts it down.
    @Test(arguments: [false, true])
    func itCastsASubmenusShadowsTheSideOneTowardTheList(onTheRight: Bool) throws {
        let layout = AsksLayout(.ask(Self.choice), measure: AsksMeasure.drawn), panel = AsksPanelLayer()
        let asks = AsksShown(
            row: "needs:sr-nw0001", session: Self.helpDesk, item: .ask(Self.choice), page: 0, needs: [.ask, .ask],
            layout: layout, frame: CGRect(origin: .zero, size: layout.size), sending: nil, hover: nil
        )
        let mirror = onTheRight ? CGAffineTransform(a: -1, b: 0, c: 0, d: 1, tx: 800, ty: 0) : .identity

        panel.show(asks, mirror: mirror, now: 0)

        let shadows = try #require(panel.layer.sublayers).prefix(2)

        let toward = CGSize(width: onTheRight ? 4 : -4, height: 0)

        #expect(shadows.map(\.shadowOffset) == [CGSize(width: 0, height: 14), toward])
        #expect(shadows.map(\.shadowRadius) == [18, 6])
        #expect(shadows.map(\.shadowOpacity) == [Float(0xA6) / 255, Float(0x80) / 255])
    }

    @Test func itsTopLineNamesTheSessionAndItsDotsTheCurrentAskOrange() throws {
        let (drawn, asks) = try Self.drawn(page: 0, pages: 2), top = Self.placed(asks.layout.top)
        let current = CGPoint(x: top.maxX - 5 - 4 - 7, y: top.midY), other = CGPoint(x: top.maxX - 2.5, y: top.midY)

        let name = CGRect(x: top.minX, y: top.minY, width: 60, height: top.height)

        #expect(Self.brightest(Self.white, in: name, of: drawn))
        #expect(Self.shows(0xE9643D, at: current, in: drawn))
        #expect(Self.shows(0x3A3A40, at: other, in: drawn))
    }

    /// On the right edge the asks lie right to left, out from the notch: the first ask's dot, orange, at the dots'
    /// right end, nearest the notch, the second's to its left; the words keep their place.
    @Test func onTheRightEdgeTheFirstAsksDotIsAtTheRight() throws {
        let (drawn, asks) = try Self.drawn(page: 0, pages: 2, pointsLeft: true), top = Self.placed(asks.layout.top)
        let current = CGPoint(x: top.maxX - 7, y: top.midY), other = CGPoint(x: top.maxX - 14 - 4 - 2.5, y: top.midY)
        let name = CGRect(x: top.minX, y: top.minY, width: 60, height: top.height)

        #expect(Self.brightest(Self.white, in: name, of: drawn))
        #expect(Self.shows(0xE9643D, at: current, in: drawn))
        #expect(Self.shows(0x3A3A40, at: other, in: drawn))
    }

    @Test func oneAskHasNoDots() throws {
        let (drawn, asks) = try Self.drawn(pages: 1), top = Self.placed(asks.layout.top)

        #expect(Self.shows(0x000000, at: CGPoint(x: top.maxX - 2.5, y: top.midY), in: drawn))
    }

    @Test func itsTitleIsWhiteAndItsAgeFaint() throws {
        let (drawn, asks) = try Self.drawn()

        #expect(Self.brightest(Self.white, in: Self.placed(asks.layout.title), of: drawn))
        #expect(Self.brightest(Self.faint, in: Self.placed(asks.layout.age), of: drawn))
    }

    /// Each answer's row its words alone, white from 12 in, no number before them: Claude's pick filled #B1B9F9 at 20%
    /// and bordered at 36%, "  ·  Recommended" after its words in #9AA2EE; any other filled #1C1C1F, bordered #34343A.
    @Test func itsAnswersAreTheirWordsAloneThePickInLilacItsTagAfterThem() throws {
        let (drawn, asks) = try Self.drawn()
        let first = Self.placed(asks.layout.answers[0]), second = Self.placed(asks.layout.answers[1])
        let words = TextLine.width(AsksPanelParts.answerText("Threaded", colour: EdgeStyle.ink))
        let tag = CGRect(x: first.minX + 12 + words + 4, y: first.minY + 8, width: 100, height: 22)

        #expect(Self.shows(Self.over(Self.lilac, 0x33, on: 0), at: CGPoint(x: first.maxX - 20, y: first.midY), in: drawn))
        #expect(Self.shows(
            Self.over(Self.lilac, 0x5C, on: Self.over(Self.lilac, 0x33, on: 0)),
            at: CGPoint(x: first.midX, y: first.minY + 0.25), in: drawn
        ))
        #expect(Self.brightest(Self.tag, in: tag, of: drawn))
        #expect(Self.shows(0x1C1C1F, at: CGPoint(x: second.maxX - 20, y: second.midY), in: drawn))
        #expect(Self.shows(0x34343A, at: CGPoint(x: second.midX, y: second.minY + 0.25), in: drawn))
        #expect(Self.brightest(Self.white, in: CGRect(x: second.minX + 12, y: second.minY, width: 12, height: 38), of: drawn))
        #expect(Self.shows(0x1C1C1F, at: CGPoint(x: second.minX + 8, y: second.midY), in: drawn))
    }

    /// Under the pointer, Claude's pick brightens to 28% filled and 50% bordered; any other lightens to #26262A,
    /// bordered #46464D.
    @Test(arguments: [0, 1])
    func anAnswersRowLiftsUnderThePointer(row: Int) throws {
        let (drawn, asks) = try Self.drawn(hover: .answer(row)), box = Self.placed(asks.layout.answers[row])
        let fill = row == 0 ? Self.over(Self.lilac, 0x47, on: 0) : 0x26262A
        let border = row == 0 ? Self.over(Self.lilac, 0x80, on: fill) : 0x46464D

        #expect(Self.shows(fill, at: CGPoint(x: box.maxX - 20, y: box.midY), in: drawn))
        #expect(Self.shows(border, at: CGPoint(x: box.midX, y: box.minY + 0.25), in: drawn))
    }

    /// An answer past one line wraps to a second, its row grown to 54 round its two lines, both white, Claude's pick's
    /// tag after its words on the second.
    @Test func aLongAnswerWrapsToTwoLinesItsTagAfterItsWords() throws {
        let (drawn, asks) = try Self.drawn(Self.longPick), row = Self.placed(asks.layout.answers[0])
        let lines = AsksLayout.answerBoxes(in: row.size, lines: 2).map { $0.offsetBy(dx: row.minX, dy: row.minY) }
        let shown = AsksPanelParts.answerLines(0, of: asks).map(\.line)

        #expect(asks.layout.answerLines[0] == 2 && row.height == 54)
        #expect(shown.map(\.tag) == [nil, AsksPanelParts.pickTag])
        #expect(Self.brightest(Self.white, in: CGRect(x: lines[0].minX, y: lines[0].minY, width: 40, height: 18), of: drawn))
        #expect(Self.brightest(Self.white, in: CGRect(x: lines[1].minX, y: lines[1].minY, width: 40, height: 18), of: drawn))
        #expect(Self.brightest(Self.tag, in: CGRect(x: row.maxX - 140, y: lines[1].minY, width: 128, height: 18), of: drawn))
    }

    /// Lee switched every Snooze time off: the foot shows Ignore, Explain in Snooze ▾'s place, and Open in Claude,
    /// nothing between the last two.
    @Test func withNoSnoozeTimeOfferedItsFootHasNoSnooze() throws {
        let (offered, asks) = try Self.drawn(), (none, unsnoozed) = try Self.drawn(offersSnooze: false)
        let snooze = Self.placed(try #require(asks.layout.snooze)), layout = unsnoozed.layout
        let explain = try #require(layout.explain)
        let between = Self.placed(CGRect(
            x: explain.maxX, y: layout.foot.minY, width: layout.open.minX - explain.maxX,
            height: layout.foot.height
        )).insetBy(dx: 1, dy: 0)

        #expect(Self.brightest(Self.soft, in: snooze, of: offered))
        #expect(Self.brightest(Self.soft, in: Self.placed(explain), of: none))
        #expect(try #require(none.pixels(in: between).max { $0.lightness < $1.lightness }).lightness < 0.01)
    }

    /// Explain in the soft grey, as Ignore is, white under the pointer, as Ignore lights; and it fits, with Snooze ▾
    /// before it and Open in Claude after, across the 372 the asks panel is wide.
    @Test func explainIsSoftAsIgnoreIsAndWhiteUnderThePointer() throws {
        let (drawn, asks) = try Self.drawn(), (lit, _) = try Self.drawn(hover: .explain), layout = asks.layout
        let foot = try #require(layout.explain), explain = Self.placed(foot)

        #expect(Self.brightest(Self.soft, in: Self.placed(layout.ignore), of: drawn))
        #expect(Self.brightest(Self.soft, in: explain, of: drawn))
        #expect(Self.brightest(Self.white, in: explain, of: lit))
        #expect(try #require(layout.snooze).maxX < foot.minX && foot.maxX < layout.open.minX)
    }

    /// A words ask draws no row between its age and its foot: only the black, and its foot's Open in Claude.
    @Test func aWordsAskHasNoRowsAndItsFootsOpenInClaude() throws {
        let (drawn, asks) = try Self.drawn(Self.words, pages: 1), layout = asks.layout
        let gap = layout.foot.minY - layout.age.maxY
        let between = Self.placed(CGRect(x: layout.foot.minX, y: layout.age.maxY + 2, width: layout.foot.width, height: gap - 4))
        let open = Self.placed(layout.open)

        #expect(try #require(drawn.pixels(in: between).max { $0.lightness < $1.lightness }).lightness < 0.01)
        #expect(Self.shows(0x2C2C31, at: CGPoint(x: open.midX, y: open.minY + 0.25), in: drawn))
        #expect(Self.brightest(Self.white, in: open.insetBy(dx: 10, dy: 4), of: drawn))
    }

    @Test func openInClaudeIsAnOutlinedPill() throws {
        let (drawn, asks) = try Self.drawn(), open = Self.placed(asks.layout.open)

        #expect(Self.shows(0x2C2C31, at: CGPoint(x: open.midX, y: open.minY + 0.25), in: drawn))
        #expect(Self.brightest(Self.white, in: open.insetBy(dx: 10, dy: 4), of: drawn))
    }

    // MARK: Keycaps

    /// While the panel holds the keys, each answer's number in a keycap at its right end: #2C2C31, its number soft on
    /// it; without, the row's own fill there.
    @Test(arguments: [false, true])
    func withTheKeysEachAnswerShowsItsNumberInAKeycap(longPick: Bool) throws {
        let ask = longPick ? Self.longPick : Self.choice
        let (drawn, asks) = try Self.drawn(ask, keycaps: true), (bare, _) = try Self.drawn(ask)

        for index in asks.layout.answers.indices {
            let row = Self.placed(asks.layout.answers[index])
            let cap = AsksLayout.keycap(in: row.size, lines: asks.layout.answerLines[index])
                .offsetBy(dx: row.minX, dy: row.minY)
            let edge = CGPoint(x: cap.minX + 2, y: cap.midY)
            let fill = index == 0 ? Self.over(Self.lilac, 0x33, on: 0) : 0x1C1C1F

            #expect(Self.shows(0x2C2C31, at: edge, in: drawn))
            #expect(Self.brightest(Self.soft, in: cap.insetBy(dx: 4, dy: 4), of: drawn))
            #expect(Self.shows(fill, at: edge, in: bare))
            #expect(AsksPanelParts.answerRow(index, of: asks).number == index + 1)
        }
    }

    /// A row's words wrap alike whether its keycap shows, or its check, so nothing moves or wraps as they come and go.
    @Test func anAnswersWordsWrapAlikeWithKeycapsWithoutAndHeld() {
        let held = Sending(rows: [0], words: Self.longPick.answers[0], heldAt: 0, goesAt: 2000)
        let lines = [
            Self.shown(Self.longPick), Self.shown(Self.longPick, keycaps: true), Self.shown(Self.longPick, sending: held),
        ].map { asks in AsksPanelParts.answerLines(0, of: asks).map(\.line) }

        #expect(lines[0].count == 2)
        #expect(lines[1] == lines[0] && lines[2] == lines[0])
    }

    /// A keycap's number set at the keycap's middle, the slack words set whole take past it.
    @Test func aKeycapsNumberIsCentredInIt() {
        for number in 1 ... 9 {
            let digit = AsksPanelParts.keycapNumber(number), width = TextLine.width(digit.text)

            #expect(abs(digit.box.minX + width / 2 - AsksLayout.keycapSide / 2) < 1e-9)
            #expect(abs(digit.box.midY - AsksLayout.keycapSide / 2) < 1e-9)
        }
    }

    /// Only the first nine answers are numbered, `1` to `9`: a tenth shows no keycap.
    @Test func rowsPastNineShowNoKeycap() {
        let ask = PanelAsk(
            id: "k1", title: "Pick a shift", wants: .single, answers: (1 ... 10).map { "Shift \($0)" }, since: 0
        )
        let asks = Self.shown(ask, keycaps: true)

        #expect(asks.layout.answers.indices.map { AsksPanelParts.answerRow($0, of: asks).number }
            == (1 ... 9).map { $0 } + [nil])
    }

    // MARK: Sending

    /// "Sending Threaded", a second into its two: its row white, its words and its check in its keycap's room in ink,
    /// the arc run halfway round, from 12 o'clock to 6 down the right, the track bare on the left.
    @Test func aHeldAnswersRowIsWhiteAndItsCountdownHalfRunOutASecondIn() throws {
        let held = Sending(rows: [0], words: "Threaded", heldAt: 4 * 60_000, goesAt: 4 * 60_000 + 2000)
        let (drawn, asks) = try Self.drawn(sending: held)
        let row = Self.placed(asks.layout.answers[0]), ring = Self.placed(asks.layout.countdown)
        let check = AsksLayout.check(in: row.size, lines: 1).offsetBy(dx: row.minX, dy: row.minY)
        let cap = AsksLayout.keycap(in: row.size, lines: 1).offsetBy(dx: row.minX, dy: row.minY)
        let undo = Self.placed(asks.layout.undo)
        let right = CGRect(x: ring.midX + 3.5, y: ring.midY - 1, width: 2.5, height: 2)
        let left = CGRect(x: ring.midX - 6, y: ring.midY - 1, width: 2.5, height: 2)

        #expect(Self.shows(Self.white, at: CGPoint(x: row.minX + 36, y: row.minY + 4), in: drawn))
        #expect(check.midX == cap.midX && check.midY == cap.midY)
        #expect(Self.shows(Self.white, at: CGPoint(x: check.minX - 4, y: check.midY), in: drawn))
        #expect(try #require(drawn.pixels(in: check).min { $0.lightness < $1.lightness }).lightness < 0.5)
        #expect(Self.brightest(Self.white, in: Self.placed(asks.layout.sending), of: drawn))
        #expect(Self.brightest(Self.soft, in: right, of: drawn))
        #expect(Self.brightest(0x2C2C31, in: left, of: drawn))
        #expect(Self.shows(0x2C2C31, at: CGPoint(x: undo.midX, y: undo.minY + 0.25), in: drawn))
    }

    // MARK: A multi-choice

    private static let reports = PanelAsk(
        id: "k1", title: "Choose which reports the nightly export writes", wants: .multi,
        answers: ["Open tickets by queue", "Agent response times", "Customer satisfaction scores", "None of these"],
        recommended: ["Open tickets by queue", "Agent response times"], since: 0
    )

    /// A multi-choice option's box in the picture, on its row's first line.
    private static func tick(_ row: Int, of asks: AsksShown) -> CGRect {
        let box = Self.placed(asks.layout.answers[row])

        return AsksLayout.tick(in: box.size, lines: asks.layout.answerLines[row]).offsetBy(dx: box.minX, dy: box.minY)
    }

    /// Each option leads with its box, empty: bordered 1.5 in white at 32%, the row's fill inside; its words white
    /// from 38 in, past the box; Claude's picks in lilac still.
    @Test func eachOptionLeadsWithItsBoxEmpty() throws {
        let (drawn, asks) = try Self.drawn(Self.reports), box = Self.tick(2, of: asks)
        let row = Self.placed(asks.layout.answers[2]), pick = Self.placed(asks.layout.answers[1])

        let border = Self.over(0xFFFFFF, 0x52, on: 0x1C1C1F)

        #expect(Self.shows(border, at: CGPoint(x: box.minX + 0.75, y: box.midY), in: drawn))
        #expect(Self.shows(0x1C1C1F, at: CGPoint(x: box.midX, y: box.midY), in: drawn))
        #expect(Self.brightest(Self.white, in: CGRect(x: row.minX + 38, y: row.minY, width: 12, height: 38), of: drawn))
        #expect(Self.shows(0x1C1C1F, at: CGPoint(x: box.maxX + 4, y: row.midY), in: drawn))
        #expect(Self.shows(Self.over(Self.lilac, 0x33, on: 0), at: CGPoint(x: pick.maxX - 20, y: pick.midY), in: drawn))
    }

    /// Ticked, its box is filled white with an ink check, its row keeping its fill.
    @Test func aTickedBoxIsWhiteWithAnInkCheck() throws {
        let (drawn, asks) = try Self.drawn(Self.reports, ticked: [2]), box = Self.tick(2, of: asks)
        let row = Self.placed(asks.layout.answers[2])

        #expect(Self.shows(Self.white, at: CGPoint(x: box.minX + 2, y: box.midY), in: drawn))
        #expect(Self.darkest(0x111113, in: box, of: drawn))
        #expect(Self.shows(0x1C1C1F, at: CGPoint(x: row.maxX - 20, y: row.midY), in: drawn))
    }

    /// Held, its ticked rows turn white, their boxes ink with a white check, no check in the keycap's room; the rest
    /// keep their look.
    @Test func heldItsTickedRowsTurnWhiteTheirBoxesInk() throws {
        let held = Sending(rows: [0, 2], words: "Open tickets by queue, Customer…", heldAt: 0, goesAt: 2000)
        let (drawn, asks) = try Self.drawn(Self.reports, sending: held, ticked: [0, 2])
        let row = Self.placed(asks.layout.answers[2]), box = Self.tick(2, of: asks)
        let rest = Self.placed(asks.layout.answers[3])
        let keycap = AsksLayout.check(in: row.size, lines: 1).offsetBy(dx: row.minX, dy: row.minY)

        #expect(Self.shows(Self.white, at: CGPoint(x: row.maxX - 60, y: row.midY), in: drawn))
        #expect(Self.shows(0x111113, at: CGPoint(x: box.minX + 2, y: box.midY), in: drawn))
        #expect(Self.brightest(Self.white, in: box.insetBy(dx: 3, dy: 3), of: drawn))
        #expect(Self.shows(Self.white, at: CGPoint(x: keycap.midX, y: keycap.midY), in: drawn))
        #expect(Self.shows(0x1C1C1F, at: CGPoint(x: rest.maxX - 20, y: rest.midY), in: drawn))
    }

    /// The Send line: `Choose any` faint and Send outlined, its word faint, with nothing ticked; `2 chosen` soft and
    /// Send filled white once something is, `Send 2` in ink, its key after it while the panel holds the keys.
    @Test(arguments: [false, true])
    func theSendLineSaysWhatIsChosen(keys: Bool) throws {
        let (none, empty) = try Self.drawn(Self.reports, keycaps: keys)
        let (two, ticked) = try Self.drawn(Self.reports, keycaps: keys, ticked: [0, 2])
        let chosen = Self.placed(try #require(empty.layout.chosen))
        let outlined = Self.placed(try #require(empty.layout.sendPill(ticked: 0, keys: keys)))
        let filled = Self.placed(try #require(ticked.layout.sendPill(ticked: 2, keys: keys)))
        let words = CGRect(x: chosen.minX, y: chosen.minY, width: 60, height: chosen.height)

        #expect(Self.brightest(Self.faint, in: words, of: none))
        #expect(Self.shows(0x2C2C31, at: CGPoint(x: outlined.midX, y: outlined.minY + 0.25), in: none))
        #expect(Self.brightest(Self.faint, in: outlined.insetBy(dx: 4, dy: 4), of: none))
        #expect(Self.brightest(Self.soft, in: words, of: two))
        #expect(Self.shows(Self.white, at: CGPoint(x: filled.minX + 6, y: filled.midY), in: two))
        #expect(Self.darkest(0x111113, in: filled.insetBy(dx: 12, dy: 6), of: two))
        #expect(keys == !Self.darkest(Self.white, in: AsksPanelParts.sendWords(2, in: filled.size).keys
            .offsetBy(dx: filled.minX, dy: filled.minY).intersection(filled.insetBy(dx: 4, dy: 4)), of: two))
    }

    /// The keys' focus lifts its option as the hover does, and the hover lifts none past it while the focus shows.
    @Test func theFocusLiftsItsOptionAsTheHoverDoes() throws {
        let (drawn, asks) = try Self.drawn(Self.reports, hover: .answer(3), keycaps: true, focus: .answer(2))
        let focused = Self.placed(asks.layout.answers[2]), hovered = Self.placed(asks.layout.answers[3])

        #expect(Self.shows(0x26262A, at: CGPoint(x: focused.maxX - 60, y: focused.midY), in: drawn))
        #expect(Self.shows(0x1C1C1F, at: CGPoint(x: hovered.maxX - 60, y: hovered.midY), in: drawn))
    }

    /// While an answer is held, the Send line gives way: black where its words and Send stood.
    @Test func whileHeldTheSendLineGivesWay() throws {
        let held = Sending(rows: [0], words: "Open tickets by queue", heldAt: 0, goesAt: 2000)
        let (drawn, asks) = try Self.drawn(Self.reports, sending: held, ticked: [0])
        let line = Self.placed(try #require(asks.layout.send))

        #expect(Self.brightest(0x000000, in: line, of: drawn))
    }

    // MARK: Sliding

    private static let approve = PanelAsk(
        id: "k2", title: "Review Tickets & Replies, round 1", wants: .yes, answers: ["Approve"], since: 0
    )

    /// The choice slid halfway to the yes beside it, drawn over grey, the asks lying right to left where it
    /// `pointsLeft`.
    private static func slidHalfway(sending: Sending? = nil, pointsLeft: Bool = false) throws -> (Drawn, AsksShown) {
        let layout = AsksLayout(.ask(choice), measure: AsksMeasure.drawn)
        let beside = AsksShown.Beside(
            page: 1, item: .ask(approve), layout: AsksLayout(.ask(approve), measure: AsksMeasure.drawn), sending: nil
        )
        var asks = AsksShown(
            row: "needs:sr-nw0001", session: helpDesk, item: .ask(choice), page: 0, needs: [.ask, .ask],
            layout: layout, frame: .zero, sending: sending, hover: nil, slid: AsksLayout.width / 2, beside: beside,
            pointsLeft: pointsLeft
        )

        asks.stand(besideRowAt: margin + AsksLayout.above, front: margin + AsksLayout.overlap, on: Stage(
            height: 1000, visibleTop: 0, visibleBottom: 1000, notchY: 500
        ))

        let panel = AsksPanelLayer(), picture = CALayer()

        picture.frame = CGRect(x: 0, y: 0, width: asks.frame.width + 2 * margin, height: 600)
        panel.show(asks, mirror: .identity, now: 4 * 60_000)
        picture.addSublayer(panel.layer)
        return (try Drawn(picture, over: CGColor(srgbRed: 0.38, green: 0.38, blue: 0.38, alpha: 1)), asks)
    }

    /// Halfway to the ask beside, the ask's own page has slid half the asks panel's width out on one side, and the
    /// ask beside half in on the other, cut at the asks panel's edge under its hairline; the top line stays, its two
    /// dots each half wide and half orange; it is as tall as halfway between the two asks, its foot unmoved across
    /// at its bottom, over a band of black the taller ask's answers pass under.
    @Test func halfwayBothAsksShowClippedToItsShape() throws {
        let (drawn, asks) = try Self.slidHalfway(), half = AsksLayout.width / 2, frame = asks.frame
        let beside = try #require(asks.beside), risen = frame.height - asks.layout.height
        let flat = Self.placed(asks.layout.answers[1]), approve = Self.placed(beside.layout.answers[0])
        let top = Self.placed(asks.layout.top), dots = asks.dots.map(Self.placed)
        let open = Self.placed(asks.layout.open).offsetBy(dx: 0, dy: risen)

        #expect(abs(frame.height - (asks.layout.height + beside.layout.height) / 2) < 1e-9)
        #expect(Self.shows(0x1C1C1F, at: CGPoint(x: flat.maxX - 20 - half, y: flat.minY + 8), in: drawn))
        #expect(Self.shows(0x000000, at: CGPoint(x: flat.maxX - 20 - half, y: flat.midY + 3), in: drawn))
        #expect(Self.shows(0x2C2C31, at: CGPoint(x: open.midX, y: open.minY + 0.25), in: drawn))
        #expect(Self.brightest(Self.white, in: open.insetBy(dx: 10, dy: 4), of: drawn))
        #expect(Self.shows(0x1C1C1F, at: CGPoint(x: approve.minX + 120 + half, y: approve.midY), in: drawn))
        #expect(Self.shows(
            Self.over(0xFFFFFF, 0x26, on: 0x1C1C1F), at: CGPoint(x: frame.maxX - 0.25, y: approve.midY), in: drawn
        ))
        #expect(!Self.shows(0x1C1C1F, at: CGPoint(x: frame.maxX + 2, y: approve.midY), in: drawn))
        #expect(Self.brightest(Self.white, in: CGRect(x: top.minX, y: top.minY, width: 60, height: top.height), of: drawn))
        #expect(dots.map(\.width) == [9.5, 9.5])
        #expect(dots.allSatisfy { Self.shows(0x924F3F, at: CGPoint(x: $0.midX, y: $0.midY), in: drawn) })
    }

    /// On the right edge, where the asks lie right to left, halfway to the next ask the ask's own page has slid half
    /// the asks panel's width out to the right, toward the notch, and the next ask half in from the left; the dots
    /// pass the wide one leftward.
    @Test func onTheRightEdgeTheNextAskSlidesInFromTheLeft() throws {
        let (drawn, asks) = try Self.slidHalfway(pointsLeft: true), half = AsksLayout.width / 2, frame = asks.frame
        let beside = try #require(asks.beside)
        let flat = Self.placed(asks.layout.answers[1]), approve = Self.placed(beside.layout.answers[0])
        let dots = asks.dots.map(Self.placed)

        #expect(Self.shows(0x1C1C1F, at: CGPoint(x: flat.minX + 20 + half, y: flat.minY + 8), in: drawn))
        #expect(Self.shows(0x000000, at: CGPoint(x: flat.minX + 20 + half, y: flat.midY + 3), in: drawn))
        #expect(Self.shows(0x1C1C1F, at: CGPoint(x: approve.maxX - 120 - half, y: approve.midY), in: drawn))
        #expect(!Self.shows(0x1C1C1F, at: CGPoint(x: frame.minX - 2, y: approve.midY), in: drawn))
        #expect(dots[0].minX > dots[1].maxX)
        #expect(dots.allSatisfy { Self.shows(0x924F3F, at: CGPoint(x: $0.midX, y: $0.midY), in: drawn) })
    }

    /// Where one of the two asks has an answer held, its sending line cross-fades with the other's foot as the slide
    /// goes: halfway, Open in Claude's outline, where Undo's is not, shows at half.
    @Test func halfwayASendingLineIsHalfFadedIntoTheOthersFoot() throws {
        let held = Sending(rows: [0], words: "Threaded", heldAt: 4 * 60_000, goesAt: 4 * 60_000 + 2000)
        let (drawn, asks) = try Self.slidHalfway(sending: held), risen = asks.frame.height - asks.layout.height
        let open = Self.placed(asks.layout.open).offsetBy(dx: 0, dy: risen)

        #expect(open.minX + 20 < Self.placed(asks.layout.undo).minX)
        #expect(Self.shows(
            Self.over(0x2C2C31, 0x80, on: 0), at: CGPoint(x: open.minX + 20, y: open.minY + 0.25), in: drawn
        ))
    }

    /// It shows, moves and closes at once, as a submenu does: nothing it changes asks for an animation, which Core
    /// Animation does only outside a transaction that turns them off.
    @Test func itShowsAndClosesAtOnce() {
        let layout = AsksLayout(.ask(Self.choice), measure: AsksMeasure.drawn), panel = AsksPanelLayer()
        let asks = AsksShown(
            row: "needs:sr-nw0001", session: Self.helpDesk, item: .ask(Self.choice), page: 0, needs: [.ask, .ask],
            layout: layout, frame: CGRect(origin: .zero, size: layout.size), sending: nil, hover: nil
        )
        let asked = ActionsAsked()

        panel.layer.delegate = asked
        panel.show(asks, mirror: .identity, now: 0)
        panel.show(nil, mirror: .identity, now: 0)

        #expect(panel.layer.isHidden)
        #expect(asked.keys.isEmpty)
    }
}

/// The changes a layer asked its delegate for an animation for, by their keys.
private final class ActionsAsked: NSObject, CALayerDelegate {
    private(set) var keys: [String] = []

    func action(for layer: CALayer, forKey event: String) -> CAAction? {
        keys.append(event)
        return nil
    }
}
