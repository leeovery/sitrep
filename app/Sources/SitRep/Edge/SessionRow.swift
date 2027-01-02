import AppKit
import SitRepPanel

/// One session's row in black, every row on one line, as Paper's board J draws the card: its mark, its title
/// (`Session.headline`), its project faint at the right of its words, never cut, and its time at the right; the lift
/// under the pointer, and a new row's wash. A row needing Lee is its session, as board F draws it, its name in medium
/// and a quiet "3" for its three lines waiting, then its briefings' count in their colour, an away one's words dimmed;
/// a row of briefings its dot in their colour, what the newest says landed, in regular, and how many where several
/// wait; a your-turn row its blue dot and what Claude left Lee in regular; a Working row its verb, then what it acts on
/// or waits on, an arc turning and its verb shimmering in the render server, or on its own work its dotted ring and its
/// words still, a wake's countdown set again as it reads differently; a row in Snoozed a row needing Lee quieted, as
/// board G draws it, its dot dimmed and unlit, its name soft, its count faint, and in its time's place when its soonest
/// ask wakes, soft, the lane grown to fit it; briefings there the same, their dot and count in their colour, and a
/// turn, its dot blue, and with no time, "until it moves".
@MainActor
final class SessionRow {
    /// The row's box: its item's.
    let layer = CALayer()
    let session: Session

    private var at: SessionRowLayout
    private let wash = CALayer()
    /// Its mark: a dot, a ring, an arc or the dotted ring, by its kind.
    private var markLayer = CALayer()
    /// The arc that spins in the time's place while a click is jumping from it.
    private let spinner: Arc
    /// Its time, and what it says, as last set.
    private var age: TextLine?
    private var ageText = ""
    /// Its title's layers, and its project.
    private var titleLayers: [CALayer] = []
    private var projectLine = CALayer()
    /// What its title says after its verb, as last set: a wake's countdown changes it as the clock ticks.
    private var subject: String?
    /// Its project, faint at the right of its words.
    private let project: NSAttributedString

    init(_ session: Session, size: CGSize) {
        self.session = session
        project = TextLine.text(session.project, EdgeStyle.sub, EdgeStyle.ink3)
        at = SessionRowLayout(size: size, project: TextLine.width(project))
        spinner = Self.arc(right: at.age)
        subject = session.subject
        layer.frame = CGRect(origin: .zero, size: size)
        layer.cornerRadius = SessionRowLayout.radius
        wash.frame = layer.bounds
        wash.cornerRadius = SessionRowLayout.radius
        wash.backgroundColor = EdgeStyle.wash
        wash.borderColor = EdgeStyle.washRing
        wash.borderWidth = 1
        wash.opacity = 0
        layer.addSublayer(wash)
        markLayer = mark(at: at.mark)
        layer.addSublayer(markLayer)
        showTitle()
        projectLine = projectInLane()
        layer.addSublayer(projectLine)
        spinner.layer.isHidden = true
        layer.addSublayer(spinner.layer)
    }

    /// Its project in its lane, on its words' baseline.
    private func projectInLane() -> TextLine {
        let drop = TextLine.drop(of: EdgeStyle.sub, to: EdgeStyle.line, lineHeight: at.project.height)

        return TextLine(project, in: at.project.offsetBy(dx: 0, dy: drop))
    }

    /// Under the pointer, a row lifts.
    var isHighlighted = false {
        didSet {
            showBackground()
        }
    }

    /// A click is jumping from it: it presses in, as the prototype's does in 140ms, its background in 110, and an arc
    /// spins where its time was.
    var isPressed = false {
        didSet {
            guard isPressed != oldValue else {
                return
            }

            CATransaction.begin()
            CATransaction.setDisableActions(false)
            CATransaction.setAnimationDuration(0.14)
            layer.setAffineTransform(isPressed ? Self.pressedIn : .identity)
            CATransaction.setAnimationDuration(0.11)
            showBackground()
            CATransaction.commit()
            showTimeOrSpinner()
        }
    }

