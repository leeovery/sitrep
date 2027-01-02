import CoreGraphics
import Foundation

/// An ask as the asks panel answers it (DESIGN, "Answering from the panel", "A multi-choice ask"): its title, the
/// answers it offers as the board lists them, a yes's one or a choice's options, Claude's picks first, and the ones
/// Claude recommends, a single choice's one or a multi-choice's any; none for a words ask, or a choice with no options,
/// which Lee answers in Claude. Its time is its line's on the row: its posting, or its reopening.
public struct PanelAsk: Equatable, Sendable {
    /// What it wants back, as the board says it, which its answer passes on, so one reshaped since is refused.
    public enum Wants: Sendable {
        case yes, single, multi, words
    }

    public let id: String
    public let title: String
    public let wants: Wants
    public let answers: [String]
    /// Among its answers, none twice.
    public let recommended: [String]
    /// When its line began, ms on the wall clock.
    public let since: Double

    public init(
        id: String, title: String, wants: Wants, answers: [String] = [], recommended: [String] = [], since: Double
    ) {
        self.id = id
        self.title = title
        self.wants = wants
        self.answers = answers
        self.recommended = recommended.reduce(into: []) { kept, option in
            if answers.contains(option), !kept.contains(option) {
                kept.append(option)
            }
        }
        self.since = since
    }

    /// Whether Claude recommends this answer.
    public func recommends(_ answer: String) -> Bool {
        recommended.contains(answer)
    }

    /// Whether Lee ticks any of its options, sending them as one answer.
    public var isMulti: Bool { wants == .multi && !answers.isEmpty }

    /// "Asked 4m ago" at this time on the wall clock, its age as a row words its time; under a minute, "Asked just
    /// now".
    public func askedText(at now: Double) -> String {
        Session.sinceCame("Asked", since, at: now)
    }

    /// When on the wall clock its age next reads differently: at its next whole minute.
    public func ageChanges(after now: Double) -> Double {
        Session.ageChanges(since: since, after: now)
    }
}

/// What on the asks panel takes a click.
public enum AsksPart: Hashable, Sendable {
    /// An answer's row, by its place among the ask's answers: a multi-choice's option, which a click ticks; or a
    /// briefing's Brief me or Seen it (`PanelBriefing.answers`).
    case answer(Int)
    /// A page dot, by the place of its ask among the session's.
    case page(Int)
    case ignore, snooze, explain, open
    /// The sending line's Undo.
    case undo
    /// A multi-choice's Send, while something is ticked.
    case send
}

/// How the drawing sets the asks panel's words, which the layout leaves room for: the lines an ask's title wraps to
/// across the asks panel, at most three; the lines an answer wraps to across its row's words, as wide as they are set
/// there, at most two, Claude's pick's with its tag after it; how wide words are in its foot's type; and, on a
/// briefing's page, the lines what its session is stopped on wraps to, and those of where its detail is.
public struct AsksMeasure: Sendable {
    public var titleLines: @Sendable (String) -> Int
    public var answerLines: @Sendable (_ answer: String, _ isPick: Bool, _ width: Double) -> Int
    public var footWidth: @Sendable (String) -> Double
    public var stopLines: @Sendable (Session.Line) -> Int
    public var seeLines: @Sendable (_ ref: String) -> Int

    public init(
        titleLines: @escaping @Sendable (String) -> Int,
        answerLines: @escaping @Sendable (_ answer: String, _ isPick: Bool, _ width: Double) -> Int = { _, _, _ in 1 },
        footWidth: @escaping @Sendable (String) -> Double,
        stopLines: @escaping @Sendable (Session.Line) -> Int = { _ in 1 },
        seeLines: @escaping @Sendable (_ ref: String) -> Int = { _ in 1 }
    ) {
        self.titleLines = titleLines
        self.answerLines = answerLines
        self.footWidth = footWidth
        self.stopLines = stopLines
        self.seeLines = seeLines
    }

