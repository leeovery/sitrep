import SitRepCore
import SitRepPanel

/// The asks panel's briefings (`.ledger/specs/briefings.md`, "The Mac app"): which a board gives each row, what a press
/// on one's page comes to, and what its two held answers do as the sending line says it.

extension Board {
    /// The briefings the asks panel answers, by the sessions of the rows they wait on Lee in: none for a row that
    /// counts none, as one whose session sleeps.
    var panelBriefings: [String: [PanelBriefing]] {
        rows.filter { $0.briefings > 0 }.reduce(into: [:]) { briefings, row in
            let stops = row.lines.filter { $0.kind == .permission || $0.kind == .question }.map(Session.Line.init)
            let waiting = self.briefings(of: row.session).filter(\.waitsOnLee)

            if !waiting.isEmpty {
                briefings[row.session] = waiting.map { PanelBriefing($0, stops: stops) }
            }
        }
    }
}

private extension PanelBriefing {
    init(_ briefing: Board.Briefing, stops: [Session.Line]) {
        self.init(
            id: briefing.id, title: briefing.title, ref: briefing.ref,
            since: briefing.openedAt.timeIntervalSince1970 * 1000, stops: stops
        )
    }
}

extension AsksPanel {
    /// Whether it shows a briefing whose Brief me a press takes now, as none is while an answer is held: the digit that
    /// presses it then jumps, as `o` does, so it acts only where the tap ended the hold with it.
    var briefs: Bool { row != nil && shown?.item.briefing != nil && !isHolding }

    /// What a press on a part of a briefing's own page comes to: Brief me sent at once, its row jumping; Seen it, or
    /// Ignore, held as an ask's answer is. Nil for any other part, as its page has none.
    func pressed(_ part: AsksPart, of briefing: PanelBriefing, on asks: AsksShown) -> AsksPress? {
        let answer = { Answering($0, briefing: briefing.id, of: asks.session.id) }

        switch part {
        case .answer(PanelBriefing.briefMe): return .brief(answer(.brief), row: asks.row)
        case .answer: return .answer(answer(.seen))
        case .ignore: return .answer(answer(.ignore))
        case .page, .snooze, .explain, .open, .undo, .send: return nil
        }
    }
}

extension PanelKey {
    /// Brief me's digit, on a briefing's page.
    static let briefMe = PanelKey.digit(PanelBriefing.briefMeDigit)
}

extension BriefingAnswer {
    /// Its row on a briefing's page; none for Ignore, which is in the foot.
    var rows: [Int] {
        switch self {
        case .brief: [PanelBriefing.briefMe]
        case .seen: [PanelBriefing.seenIt]
        case .ignore: []
        }
    }

    /// What the sending line says it does while it is held, in the terminal view's words: nothing of either is sent to
    /// Claude. Brief me never is held.
    var putting: (lead: String, words: String?) {
        switch self {
        case .brief, .seen: ("Marking", "seen")
        case .ignore: (Sending.ignoring, nil)
        }
    }
}
