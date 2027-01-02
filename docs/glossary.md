# Glossary: the board's words

Each word below means one thing on every page of these docs. The words are grouped by where you meet them, and listed A to Z in each group.

## On the board

**ask**: Something only you can do or decide, and can do now, posted by Claude. It wants a yes, one option, one or more options, or words back. It waits on you until you send a reply, Claude resolves it, or its session is finished. Snoozing its session only pauses it.

**the board**: Everything Claude keeps for you: projects, the sessions in them, and their items. It is a folder of files in `~/.local/state/sitrep`, with no server, account or database. In Claude Code, the button that opens the pane says `▸ show board`.

**Brief me**: Your request for Claude to give you a briefing in the chat. It goes to Claude at once, and the briefing closes once Claude has it. With no window on the session, it waits in the inbox.

**briefing**: One line from Claude that names news you asked for, or should know. It waits until you press Brief me, Seen it or Ignore, or Claude resolves it. No work waits on it, so it is never an ask. Needs you, the notch light and the counts show it in pink.

**current**: A session that isn't finished, and has a window, an ask or a briefing waiting, or a change in the last 7 days. The first message Claude gets in a conversation lists only current sessions.

**explain**: Your request for Claude to explain an ask in the chat, or to resolve the ask if it no longer stands. It goes at once, and is no answer: the ask still waits on you. The pane, the asks panel and the terminal view each send one, and so does `sitrep answer --explain`.

**finished**: A session that is closed. Claude finishes one once nothing is left on it. You can finish one from the pane if no window runs it, and its open asks and briefings then stop counting. Its parked items stay with the project.

**inbox**: Where a reply waits until a window of its session sends it on to Claude. Replies for another session go there, and so do answers, explains and Brief me from the asks panel, the terminal view or `sitrep answer`. Each session has one.

**item id**: The short id of an ask, a briefing or a parked item, such as `xsaq`. The `sitrep` command prints an item id when it posts or parks one. Its other commands, such as `answer` and `snooze`, take the id.

**multi-choice ask**: An ask that wants any of its options, at least one. Each option has a box to tick, and Claude marks the options it recommends without ticking them. Your ticks go to Claude as one reply.

**old session**: A session that is no longer current: finished, or 7 days with no window, no ask or briefing waiting, and no change. A project in the pane folds its old sessions under `show old sessions`.

**parked item**: Something Claude raised and put off, to come back to later. It belongs to the project, and names the session that parked it. It never counts as waiting on you. Under PARKED in the pane, `show picked up` lists the items you picked up or dropped, and those Claude closed.

**project**: What a session is about, named by Claude the way you'd say it, such as Northwind. It is roughly a repository. The folder a window started in never decides it.

**resolved**: An item that is done with: an ask your reply closed, a briefing you answered, or any item Claude closed. The pane lists the resolved asks and briefings of a session under RESOLVED. Asks you ignored don't show there. Every closed briefing does, and the pane can bring it back.

**session**: The board's record of one piece of work with Claude, with a status, asks and briefings. The items it parks belong to its project. It outlives its window. After `/clear`, or in a new window told to carry on, it is the same session.

**session id**: The id the board gives a session, such as `sr-nw0001`. Claude uses it to join a session. The pane and the Mac app never show it, but the `sitrep` command does. It is not Claude Code's own session id, which names one conversation and changes on `/clear`.

**single-choice ask**: An ask that wants one of its options. Each option is a button, and the option Claude recommends is marked and comes first. A press or a click on an option answers the ask. The docs also call it a single choice.

**Snooze menu**: The list of snooze choices, each with the time it wakes, then Until it moves. On the notch and in the terminal view, `z` opens it for the chosen row, with a number for each choice. A right-click on a row opens it under **Snooze**, with no numbers. **Snooze ▾** in the asks panel offers the times only, for one ask, numbered too. In the terminal view, `z` on a row's asks offers the same times, for the ask shown.

**snoozed**: Put off by you until a time you pick: a whole session, or one ask. In a snoozed session, the asks, the briefings and your turn there stop counting until it wakes. A new ask wakes it at once, and a new briefing doesn't. A session can also snooze until it moves. A snoozed ask stops counting by itself, and nothing new wakes it. Only you can snooze: Claude has no way to.

**status**: Where a session stands: its name, a one-line summary, what is under way now, and what comes next.