    /// A rough measure, for a run that no drawing measures for: a title's line for each 40 characters, an answer's for
    /// each 41 across a row's words, fewer as its box narrows them, its pick's tag counting 16, and 7 a character in
    /// the foot.
    public static let estimated = AsksMeasure(
        titleLines: { min(AsksLayout.titleMost, max(1, ($0.count + 39) / 40)) },
        answerLines: { answer, isPick, width in
            let perLine = max(1, Int(41 * width / AsksLayout.answerWidth))

            return min(AsksLayout.answerMost, max(1, (answer.count + (isPick ? 16 : 0) + perLine - 1) / perLine))
        },
        footWidth: { Double($0.count) * 7 },
        stopLines: { ($0.title.count + ($0.code ?? "").count + 39) / 40 },
        seeLines: { ($0.count + PanelBriefing.see.count + 48) / 48 }
    )
}

/// Where the asks panel lays out one page, an ask's (Paper's boards F and H3, and board A of "Multi-choice asks"): its
/// top line, the session's name and project and its page dots; the ask's title and its age; its answers' rows, each as
/// tall as the lines its words wrap to, a multi-choice's each led by its box, none for an ask Lee answers in Claude; a
/// multi-choice's Send line under them; and its foot, Ignore, Snooze ▾ where Snooze offers a time, Explain, and Open in
/// Claude, which the sending line takes the place of while an answer is held. A briefing's page has the same top line,
/// title, age and rows, what is its own round them (`BriefingLayout`), and neither Snooze ▾ nor Explain in its foot.
/// Every box is in the asks panel's own frame, from its top left, 372 wide.
public struct AsksLayout: Equatable, Sendable {
    public static let width = 372.0, radius = 24.0
    /// How far it overlaps the list's front, on top of it, and how far its top stands above its row's.
    public static let overlap = 8.0, above = 12.0
    /// How far inside the screen's visible frame it keeps.
    public static let spare = 8.0
    static let padTop = 12.0, padSide = 12.0, padBottom = 14.0
    /// Between its parts: the top line, the ask, its answers and its foot.
    public static let between = 14.0
    /// Its rows' width, inside its sides.
    public static let inner = width - 2 * padSide
    static let topHeight = 28.0, topPadTop = 4.0
    /// The top line's and the ask's words stand this far in from the rows' sides.
    public static let textSide = 10.0
    public static let textLine = 16.0
    public static let titleLine = 22.0, titleMost = 3
    static let ageGap = 4.0
    /// An answer's row: at least 38 tall, its words 12 in from its left, 40 from its right, which leaves its keycap
    /// room whether it shows or not, and 9 from its top and bottom, on lines of 18, two at most.
    public static let answerHeight = 38.0, answerRadius = 11.0
    public static let answerPadLeft = 12.0, answerPadRight = 40.0, answerPadTop = 9.0
    public static let answerLine = 18.0, answerMost = 2
    /// How wide an answer's words are set across its row.
    public static let answerWidth = inner - answerPadLeft - answerPadRight
    static let answerGap = 6.0
    /// A multi-choice option's box (DESIGN, "A multi-choice ask"): 16 across, its corners 5, its border 1.5, at its
    /// row's words' usual left, centred on their first line, 10 before the words, which stand that much further in.
    public static let tickSide = 16.0, tickRadius = 5.0, tickBorder = 1.5, tickGap = 10.0
    public static let tickedPadLeft = answerPadLeft + tickSide + tickGap
    /// A multi-choice's Send line, 28 tall, this far under its last option, and its Send pill's room round its words.
    public static let sendHeight = 28.0, sendGap = 8.0, sendPad = 12.0
    /// Send's words, and its key after them while the panel holds the keys.
    public static let sendWords = "Send", sendKeys = "⌘⏎"
    static let footHeight = 28.0, footPadLeft = 2.0, footGap = 2.0
    /// A foot's button's room round its words; the outlined pills', Open in Claude's and Undo's.
    public static let buttonPad = 8.0, pillHeight = 26.0, pillRadius = 13.0
    public static let openPad = 12.0, undoPad = 10.0
    /// Between Snooze and its chevron, and Open in Claude and its ↗.
    public static let wordsGap = 5.0
    public static let snoozeChevron = CGSize(width: 8, height: 5)
    /// The countdown's ring, and the room after it.
    public static let ring = 12.0, ringGap = 6.0