    private static let pressedIn = CGAffineTransform(scaleX: 0.985, y: 0.985)

    private func showBackground() {
        layer.backgroundColor = isPressed ? EdgeStyle.press : isHighlighted ? EdgeStyle.hover : nil
    }

    /// Its arrow, while it shows (board E2; `ArrowButton`): on the left edge in its time's place, the time hidden; on
    /// the right edge in its dot's place, the dot hidden, the time showing; so its words never move (DESIGN, "The row's
    /// arrow").
    var arrow: Arrow? {
        didSet {
            guard arrow != oldValue else {
                return
            }

            showArrow()
            showTimeOrSpinner()
        }
    }

    typealias Arrow = ArrowButton.Look

    /// Its arrow's button, kept while the arrow shows, so a turn runs on it.
    private var button: ArrowButton?

    /// Its arrow's box, and the chevron in it, while it shows. For the tests.
    var arrowLayer: (box: CALayer, chevron: CAShapeLayer)? {
        button.map { ($0.box, $0.chevron) }
    }

    static let turnKey = ArrowButton.turnKey

    /// The arrow as it now shows: made where it came, at its end of the row, gone where it went, else as it looks.
    private func showArrow() {
        guard let arrow else {
            return still {
                button?.box.removeFromSuperlayer()
                button = nil
            }
        }

        let shown = button ?? {
            let made = ArrowButton(in: arrowBox(arrow), scale: layer.contentsScale)

            still { layer.addSublayer(made.box) }
            return made
        }()

        shown.show(arrow)
        button = shown
    }

    private func arrowBox(_ arrow: Arrow) -> CGRect {
        RowArrow.box(in: layer.bounds.size, pointsLeft: arrow.pointsLeft)
    }

    /// Pressed, the spinner in the time's place, the dot showing; else the arrow, where it shows, in the time's place
    /// or the dot's; the time and the dot where the arrow leaves them.
    private func showTimeOrSpinner() {
        still {
            age?.isHidden = hidesTime
            markLayer.isHidden = !isPressed && arrow?.pointsLeft == true
            button?.box.isHidden = isPressed
            arrow.map { button?.place(in: arrowBox($0)) }
            spinner.layer.isHidden = !isPressed
        }
    }

    /// Whether its time is hidden: pressed, for the spinner, or by an arrow in its place, on the left edge.
    private var hidesTime: Bool { isPressed || arrow?.pointsLeft == false }

    /// Its time at this moment on the wall clock, ms, or in Snoozed when it wakes, worded on this calendar, and a
    /// wake's countdown, each drawn again only when it reads differently.
    func showAge(at now: Double, in calendar: Calendar = WakeTime.calendar) {
        if session.until != nil, session.subject(at: now) != subject {
            subject = session.subject(at: now)
            showTitle()
        }
        showAge(session.timeText(at: now, in: calendar))
    }

    private func showAge(_ text: String) {
        guard text != ageText else {
            return
        }

        let words = TextLine.text(text, EdgeStyle.age, session.isSnoozed ? EdgeStyle.ink2 : EdgeStyle.ink3)

        if session.isSnoozed {
            fit(time: TextLine.width(words))
        }

        let line = TextLine(words, in: at.age, alignment: .right)

        line.contentsScale = layer.contentsScale
        line.isHidden = hidesTime
        if let age {
            layer.replaceSublayer(age, with: line)
        } else {
            layer.insertSublayer(line, below: spinner.layer)
        }
        age = line
        ageText = text
    }

    /// A row in Snoozed's lane fitted to when it wakes, its title and its project cut short before it, laid out again
    /// where it changed: the lane only narrows as the days go, from a date to a weekday to today's time.
    private func fit(time width: CGFloat) {
        let fitted = SessionRowLayout(size: layer.bounds.size, project: TextLine.width(project), time: width)

        guard fitted.age != at.age else {
            return
        }

        at = fitted
        showTitle()

        let line = projectInLane()

        line.contentsScale = layer.contentsScale
        still { layer.replaceSublayer(projectLine, with: line) }
        projectLine = line
    }