**Stopped**: A session at your turn: Claude has stopped and waits for your next message, with no ask waiting. The Mac app shows it in blue, and titles its banner Stopped. While a briefing waits there, the session shows as a briefing row instead. The pane has no label for it, and says "your turn there" only when it asks whether to snooze a session.

**tick**: Marking an option of a multi-choice ask as one you want. The option then shows a filled box, `■`. A tick sends nothing: Send, or **send to Claude** in the pane, sends every tick as one reply.

**Until it moves**: The snooze choice with no time. It wakes the session when Claude next ends a turn there, or sooner, the way any snooze wakes.

**window**: One running Claude Code, wherever it shows: a Ghostty window, a tab, or a tmux pane. A window runs one session at a time.

## In Claude Code

**added comment**: A comment of yours on no ask or parked item, written after you press `+ comment` in Ready to send. It goes to the Claude in this window with your next send. The board keeps no record of it.

**the band**: The line above the Claude Code prompt. It counts the asks of this session, the asks waiting elsewhere, and the briefings of every session. It ends with the button that shows or hides the pane. Each count opens the pane.

**drop**: Taking a parked item off the board from the pane, once you confirm. Claude learns only that the item is gone.

**the pane**: The board inside Claude Code, opened with `/sitrep` or from the band. It has two tabs: one named for this session, such as "⌂ Help desk redesign", and All projects. After ctrl+x tab or a click on it, the pane holds the keyboard until you press Escape.

**permission prompt**: Claude Code asking you in the window to allow a tool. A question Claude Code puts to you there counts the same way. SitRep counts a window waiting at one, beside the asks.

**pick up**: Handing a parked item to the Claude in this window, from the pane. You can pick one up from any window running a session of its project.

**Ready to send**: The foot of the pane, where replies, pick-ups and added comments wait. Nothing goes to Claude until you press **send to Claude**.

**reply**: Your answer or comment on an ask, given from the board, a Brief me, or a pick-up of a parked item. A reply for this session reaches Claude as your own message, marked "From the board:". A reply for another session goes into its inbox.

**step**: One stretch of Claude working in a window. Claude writes, often asking to run tools, and the step ends once those tools return. While Claude works, a send goes in after the current step.

**toast**: A short note Claude Code shows in the window. SitRep shows one when a new ask lands in this session: `● New ask:` and the ask title.

## In the Mac app

**Accessibility**: The macOS setting that lets SitRep read keys while the panel is open. You allow it from Settings › Edge, and System Settings keeps it under Privacy & Security › Accessibility.

**asks panel**: What the arrow on a row opens, beside the panel, as does the arrow key pointing away from the notch. It shows one session's asks, then its briefings, one at a time. A click answers a yes or a single-choice ask, with two seconds to undo. A multi-choice ask has a Send line. A words ask shows there too, with **Open in Claude ↗** to answer it in Claude.

**banner**: A macOS notification from SitRep, for a new ask or for Claude stopping. A click on one takes you to the session. Both are off until you turn them on in Settings › Notifications. **Turn On…** in the welcome window also turns on the banner for a new ask. A failure banner, such as "SitRep could not jump", "Not snoozed", "Not answered" or "Not briefed", shows even with both switches off.

**chosen row**: The row the keys act on. In the panel, it is the row under the pointer, until `↑` `↓` choose another. In the terminal view, the arrows or a click choose it.

**dimmed session**: A session drawn dimmed, because it isn't open on the device you're looking from. In the panel, that device is this Mac's screen, so a session you reach only over SSH is dimmed. In the terminal view, that device can be a phone or iPad over SSH, and a dimmed session in Needs you has a hollow dot. Its asks still count. While SitRep isn't running, the terminal view dims only a session no window runs.

**holding the keys**: The panel taking its keys, so none reaches the window in front, even one with no use at that moment. It starts when the panel opens under the pointer, or when the pointer moves onto the panel. It ends at the first key that isn't one of the panel's keys. Opened with the shortcut, the panel holds every key until it closes.

**keycap**: The number at the right end of an answer row in the asks panel, while the panel is holding the keys. Press that number to answer with the row, or to tick it on a multi-choice ask.

**the menu bar item**: The SitRep icon in the menu bar, and its menu. The menu lists your sessions under one total, such as "3 need you". The total takes in asks, permission prompts, briefings and Stopped sessions. The icon lights the same way the notch does. SitRep has no Dock icon, so this is where you reach it.

