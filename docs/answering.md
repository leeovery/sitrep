# Answering from the board

An ask waits in the pane with its buttons, so you answer it without finding the window or scrolling back through the chat. Each answer queues a reply. Then one send carries every reply to the right Claude, in this session or another. It helps most when several sessions wait on you.

![Claude Code in Ghostty, with the pane docked beside the chat. In the chat, a message from the board reads "From the board:", then "Which editor should replies use? → Markdown", then "This closes the ask: nothing more to do with it." In the pane, a single-choice ask reads "Thread replies, or keep them flat?", with the buttons Threaded · recommended, Flat, comment, ignore, explain and snooze.](../art/screens/claude-code.webp)

*A reply sent from the pane reaches Claude as "From the board:", while the next ask waits.*

## Try it

1. Type `/sitrep` to open the pane, and press the title of an ask to open it.
2. Press a button, such as `✓ Go` or the option you want. The reply waits in READY TO SEND, at the foot of the pane.
3. Press **send to Claude**. Claude gets a message that starts "From the board:".

## What happens

- **You write words in the Claude Code prompt.** After `✎ Answer`, the band reads `✎ Your next Enter answers "…"`. After `✎ comment`, it reads `✎ Your next Enter comments on "…"`. Press Escape once to reach the prompt, then write and press Enter. The words go to Ready to send, and `cancel` on the band backs out.
- **Replies wait in Ready to send.** Each has `✕`, and under its ask, `↺ undo`. A reply with words also has `✎ edit`, and a bare yes, option or tick has `✎ comment`. `+ comment` adds a comment on no ask, for this window's Claude. Ticks on a multi-choice ask make one reply: see [Ticking several options](multi-choice.md). Nothing goes until you press **send to Claude**. A snooze, a wake or a finish skips Ready to send and acts at once.
- **A reply for this session arrives as your own message.** It starts "From the board:", and under each ask one line says what to do. "This closes the ask: nothing more to do with it." Or: "This leaves the ask open: act on it, then resolve it, or reword it with edit to hand it back to the user."
- **A send goes in after Claude's current step.** Mid-turn, Ready to send shows `⧗ Goes in after Claude's current step.` and `↺ take back`. SitRep then stops the turn and sends the message, and Claude carries on. A running tool or command holds the send. If no tool follows, or you typed a slash command or cleared a draft mid-turn, the send waits for the turn's end.
- **A reply for another session goes into that session's inbox.** A window running that session sends it on, and its band shows `✦ 1 reply from the board`. Until one does, the reply waits.
- **`? explain` goes at once, for Claude to explain the ask.** Ready to send keeps its replies. Claude says in that session's chat what the ask needs and why, then asks you again.

## Good to know

- **A [briefing](briefings.md) has its own buttons.** `Brief me` has Claude tell you the news, `Seen it` says you know it, and `✕ ignore` closes it unheard. Each acts at once, and skips Ready to send.
- **You can answer elsewhere.** See [Answering from the edge of your screen](answering-edge.md) and [The board in any terminal](terminal.md). From a shell, use `sitrep answer`, in [The `sitrep` command](cli.md).
- **A comment on its own leaves the ask open.** Every other reply closes it, `✕ ignore` included. If Claude rewords the ask after your comment, the ask waits on you again.
- **You can type the words first.** `✎ Answer`, `✎ comment` and `+ comment` keep what the prompt holds, for your next Enter. `✎ edit` needs an empty prompt.
- **An image waits in Ready to send too.** SitRep saves it as a file for Claude, and clears it after 14 days.

## Reference

| Button | On | What it does |
|---|---|---|
| `✓` a verb, or an option | A yes or a single choice | Answers; closes the ask |
| `✎ Answer` | A words ask | Sends words; closes the ask |
| `✎ comment` | Any ask but a words ask | Sends words; leaves it open |
| `✕ ignore` | Every ask | Closes the ask, unanswered |
| `? explain` | An ask waiting on you | Claude explains it in the chat |
| `snooze` | An ask waiting on you | Asks until when; puts that ask off |
| `↺ take back` | A send held | Returns its replies to Ready to send |
| `+ comment` | Ready to send | Adds a comment on no ask |

Keys press these buttons too: see [Same keys, wherever the board shows](keys.md).

## Related

- [Asks: what waits on you, in one place](asks.md)
- [The board in Claude Code](pane.md)
- [Putting a session off](snooze.md)
