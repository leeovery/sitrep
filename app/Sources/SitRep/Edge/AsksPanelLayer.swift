import AppKit
import SitRepEdge
import SitRepPanel

/// The asks panel in black (Paper's boards F and H3; DESIGN, "Answering from the panel"): the panel's black, 372 wide,
/// its corners 24, a hairline round it and a submenu's shadow, over the list's front; its top line, the session's name
/// and project and its page dots; the ask's title and its age; its answers' rows, Claude's pick first in lilac, none
/// for an ask Lee answers in Claude, numbered in keycaps while the panel holds the keys, a multi-choice's each led by
/// its box, with its Send line under them; and its foot, Ignore, Snooze ▾, Explain and Open in Claude, or, while an
/// answer of its ask is held, the sending line, its ring counting down the two seconds and Undo. A briefing's page is
/// drawn alike, what is its own by `BriefingPage`. It appears at once, as a Mac submenu does, and is drawn again only
/// as what it shows changes; a frame moves it with its row. As its asks slide (DESIGN, "Paging"), the ask's own page,
/// its title, age and answers, slides across with the ask beside it, clipped to its shape; its frame, its top line and
/// its foot stay, its dots and its height following the slide, its foot at its bottom.
@MainActor
final class AsksPanelLayer {
    let layer = CALayer()

    private var shown: AsksShown?
    /// What it was last drawn from beyond `shown`: the edge it opens from, and its ask's age as worded.
    private var drawnFor: (pointsLeft: Bool, asked: String)?
    private var scale: CGFloat = 1
    /// What of the parts last drawn moves as its asks slide.
    private var sliding: Sliding?

    /// What moves as its asks slide: its shadows, its black and its hairline, as tall as it is; its page dots; its
    /// asks' pages across, clipped to its shape, the ask shown's and the one beside it; and its foot at its bottom,
    /// over a band of its black the pages pass under, what differs of the foot of the ask beside cross-fading with it
    /// (`AsksShown.footChange`), and what the two share, its ends, standing as it is.
    private struct Sliding {
        let shadows: [CALayer]
        let grounds: [CALayer]
        let dots: CALayer
        let clip: CALayer
        let page: CALayer
        let beside: CALayer?
        let band: CALayer
        let footEnds: CALayer?
        let foot: CALayer
        let besideFoot: CALayer?
    }

    init() {
        layer.isHidden = true
    }

    /// The asks panel as the frame shows it, through the edge's mirror, its age and countdown as of `now` on the wall
    /// clock; hidden while it is closed. It shows, moves and closes at once, as a submenu does.
    func show(_ asks: AsksShown?, mirror: CGAffineTransform, now: Double) {
        still { place(asks, mirror: mirror, now: now) }
    }

    private func place(_ asks: AsksShown?, mirror: CGAffineTransform, now: Double) {
        guard let asks else {
            layer.isHidden = true
            shown = nil
            return
        }

        let pointsLeft = mirror.a < 0, asked = asks.item.ageText(at: now)

        layer.isHidden = false
        layer.frame = asks.frame.applying(mirror)
        if asks.unplaced != shown?.unplaced || drawnFor?.pointsLeft != pointsLeft || drawnFor?.asked != asked {
            let parts = Self.parts(of: asks, pointsLeft: pointsLeft, now: now)

            layer.sublayers = parts.layers
            sliding = parts.sliding
            rescale(layer, to: scale)
        }
        sliding.map { Self.slide($0, as: asks) }
        shown = asks
        drawnFor = (pointsLeft, asked)
    }

    /// What moves as its asks slide, moved as far as they have: its ground as tall as it is, its ask's page and the
    /// one beside it across, its foot at its bottom, faded as far as a foot beside it has come in, and its dots.
    private static func slide(_ sliding: Sliding, as asks: AsksShown) {
        let bounds = CGRect(origin: .zero, size: asks.frame.size), height = bounds.height
        let band = asks.layout.height - asks.layout.foot.minY + AsksLayout.between

        for ground in sliding.grounds + [sliding.clip] {
            ground.frame = bounds
        }
        for shadow in sliding.shadows {
            shadow.shadowPath = outline(bounds)
        }
        sliding.page.frame.origin.x = asks.pageX
        sliding.beside?.frame.origin.x = asks.besideX
        sliding.band.frame = CGRect(x: 0, y: height - band, width: bounds.width, height: band)
        sliding.footEnds?.frame.origin.y = height - asks.layout.height
        sliding.foot.frame.origin.y = height - asks.layout.height
        sliding.foot.opacity = sliding.besideFoot == nil ? 1 : Float(1 - asks.share)
        sliding.besideFoot?.frame.origin.y = height - (asks.beside?.layout.height ?? 0)
        sliding.besideFoot?.opacity = Float(asks.share)
        sliding.dots.sublayers = dots(asks)
    }

