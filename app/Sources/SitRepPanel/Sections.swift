import Foundation

/// What a row in Needs you waits on Lee for, which its mark's colour says (DESIGN, "The rows", 13 November 2026), in
/// their order, the first first on every surface: an ask, a permission prompt or a question, in orange; a briefing of
/// what landed, in its own colour (`.ledger/specs/built/briefings.md`); or his turn, in blue, its window having
/// finished its turn.
public enum Need: Hashable, CaseIterable, Comparable, Sendable {
    case ask, briefing, turn
}

/// What is announced to Lee as it comes, by a notification, a sound and the notch's pulse, each as he sets it: a new
/// ask, or Claude stopping. A briefing is none of them: it lands quietly and waits until he looks.
public enum Announced: Hashable, CaseIterable, Sendable {
    case ask, turn
}

/// The card's sections, in their order: Needs you, Working, then Snoozed (DESIGN, "The rows", and "Snooze"). A row is
/// in one, by its session's state: Needs you holds what waits on Lee, asks, briefings and turns alike; on its own work
/// is in Working, at its end. A session with asks snoozed has a row in Snoozed too, beside any it has in another. Your
/// turn was a section of its own until 13 November 2026, whose saved fold is passed over as any name unknown is.
public enum BoardSection: String, CaseIterable, Codable, Comparable, Sendable {
    case needsYou, working, snoozed

    public static func < (lhs: BoardSection, rhs: BoardSection) -> Bool {
        allCases.firstIndex(of: lhs)! < allCases.firstIndex(of: rhs)!
    }

    /// Its eyebrow's words.
    public var title: String {
        switch self {
        case .needsYou: "Needs you"
        case .working: "Working"
        case .snoozed: "Snoozed"
        }
    }

    /// Folded until Lee unfolds it: Snoozed, which holds nothing waiting on Lee.
    public var isFoldedAtFirst: Bool { self == .snoozed }

    /// The sections folded where Lee has folded none.
    public static let foldedAtFirst = Set(allCases.filter(\.isFoldedAtFirst))

    /// The sections folded, as a value saved lists them: those it lists folded, and those folded at first that it
    /// does not list unfolded, as a value saved before such a section was has no word of it. Names this version does
    /// not know are passed over.
    public static func folded(saved folded: [String], unfolded: [String]) -> Set<BoardSection> {
        Set(allCases.filter { folded.contains($0.rawValue) || $0.isFoldedAtFirst && !unfolded.contains($0.rawValue) })
    }

    /// The sections not folded, by their names, which a value saved lists beside those folded.
    public static func unfolded(_ folded: Set<BoardSection>) -> [String] {
        allCases.filter { !folded.contains($0) }.map(\.rawValue)
    }
}

extension Session {
    /// The section its row is in.
    public var section: BoardSection {
        switch kind {
        case .needs, .briefing, .turn: .needsYou
        case .working, .onItsWork: .working
        case .snoozed, .snoozedBriefing, .snoozedTurn: .snoozed
        }
    }

    /// What its mark says on every surface.
    public enum Mark: Equatable, Sendable {
        /// It waits on Lee, or sleeps, for this.
        case waits(Need)
        case working, onItsWork
    }

    public var mark: Mark {
        switch kind {
        case .needs, .snoozed: .waits(.ask)
        case .briefing, .snoozedBriefing: .waits(.briefing)
        case .turn, .snoozedTurn: .waits(.turn)
        case .working: .working
        case .onItsWork: .onItsWork
        }
    }

    /// What it waits on Lee for, needing him or snoozed: an ask, a briefing, or his turn; nil while it works.
    public var need: Need? {
        switch mark {
        case let .waits(need): need
        case .working, .onItsWork: nil
        }
    }
}

extension [Session] {
    /// The board's rows in the panel's order, every surface's (13 November 2026): Needs you's asks first, then its
    /// briefings, then its turns, each those this Mac shows before the away ones; then the rest. Each part keeps core's
    /// order, newest first in Needs you, away by core's word last; so a session held where this Mac doesn't show it,
    /// which core puts among those it shows, leads the away ones.
    public func inPanelOrder() -> [Session] {
        let waiting = Need.allCases.flatMap { need in
            let rows = filter { $0.section == .needsYou && $0.need == need }

            return rows.filter { !$0.away } + rows.filter(\.away)
        }

        return waiting + filter { $0.section != .needsYou }
    }
}

