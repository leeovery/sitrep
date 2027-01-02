/// Lee's answer to a briefing (`.ledger/specs/briefings.md`, "The three answers"), by the flag `sitrep answer` takes it
/// by: Brief me, which has Claude give it in the chat; Seen it; or Ignore.
public enum BriefingAnswer: String, Sendable, Hashable {
    case brief, seen, ignore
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
        case .seen: "Not marked seen"
        case .ignore: "Not ignored"
        }
    }
}

extension JumpAnswer {
    /// The banner a Brief me's jump that came to this posts, its Brief me taken: that it was sent and what becomes of
    /// it, since Claude gets it all the same, then why nothing opened (`cli/panel/reach.ts`, `briefMeSent`); none where
    /// a jump posts none. Claude briefs Lee in the chat its window holds, or, with no Claude there, once the session is
    /// carried on: `isHeld` says whether a live window holds it, but for a window that just stopped answering, or a
    /// Claude suspended in its own, where none will. `place` names the session, as the words do not.
    public func banner(briefMeTo place: String?, isHeld: Bool) -> Banner? {
        guard let why else {
            return nil
        }

        let hasClaude = switch self {
        case .stoppedAnswering, .jumpedSaying: false
        default: isHeld
        }
        let becomes = hasClaude
            ? "Claude will brief you in that session's chat." : "Claude will brief you once that session is carried on."

        return Banner(title: "Brief me sent", subtitle: place, body: "\(becomes) \(why)", work: nil)
    }

    /// Why nothing opened, where its banner says; never to try again, as the Brief me is not to be pressed again.
    private var why: String? {
        if case let .stoppedAnswering(name) = self {
            return "\(Self.stopped(name))."
        }

        return banner?.body
    }
}
