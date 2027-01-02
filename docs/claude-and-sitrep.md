# How Claude keeps the board

You keep talking to Claude in the chat, and Claude keeps the board as it works. It starts a session for real work, sets the status when the work moves on, and posts an ask only when it needs you. Each ask is said in the chat as well, so you never have to read the board to follow along.

## Try it

1. In Claude Code, start a piece of work: "Let's redesign the help desk for Northwind."
2. Claude starts a session, and Help desk redesign appears on the board, with its status.
3. Mention something for later, and say "put that on the board". Claude parks it.
4. Type `/sitrep` to see the session, its status and the parked item.

## What happens

- **Claude starts a session for work that lasts.** That means work across several turns, or work that will need you, such as a feature or a design. A quick question gets no session.
- **Each conversation starts with a guide.** The first message tells Claude how to keep the board. It also lists the current sessions, each with its session id.
- **Each piece of work gets its own session.** New work gets a new session, even if the project has one open, and so does the next piece once a PR merges. Say "let's carry on with the help desk redesign" in a new window, and Claude joins that session by its id.
- **Claude asks only when it needs you.** It posts an ask when it can't go on without you, or when your judgement changes what comes next. It also asks when it leaves you something to do, such as a merge.
- **The shape follows what you give back.** A go or an approval is a yes. Claude words its button as the go you'd give, such as `✓ Go` or `✓ Ship it`. One of several options is a single-choice ask. One or more of them is a multi-choice ask, with "None of these" among them if none is a real answer. Claude marks each option it leans toward `· recommended`, but ticks none for you. Something you write back is a words ask.
- **Claude posts news as a [briefing](briefings.md).** That is news you asked for, or would be surprised not to hear, such as a broken main branch.
- **Board changes reach Claude.** When the board changes, such as when you drop an item, Claude gets the session's board as it now stands at its next turn. A join hands Claude that board too, to correct anything stale.

## Good to know

- **Only the main conversation writes to the board.** A subagent that calls a sitrep tool is refused, and told to put it in its report instead.
- **Claude can't snooze a session.** It has no tool for it: only you put a session off. Claude can finish a session once nothing is left on it, and what it parked stays with the project. While a briefing waits, Claude finishes the session only if you ask.
- **An answer in the chat counts.** If you answer an ask in the chat, Claude resolves the ask itself. News you take up in the chat counts too, and Claude then resolves its briefing. If you send an explain, Claude explains the ask in the chat and puts it to you again, or resolves it if the work has moved on.
- **Claude is told never to name ids to you.** Session and item ids are for the tools. In the chat, Claude names an ask or a session by its words.

## Reference

Claude calls these tools. You never call them yourself.

| Tool | What it does |
|---|---|
| `start` / `join` | Starts a session in a project, or joins one by its id |
| `status` | Sets the name, summary, what is under way, and what is next |
| `ask` / `brief` | Posts an ask of any shape, or a briefing that names the news |
| `park` | Parks something for later, on the project |
| `resolve` / `reopen` / `edit` | Closes, reopens or corrects an item, with a reason if given |
| `finish` | Finishes the session; refused while a briefing waits, unless you asked |
| `project` / `move` | Renames the project or says where it lives; moves the session at your word, making the project if the name is new |
| `board` | Reads the board back, so Claude can check and repair it |

## Related

- [Asks: what waits on you, in one place](asks.md)
- [Answering from the board](answering.md)
- [Sessions outlive their windows](sessions.md)