    func rescaled(to scale: CGFloat) {
        self.scale = scale
        rescale(layer, to: scale)
    }

    /// Everything it draws, from the back: its shadows, its black, its top line and its dots, its asks' pages and its
    /// foot over them, and its hairline over all, so a page sliding past its edge never covers it; and what of them
    /// moves as its asks slide. The ask beside has a foot of its own only where it differs, and only as far as it does.
    private static func parts(
        of asks: AsksShown, pointsLeft: Bool, now: Double
    ) -> (layers: [CALayer], sliding: Sliding) {
        let shadows = Self.shadows(pointsLeft: pointsLeft), body = Self.body(), rim = Self.rim()
        let dots = CALayer(), clip = CALayer()
        let beside = asks.shownBeside, band = rounded(.zero, 0, fill: EdgeStyle.black)
        let change = asks.footChange, fading = change == .middle ? footMiddle : { foot($0, at: now) }
        let sliding = Sliding(
            shadows: shadows, grounds: shadows + [body, rim], dots: dots, clip: clip, page: page(asks, at: now),
            beside: beside.map { page($0, at: now) }, band: band,
            footEnds: change == .middle ? footLayer(asks, footEnds) : nil, foot: footLayer(asks, fading),
            besideFoot: change == .none ? nil : beside.map { footLayer($0, fading) }
        )

        clip.cornerRadius = AsksLayout.radius
        clip.masksToBounds = true
        clip.sublayers = [sliding.page] + [sliding.beside, band, sliding.besideFoot, sliding.foot, sliding.footEnds]
            .compactMap { $0 }
        return (shadows + [body] + top(asks) + [dots, clip, rim], sliding)
    }

    /// An ask's page, as wide as it and as tall as its ask: its title and age, its answers' rows, and a multi-choice's
    /// Send line; a briefing's with what is its own.
    private static func page(_ asks: AsksShown, at now: Double) -> CALayer {
        let page = CALayer()

        page.frame = CGRect(origin: .zero, size: asks.layout.size)
        page.sublayers = ask(asks, at: now) + asks.layout.answers.indices.map { answer($0, of: asks) }
            + sendLine(asks) + BriefingPage.layers(asks)
        return page
    }

    /// An ask's foot, or a part of it, in a layer as big as its ask, for its foot to stand at its bottom however tall
    /// it is.
    private static func footLayer(_ asks: AsksShown, _ drawn: (AsksShown) -> [CALayer]) -> CALayer {
        let foot = CALayer()

        foot.frame = CGRect(origin: .zero, size: asks.layout.size)
        foot.sublayers = drawn(asks)
        return foot
    }

    /// Its outline in its own frame, its corners rounded.
    private static func outline(_ bounds: CGRect) -> CGPath {
        CGPath(roundedRect: bounds, cornerWidth: AsksLayout.radius, cornerHeight: AsksLayout.radius, transform: nil)
    }

    /// Its two shadows (`AsksShadow`), each a black of its shape casting it, under the body.
    private static func shadows(pointsLeft: Bool) -> [CALayer] {
        AsksShadow.casts(pointsLeft: pointsLeft).map { cast in
            let shadow = rounded(.zero, AsksLayout.radius, fill: EdgeStyle.black)

            shadow.shadowColor = EdgeStyle.black
            shadow.shadowOpacity = Float(cast.opacity)
            shadow.shadowRadius = cast.radius
            shadow.shadowOffset = cast.offset
            return shadow
        }
    }

    private static func body() -> CALayer {
        rounded(.zero, AsksLayout.radius, fill: EdgeStyle.black)
    }

    /// Its hairline, white at 15%.
    private static func rim() -> CALayer {
        let rim = rounded(.zero, AsksLayout.radius, fill: nil)

        rim.borderWidth = 1
        rim.borderColor = EdgeStyle.asksBorder
        return rim
    }

    /// The top line's words: the session's name and its project faint.
    private static func top(_ asks: AsksShown) -> [CALayer] {
        let top = AsksPanelParts.top(asks)

        return [
            TextLine(TextLine.text(asks.session.name, EdgeStyle.asksName, EdgeStyle.ink), in: top.name),
            TextLine(TextLine.text(asks.session.project, EdgeStyle.sub, EdgeStyle.ink3), in: top.project),
        ]
    }