    /// The words the foot sets, which its buttons are as wide as.
    public static let ignoreWords = "Ignore", snoozeWords = "Snooze", explainWords = "Explain"
    public static let openWords = "Open in Claude", openMark = "↗"
    public static let undoWords = "Undo"

    /// The top line's words: the session's name and project at the left, page dots at the right.
    public let top: CGRect
    public let title: CGRect
    public let titleLines: Int
    public let age: CGRect
    /// Each answer's row; none for an ask Lee answers in Claude; a briefing's two.
    public let answers: [CGRect]
    /// The lines each answer's words wrap to on its row.
    public let answerLines: [Int]
    /// How far in from its row's left an answer's words stand: past its box on a multi-choice.
    public let answerLeft: Double
    /// A multi-choice's Send line, and its words at its left, `chosenWords`; none for any other ask.
    public let send: CGRect?
    public let chosen: CGRect?
    /// Send's pill's width by how many options are ticked, with nothing ticked first, and how much wider its key makes
    /// it while the panel holds the keys.
    private let sendWidths: [Double]
    private let sendKeysWidth: Double
    /// What a briefing's page lays out of its own; nil on an ask's.
    public let briefing: BriefingLayout?
    public let foot: CGRect
    public let ignore, open: CGRect
    /// None while Snooze offers no time, as Lee switched every one off, or each has passed for today: Explain stands
    /// in its place, after Ignore. None on a briefing's page, as of Explain.
    public let snooze: CGRect?
    public let explain: CGRect?
    public let countdown: CGRect
    /// The sending line's words: "Sending" and the answer, or "Ignoring".
    public let sending: CGRect
    public let undo: CGRect
    public let height: Double

    /// One ask laid out, its title, its answers and its foot's words set as `measure` measures them, Snooze ▾ in its
    /// foot where it `offersSnooze`.
    public init(_ ask: PanelAsk, measure: AsksMeasure, offersSnooze: Bool = true) {
        self.init(.ask(ask), measure: measure, offersSnooze: offersSnooze)
    }

