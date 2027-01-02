/// What a page of the asks panel is of (`.ledger/specs/briefings.md`, "The Mac app"): an ask of its row's session, or a
/// briefing of it, after the asks. What the two share is read here, each its own where it differs.
public enum PanelItem: Equatable, Sendable {
    case ask(PanelAsk)
    case briefing(PanelBriefing)

    /// Its id, no other ask's or briefing's of its session.
    public var id: String {
        switch self {
        case let .ask(ask): ask.id
        case let .briefing(briefing): briefing.id
        }
    }

    public var title: String {
        switch self {
        case let .ask(ask): ask.title
        case let .briefing(briefing): briefing.title
        }
    }

    /// The words of its rows, in their order.
    public var answers: [String] {
        switch self {
        case let .ask(ask): ask.answers
        case .briefing: PanelBriefing.answers
        }
    }

    /// Whether Claude recommends this answer: one of an ask's alone.
    public func recommends(_ answer: String) -> Bool {
        ask?.recommends(answer) ?? false
    }

    /// Whether Lee ticks any of its answers, sending them as one.
    public var isMulti: Bool { ask?.isMulti ?? false }

    /// What it waits for, which its dot's colour says.
    public var need: Need {
        switch self {
        case .ask: .ask
        case .briefing: .briefing
        }
    }

    /// How long it has waited at this time on the wall clock, under its title: "Asked 4m ago", or "Landed 4m ago".
    public func ageText(at now: Double) -> String {
        switch self {
        case let .ask(ask): ask.askedText(at: now)
        case let .briefing(briefing): briefing.landedText(at: now)
        }
    }

    /// When on the wall clock its age next reads differently.
    public func ageChanges(after now: Double) -> Double {
        switch self {
        case let .ask(ask): ask.ageChanges(after: now)
        case let .briefing(briefing): Session.ageChanges(since: briefing.since, after: now)
        }
    }

    /// The ask it is; nil for a briefing.
    public var ask: PanelAsk? {
        if case let .ask(ask) = self { ask } else { nil }
    }

    /// The briefing it is; nil for an ask.
    public var briefing: PanelBriefing? {
        if case let .briefing(briefing) = self { briefing } else { nil }
    }
}

extension Session {
    /// How long something of it has waited, as its page says it, `came` its word for it: "Asked 4m ago"; under a
    /// minute, "Asked just now".
    static func sinceCame(_ came: String, _ since: Double, at now: Double) -> String {
        Age(now - since) == .now ? "\(came) just now" : "\(came) \(ageText(now - since)) ago"
    }
}
