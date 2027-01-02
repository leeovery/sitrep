import SitRepCore

/// Lee's Brief me from the asks panel (`.ledger/specs/built/briefings.md`, "The three answers"): sent at once, and its
/// session jumped to beside it, as Explain's is. Where the jump opens nothing its banner says the Brief me was taken
/// and what becomes of it, then why nothing opened; one the CLI refused has its own banner, and the jump's says only
/// why.
@MainActor
struct BriefMe {
    /// A jump to a session, its failure's banner in the words given, where any are, and what to tell once it answers.
    typealias Jump = (String, Clicks.Telling?, @escaping (JumpAnswer) -> Void) -> Void

    let answers: Answers
    let jump: Jump
    /// The board as last heard.
    let board: () -> Board?

    func sent(_ answering: Answering, answered: @escaping (JumpAnswer) -> Void) {
        let session = answering.session
        // named now: taken, its session may have no row left to name it by
        let place = board()?.place(of: session), sent = answers.send(answering)

        jump(session, { answer in
            guard case .written = await sent.value else {
                return answer.banner
            }

            return answer.banner(briefMeTo: place, isHeld: board()?.isHeld(session) ?? false)
        }, answered)
    }
}
