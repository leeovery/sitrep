# The `sitrep` command: the board from a shell

Run `sitrep` to see the board from a shell, or to post to it from a script. Most people never need it: Claude keeps the board through its own tools, and SitRep runs the command for you.

## Where it is

The command is `bin/sitrep` in the plugin's folder. SitRep installs its own copy of the plugin, so the command is here:

```text
~/Library/Application Support/sitrep/bin/sitrep
```

That copy is a single program, and needs nothing else installed. SitRep.app carries a copy of its own, and the Homebrew install links that copy into the Homebrew `bin` folder. Any shell or script with that folder on its PATH runs `sitrep`.

If you run the plugin from a clone of the repository, the `bin/sitrep` in the clone runs on Bun.

## An example

List your sessions, then print one of them:

```console
$ sitrep list
Northwind
  sr-nw0001  Help desk redesign (2 waiting, 1 briefing, 1 parked)
  sr-nw0002  Invoice ledger
Contoso
  sr-ct0001  Shift schedules (1 waiting)
$ sitrep board --session sr-nw0001
sitrep board: Help desk redesign (sr-nw0001)
Summary: Redesign the help desk, page by page
Now:
- Laying out the ticket page
Next: The replies page
Open asks:
- xsaq wants one of its options, waiting on the user: Thread replies, or keep them flat?; options: Threaded | Flat; recommended: Threaded
- 7way wants a yes (Approve), waiting on the user: Review the ticket page
Briefings for the user:
- m4rd: Three slowest tests found; ref: docs/slow-tests.md
Parked:
- dbp3: Dark mode for the help desk
```

The list gives each session id. The brackets count what the session holds:

- `open`: a window is running the session.
- `waiting`: asks waiting on you.
- `snoozed`: asks snoozed, with their session or alone.
- `1 briefing`: news from Claude that waits on you.
- `parked`: items the session parked, which never wait on you.

A project with nothing current but parked items shows `no current sessions (1 parked)`. The board names each item by a short id, such as `xsaq`. Other commands take these ids.

## The commands

| Command | What it does |
|---|---|
| `list` | Lists the sessions in each project, with their ids |
| `board` | Prints a session: status, open asks and briefings, and the project's parked items |
| `status` | Sets where a session stands, giving only what changed |
| `ask <title>` | Posts an ask, and prints its id |
| `brief <title>` | Posts a briefing, and prints its id |
| `park <title>` | Parks an item on the session's project, and prints its id |
| `answer <item> <answer>` | Answers an ask or a briefing, the way you would on the board |
| `snooze <ask>...` | Snoozes a session, or one ask with `--ask` |
| `wake` | Wakes a snoozed session now |
| `finish` | Finishes a session no window is running |
| `move <project>` | Moves a session to a project already on the board; it makes none |
| `watch` | Prints the board as JSON at each change, for SitRep |

In a terminal, `sitrep` with no command opens the board there: see [The board in any terminal](terminal.md). `sitrep --help` lists every command with its flags. `sitrep <command> --help` says more about one.

## Naming the session

Every command but `list` and `watch` works on one session. Name it with `--session`:

```bash
sitrep wake --session sr-nw0001
```

Or set `SITREP_SESSION` once, and leave the flag off:

```bash
export SITREP_SESSION=sr-nw0001
sitrep wake
```

If you give both, `--session` wins. The pane and SitRep never show a session id, but `sitrep list` does.

## Posting an ask

An ask takes `--wants`, and then the flags for its shape:

| `--wants` | Flag | What it gives |
|---|---|---|
| `yes` | `--yes <label>` | The button's verb, 20 characters at most. Required |
| `single` | `--option <option>` | One option each time; two at least |
| `single` | `--recommended <option>` | The option you lean toward |
| `multi` | `--option <option>` | One option each time; two at least |
| `multi` | `--recommended <option>` | An option you lean toward; one each time |
| `words` | `--needs <words>` | What the words should be. Optional |

For example, a single-choice ask, which prints the new ask id:

```console
$ sitrep ask "Thread replies, or keep them flat?" \
    --wants single \
    --option Threaded --option Flat \
    --recommended Threaded \
    --session sr-nw0001
xsaq
```

A multi-choice ask takes `--wants multi`. Give `--recommended` once for each option you lean toward:

```console
$ sitrep ask \
  "Choose the nightly reports" \
  --wants multi \
  --option "Open tickets by queue" \
  --option "Agent response times" \
  --option "Customer satisfaction scores" \
  --option "None of these" \
  --recommended "Open tickets by queue" \
  --recommended "Agent response times" \
  --session sr-nw0001
k4tz
```

Every word that isn't a flag goes into the title. Quote the title if it holds a character the shell reads, such as `?`. Both `ask` and `park` also take two flags:

- `--where <words>` says in words where to look.
- `--ref <ref>` points to your own record of the item.

## Posting a briefing

A briefing takes a title and `--ref`, and both are required. The title names the news, and `--ref` says where the detail is written down:

```console
$ sitrep brief "Load test results are in" \
    --ref docs/load-test.md \
    --session sr-nw0001
828e
```

Claude reads the detail from that place when you ask for the briefing. A title that runs on into the news is refused, such as "Load test results: 20% faster". So is a briefing for a finished session, because it would show nowhere. See [Briefings: what Claude has to tell you](briefings.md).

## Other flags

- **`status`** takes `--name`, `--summary`, `--now` and `--next`. Give `--now` once for each line under way: together they replace the whole list. `--now ""` empties it, and `--next ""` clears it.
- **`answer`** takes the ask id, then the answer. For a yes, that is the word on its button, such as `Approve`. For a single-choice ask, it is one of the options. For a words ask, it is your words, on one line. With `--wants`, you say what the ask wanted when you saw it, such as `single`. If the ask now wants something else, the answer is refused.

  A multi-choice ask takes `--tick <option>` in place of an answer, once for each option you tick:

  ```console
  $ sitrep answer k4tz \
      --tick "Open tickets by queue" \
      --tick "Customer satisfaction scores" \
      --session sr-nw0001
  ```

  Claude reads how many you ticked, then the list, such as `2 of 4:`. Words, or a `--tick` on any other ask, are refused.

  `--ignore`, in place of an answer, ignores any ask. A comment needs the Claude Code prompt. The answer goes into the session's inbox. The session's Claude Code window sends it to Claude as your own message, now or once a window takes the session up.

  `--explain`, in place of an answer, sends an explain: Claude explains the ask in the chat, or resolves the ask if it no longer stands. The ask still waits on you. If an explain is on its way to that ask already, `--explain` writes nothing. The asks panel and the terminal view send an explain this way.

  A briefing takes one of three flags, and no words:

  - `--brief` has Claude give the briefing in the chat. It goes into the inbox, as an answer does.
  - `--seen` closes the briefing because you know already.
  - `--ignore` closes it because you don't need the detail.
- **`snooze`** names every ask waiting on you in the session, so none is snoozed unseen. A session with no asks takes no ids, if it is at your turn or has a briefing waiting. `--until <ms>` sets the wake time, in milliseconds since the epoch. Without it, the session sleeps until it moves. In the terminal view, `z` writes the same line, and its menu works out the time.

  `--ask <id>` in place of the ids snoozes only that ask, and needs `--until`. The other asks stay waiting. The asks panel snoozes one ask this way. The pane writes the same line through its own window.
- **`list`** shows the current sessions. Projects whose directory holds your current folder come first. `--project <name>` lists only that project.

For example, approve the review from the sample, then snooze the session for an hour:

```bash
sitrep answer 7way Approve --session sr-nw0001
sitrep snooze xsaq \
  --until $(( ($(date +%s) + 3600) * 1000 )) \
  --session sr-nw0001
```

## JSON for tools

`list` and `board` take `--json`. Each prints one JSON object, with a `v` field for the version of its shape.

| Command | What the JSON holds |
|---|---|
| `list --json` | Every project listed, with counts and each session |
| `board --json` | One session: open asks and briefings, the items it parked itself, the latest status changes, and resolved asks and briefings |
| `watch` | The whole board, one line of JSON at each change |

The text form of `board` lists every item parked in the project, not only this session's.

These fields carry the briefings:

- `briefings` counts them, on each session and project, in `head`, and on each row of `watch`.
- `briefings` in `board --json` lists the open ones, each with its `title` and `ref`. In `watch`, a session's list is `briefingItems`.
- `resolvedBriefings` in `board --json` lists the closed ones. `state` says how each closed: `briefed`, `seen`, `ignored`, or `closed` by Claude. `resolved` holds only asks.

`watch` prints version 4 of its shape. A row's `section` can be `briefing`: a session with briefings waiting, and no ask or permission prompt. That row's `turn` holds what its windows are doing, or `null`.

In `board --json` and `watch`, `wants` names the shape as `--wants` does, such as `multi`. A single or multi-choice ask lists the options Claude recommends first, then the rest in Claude's order. The text form keeps Claude's order. `recommended` is one option or `null`. On a multi-choice ask, it is a list, empty if Claude recommends none.

## Exit codes

| Code | Meaning |
|---|---|
| `0` | Done |
| `1` | A usage error, a refused input, or a failure |
| `2` | No such session |
| `129`, `130`, `131`, `143` | The terminal view ended by SIGHUP, SIGINT, SIGQUIT or SIGTERM |

A refusal prints one line to standard error, starting `sitrep:`, that says what to fix.

If SIGTERM or SIGHUP comes while the terminal view runs your resume command, `sitrep` waits for that command to end, then exits 143 or 129.

With no command, `sitrep` opens the terminal view only if standard input and output are both a terminal, and `TERM` isn't `dumb`. Otherwise it prints the help to standard error and exits 1.

## Related

- [How Claude keeps the board](claude-and-sitrep.md)
- [Installing and removing](install.md)
- [The board's words](glossary.md)
