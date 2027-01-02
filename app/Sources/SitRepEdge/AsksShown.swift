import CoreGraphics
import SitRepCore
import SitRepPanel

/// The asks panel as a frame shows it (DESIGN, "Answering from the panel"), for the drawing: beside which row, one ask
/// of the row's session, or one briefing, and its page among them, laid out, where it stands on the stage, the answer
/// held for that ask, what the pointer is on, and whether its answers show their keycaps.
public struct AsksShown: Equatable, Sendable {
    /// The row it opened beside, by its key: lit, its arrow lit, while it is open.
    public let row: String
    public let session: Session
    /// The ask or the briefing its page is of.
    public let item: PanelItem
    /// Its page's place among the session's, its asks then its briefings.
    public let page: Int
    /// What each of the session's pages waits for, which its dot's colour says as it is the one shown.
    public let needs: [Need]
    public let layout: AsksLayout
    /// Where it stands on the stage.
    public private(set) var frame: CGRect
    /// The answer held for its ask, counting down; nil while none is.
    public let sending: Sending?
    /// What the pointer is on, where it takes a click: nothing while it slides.
    public internal(set) var hover: AsksPart?
    /// A multi-choice's rows Lee ticked, by their places among its answers, in their order (DESIGN, "A multi-choice
    /// ask").
    public internal(set) var ticked: [Int] = []
    /// A multi-choice's option, or its Send, the keys act on: while the panel holds the keys, no menu holds the card
    /// and no answer is held, as its keycaps show; drawn as the hover is.
    public internal(set) var focus: AsksPart?
    /// How far, pt, its ask stands slid from its place as the asks page (`AsksSlide`): toward the next ask as it
    /// grows, the ask beside sliding in on that side.
    public internal(set) var slid = 0.0
    /// The ask beside its own as it slides, sliding in or out on the side it is slid toward; nil at rest, or past the
    /// first or the last ask.
    public internal(set) var beside: Beside?
    /// Whether its answers' rows show their numbers in keycaps: while the panel holds the keys, no menu holds the card
    /// and no answer is held, when the digits answer (DESIGN, "Keys").
    public internal(set) var keycaps = false
    /// Whether it opens leftward, from the right edge, where its asks lie right to left: out from the notch, the first
    /// nearest it, as its dots lie and its asks slide (DESIGN, "Paging"). Only the asks' order turns: its words, its
    /// keycaps and its foot read as on the left edge.
    public internal(set) var pointsLeft = false

    /// An ask beside the one shown as the asks slide: its page among the session's, laid out, the answer held for it,
    /// and its rows ticked.
    public struct Beside: Equatable, Sendable {
        public let page: Int
        public let item: PanelItem
        public let layout: AsksLayout
        public let sending: Sending?
        public var ticked: [Int] = []
    }

    /// How many pages the session has: its page dots.
    public var pages: Int { needs.count }

    /// How far its ask has slid of the way to the ask beside, from 0 at rest to 1 as the ask beside takes its place.
    public var share: Double { beside == nil ? 0 : min(1, abs(slid) / AsksLayout.width) }

    /// Where its page dots stand as it slides: its page, a share of the way to the page beside.
    public var progress: Double { Double(page) + Double((beside?.page ?? page) - page) * share }

    /// How tall it is as it slides, from its ask's height toward the ask beside's.
    var height: Double { layout.height + ((beside?.layout.height ?? layout.height) - layout.height) * share }

    /// Its page dots in its own frame, by their asks' places, as far as its asks have slid, lying as its asks lie.
    public var dots: [CGRect] { layout.dots(at: progress, of: pages, pointsLeft: pointsLeft) }

    /// What of a foot differs from that of the page beside it, for the two to cross-fade as they slide: nothing; its
    /// middle, Snooze ▾ and Explain, which an ask's has and a briefing's hasn't; or the whole, a sending line's.
    public enum FootChange: Equatable, Sendable {
        case none, middle, whole
    }

    public var footChange: FootChange {
        guard let beside else {
            return .none
        }

        return sending != nil || beside.sending != nil ? .whole : beside.item.need == item.need ? .none : .middle
    }

    /// How far across its own frame its ask's page stands as its asks slide: back toward the notch as it slides toward
    /// the next ask, so the next comes in from the side away from the notch, as the dots lie.
    public var pageX: Double { -slid * outward }

    /// How far across its own frame the ask beside's page stands as its asks slide: an ask's width from the ask
    /// shown's, on the side it is slid toward.
    public var besideX: Double { pageX + (slid < 0 ? -1 : 1) * AsksLayout.width * outward }

    /// Which way across its own frame the asks lie from the first: 1 left to right, -1 right to left.
    private var outward: Double { pointsLeft ? -1 : 1 }

    /// The ask beside as a showing of its own at rest, nothing under the pointer, for a drawing to draw its page as it
    /// draws the ask shown.
    public var shownBeside: AsksShown? {
        beside.map { beside in
            AsksShown(
                row: row, session: session, item: beside.item, page: beside.page, needs: needs,
                layout: beside.layout, frame: CGRect(origin: .zero, size: beside.layout.size), sending: beside.sending,
                hover: nil, ticked: beside.ticked, keycaps: keycaps, pointsLeft: pointsLeft
            )
        }
    }