/// A section's eyebrow: its name, its counts, and whether it is folded to the eyebrow alone.
public struct Eyebrow: Equatable, Sendable {
    /// One of its figures: how many it counts, and what they wait on Lee for, which its colour says.
    public struct Count: Equatable, Sendable {
        public let value: Int
        /// Needs you's asks, its briefings or its stopped, apart; nil for a section counted whole.
        public let need: Need?

        public init(_ value: Int, need: Need? = nil) {
            self.value = value
            self.need = need
        }
    }

    public let section: BoardSection
    /// Each only above zero. Needs you's side by side, its asks, its briefings then its stopped: the asks counting the
    /// lines of its ask rows, the asks and the windows stopped on a prompt; the briefings every one waiting, those
    /// beside an ask's lines among them; and the stopped its your-turn rows, one a session. Snoozed's one counts
    /// its rows' lines, not all that sleeps, as core leaves out a session's briefings beside an ask asleep, and its turn
    /// beside briefings; and Working's its rows.
    public let counts: [Count]
    public let isFolded: Bool
    /// The room over its 28: 4 under the card's top, else 14 under the row or the eyebrow above it, which is all that
    /// tells the sections apart (board J).
    public let above: Double

    public init(section: BoardSection, counts: [Count], isFolded: Bool, above: Double) {
        self.section = section
        self.counts = counts
        self.isFolded = isFolded
        self.above = above
    }

    /// The room over the first eyebrow, under the card's top, and over each after it.
    public static let first = 4.0, after = 14.0
}

/// What Lee folded: the sections folded on the card to their eyebrows.
public struct CardFolds: Equatable, Sendable {
    public var sections: Set<BoardSection>

    public init(sections: Set<BoardSection> = BoardSection.foldedAtFirst) {
        self.sections = sections
    }

    /// A section folded, or unfolded.
    public mutating func toggle(_ section: BoardSection) {
        set(section, folded: !sections.contains(section))
    }

    /// A section folded, or unfolded, as it is chosen.
    public mutating func set(_ section: BoardSection, folded isFolded: Bool) {
        if isFolded {
            sections.insert(section)
        } else {
            sections.remove(section)
        }
    }
}

extension [Eyebrow.Count] {
    /// What waits on Lee, each need counted apart as `count` has it, in the needs' order, those above zero.
    public static func waiting(_ count: (Need) -> Int) -> [Eyebrow.Count] {
        Need.allCases.map { Eyebrow.Count(count($0), need: $0) }.filter { $0.value > 0 }
    }

    /// What waits on Lee in these rows of Needs you.
    public static func waiting(in rows: [Session]) -> [Eyebrow.Count] {
        waiting { need in
            switch need {
            case .ask: rows.filter { $0.need == .ask }.map(\.lines.count).sum
            case .briefing: rows.map(\.briefings).sum
            case .turn: rows.count { $0.need == .turn }
            }
        }
    }

    /// Every one of them, whatever it waits for: "11 need you".
    public var total: Int { map(\.value).sum }

    /// What lights the notch and the menu bar: the first of the needs that waits; nil with none.
    public var lit: Need? { compactMap(\.need).min() }
}

private extension [Int] {
    var sum: Int { reduce(0, +) }
}

extension Item {
    /// The card's list of these sessions, in the order given: each section with any rows, in the sections' order,
    /// under its eyebrow, or its eyebrow alone where it is folded, every row on one line, every turn's however long
    /// ago it ended. Only the room over each eyebrow tells the sections apart, with no hairline (board J).
    public static func card(_ sessions: [Session], folds: CardFolds) -> [Item] {
        BoardSection.allCases.map { section in (section, sessions.filter { $0.section == section }) }
            .filter { !$0.1.isEmpty }
            .enumerated()
            .flatMap { index, shown in
                let (section, rows) = shown
                let isFolded = folds.sections.contains(section)
                let above = index == 0 ? Eyebrow.first : Eyebrow.after
                let eyebrow = Eyebrow(section: section, counts: counts(rows, in: section), isFolded: isFolded, above: above)

                return [Item.eyebrow(eyebrow)] + (isFolded ? [] : rows.map(Item.line))
            }
    }

    /// A section's rows, as its eyebrow counts them (`Eyebrow.counts`).
    private static func counts(_ rows: [Session], in section: BoardSection) -> [Eyebrow.Count] {
        switch section {
        case .needsYou:
            .waiting(in: rows)
        case .working:
            [Eyebrow.Count(rows.count)]
        case .snoozed:
            [Eyebrow.Count(rows.map(\.lines.count).sum)]
        }
    }
}