    /// One page laid out, an ask's or a briefing's, its words set as `measure` measures them.
    public init(_ item: PanelItem, measure: AsksMeasure, offersSnooze: Bool = true) {
        let side = Self.padSide, text = side + Self.textSide, textWidth = Self.inner - 2 * Self.textSide
        let lines = min(Self.titleMost, max(1, measure.titleLines(item.title)))
        let pageTop = Self.padTop + Self.topHeight + Self.between
        let stops = item.briefing.map {
            BriefingLayout.stops(of: $0, in: CGRect(x: text, y: pageTop, width: textWidth, height: 0), measure: measure)
        } ?? []
        let titleTop = stops.last.map { $0.box.maxY + BriefingLayout.titleGap } ?? pageTop
        let title = CGRect(x: text, y: titleTop, width: textWidth, height: Double(lines) * Self.titleLine)
        let age = CGRect(x: text, y: title.maxY + Self.ageGap, width: textWidth, height: Self.textLine)
        let briefing = item.briefing.map { BriefingLayout($0, stops: stops, under: age, measure: measure) }
        let answersTop = (briefing?.see ?? age).maxY + Self.between
        let answerLeft = item.isMulti ? Self.tickedPadLeft : Self.answerPadLeft
        let wordsWidth = Self.inner - answerLeft - Self.answerPadRight
        let answerLines = item.answers.map { answer in
            min(Self.answerMost, max(1, measure.answerLines(answer, item.recommends(answer), wordsWidth)))
        }
        let answers = Self.rows(answerLines, from: answersTop)
        let send = item.isMulti ? answers.last.map {
            CGRect(x: side, y: $0.maxY + Self.sendGap, width: Self.inner, height: Self.sendHeight)
        } : nil
        let footTop = (send ?? answers.last).map { $0.maxY + Self.between } ?? answersTop
        let pillTop = footTop + (Self.footHeight - Self.pillHeight) / 2
        let right = side + Self.inner
        let word = { (words: String) in measure.footWidth(words) }

        top = CGRect(
            x: text, y: Self.padTop + Self.topPadTop, width: textWidth, height: Self.topHeight - Self.topPadTop
        )
        self.title = title
        titleLines = lines
        self.age = age
        self.briefing = briefing
        self.answers = answers
        self.answerLines = answerLines
        self.answerLeft = answerLeft
        self.send = send
        chosen = send.map { CGRect(x: text, y: $0.midY - Self.textLine / 2, width: textWidth, height: Self.textLine) }
        sendWidths = send == nil ? [] : (0 ... item.answers.count).map { 2 * Self.sendPad + word(Self.sendLabel($0)) }
        sendKeysWidth = Self.wordsGap + word(Self.sendKeys)
        foot = CGRect(x: side, y: footTop, width: Self.inner, height: Self.footHeight)
        ignore = CGRect(
            x: side + Self.footPadLeft, y: footTop, width: 2 * Self.buttonPad + word(Self.ignoreWords),
            height: Self.footHeight
        )
        snooze = offersSnooze && item.ask != nil ? CGRect(
            x: ignore.maxX + Self.footGap, y: footTop,
            width: 2 * Self.buttonPad + word(Self.snoozeWords) + Self.wordsGap + Self.snoozeChevron.width,
            height: Self.footHeight
        ) : nil
        explain = item.ask == nil ? nil : CGRect(
            x: (snooze ?? ignore).maxX + Self.footGap, y: footTop, width: 2 * Self.buttonPad + word(Self.explainWords),
            height: Self.footHeight
        )

        let openWidth = 2 * Self.openPad + word(Self.openWords) + Self.wordsGap + word(Self.openMark)
        let undoWidth = 2 * Self.undoPad + word(Self.undoWords)

        open = CGRect(x: right - openWidth, y: pillTop, width: openWidth, height: Self.pillHeight)
        countdown = CGRect(
            x: text, y: footTop + (Self.footHeight - Self.ring) / 2, width: Self.ring, height: Self.ring
        )
        undo = CGRect(x: right - undoWidth, y: pillTop, width: undoWidth, height: Self.pillHeight)

        let sendingX = countdown.maxX + Self.ringGap

        sending = CGRect(
            x: sendingX, y: footTop + (Self.footHeight - Self.textLine) / 2,
            width: max(0, undo.minX - Self.textSide - sendingX), height: Self.textLine
        )
        height = foot.maxY + Self.padBottom
    }

    public var size: CGSize { CGSize(width: Self.width, height: height) }

    /// How wide an answer's words are set across its row: short of its box on a multi-choice.
    public var answerWordsWidth: Double { Self.inner - answerLeft - Self.answerPadRight }

    /// Send's words with this many options ticked: `Send`, or `Send 2`.
    public static func sendLabel(_ ticked: Int) -> String {
        ticked == 0 ? sendWords : "\(sendWords) \(ticked)"
    }

    /// The Send line's words at its left: `Choose any` with nothing ticked, else `2 chosen`.
    public static func chosenWords(_ ticked: Int) -> String {
        ticked == 0 ? "Choose any" : "\(ticked) chosen"
    }

    /// Send's pill at the Send line's right with this many options ticked, as wide as its words, and its key after
    /// them where the panel holds the `keys` and something is ticked; none for an ask with no Send line.
    public func sendPill(ticked: Int, keys: Bool) -> CGRect? {
        guard let send, sendWidths.indices.contains(ticked) else {
            return nil
        }

        let width = sendWidths[ticked] + (keys && ticked > 0 ? sendKeysWidth : 0)

        return CGRect(
            x: send.maxX - width, y: send.midY - Self.pillHeight / 2, width: width, height: Self.pillHeight
        )
    }

