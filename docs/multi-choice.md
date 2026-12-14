# Ticking several options: multi-choice asks

Some questions take more than one answer, such as which reports a nightly export should write. Claude asks these as a multi-choice ask. Each option has a box, and you tick as many as you want. Your ticks then reach Claude as one reply, so Claude never splits the question into several asks.

## Try it

1. In Claude Code, say: "Start a session on Northwind, and ask me which nightly reports to export. I may want several."
2. Type `/sitrep`, and press the ask title to open it. Each option starts with an empty box, such as `□ Open tickets by queue`.
3. Press two options. They turn lilac and their boxes fill: `■`. One reply then waits in READY TO SEND.
4. Press **send to Claude**.

Claude reads how many options you ticked, then the list:

```text
From the board:
- Choose the nightly reports → 2 of 4:
  - Open tickets by queue
  - Customer satisfaction scores
  This closes the ask: nothing more to do with it.
```

## What happens

- **A tick sends nothing.** Pressing an option, or its number key, ticks it or unticks it. Sending is a step of its own, after the ticks.
- **Claude marks the options it recommends, and ticks none.** Those options come first, marked recommended. In the pane and the terminal view, a ticked option's box and words turn lilac. The words of every other option stay in the normal colour. You tick each one you want, so you can take two of three.
- **In the pane, your ticks make one reply.** The first tick puts a reply in Ready to send, and each tick after it changes that reply. The boxes stay, so you can tick more, and none of them moves. The reply shows under the options, in place of the other buttons. There, `↺ undo` empties every box, and `✎ comment` adds your words.
- **In the asks panel and the terminal view, a Send line counts the ticks.** It reads `Choose any` until you tick an option. The asks panel then shows a count, such as `2 chosen`, and Send at the right reads `Send 2`. The terminal view shows only `Send 2`, at the left. After Send, you get two seconds to undo.
- **The arrow keys walk the options, then Send.** `↓` moves through the options, then to Send once something is ticked, then on to the next row. Space or `⏎` ticks the option you are on, or presses Send. While the asks panel holds the keys, `⌘⏎` sends from any option, once something is ticked.
- **Your ticks wait while you look away.** If you page to another ask and back, your ticks are still there. If you close the asks panel, or the asks in the terminal view, they clear. In the pane, they stay in Ready to send.

## Good to know

- **No tick, no answer.** Send stays off until you tick an option. If none is a real answer, Claude offers "None of these" as an option to tick. `✕ ignore` closes the ask unanswered.
- **`⏎` ticks, rather than opens or closes.** In the asks panel and the terminal view, `o` still opens the session, and `esc` closes the asks.
- **The terminal view has no `⌘⏎`.** A terminal passes no ⌘ keys, so press `↓` until Send, then `⏎` or space.
- **A window needs `/reload-plugins` first.** A window on an older plugin shows no multi-choice asks. See [Installing and removing SitRep](install.md).

## Reference

| Where | Tick | Send |
|---|---|---|
| The pane | A press, or its number | **send to Claude** |
| The asks panel | A click, its number, space or `⏎` | Send, `⌘⏎`, or space or `⏎` on Send |
| The terminal view | A tap, its number, space or `⏎` | Send: a tap, or space or `⏎` on it |
| `sitrep answer` | `--tick <option>`, once each | The command itself |

For the command, see [The `sitrep` command](cli.md).

## Related

- [Asks: what waits on you, in one place](asks.md)
- [Answering from the board](answering.md)
- [Same keys, wherever the board shows](keys.md)