    /// Its page dots as far as its asks have slid, the current one in the colour of what its page waits for, an ask's
    /// orange or a briefing's own, and as the wide one passes to the next, each as much of it as it is current.
    private static func dots(_ asks: AsksShown) -> [CALayer] {
        AsksPanelParts.dots(asks).map { dot in
            rounded(
                dot.box, AsksPanelParts.dotRadius,
                fill: blend(EdgeStyle.dot, EdgeStyle.colour(of: dot.need), dot.current)
            )
        }
    }

    /// A colour this share of the way to another, in the first's colour space.
    private static func blend(_ from: CGColor, _ to: CGColor, _ share: Double) -> CGColor {
        guard let space = from.colorSpace, let ends = from.components, let others = to.converted(
            to: space, intent: .defaultIntent, options: nil
        )?.components, ends.count == others.count else {
            return share < 0.5 ? from : to
        }

        return CGColor(colorSpace: space, components: zip(ends, others).map { $0 + ($1 - $0) * share }) ?? to
    }

    /// The ask's title, wrapped to its lines, and under it how long ago it was asked.
    private static func ask(_ asks: AsksShown, at now: Double) -> [CALayer] {
        let lines = AsksPanelParts.titleLines(asks, colour: EdgeStyle.ink).map { TextLine($0.text, in: $0.box) }
        let asked = TextLine.text(asks.item.ageText(at: now), EdgeStyle.sub, EdgeStyle.ink3)

        return lines + [TextLine(asked, in: asks.layout.age)]
    }

    /// An answer's row (Paper's board H3): its words alone, on up to two lines, Claude's pick filled and bordered in
    /// lilac with "Recommended" after its words, any other in the panel's greys; each lighter under the pointer or the
    /// keys' focus; a multi-choice's led by its box (board A of "Multi-choice asks"); its number in a keycap at its
    /// right end while the panel holds the keys; white while it is the answer held, its words in ink, and a check in
    /// its keycap's room, or in its box.
    private static func answer(_ index: Int, of asks: AsksShown) -> CALayer {
        let shows = AsksPanelParts.answerRow(index, of: asks), lines = asks.layout.answerLines[index]
        let row = rounded(asks.layout.answers[index], AsksLayout.answerRadius, fill: nil)
        let ground = Self.ground(shows)

        row.borderWidth = 1
        row.backgroundColor = ground.fill
        row.borderColor = ground.border
        for (line, box) in AsksPanelParts.answerLines(index, of: asks) {
            row.addSublayer(Self.line(line, in: box, isHeld: shows.isHeld))
        }
        if let ticked = shows.ticked {
            tick(ticked, isHeld: shows.isHeld, in: row.bounds.size, lines: lines).forEach(row.addSublayer)
        } else if shows.isHeld {
            row.addSublayer(check(in: row.bounds.size, lines: lines))
        }
        if !shows.isHeld, let number = shows.number {
            row.addSublayer(keycap(number, in: AsksLayout.keycap(in: row.bounds.size, lines: lines)))
        }
        return row
    }

    /// A multi-choice option's box: empty, its border white at 32%; ticked, filled white with an ink check; on the
    /// answer held, filled ink with a white check.
    private static func tick(_ ticked: Bool, isHeld: Bool, in row: CGSize, lines: Int) -> [CALayer] {
        let tick = AsksPanelParts.tick(in: row, lines: lines)
        let box = rounded(tick.box, AsksLayout.tickRadius, fill: nil)

        guard ticked else {
            box.borderWidth = AsksLayout.tickBorder
            box.borderColor = EdgeStyle.tickBorder
            return [box]
        }

        box.backgroundColor = isHeld ? EdgeStyle.onWhite : EdgeStyle.ink
        return [
            box,
            stroked(
                tick.path, in: tick.check, colour: isHeld ? EdgeStyle.ink : EdgeStyle.onWhite,
                width: AsksPanelParts.checkWidth
            ),
        ]
    }