    /// Where Send takes a click with this many options ticked: its pill as wide as its key makes it, whether the panel
    /// holds the keys or not, so a click lands alike as its key comes and goes.
    func sendRoom(ticked: Int) -> CGRect? {
        sendPill(ticked: ticked, keys: true)
    }

    /// The answers' rows from this far down, each as tall as its lines with their room above and below, 38 at least,
    /// 6 apart.
    private static func rows(_ lines: [Int], from top: Double) -> [CGRect] {
        var y = top

        return lines.map { lines in
            let height = max(answerHeight, 2 * answerPadTop + Double(lines) * answerLine)
            let row = CGRect(x: padSide, y: y, width: inner, height: height)

            y = row.maxY + answerGap
            return row
        }
    }

    /// What a click at a point in its own frame lands on, showing the ask at `page` of `pages`, its asks lying right to
    /// left where it `pointsLeft` (`dots(at:of:pointsLeft:)`), with this many options `ticked`: a page dot, which pages
    /// whatever is held; while an answer of its ask is held, Undo alone; Send only while something is ticked.
    public func part(
        at point: CGPoint, sending: Bool, page: Int, of pages: Int, pointsLeft: Bool, ticked: Int = 0
    ) -> AsksPart? {
        part(at: point, sending: sending, progress: Double(page), of: pages, pointsLeft: pointsLeft, ticked: ticked)
    }

    /// What a click lands on (above), its page dots standing as a slide between two asks has come to `progress`
    /// (`dots(at:of:pointsLeft:)`): a click on a dot lands on the dot drawn there.
    public func part(
        at point: CGPoint, sending: Bool, progress: Double, of pages: Int, pointsLeft: Bool, ticked: Int = 0
    ) -> AsksPart? {
        if let dot = dot(at: point, progress: progress, of: pages, pointsLeft: pointsLeft) {
            return .page(dot)
        }
        if sending {
            return undo.contains(point) ? .undo : nil
        }
        if let row = answers.firstIndex(where: { $0.contains(point) }) {
            return .answer(row)
        }
        if ticked > 0, sendRoom(ticked: ticked)?.contains(point) == true {
            return .send
        }
        if ignore.contains(point) {
            return .ignore
        }
        if snooze?.contains(point) == true {
            return .snooze
        }
        if explain?.contains(point) == true {
            return .explain
        }
        return open.contains(point) ? .open : nil
    }

    /// The page dots at the top line's right, showing the ask at `page` of `pages`, the current one wide, by their
    /// asks' places; none for one ask.
    public func dots(page: Int, of pages: Int, pointsLeft: Bool) -> [CGRect] {
        dots(at: Double(page), of: pages, pointsLeft: pointsLeft)
    }

    /// The page dots as a slide between two asks has come to `progress`, a page and a share of the way to the next
    /// (DESIGN, "Paging"), by their asks' places: each as wide as it is near it, the wide one passing from dot to dot,
    /// their run as long throughout. They lie as the asks do, out from the notch, the first nearest it: left to right,
    /// or right to left where the asks panel `pointsLeft`, on the right edge.
    public func dots(at progress: Double, of pages: Int, pointsLeft: Bool) -> [CGRect] {
        guard pointsLeft else {
            return dots(leftToRight: progress, of: pages)
        }

        return dots(leftToRight: Double(pages - 1) - progress, of: pages).reversed()
    }

    /// The page dots left to right, as a slide has come to `progress` along them.
    private func dots(leftToRight progress: Double, of pages: Int) -> [CGRect] {
        guard pages > 1 else {
            return []
        }

        var x = top.maxX - Self.dotsWidth(pages)

        return (0 ..< pages).map { index in
            let width = Self.dotSide + (Self.currentDot - Self.dotSide) * Self.nearness(of: index, to: progress)
            let dot = CGRect(x: x, y: top.midY - Self.dotSide / 2, width: width, height: Self.dotSide)

            x += width + Self.dotGap
            return dot
        }
    }