**Needs you**: The first section of the panel and of the terminal view: the sessions waiting on you. An orange row has asks, or a window waiting at a permission prompt. A pink row has only briefings. A blue row is Stopped. In the terminal view, a dot shows the same colours.

**the notch**: The black SitRep shape at the left or right edge of your screen, on every Space. It opens into the panel when you hover over it. Its light is orange while an orange row waits in Needs you. Otherwise it is pink while a briefing waits, or blue while only Stopped sessions wait. You choose Notch or Nothing under Show, in the menu or in Settings › Edge. With Nothing, the menu bar item's menu carries the board.

**the panel**: What the notch opens: your sessions, in Needs you, Working and Snoozed. A click on a session takes you to it.

**the pulse**: The notch swelling and flashing its light. By default it comes for a new ask, and when a window starts waiting at a permission prompt. For Claude stopping, you turn it on in Settings › Notifications.

**row**: A session in the panel, in the terminal view, or in the menu of the menu bar item. In the panel and the terminal view, it takes one line. In Needs you, a row with several asks or permission prompts shows their number after the session name. A pink number counts the briefings. A row with only briefings shows the newest one's words. In the terminal view, the project and the time stand at the right, and you can expand a row.

**row's arrow**: The button on a row in Needs you that opens the asks panel. It sits at the end of the row nearer the middle of the screen. At the left edge it takes the place of the time, and at the right edge the place of the dot. It shows only if the session has an ask, of any shape, or a briefing. It shows while the pointer is on the row, and stays lit while the asks panel for that row is open.

**Send line**: The line under the options of a multi-choice ask, in the asks panel and the terminal view. It reads `Choose any` until you tick an option. The asks panel then shows a count, such as `2 chosen`, and `Send 2` at the right. The terminal view shows only `Send 2`, at the left. Send sends the ticks, with two seconds to undo.

**the shortcut**: The key that opens the panel holding the keys, from any app: ⌃⌥S by default. You change or clear it in Settings › Edge. With Show set to Nothing, it opens the menu of the menu bar item.

**the welcome window**: The window SitRep opens at its first start. It shows what SitRep does, and sets your first choices, such as the sound. The first time, it also turns on Open at login. It also asks macOS for banners and control of Ghostty, both optional. Show Welcome Window, in the menu, opens it again.

**Working**: The section of the panel and of the terminal view for sessions that don't need you. Claude is running a turn there, or waits on work of its own, such as a background agent.

## In a terminal

**asks mark**: The `▹` at the right end of the chosen row in the terminal view, in place of the time. It shows only if the session has an ask, of any shape, or a briefing. It turns to `▿` while the row's asks are open.

**expand**: To show a row of the terminal view whole, with `⏎` or a tap on the chosen row; `⏎` again folds it. Its name and words wrap over as many lines as they need, and several lines waiting take a line each. A row with the asks mark opens its asks instead.

**a row's asks**: The asks of a session, shown under its row in the terminal view after `⏎` on the asks mark. They show one at a time: the ask title, how long ago it was asked, and numbered answers. A number key holds its answer for two seconds, and `u` takes it back. On a multi-choice ask, a number key ticks its option instead. The session's briefings follow its asks. On a briefing, `1` is Brief me: it goes at once, with no undo, and opens the session.

**terminal notification**: A notification that the terminal itself shows, such as Ghostty showing a macOS notification. The terminal view sends one for each new ask, unless you open it with `sitrep --no-notify`.

**the terminal view**: The board in a terminal, opened by typing `sitrep` with no command. It shows Needs you, Working and Snoozed, each session on one line until you expand it. It works in any terminal, on the Mac or over SSH.

## Getting to a session

**the jump**: What a click on a session does: it brings forward the terminal that shows the window. Ghostty gets the exact Ghostty window. Any other terminal app comes forward whole.

**plain shell syntax**: What a resume command may hold: words, pipes and `&&`, redirections, quotes, variables such as `$s`, and `$(…)`. The shells sh, bash, zsh, dash and ksh all read it the same way, so SitRep knows where each value lands. SitRep refuses a command that holds anything else, and names the part it found.

**the resume command**: What SitRep types into a new Ghostty window, for a session no terminal on this Mac shows. The terminal view runs it in its own terminal, for the session you open with `o`. The default is `cd {dir} && claude --resume {claude}`. You can set your own in Settings › General.
