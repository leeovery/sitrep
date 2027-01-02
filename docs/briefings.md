# Briefings: what Claude has to tell you

While you sleep or work elsewhere, Claude finds things out. A speed test ends, or the main branch turns out to be broken. A briefing puts one line on the board saying what landed, such as "Search speed test results landed". When you're ready, press **Brief me**, and Claude tells you the rest in the chat.

## Try it

1. In a Claude Code window, set work going that ends in news. For example: "Start a session on Northwind, test how fast the help desk search is, and write down what you find."
2. Claude posts a briefing, and the band above the prompt shows `● 1 briefing`.
3. Type `/sitrep` to open the pane. The briefing waits under BRIEFINGS. Press its title to open it.
4. Press `Brief me`. Claude gives you the results in the chat, with the main point first.

## What happens

- **One line says what landed.** The news itself waits for the chat. An opened briefing also shows where Claude wrote the detail down, such as `see docs/search-speed.md`.
- **`Brief me` has Claude tell you.** It goes to Claude at once, as your own message. Claude gives you the news in that session's chat, ready to discuss, and the briefing closes. If no window runs the session, Brief me waits until one does.
- **`Seen it` says you know already.** The briefing closes, and Claude starts no turn for it. At its next turn, Claude reads that you've seen it.
- **`✕ ignore` drops that one.** Press it if you don't need the detail. It says nothing about later briefings.
- **A briefing lands quietly.** It makes no sound, banner or toast, and the notch doesn't pulse. If no ask or permission prompt waits, the notch lights in a colour that means a briefing.
- **You can change your mind.** In the pane, `Seen it` and `✕ ignore` act at once. To undo one, open the briefing under RESOLVED, and press `bring it back`. The notch and the terminal view give you two seconds to undo.

## Good to know

- **A briefing is never an ask.** Nothing is held up while it waits, so it counts apart. If news needs you to do or decide something, Claude posts an ask that carries the news.
- **Claude posts news, not progress.** A briefing is for what you asked to find out, or would be surprised not to hear. Work going to plan gets none, such as a merge or a passing test run.
- **A briefing snoozes only with its session.** A new briefing doesn't wake a snoozed session. `Brief me` does. See [Putting a session off](snooze.md).
- **Claude leaves a session open while a briefing waits.** If you ask Claude to finish the session anyway, its briefings stop showing.

## Reference

| Where | What it shows |
|---|---|
| The band | One count over every session, such as `1 briefing` |
| The pane | BRIEFINGS, under ASKS; RESOLVED once closed |
| Needs you | Briefing rows, after the asks and before Stopped |
| The notch light | A colour of its own, unless an ask or a permission prompt waits |
| The asks panel | Each briefing, after the session's asks |
| The terminal view | The same; `1` Brief me, `2` Seen it, `x` Ignore |
| A shell | `sitrep answer` with `--brief`, `--seen` or `--ignore` |

## Related

- [Asks: what waits on you, in one place](asks.md)
- [Answering from the board](answering.md)
- [How Claude keeps the board](claude-and-sitrep.md)