    /// How near a dot is to a slide's progress, 1 on it, 0 a page or more from it: how much of the current dot it is.
    public static func nearness(of dot: Int, to progress: Double) -> Double {
        max(0, 1 - abs(progress - Double(dot)))
    }

    /// The dot a click at a point in its own frame is nearest across the dots and `dotReach` past either end, the top
    /// line's whole height: a dot 5 wide is no target to aim at (DESIGN, "Paging").
    private func dot(at point: CGPoint, progress: Double, of pages: Int, pointsLeft: Bool) -> Int? {
        let dots = dots(at: progress, of: pages, pointsLeft: pointsLeft)
        let run = dots.reduce(CGRect.null) { $0.union($1) }

        guard !run.isNull else {
            return nil
        }

        let reach = CGRect(
            x: run.minX - Self.dotReach, y: Self.padTop, width: run.width + 2 * Self.dotReach, height: Self.topHeight
        )

        return reach.contains(point)
            ? dots.indices.min { Self.across(point.x, dots[$0]) < Self.across(point.x, dots[$1]) } : nil
    }

    /// How far a point across is from a box: none inside it.
    private static func across(_ x: Double, _ box: CGRect) -> Double {
        max(0, box.minX - x, x - box.maxX)
    }

    /// The page dots: 5 across, the current one 14, 4 apart; and how far past the first and the last a click is theirs.
    public static let dotSide = 5.0, currentDot = 14.0, dotGap = 4.0, dotReach = 6.0

    static func dotsWidth(_ pages: Int) -> Double {
        currentDot + Double(pages - 1) * (dotSide + dotGap)
    }

    /// Where it stands on the stage beside a row whose top is this far down it, in a list whose front is this far from
    /// the edge, as tall as this ask, or as `height` while a slide takes it between two asks': past the front,
    /// overlapping it, its top line level with the row's, and moved just enough to keep inside the screen's visible
    /// frame, as a Mac submenu is.
    public func frame(besideRowAt rowTop: Double, front: Double, on stage: Stage, height: Double? = nil) -> CGRect {
        frame(besideRowAt: rowTop, front: front, within: stage.visibleTop ... stage.visibleBottom, height: height)
    }

    /// Where it stands on the stage beside a row, as `frame(besideRowAt:front:on:height:)` places it, kept inside
    /// `visible`, from the highest it may stand on the stage to the lowest.
    public func frame(
        besideRowAt rowTop: Double, front: Double, within visible: ClosedRange<Double>, height: Double? = nil
    ) -> CGRect {
        let height = height ?? self.height
        let highest = visible.lowerBound + Self.spare
        let lowest = max(highest, visible.upperBound - Self.spare - height)

        return CGRect(
            x: front - Self.overlap, y: clamp(rowTop - Self.above, highest, lowest), width: Self.width, height: height
        )
    }

    /// How far from the edge the asks panel and its shadow reach, beside the open panel: what its window must hold.
    public static let reach = Tuning.panelDepth - overlap + width + 40

    /// Where an answer's lines go in a row this big, as many as it wraps to, on its middle, from `left` in its row.
    public static func answerBoxes(in row: CGSize, lines: Int, left: Double = answerPadLeft) -> [CGRect] {
        let top = (row.height - Double(lines) * answerLine) / 2

        return (0 ..< lines).map { line in
            CGRect(
                x: left, y: top + Double(line) * answerLine, width: row.width - left - answerPadRight,
                height: answerLine
            )
        }
    }

    /// A multi-choice option's box in a row this big whose words wrap to `lines`, in the row's frame: at the words'
    /// usual left, centred on their first line, as the keycap is at the other end.
    public static func tick(in row: CGSize, lines: Int) -> CGRect {
        let firstLine = (row.height - Double(lines) * answerLine) / 2 + answerLine / 2

        return CGRect(x: answerPadLeft, y: firstLine - tickSide / 2, width: tickSide, height: tickSide)
    }