    /// A multi-choice's Send line, while no answer to it is held: `Choose any` faint with nothing ticked, else
    /// `2 chosen` soft; and Send, outlined with its word faint while nothing is ticked, else filled white reading
    /// `Send 2` in ink, its key after in ink at 45% while the panel holds the keys, ringed under the pointer or the
    /// keys' focus.
    private static func sendLine(_ asks: AsksShown) -> [CALayer] {
        let layout = asks.layout, ticked = asks.ticked.count

        guard asks.sending == nil, let chosen = layout.chosen,
              let box = layout.sendPill(ticked: ticked, keys: asks.keycaps)
        else {
            return []
        }

        let words = TextLine.text(
            AsksLayout.chosenWords(ticked), EdgeStyle.asksFootPlain, ticked == 0 ? EdgeStyle.ink3 : EdgeStyle.ink2
        )

        return [TextLine(words, in: chosen)]
            + sendPill(box, ticked: ticked, keys: asks.keycaps, lit: asks.lifts(.send))
    }

    /// Send's pill, and while it is lit, a ring round it, 3 out, in the empty box's border: a white pill has no
    /// lighter fill to lift to.
    private static func sendPill(_ box: CGRect, ticked: Int, keys: Bool, lit: Bool) -> [CALayer] {
        let at = AsksPanelParts.sendWords(ticked, in: box.size), label = AsksLayout.sendLabel(ticked)

        guard ticked > 0 else {
            let pill = pill(box, lit: false)

            pill.addSublayer(TextLine(TextLine.text(label, EdgeStyle.asksFoot, EdgeStyle.ink3), in: at.words))
            return [pill]
        }

        let pill = rounded(box, AsksLayout.pillRadius, fill: EdgeStyle.ink), out = Self.ringOut
        let ring = rounded(box.insetBy(dx: -out, dy: -out), AsksLayout.pillRadius + out, fill: nil)

        pill.addSublayer(TextLine(TextLine.text(label, EdgeStyle.asksFoot, EdgeStyle.onWhite), in: at.words))
        if keys {
            let key = TextLine.text(AsksLayout.sendKeys, EdgeStyle.asksFoot, EdgeStyle.sendKeys)

            pill.addSublayer(TextLine(key, in: at.keys))
        }
        ring.borderWidth = AsksLayout.tickBorder
        ring.borderColor = EdgeStyle.tickBorder
        return lit ? [ring, pill] : [pill]
    }

    private static let ringOut = 3.0

    /// An answer's row's fill and border.
    private static func ground(_ shows: AsksPanelParts.AnswerRow) -> (fill: CGColor, border: CGColor) {
        switch (shows.ground, shows.isPick) {
        case (.held, _): (EdgeStyle.ink, EdgeStyle.ink)
        case (.lifted, true): (EdgeStyle.pickLifted, EdgeStyle.pickLiftedBorder)
        case (.lifted, false): (EdgeStyle.answerLifted, EdgeStyle.answerLiftedBorder)
        case (.filled, true): (EdgeStyle.pick, EdgeStyle.pickBorder)
        case (.filled, false): (EdgeStyle.answer, EdgeStyle.answerBorder)
        }
    }

    /// One line of an answer's words, white, or ink on the held row, and its pick's tag after them in lilac, or in ink
    /// at half on the held row.
    private static func line(_ line: AsksPanelParts.AnswerLine, in box: CGRect, isHeld: Bool) -> TextLine {
        let text = AsksPanelParts.answerText(line.words, colour: isHeld ? EdgeStyle.onWhite : EdgeStyle.ink)
        let tagColour = isHeld ? EdgeStyle.onWhite.copy(alpha: 0.5) ?? EdgeStyle.onWhite : EdgeStyle.pickTag

        guard let tag = line.tag else {
            return TextLine(text, in: box)
        }

        text.append(TextLine.text(tag, EdgeStyle.asksNote, tagColour))
        return TextLine(text, in: box)
    }

    /// The held answer's check, in ink, in its keycap's room.
    private static func check(in row: CGSize, lines: Int) -> CALayer {
        let check = AsksPanelParts.check(in: row, lines: lines)

        return stroked(check.path, in: check.box, colour: EdgeStyle.onWhite, width: AsksPanelParts.checkWidth)
    }

    /// An answer's keycap, its number soft on it.
    private static func keycap(_ number: Int, in box: CGRect) -> CALayer {
        let cap = rounded(box, AsksLayout.keycapRadius, fill: EdgeStyle.keycap)
        let digit = AsksPanelParts.keycapNumber(number)

        cap.addSublayer(TextLine(digit.text, in: digit.box))
        return cap
    }

    /// The foot: Ignore, Snooze ▾, Explain and Open in Claude; while its ask's answer is held, the sending line in its
    /// place.
    private static func foot(_ asks: AsksShown, at now: Double) -> [CALayer] {
        asks.sending.map { sendingLine($0, asks, at: now) } ?? footEnds(asks) + footMiddle(asks)
    }

