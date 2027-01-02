# Same keys, wherever the board shows

Press `z` on a session to snooze it, `o` to go to its window, and `1` to answer an ask. They work the same at the notch, in the terminal view and in Claude Code. With ⌃⌥S, you reach every session without the mouse.

## Try it

1. Open Settings › Edge. Under Keys, click **Allow…** beside Accessibility. In the macOS prompt, click **Open System Settings**, and turn SitRep on.
2. Press ⌃⌥S. The panel opens, with the first session in Needs you chosen.
3. Press `↓` until the chosen session has an ask, then the arrow pointing away from the notch. The asks panel opens.
4. Press `1` to send the first answer. For two seconds, `⌘Z` takes it back.

## What happens

- **Pointing gives the panel the keys.** The panel takes the keys as your pointer opens it, and chooses the row under the pointer. Off the rows, `↓` chooses the first row. The first key the panel doesn't use goes to the window in front, and the panel lets go until the pointer moves.
- **The shortcut gives the panel every key.** Opened with ⌃⌥S, the panel holds them until it closes. `esc` closes a menu, then the asks panel, then the panel. `⏎`, `o` and ⌃⌥S close the panel too.
- **`⏎` goes there, and the arrow keys look closer.** `⏎` and `o` jump to the window. The arrow key pointing away from the notch opens the asks panel, then pages on. The other arrow key pages back, then closes the asks panel.
- **Numbers choose what is open.** In the asks panel, `1` to `9` answer, and each answer row shows its number in a keycap. On a briefing, `1` is Brief me: it goes at once, with no undo, then jumps to the window. `2` is Seen it. On a multi-choice ask, keys tick and send, `⏎` included: see [Ticking several options](multi-choice.md).
- **The pane presses buttons by key.** `1` to `9` press the answers of an opened ask in order. On a briefing, `1` presses `Brief me` and `2` presses `Seen it`. `x` presses `✕ ignore` or `✕ drop`, and `z` presses `snooze` for that ask only. The pane has no `e`: press `? explain`.

## Good to know

- **The panel needs Accessibility to read keys.** Without it, the panel takes no keys and shows no keycaps, and ⌃⌥S opens it with nothing chosen.
- **Keys with ⌘, ⌃, ⌥ or Fn go through.** Unless a menu is open, such a key reaches the window in front, and so does F1 to F20. Under the shortcut, it closes the panel too. Only the shortcut, `⌘Z` while an answer sends, and `⌘⏎` on a multi-choice ask stay with SitRep.
- **A password prompt turns the keys off,** because macOS then gives SitRep none.
- **The pane takes keys only while holding the keyboard.** Press ctrl+x tab or click the pane first, and `esc` hands the keys back to the prompt. The pane draws no numbers.

## Reference

With the notch on the right, `←` and `→` swap.

On the panel:

| Key | What it does |
|---|---|
| `↑` `↓`, `k` `j` | Choose another row |
| `⏎`, `o` | Jump to the window |
| `→` | Open the asks panel |
| `z` | Open the Snooze menu, or wake a snoozed row |
| `s` | Unfold or fold Snoozed |

In the asks panel:

| Key | What it does |
|---|---|
| `1`–`9` | Answer with that row |
| `x` | Ignore |
| `e` | Explain the ask, then jump |
| `z` | Open the ask's **Snooze ▾** menu |
| `⏎`, `o` | **Open in Claude ↗**; `⏎` ticks on a multi-choice |
| `→` | Show the next ask or briefing |
| `←` | Show the ask or briefing before, or close |
| `⌘Z` | Undo, while an answer sends |

In both Snooze menus, `1` to `9` choose and `z` closes. There, `k` `j` move like `↑` `↓`.

The terminal view keeps its own list, in [The board in any terminal](terminal.md). On a row's asks, three keys differ:

- `⏎` opens and closes the asks, but ticks on a multi-choice ask.
- `←` `→` only page; `esc` closes.
- `u` undoes an answer, because a terminal passes no ⌘ keys.

If Show is Nothing, or a full-screen app hides the notch, ⌃⌥S opens the menu bar item's menu.

To change or clear the shortcut, see [Settings, pane by pane](settings.md).

## Related

- [The edge of your screen](notch.md)
- [Answering from the edge of your screen](answering-edge.md)
- [The board in any terminal](terminal.md)
