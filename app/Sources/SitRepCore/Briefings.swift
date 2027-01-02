/// Lee's answer to a briefing (`.ledger/specs/built/briefings.md`, "The three answers"): Brief me, which has Claude
/// give it in the chat, and goes at once; or one putting it away, Seen it or Ignore, which are held for Undo.
public enum BriefingAnswer: Sendable, Hashable {
    case brief
    case putAway(PutAway)

    public enum PutAway: Sendable, Hashable {
        case seen, ignore
    }

    /// The flag `sitrep answer` takes it by.
    var flag: String {
        switch self {
        case .brief: "--brief"
        case .putAway(.seen): "--seen"
        case .putAway(.ignore): "--ignore"
        }
    }
}

extension Answering {
    /// An answer to a briefing of a session, which wants nothing its answer could be refused for.
    public init(_ answer: BriefingAnswer, briefing: String, of session: String) {
        self.init(.briefing(answer), item: briefing, of: session, wants: nil)
    }
}

extension Board {
    /// An open briefing of the session, by its id; nil for one not on the board, as a closed one is not.
    public func briefing(_ id: String, of session: String) -> Briefing? {
        briefings(of: session).first { $0.id == id }
    }
}

extension BriefingAnswer {
    /// What its refusal's banner is titled, as the pane says it of each.
    var refused: String {
        switch self {
        case .brief: "Not briefed"
        case .putAway(.seen): "Not marked seen"
        case .putAway(.ignore): "Not ignored"
        }
    }
}

extension JumpAnswer {
    /// The banner a Brief me's jump that came to this posts, its Brief me taken: that it was sent and what becomes of
    /// it, since Claude gets it all the same, then why nothing opened, never asking for the press again
    /// (`cli/panel/reach.ts`, `briefMeSent`); none where a jump posts none. Claude briefs Lee in the chat its window
    /// holds, or, with no Claude there, once the session is carried on. Whether one is there is what the jump found,
    /// since a window just gone still reads as live; where it didn't look, or couldn't tell, `isHeld`, whether a live
    /// window holds it, says so. `place` names the session, as the words do not.
    public func banner(briefMeTo place: String?, isHeld: Bool) -> Banner? {
        guard let banner else {
            return nil
        }

        let becomes = reason?.hasClaude ?? isHeld
            ? "Claude will brief you in that session's chat." : "Claude will brief you once that session is carried on."

        return Banner(
            title: "Brief me sent", subtitle: place, body: "\(becomes) \(reason?.once ?? banner.body)", work: nil
        )
    }
}