    /// New on the board while the panel is out: washed orange (`Wash`) from this time, ms on the display's clock,
    /// which may have passed.
    func washes(since began: Double) {
        let fade = CAKeyframeAnimation(keyPath: "opacity")

        fade.beginTime = wash.convertTime(began / 1000, from: nil)
        fade.values = [1, 1, 0]
        fade.keyTimes = [0, NSNumber(value: Wash.held / Wash.length), 1]
        fade.timingFunctions = [CAMediaTimingFunction(name: .linear), CAMediaTimingFunction(name: .easeInEaseOut)]
        fade.duration = Wash.length / 1000
        wash.add(fade, forKey: Self.washKey)
    }

    static let washKey = "wash"

    /// The wash under way, while there is one.
    var washing: CAAnimation? { wash.animation(forKey: Self.washKey) }

    /// Its title drawn again in place of the last.
    private func showTitle() {
        let made = title()

        still {
            titleLayers.forEach { $0.removeFromSuperlayer() }
            made.forEach { line in
                line.contentsScale = layer.contentsScale
                layer.insertSublayer(line, below: spinner.layer)
            }
        }
        titleLayers = made
    }

    /// A Snoozed row's words are soft, away or not, its count faint; an away row's title and its count dim as one
    /// (`Away`), its project, faint already, never brighter than its title.
    private var titleColour: CGColor {
        session.isSnoozed ? EdgeStyle.ink2 : Away.dimmed(EdgeStyle.ink, session.away)
    }

    private var countColour: CGColor { session.isSnoozed ? EdgeStyle.ink3 : Away.dimmed(EdgeStyle.ink2, session.away) }

    /// Its briefings' count's, their mark's own, dimmed with an away row's words or asleep as its dot is.
    private var landedColour: CGColor {
        let colour = EdgeStyle.colour(of: .briefing)

        return session.isSnoozed ? EdgeStyle.asleep(colour) : Away.dimmed(colour, session.away)
    }

    /// The counts after its title, each in its colour: its lines', board F's, quiet in the soft grey, in Snoozed faint;
    /// then its briefings'.
    private var counts: [NSAttributedString] {
        [(session.more, countColour), (session.landed, landedColour)].compactMap { count, colour in
            count.map { TextLine.text($0, EdgeStyle.count, colour) }
        }
    }

    /// Its title's layers: the title, then its counts, each 6 after what is before it, on the title's baseline, which
    /// the title is cut short to leave room for.
    private func title() -> [CALayer] {
        let counts = counts, widths = counts.map(TextLine.width), gap = SessionRowLayout.countGap
        var cut = at.title

        cut.size.width -= widths.map { $0 + gap }.reduce(0, +)

        let line = titleLine(in: cut)
        let drop = TextLine.drop(of: EdgeStyle.count, to: titleFont, lineHeight: cut.height)
        var end = cut.minX + line.width

        return [line.layer] + zip(counts, widths).map { count, width in
            let after = CGRect(x: end + gap, y: cut.minY + drop, width: width, height: cut.height)

            end = after.maxX
            return TextLine(count, in: after)
        }
    }