    /// The foot's ends, every page's: Ignore and Open in Claude.
    private static func footEnds(_ asks: AsksShown) -> [CALayer] {
        [
            footWords(AsksLayout.ignoreWords, in: asks.layout.ignore, lit: asks.hover == .ignore),
            openPill(asks.layout.open, lit: asks.hover == .open),
        ]
    }

    /// The foot's middle, an ask's alone: Snooze ▾, while it offers a time, and Explain.
    private static func footMiddle(_ asks: AsksShown) -> [CALayer] {
        let snooze = asks.layout.snooze.map { box in
            [
                footWords(AsksLayout.snoozeWords, in: box, lit: asks.hover == .snooze),
                snoozeChevron(in: box, lit: asks.hover == .snooze),
            ]
        } ?? []
        let explain = asks.layout.explain.map {
            [footWords(AsksLayout.explainWords, in: $0, lit: asks.hover == .explain)]
        } ?? []

        return snooze + explain
    }

    /// A foot button's words, soft, white under the pointer.
    private static func footWords(_ words: String, in box: CGRect, lit: Bool) -> CALayer {
        TextLine(
            TextLine.text(words, EdgeStyle.asksFoot, lit ? EdgeStyle.ink : EdgeStyle.ink2),
            in: AsksPanelParts.footWords(in: box)
        )
    }

    private static func snoozeChevron(in box: CGRect, lit: Bool) -> CALayer {
        let chevron = AsksPanelParts.snoozeChevron(in: box)

        return stroked(
            chevron.path, in: chevron.box, colour: lit ? EdgeStyle.ink : EdgeStyle.ink2,
            width: AsksPanelParts.strokeWidth
        )
    }

    /// Open in Claude, outlined, its ↗ soft after it; filled under the pointer.
    private static func openPill(_ box: CGRect, lit: Bool) -> CALayer {
        let pill = Self.pill(box, lit: lit), at = AsksPanelParts.openWords(in: box.size)

        pill.addSublayer(TextLine(TextLine.text(AsksLayout.openWords, EdgeStyle.asksFoot, EdgeStyle.ink), in: at.words))
        pill.addSublayer(TextLine(TextLine.text(AsksLayout.openMark, EdgeStyle.asksFoot, EdgeStyle.ink2), in: at.mark))
        return pill
    }

    private static func pill(_ box: CGRect, lit: Bool) -> CALayer {
        let pill = rounded(box, AsksLayout.pillRadius, fill: lit ? EdgeStyle.answer : nil)

        pill.borderWidth = 1
        pill.borderColor = EdgeStyle.outline
        return pill
    }

    /// The sending line: the ring counting down from what is left of the two seconds at `now`, "Sending" and the
    /// answer's words, "Marking seen" of a briefing, or "Ignoring", and Undo.
    private static func sendingLine(_ sending: Sending, _ asks: AsksShown, at now: Double) -> [CALayer] {
        let layout = asks.layout, ring = CountdownRing(in: layout.countdown)
        let said = TextLine.text(AsksPanelParts.sendingLead(sending), EdgeStyle.asksFootPlain, EdgeStyle.ink2)
        let undo = pill(layout.undo, lit: asks.hover == .undo)

        sending.words.map { said.append(TextLine.text($0, EdgeStyle.asksFoot, EdgeStyle.ink)) }
        undo.addSublayer(TextLine(
            TextLine.text(AsksLayout.undoWords, EdgeStyle.asksFoot, EdgeStyle.ink),
            in: AsksPanelParts.undoWords(in: layout.undo.size)
        ))
        ring.track.strokeColor = EdgeStyle.track
        ring.arc.strokeColor = EdgeStyle.ink2
        ring.count(sending, at: now)
        return [ring.track, ring.arc, TextLine(said, in: layout.sending), undo]
    }

    private static func rounded(_ box: CGRect, _ radius: Double, fill: CGColor?) -> CALayer {
        let layer = CALayer()

        layer.frame = box
        layer.cornerRadius = radius
        layer.backgroundColor = fill
        return layer
    }

    /// A path stroked in a box, round at its caps and joins, filled with nothing.
    private static func stroked(_ path: CGPath, in box: CGRect, colour: CGColor, width: Double) -> CAShapeLayer {
        let shape = CAShapeLayer()

        shape.frame = box
        shape.path = path
        shape.fillColor = nil
        shape.strokeColor = colour
        shape.lineWidth = width
        shape.lineCap = .round
        shape.lineJoin = .round
        return shape
    }
}
