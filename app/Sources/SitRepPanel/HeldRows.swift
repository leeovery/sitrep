/// The panel's sessions as it shows them: the panel's order while the panel is in; while it is out, each row keeps the
/// place it had in its part of the list, Needs you's asks, its briefings, its turns, Working or Snoozed, so a changed
/// row moves only once the panel closes (DESIGN, "The rows"), and each section stays together under its eyebrow. A row
/// known by the same key as it changes (`Item.key(of:)`) keeps its place whatever it comes to be of: one whose last ask
/// goes with a briefing waiting stays among the asks, and one an ask lands on among the briefings. Core decides the
/// rows, and the panel their order (`inPanelOrder`); this decides only when a new order shows.
public struct HeldRows: Equatable, Sendable {
    public private(set) var shown: [Session] = []
    /// The part each row shown has its place in, by its key.
    private var parts: [String: Part] = [:]
    /// The board's latest, in core's order, which shows once the panel is in.
    private var latest: [Session] = []
    private var holds = false

    public init() {}

    /// The board's sessions, in core's order: whether what shows changed.
    @discardableResult
    public mutating func take(_ sessions: [Session]) -> Bool {
        latest = sessions
        return holds ? keep(sessions) : show(sessions)
    }

    /// Whether the panel is out: from its coming out the rows keep their places, and as it goes in they take core's
    /// order. Whether what shows changed.
    @discardableResult
    public mutating func hold(_ holds: Bool) -> Bool {
        guard holds != self.holds else {
            return false
        }

        self.holds = holds
        return !holds && show(latest)
    }

    /// These, in this order, each in its own part.
    private mutating func show(_ sessions: [Session]) -> Bool {
        show(sessions, in: sessions.parts { Part($0) })
    }

    private mutating func show(_ sessions: [Session], in parts: [String: Part]) -> Bool {
        self.parts = parts
        guard sessions != shown else {
            return false
        }

        shown = sessions
        return true
    }

    /// Each part on its own, in the parts' order: its rows showing, in their places, each as it now is, those gone from
    /// the board left out; a row new to the list, by its key, in its own part, under the row the panel's order has
    /// above it there, or at the part's top where it has none. Each row is known by its key, so a session's asks and its
    /// turn in Snoozed are two rows.
    private mutating func keep(_ sessions: [Session]) -> Bool {
        let places = sessions.parts { parts[Item.key(of: $0)] ?? Part($0) }
        let now = Dictionary(sessions.map { (Item.key(of: $0), $0) }) { first, _ in first }
        let held = shown.compactMap { now[Item.key(of: $0)] }
        let inPart = { (part: Part, rows: [Session]) in rows.filter { places[Item.key(of: $0)] == part } }

        return show(
            Set(places.values).sorted().flatMap { part in
                inPart(part, held).merging(inPart(part, sessions), by: Item.key(of:))
            },
            in: places
        )
    }

    /// The part of the list a row's place is held in, in their order: its section, and in Needs you what it waits for.
    /// Snoozed's asks, briefings and turns are one part, the soonest to wake first.
    struct Part: Hashable, Comparable {
        let section: BoardSection
        /// Nil but in Needs you.
        let need: Need?

        init(_ session: Session) {
            section = session.section
            need = section == .needsYou ? session.need : nil
        }

        static func < (lhs: Part, rhs: Part) -> Bool {
            guard lhs.section == rhs.section, let one = lhs.need, let other = rhs.need else {
                return lhs.section < rhs.section
            }

            return one < other
        }
    }
}

private extension [Session] {
    /// The part `part` gives each, by its key.
    func parts(_ part: (Session) -> HeldRows.Part) -> [String: HeldRows.Part] {
        Dictionary(map { (Item.key(of: $0), part($0)) }) { first, _ in first }
    }
}

extension Array {
    /// These in their order, with each of `others` not among them put in under the nearest one above it in `others`
    /// that is, or first where none is.
    func merging(_ others: [Element], by key: (Element) -> String) -> [Element] {
        var merged = self
        var placed = Set(map(key))

        for (index, other) in others.enumerated() where !placed.contains(key(other)) {
            let above = others[..<index].last { placed.contains(key($0)) }.map(key)
            let at = above.flatMap { above in merged.firstIndex { key($0) == above } }.map { $0 + 1 } ?? 0

            merged.insert(other, at: at)
            placed.insert(key(other))
        }

        return merged
    }
}