    /// Its title in its box, and how wide it is drawn there. A working title is grey, its verb lit by the sweep and
    /// what follows it left still; one on its own work is still (`LineTitle`).
    private func titleLine(in box: CGRect) -> (layer: CALayer, width: CGFloat) {
        switch session.kind {
        case .onItsWork:
            let drawn = TextLine(LineTitle.text(session, verb: EdgeStyle.waitingVerb, subject: subject), in: box)

            return (drawn, drawn.width)
        case .working:
            let shimmer = Shimmer(
                grey: LineTitle.text(session, verb: EdgeStyle.shim, subject: subject),
                lit: LineTitle.text(session, verb: EdgeStyle.ink, subject: subject, isFollowed: false), in: box
            )

            shimmer.band.add(shimmer.sweep, forKey: "sweep")

            return (shimmer.layer, shimmer.width)
        case .needs, .briefing, .turn, .snoozed, .snoozedBriefing, .snoozedTurn:
            let font = titleFont
            let drawn = TextLine(TextLine.text(session.title, font, titleColour, kern: EdgeStyle.tightKern(font)), in: box)

            return (drawn, drawn.width)
        }
    }

    /// Its title's type, 13: needing Lee, its name in medium; else in regular, as Needs you keeps the heavier title.
    private var titleFont: NSFont {
        session.needsLee ? EdgeStyle.lineMedium : EdgeStyle.line
    }

    /// Its mark: what waits on Lee its need's (`mark(of:at:)`); working the arc turning; on its own work the dotted
    /// ring, still.
    private func mark(at centre: CGPoint) -> CALayer {
        switch (session.need, session.kind) {
        case let (need?, _):
            mark(of: need, at: centre)
        case (nil, .onItsWork):
            DottedRing.card.layer(centredOn: centre, colour: EdgeStyle.grey)
        case (nil, _):
            Self.arc(in: CGRect(x: centre.x - 5.5, y: centre.y - 5.5, width: 11, height: 11)).layer
        }
    }

    /// The mark of what waits on Lee, one grammar (13 November 2026): its colour what it waits on, an ask's orange, a
    /// briefing's own or Lee's turn's blue; filled, a dot with its glow, where this Mac shows it, and hollow, a ring
    /// unlit, away (`Away`); in Snoozed the dot dimmed, unlit, away or not.
    private func mark(of need: Need, at centre: CGPoint) -> CALayer {
        let colour = EdgeStyle.colour(of: need)

        guard !session.isSnoozed else {
            return Self.disc(7, at: centre, fill: EdgeStyle.asleep(colour))
        }

        return session.away ? Self.ring(Away.ringSide, at: centre, colour: colour) : Self.lit(at: centre, colour)
    }

    /// A dot 7 across in a colour, with its glow.
    private static func lit(at centre: CGPoint, _ colour: CGColor) -> CALayer {
        let dot = disc(7, at: centre, fill: colour)

        dot.shadowColor = colour
        dot.shadowOpacity = 0.75
        dot.shadowRadius = 2
        dot.shadowOffset = .zero

        return dot
    }

    /// The prototype's 11-point arc, turning once a second: a working row's mark, and a pressed row's spinner.
    private static func arc(in box: CGRect) -> Arc {
        let arc = Arc(from: -0.75 * .pi)

        arc.fit(box)
        arc.track.strokeColor = EdgeStyle.track
        arc.arc.strokeColor = EdgeStyle.ink
        arc.turn(every: 1)

        return arc
    }

    /// The arc at the right of a lane, on its middle.
    private static func arc(right lane: CGRect) -> Arc {
        arc(in: CGRect(x: lane.maxX - 11, y: lane.midY - 5.5, width: 11, height: 11))
    }

    /// An open ring this wide, its stroke 1.5 inside it: an away row's in Needs you.
    static func ring(_ size: CGFloat, at centre: CGPoint, colour: CGColor) -> CALayer {
        let ring = disc(size, at: centre, fill: CGColor.clear)

        ring.borderWidth = 1.5
        ring.borderColor = colour

        return ring
    }

    private static func disc(_ size: CGFloat, at centre: CGPoint, fill: CGColor) -> CALayer {
        let dot = CALayer()

        dot.frame = CGRect(x: centre.x - size / 2, y: centre.y - size / 2, width: size, height: size)
        dot.cornerRadius = size / 2
        dot.backgroundColor = fill

        return dot
    }
}
