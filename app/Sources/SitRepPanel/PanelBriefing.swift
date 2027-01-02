import CoreGraphics

/// A briefing as the asks panel shows it (`.ledger/specs/built/briefings.md`, "The Mac app"): what landed, where its
/// detail is written down, and when it landed, ms on the wall clock, as it was posted or last reopened.
public struct PanelBriefing: Equatable, Sendable {
    public let id: String
    public let title: String
    public let ref: String
    public let since: Double
    /// What its row's session is stopped on meanwhile, a permission prompt or a question each, in the row's order: its
    /// page says them, since they block and it doesn't, and the row says none of their words.
    public let stops: [Session.Line]

    public init(id: String, title: String, ref: String, since: Double, stops: [Session.Line] = []) {
        self.id = id
        self.title = title
        self.ref = ref
        self.since = since
        self.stops = stops
    }

    /// Its two rows, in the pane's words: Brief me, which goes at once and jumps, then Seen it.
    public static let answers = ["Brief me", "Seen it"]
    /// Their places; and the digit that presses Brief me.
    public static let briefMe = 0, seenIt = 1, briefMeDigit = briefMe + 1

    /// What is said before where its detail is, as the pane and the terminal view say it.
    public static let see = "see"

    /// "Landed 4m ago" at this time on the wall clock.
    public func landedText(at now: Double) -> String {
        Session.sinceCame("Landed", since, at: now)
    }
}

/// What a briefing's page lays out of its own (`AsksLayout`): over its title, what its row's session is stopped on,
/// each led by an ask's dot, as tall as the lines its words wrap to; and under its age, where its detail is.
public struct BriefingLayout: Equatable, Sendable {
    /// A stop's words, 13 on lines of 18, this far in past its dot, 7 across; each this far under the one over it, and
    /// the title this far under the last.
    public static let stopLine = 18.0, stopIndent = 14.0, stopDot = 7.0
    static let stopGap = 4.0, titleGap = 12.0
    /// The lines a stop's words wrap to at most, which a command as long as the board keeps one, 200 characters, all
    /// fits in, its lines broken at its spaces.
    public static let stopMost = 10
    /// Where its detail is: on lines of 16, this far under its age, at most three.
    public static let seeLine = 16.0, seeMost = 3
    static let seeGap = 8.0

    /// A stop as its page has room for it: its box, its dot and its words in it, in the asks panel's own frame, and the
    /// lines its words wrap to.
    public struct Stop: Equatable, Sendable {
        public let box: CGRect
        public let lines: Int
    }

    public let stops: [Stop]
    public let see: CGRect
    public let seeLines: Int

    /// A briefing's stops from the top of `words`, the box its page's words stand in, across it.
    static func stops(of briefing: PanelBriefing, in words: CGRect, measure: AsksMeasure) -> [Stop] {
        var y = words.minY

        return briefing.stops.map { stop in
            let lines = min(stopMost, max(1, measure.stopLines(stop)))
            let box = CGRect(x: words.minX, y: y, width: words.width, height: Double(lines) * stopLine)

            y = box.maxY + stopGap
            return Stop(box: box, lines: lines)
        }
    }

    /// Its `stops`, laid already over its title, and where its detail is, under its `age`.
    init(_ briefing: PanelBriefing, stops: [Stop], under age: CGRect, measure: AsksMeasure) {
        self.stops = stops
        seeLines = min(Self.seeMost, max(1, measure.seeLines(briefing.ref)))
        see = CGRect(
            x: age.minX, y: age.maxY + Self.seeGap, width: age.width, height: Double(seeLines) * Self.seeLine
        )
    }
}
