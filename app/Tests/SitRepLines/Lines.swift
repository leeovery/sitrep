import Foundation

/// What the real CLI printed at version 4, on 1 January 2027: `sitrep watch`, each run over a board seeded in a scratch
/// `XDG_STATE_HOME` of its own, its clock set back to the board's day and its steps taken in turn. The boards but
/// `briefings`' are those the CLI first printed in October and November 2026, seeded again from what it printed then, so
/// their sessions, their words and their times are as they were; their version, and that of each window up to date with
/// it, is the CLI's that printed them here.
///
/// The names, ids and words are placeholders, never Lee's work.
public enum Lines {
    /// A line of `sitrep watch` laid out to read, and the one not as the CLI prints it now: a board of 19 October 2026 cut
    /// to three sessions, an ask, a permission prompt and a turn, the prompt new on it, moved by hand to version 4 and
    /// given what that brought. It still lacks what the CLI did not print that day, `snoozed`, a line's `subject` and
    /// `until`, an ask's `reply` and `recommended`, and a window's zmx session, `jumpOrder` and `directory`, which the
    /// decoder's checks of a line without them read it for.
    public static let pretty = printed("watch-pretty.json").trimmingCharacters(in: .newlines)

    /// The first line over a board of 20 October 2026: Trey Research's ask, which a window holds, and Woodgrove's, which
    /// none does.
    public static let twoAsks = printed("watch-two-asks.jsonl").trimmingCharacters(in: .newlines)

    /// The first two lines over a board of 22 October 2026: Woodgrove's Dashboard redesign, a words ask and its window
    /// stopped on a permission prompt since; Tailspin's Finish the Tailspin migration, its window working, three asks
    /// waiting; Lucerne's Onboarding, away, a choice waiting; Wingtip's Pricing discussion on your turn; Trey Research's
    /// The desktop app working; Litware's The installer on its own work. Then a fourth ask posted into Tailspin's
    /// session, new on the second line, its row first.
    public static let bySession = printed("watch-by-session.jsonl").split(separator: "\n").map(String.init)

    /// Four lines over a board of 20 October 2026: Trey Research's The desktop app, a window working on it, with a yes, a
    /// choice and a words ask waiting; Woodgrove's two windows, one stopped on a permission prompt beside its ask;
    /// Lucerne's away session with a choice waiting; Litware's away one with nothing. Then the yes answered and the words
    /// ask ignored, both on their way; both delivered; and Lucerne's session finished.
    public static let watch = printed("watch.jsonl").split(separator: "\n").map(String.init)

    /// The first two lines over another board of that day: Woodgrove's Usage session, away, then an ask posted into
    /// it, new on the second line.
    public static let newAsk = printed("watch-new-ask.jsonl").split(separator: "\n").map(String.init)

    /// The first line over a board of 22 October 2026: Trey Research's The desktop app, its window on its own work
    /// waiting on three agents, and Litware's The installer, its window waiting on a one-off wake 12 minutes off, its row
    /// first.
    public static let onItsWork = printed("watch-on-its-work.jsonl").trimmingCharacters(in: .newlines)

    /// Three lines over a board of 23 October 2026: Tailspin's Finish the Tailspin migration, away, three asks
    /// posted, k1 snoozed until five seconds on and k2 for an hour, k3 waiting, so the session has a row in Needs you and
    /// one in Snoozed; then k1 woken at its time, new on the line; then k2 woken by Lee, back in Needs you and new on no
    /// line.
    public static let snoozed = printed("watch-snoozed.jsonl").split(separator: "\n").map(String.init)

    /// Three lines over a board of 4 November 2026 at 19:19, each session's window at Lee's turn, snoozed by the lines
    /// that day's `sitrep snooze --turn` wrote: Northwind's Ledger export, its turn until it moves; Contoso's Onboarding
    /// flow, its turn until 09:00 tomorrow; Fabrikam's Release notes, its turn not snoozed. Then Contoso's woken by that
    /// day's `sitrep wake --turn`, back on Your turn; then Northwind's window at a new turn, which ends its snooze, back on
    /// Your turn at the top.
    public static let snoozedTurn = printed("watch-snoozed-turn.jsonl").split(separator: "\n").map(String.init)

    /// The first line over another board of that day, Needs you newest first: Northwind's Ledger export, away, a yes
    /// waiting since 09:00 (k1) and another since 12:00 (k2); Contoso's Onboarding flow, away, a yes waiting since 11:00.
    public static let newest = printed("watch-newest.jsonl").trimmingCharacters(in: .newlines)

    /// Three lines over a board of 1 January 2027 at noon, with a briefing everywhere one sits: Northwind's Help desk
    /// redesign, an ask waiting and a briefing beside it, posted at 11:20, seen, and brought back at 11:45; Contoso's
    /// Shift schedules, its window working, two briefings; Tailspin's Onboarding flow, at Lee's turn, one; Fabrikam's
    /// Invoice ledger, away, one; Woodgrove's Mobile app, at Lee's turn with none; and Litware's Data import, away, its
    /// one briefing asleep with its session until 13:00. Then a briefing posted into Woodgrove's session; then
    /// Tailspin's Brief me on its way, back on Your turn.
    public static let briefings = printed("watch-briefings.jsonl").split(separator: "\n").map(String.init)

    private static func printed(_ name: String) -> String {
        guard let url = Bundle.module.url(forResource: "Printed/\(name)", withExtension: nil),
              let text = try? String(contentsOf: url, encoding: .utf8)
        else {
            fatalError("The fixture \(name) is missing from SitRepLines")
        }

        return text
    }
}
