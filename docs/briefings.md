# Briefings: what Claude has to tell you

You set Claude working, leave, and come back to a long chat with the result somewhere in it. A briefing saves you the search. It puts one line on the board that names the news, such as "Three slowest tests found". Press **Brief me** when you're ready, and Claude tells you in the chat.

## Try it

1. In a Claude Code window, set some work going, and leave. For example: "Start a session on Northwind. Find the three slowest tests, and write them down in docs/slow-tests.md. I'm off to lunch."
2. Claude posts a briefing once it has the news. The band above the prompt then shows `● 1 briefing`.
3. Type `/sitrep` to open the pane. The briefing waits under BRIEFINGS. Press its title to open it.
4. Press `Brief me`. Claude gives you the results in the chat, with the main point first.

## What happens

- **One line names the news.** Claude tells you the rest in the chat. An opened briefing also shows where Claude wrote the detail down, such as `see docs/slow-tests.md`.
- **`Brief me` has Claude tell you.** If no window runs the session, Brief me waits until one does. Otherwise it goes to Claude at once, as your own message. Claude gives you the news in that session's chat, ready to discuss, and the briefing closes.
- **`Seen it` says you know already.** Claude can't tell if you read its news in the chat, so the board can name news you've had. Seen it closes the briefing, and Claude starts no turn for it. At its next turn, Claude reads that you've seen it.
- **`✕ ignore` closes a briefing you don't need.** Later briefings still come.
- **A briefing arrives quietly.** It makes no sound, banner or toast, and the notch doesn't pulse. If no ask or permission prompt waits, the notch lights pink.
- **You can change your mind.** In the pane, `Seen it` and `✕ ignore` act at once. The notch and the terminal view give you two seconds to undo. After that, the pane brings back any closed briefing, even one Claude gave you. Open it under RESOLVED, and press `bring it back`.

## Good to know

- **An ask needs you, and a briefing only tells you.** An ask waits for you to do or decide something. A briefing is news, and no work waits on it. If news needs something from you, Claude posts only an ask, with the news in it.
- **Claude posts news, not progress.** A briefing is for what you asked to find out, or would be surprised not to hear. Work going to plan gets none, such as a merge or a passing test run.
- **A briefing snoozes only with its session.** A new briefing doesn't wake a snoozed session. Pressing `Brief me` wakes it. See [Putting a session off](snooze.md).
- **Claude leaves a session open while a briefing waits.** If you ask Claude to finish the session anyway, its briefings stop showing. A finished session takes no briefing, new or brought back.

## Reference

| Where | What it shows |
|---|---|
| The band | One count over every session, such as `1 briefing`, apart from the asks |
| The pane | BRIEFINGS, under ASKS; RESOLVED once closed |
| Needs you, the top list in the notch's panel | Pink rows, after the asks; a pink number on a row with asks |
| The notch light | Pink, unless an ask or a permission prompt waits |
| The menu bar item | The same light; "3 need you" counts asks and briefings together |
| The asks panel, which a row's arrow opens | Each briefing, after the session's asks |
| The terminal view | Pink rows; `1` Brief me, `2` Seen it, `x` Ignore |
| A shell | `sitrep answer` with `--brief`, `--seen` or `--ignore` |

## Related

- [Asks: what waits on you, in one place](asks.md)
- [Answering from the board](answering.md)
- [How Claude keeps the board](claude-and-sitrep.md)