    /// An answer's keycap while the panel holds the keys (DESIGN, "Keys"): 20 across, its corners 6, 12 in from its
    /// row's right, centred on its first line; numbered for the first nine answers, `1` to `9`.
    public static let keycapSide = 20.0, keycapRadius = 6.0, keycapInset = 12.0, keycapsMost = 9

    /// An answer's keycap in a row this big whose words wrap to `lines`, in the row's frame.
    public static func keycap(in row: CGSize, lines: Int) -> CGRect {
        let firstLine = (row.height - Double(lines) * answerLine) / 2 + answerLine / 2

        return CGRect(
            x: row.width - keycapInset - keycapSide, y: firstLine - keycapSide / 2, width: keycapSide,
            height: keycapSide
        )
    }

    /// The held answer's check, 11 across, centred in its keycap's room.
    public static let checkSide = 11.0

    public static func check(in row: CGSize, lines: Int) -> CGRect {
        let inset = (keycapSide - checkSide) / 2

        return keycap(in: row, lines: lines).insetBy(dx: inset, dy: inset)
    }

    /// Where a part stands in its own frame, its page dots as a slide between two asks has come to `progress`, lying
    /// right to left where it `pointsLeft`, and Send where it takes a click with this many options `ticked`: where a
    /// key presses it, as a click there does; none where it has no such part.
    public func box(
        of part: AsksPart, progress: Double, of pages: Int, pointsLeft: Bool, ticked: Int = 0
    ) -> CGRect? {
        switch part {
        case .send:
            return sendRoom(ticked: ticked)
        case let .answer(row):
            return answers.indices.contains(row) ? answers[row] : nil
        case let .page(page):
            let dots = dots(at: progress, of: pages, pointsLeft: pointsLeft)

            return dots.indices.contains(page) ? dots[page] : nil
        case .ignore:
            return ignore
        case .snooze:
            return snooze
        case .explain:
            return explain
        case .open:
            return open
        case .undo:
            return undo
        }
    }
}

/// A Needs you row's arrow (DESIGN, "The row's arrow"), at the end of its row it points toward, where the asks panel
/// opens: on the left edge a button 40 by 26 at the row's right end, in its time's place, 3 in from the row's lift; on
/// the right edge 26 by 26 at its left end, in its dot's place, centred on the dot. Each on the row's middle.
public enum RowArrow {
    public static let size = CGSize(width: 40, height: 26)
    public static let radius = 8.0, inset = 3.0
    /// How far from a row's left its dot's centre stands, where the right edge's arrow stands (`SessionRowLayout`).
    public static let dotSlot = 16.0
    /// How long, in seconds, its chevron takes to turn as its asks panel opens or closes.
    public static let turning = 0.2

    /// Its box in a row this big, in the row's own frame, read left to right: at the row's right end, or pointing
    /// left, on the right edge, centred on its dot.
    public static func box(in row: CGSize, pointsLeft: Bool = false) -> CGRect {
        guard pointsLeft else {
            return CGRect(
                x: row.width - inset - size.width, y: (row.height - size.height) / 2, width: size.width,
                height: size.height
            )
        }

        let side = size.height

        return CGRect(x: dotSlot - side / 2, y: (row.height - side) / 2, width: side, height: side)
    }

    /// Its chevron, 6 by 10, centred in a box this big, in the box's own frame, pointing right, or left, away from the
    /// screen's edge on the right.
    public static func chevron(pointsLeft: Bool, in box: CGSize = size) -> CGPath {
        let path = CGMutablePath()
        let origin = CGPoint(x: (box.width - 6) / 2, y: (box.height - 10) / 2)
        let points = [CGPoint(x: 1.2, y: 1.2), CGPoint(x: 4.8, y: 5), CGPoint(x: 1.2, y: 8.8)]

        path.addLines(between: points.map { CGPoint(x: origin.x + (pointsLeft ? 6 - $0.x : $0.x), y: origin.y + $0.y) })
        return path
    }
}