    /// Whether a part of it is drawn lifted: an option or Send where the keys' focus is on it, while it has one, else
    /// what the pointer is on.
    public func lifts(_ part: AsksPart) -> Bool {
        switch part {
        case .answer, .send: focus.map { $0 == part } ?? (hover == part)
        case .page, .ignore, .snooze, .explain, .open, .undo: hover == part
        }
    }

    /// Stood beside its row, as tall as it is as it slides, kept within the screen's visible frame (`AsksLayout.frame`).
    mutating func stand(besideRowAt rowTop: Double, front: Double, on stage: Stage) {
        stand(besideRowAt: rowTop, front: front, within: stage.visibleTop ... stage.visibleBottom)
    }

    /// Stood beside its row, as tall as it is as it slides, kept within `visible` on the stage.
    mutating func stand(besideRowAt rowTop: Double, front: Double, within visible: ClosedRange<Double>) {
        frame = layout.frame(besideRowAt: rowTop, front: front, within: visible, height: height)
    }

    /// Whether a point on the stage is on it, its corners rounded.
    public func contains(_ point: CGPoint) -> Bool {
        CGPath(roundedRect: frame, cornerWidth: AsksLayout.radius, cornerHeight: AsksLayout.radius, transform: nil)
            .contains(point)
    }

    /// A point on the stage in its own frame, as drawn through the edge's mirror: it reads left to right on either
    /// edge.
    public func ownPoint(_ point: CGPoint, mirror: CGAffineTransform) -> CGPoint {
        let drawn = frame.applying(mirror), at = point.applying(mirror)
        return CGPoint(x: at.x - drawn.minX, y: at.y - drawn.minY)
    }

    /// The middle of a part in its own frame, its page dots where its slide has brought them; none where it has no such
    /// part.
    func middle(of part: AsksPart) -> CGPoint? {
        layout.box(of: part, progress: progress, of: pages, pointsLeft: pointsLeft, ticked: ticked.count)
            .map { CGPoint(x: $0.midX, y: $0.midY) }
    }

    /// A point in its own frame on the stage, as drawn through the edge's mirror: `ownPoint` the other way.
    func stagePoint(_ own: CGPoint, mirror: CGAffineTransform) -> CGPoint {
        let drawn = frame.applying(mirror)

        return CGPoint(x: drawn.minX + own.x, y: drawn.minY + own.y).applying(mirror.inverted())
    }

    /// The same showing at the stage's corner at rest: what its parts draw, wherever it stands and however far it has
    /// slid, for a drawing to tell whether they draw alike.
    public var unplaced: AsksShown {
        var unplaced = self

        unplaced.frame = .zero
        unplaced.slid = 0
        return unplaced
    }
}

/// An answer held, as the sending line shows it, counting down.
public struct Sending: Equatable, Sendable {
    /// The answer's rows, by their places among the ask's answers: a choice's one, a multi-choice's ticked; a
    /// briefing's Seen it; none for an ignore.
    public let rows: [Int]
    /// What it does, before the answer's words: "Sending", or "Ignoring", or a briefing's "Marking".
    public let lead: String
    /// The answer's words, a multi-choice's options joined by `, `; nil for an ignore.
    public let words: String?
    /// When it was held, and when it goes, ms on the wall clock: the countdown's.
    public let heldAt: Double
    public let goesAt: Double

    public init(rows: [Int], lead: String? = nil, words: String?, heldAt: Double, goesAt: Double) {
        self.rows = rows
        self.lead = lead ?? (words == nil ? Self.ignoring : "Sending")
        self.words = words
        self.heldAt = heldAt
        self.goesAt = goesAt
    }

    static let ignoring = "Ignoring"

    /// The answer held, where it is one to this ask or this briefing; none for a Brief me, which goes at once.
    init?(_ held: HeldAnswer, to item: PanelItem, of session: String) {
        guard held.answering.item == item.id, held.answering.session == session else {
            return nil
        }

        let (rows, lead, words): ([Int], String?, String?)

        switch held.answering.answer {
        case let .words(answer):
            (rows, lead, words) = (item.answers.firstIndex(of: answer).map { [$0] } ?? [], nil, answer)
        case let .ticked(options):
            (rows, lead) = (item.answers.indices.filter { options.contains(item.answers[$0]) }, nil)
            words = options.joined(separator: ", ")
        case .ignore:
            (rows, lead, words) = ([], nil, nil)
        case let .briefing(.putAway(answer)):
            (rows, lead, words) = (answer.rows, answer.putting.lead, answer.putting.words)
        case .briefing(.brief):
            return nil
        }

        self.init(
            rows: rows, lead: lead, words: words, heldAt: held.heldAt.timeIntervalSince1970 * 1000,
            goesAt: held.goesAt.timeIntervalSince1970 * 1000
        )
    }

    /// How much of the countdown is left at this time on the wall clock, from 1 as it is held to 0 as it goes.
    public func left(at now: Double) -> Double {
        goesAt > heldAt ? min(1, max(0, (goesAt - now) / (goesAt - heldAt))) : 0
    }
}
