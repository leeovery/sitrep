import { expect, test } from './kit'
import {
  boardText,
  onBoardText,
  parkedBy,
  projectParked,
  startText,
  summarise,
  summariseProject,
  toldSummary,
} from '../core'
import { boardPieces, MIN, PERSON, SENDER, T0, W1, W2 } from './data'
import {
  beat,
  choiceAsk,
  delivered,
  drop,
  file,
  finish,
  fold,
  oldNote,
  park,
  reply,
  resolve,
  seen,
  snoozeSession,
  status,
  yesAsk,
  type Line,
} from './lines'
import { inZone, LONDON, wallClock } from './zoned'

const NOW = T0 + 60 * MIN

const SESSION = fold(
  {
    logs: {
      [W1]: file(
        [
          T0 + 1 * MIN,
          status(['Waiting on your review of round 1', 'Drawing Inbox, round 2'], {
            next: 'Inbox, round 3',
          }),
        ],
        [
          T0 + 2 * MIN,
          {
            type: 'ask',
            id: 'k1',
            wants: 'yes',
            yes: 'Approve',
            title: 'Review round 1',
            where: 'In Paper: page "round 1"',
          },
        ],
        [
          T0 + 2 * MIN,
          choiceAsk('k2', 'Keep the ledger 400 days, or forever?', ['400 days', 'Forever']),
        ],
        [T0 + 2 * MIN, yesAsk('k3', 'Try it on the iPad', 'It works')],
        [T0 + 2 * MIN, yesAsk('k4', 'Run the apply', 'Done')],
        [T0 + 3 * MIN, reply('r1', 'k3', 'comment', { note: 'It fails after the code' })],
        [T0 + 3 * MIN, delivered('r1')],
        [T0 + 4 * MIN, resolve('k4')],
        [T0 + 5 * MIN, park('p1', 'A priority badge')],
        ...[1, 2].map((n): Line => [T0 + (5 + n) * MIN, oldNote(`n${n}`, `Note ${n}`)]),
      ),
    },
    inbox: { [SENDER]: file([T0 + 20 * MIN, reply('r2', 'k1', 'yes', { note: 'Lovely' })]) },
    presence: { [W1]: seen(W1, NOW) },
  },
  NOW,
)

test("the board text lists the session's open items by id, for Claude to check and repair; an old note's line gives it nothing", () => {
  expect(boardText(SESSION)).toBe(
    [
      'sitrep board: Help desk redesign (sr-k3f9qa)',
      'Summary: Redesign the help desk, page by page in Paper',
      'Now:',
      '- Waiting on your review of round 1',
      '- Drawing Inbox, round 2',
      'Next: Inbox, round 3',
      'Open asks:',
      '- k1 wants a yes (Approve), waiting on the user: Review round 1; where: In Paper: page "round 1"',
      '- k2 wants one of its options, waiting on the user: Keep the ledger 400 days, or forever?; options: 400 days | Forever',
      '- k3 wants a yes (It works), the user replied, yours to act on, then resolve, or reword with edit to hand it back (comment: “It fails after the code”): Try it on the iPad',
      'Parked:',
      '- p1: A priority badge',
    ].join('\n'),
  )
})

test("the board text has an ask the user commented on, once Claude's edit rewords it, waiting on the user again", () => {
  const session = fold({
    logs: {
      [W1]: file(
        [T0, yesAsk('k3', 'Try it on the iPad', 'It works')],
        [T0 + MIN, reply('r1', 'k3', 'comment', { note: 'What does this need?' })],
        [T0 + MIN, delivered('r1')],
        [T0 + 2 * MIN, { type: 'edit', item: 'k3', changes: { title: 'Sign in on the iPad' } }],
      ),
    },
  })

  expect(boardText(session)).toContain(
    '- k3 wants a yes (It works), waiting on the user: Sign in on the iPad',
  )
})

test("the board text has an ask with the user's explain on its way, or delivered, waiting on the user, never replied", () => {
  const asked: Line = [T0, yesAsk('k3', 'Try it on the iPad', 'It works')]
  const onItsWay = fold({
    logs: { [W1]: file(asked) },
    inbox: { [SENDER]: file([T0 + MIN, reply('e1', 'k3', 'explain')]) },
  })
  const explained = fold({
    logs: {
      [W1]: file(asked, [T0 + MIN, reply('e1', 'k3', 'explain')], [T0 + MIN, delivered('e1')]),
    },
  })

  for (const session of [onItsWay, explained]) {
    expect(boardText(session)).toContain(
      '- k3 wants a yes (It works), waiting on the user: Try it on the iPad',
    )
    expect(boardText(session)).not.toContain('replied')
  }
})

test("the board text's Parked is the project's: what the session parked first, then what its other sessions parked, the oldest first, each by its session's name, its id given as the tools' session", () => {
  const ledger = fold({
    logs: {
      [W1]: file(
        [T0, status([], { name: 'Invoice ledger' })],
        [T0 + 3 * MIN, park('p1', 'Export the ledger as CSV', { where: 'In the spec' })],
        [T0 + 9 * MIN, park('p2', 'Archive old invoices')],
      ),
    },
  })
  const themes = fold({
    logs: {
      [W1]: file(
        [T0, status([], { name: 'Themes' })],
        [T0 + 4 * MIN, park('m2p8', 'A dark theme')],
      ),
      [W2]: file([T0 + 5 * MIN, finish('claude', 'Shipped')]),
    },
  })
  const parked = projectParked(
    [SESSION, { ...ledger, id: 'sr-1edger' }, { ...themes, id: 'sr-themes' }].flatMap(parkedBy),
  )

  expect(boardText(SESSION, parked).split('\nParked:\n')[1]).toBe(
    [
      '- p1: A priority badge',
      '- p1, parked by "Invoice ledger" (session: sr-1edger): Export the ledger as CSV; where: In the spec',
      '- m2p8, parked by "Themes" (session: sr-themes): A dark theme',
      '- p2, parked by "Invoice ledger" (session: sr-1edger): Archive old invoices',
    ].join('\n'),
  )
  expect(boardText(SESSION, parkedBy(SESSION)), 'its own listed once').toBe(boardText(SESSION))
})

test("the board text lists no item Lee dropped, the session's own or another session's", () => {
  const ledger = fold({
    logs: {
      [W1]: file(
        [T0, status([], { name: 'Invoice ledger' })],
        [T0 + 3 * MIN, park('p1', 'Export the ledger as CSV')],
        [T0 + 9 * MIN, park('p2', 'Archive old invoices')],
      ),
      [W2]: file([T0 + 10 * MIN, drop('p1')]),
    },
  })
  const session = fold({
    logs: {
      [W1]: file([T0, park('p1', 'A priority badge')], [T0 + MIN, park('p3', 'A dark theme')]),
      [W2]: file([T0 + 10 * MIN, drop('p3')]),
    },
  })
  const parked = projectParked([session, { ...ledger, id: 'sr-1edger' }].flatMap(parkedBy))

  expect(boardText(session, parked).split('\nParked:\n')[1]).toBe(
    [
      '- p1: A priority badge',
      '- p2, parked by "Invoice ledger" (session: sr-1edger): Archive old invoices',
    ].join('\n'),
  )
})

test('the guide has Claude finish a session whatever it parked: that stays its project’s', () => {
  expect(startText([])).toContain(
    "when the session is complete, with nothing left on it, finish it: what it parked stays its project's, and holds no finish back.",
  )
})

test('the board text never tells Claude a reply it has not been delivered', () => {
  expect(boardText(SESSION)).not.toContain('Lovely')
  expect(boardText(SESSION)).not.toContain('approved')
})

test('an empty board says so in every section', () => {
  expect(boardText(fold({ logs: {} }))).toBe(
    [
      'sitrep board: Help desk redesign (sr-k3f9qa)',
      'Summary: Redesign the help desk, page by page in Paper',
      'Now:',
      '- none',
      'Next: none',
      'Open asks:',
      '- none',
      'Parked:',
      '- none',
    ].join('\n'),
  )
})

test('the board listing gives each session a line: its project, its id, its name and what waits on Lee', () => {
  const closed = fold({ logs: { [W1]: file([T0, yesAsk('k1', 'Run it', 'Done')]) } })
  const ledger = { ...summarise(closed), id: 'sr-1edger', name: 'Invoice ledger', waiting: 0 }
  const northwind = summariseProject('northwind', [toldSummary(SESSION), ledger])
  const contoso = {
    ...summariseProject('contoso', [{ ...ledger, id: 'sr-eeeeee', name: 'Onboarding' }]),
    name: 'Contoso',
  }

  expect(onBoardText([contoso, northwind])).toBe(
    [
      'On the board:',
      '- Contoso: sr-eeeeee "Onboarding"',
      '- Northwind: sr-k3f9qa "Help desk redesign", 2 waiting on the user',
      '- Northwind: sr-1edger "Invoice ledger"',
    ].join('\n'),
  )
})

test("Claude's listing counts an ask whose answer from Lee is on its way as waiting on Lee, as its board text lists it, while Lee's count leaves it out", () => {
  const finished = fold({
    logs: { [W1]: file([T0, yesAsk('k1', 'Run it', 'Done')], [T0, finish('lee')]) },
  })

  expect(SESSION.asks[0]?.replies).toMatchObject([{ id: 'r2', delivery: 'waiting' }])
  expect(toldSummary(SESSION).waiting).toBe(2)
  expect(boardText(SESSION)).toContain(
    '- k1 wants a yes (Approve), waiting on the user: Review round 1',
  )
  expect(summarise(SESSION).waiting, "Lee's surfaces count only what waits on Lee").toBe(1)
  expect(toldSummary(finished).waiting, 'a finished session waits on Lee for nothing').toBe(0)
})

test("a finished session's open asks read as the pane has them: waiting on Lee where a window holds it, which a reply still reaches; else unanswerable", () => {
  const finished = fold({
    logs: { [W1]: file([T0, yesAsk('k1', 'Run it', 'Done')], [T0, finish('lee')]) },
  })

  expect(boardText(finished)).toContain('- k1 wants a yes (Done), waiting on the user: Run it')
  expect(boardText(finished, [], false)).toContain(
    "- k1 wants a yes (Done), can't be answered (the session is finished): Run it",
  )
  expect(boardText(SESSION, [], false), 'a session not finished, as held').toBe(boardText(SESSION))
})

test('a conversation starts knowing how to keep the board and talk to Lee beside it, every session on it by project, and which this window holds', () => {
  const projects = [summariseProject('northwind', [summarise(SESSION)])]
  const guide = startText([])

  expect(guide, 'the user, as Claude Code names them').toMatch(
    /^sitrep is the user's board inside Claude Code: where each session stands and what waits on the user\./,
  )
  expect(guide, 'no name, and no pronoun guessed').not.toMatch(PERSON)
  expect(guide, 'a session for each piece of work, started once it can be named').toContain(
    '\n- Each session is for one piece of work: a feature, a fix, a design, an investigation. Start one when the work will run across several turns or will need the user, once it is clear enough to name, and post nothing to another session meanwhile. Not for a quick question. Name it for its work in plain words, as the user would say it, with no internal codes.\n',
  )
  expect(guide).toContain('Not for a quick question.')
  expect(guide).toContain(
    "Keep it current, since away from this window it tells the user what waits; but in the chat talk as if it weren't there: the chat alone says everything the user needs.",
  )
  expect(guide).toContain('resolve it yourself when the user answers it in the chat')
  expect(guide, 'the ask rule, a bullet of its own').toContain(
    '\n- A turn that ends on a decision or a question for the user, or that leaves the user something to do, such as a release, a merge or a command to run, even said as a statement ("It\'s ready for you to release"), posts it as an ask, so the board shows it waiting on the user, never only in the status. Plain conversation needs none.\n',
  )
  expect(guide, 'an ask only for what Lee can act on now, a blocked one resolved').toContain(
    '\n- An ask is only for what the user can act on now, so post it once your work toward it is done. If an open ask comes to wait on other work, such as a fix to merge before a release, resolve it, saying why, and put what it waits on in the status\'s next line; post it again once it can be done. Never edit a condition into an open ask: the user reads an open ask as "do this now".\n',
  )
  expect(guide).toContain(
    'Touch the board only once it is clear which project the work is on: the project being discussed, whatever folder this window started in.',
  )
  expect(guide, 'a join only to carry on its own piece of work').toContain(
    "Join a session, by its id with the sitrep join tool, only to carry on its own piece of work: the user names it, or that work's plan, spec, handoff or line in the project's notes gives its id.",
  )
  expect(guide, 'new work never on another session of the project').toContain(
    "Another session in the same project is not this work, however broad its name: for new work, start one, naming its project as the user would say it (SitRep, Switchboard), by the name it has on the board when it is one there, and giving the project's directory once you know it.\n",
  )
  expect(guide, 'a new session as the window moves on, straight after the join line').toContain(
    "giving the project's directory once you know it.\n- When this window moves on to a new piece of work, because the last one landed (merged, released or decided) or the talk turned to something else, start a session for the new piece, and finish the old one if nothing is left on it. Status lines that no longer fit the session's name mean the work has changed.\n- Record a session's id beside its own piece of work, in its plan, spec, handoff or line in the project's notes, so a later window carrying on that work can join it; never as the project's session. Drop it once the work lands.\n",
  )
  expect(guide, 'a move, only at Lee’s word, and the whole session').toContain(
    "- When the user asks to move this session to another project, move it with the sitrep move tool: the whole session goes, so never start a new one there instead. Move one only at the user's word.",
  )
  expect(guide).toContain(
    'Item and session ids are yours alone: the user sees none of them on the board or in the app, so never name one in the chat. Name an ask, a briefing, a parked item or a session by its words.',
  )
  expect(guide).not.toContain('On the board')
  expect(guide, 'what Lee needs said in the chat, never by the board').toContain(
    'In the chat, give an ask\'s question and steps whole, and never point the user to the board: no "it\'s on the board", no "check the board".',
  )
  expect(guide, 'saying what was parked, and naming the open asks now and then').toContain(
    "Saying you parked something is fine, as is naming the asks still open now and then, when several wait, though not at every turn's end.",
  )
  expect(guide).toContain(
    "An ask the user hasn't answered that you still need, raise again in the chat.",
  )
  expect(guide, "the turn's order").toContain(
    "Every board call of a turn comes before your closing message to the user, never after it. Before any tool call, write the user a line at most: longer words before a tool call can reach the user as a short summary, or not at all. What the user must read goes after the turn's last tool call. If your words already said it in full, earlier in the turn or in your last message, they reached the user unless a tool call's result says they didn't: give again only what such a result says was lost, and for an ask they put whole, a line naming it is enough.",
  )
  expect(boardPieces(guide), 'a session is for a piece of work, never one').toEqual([])
  expect(
    startText([summariseProject('quiet', [])]),
    'a project with no sessions lists nothing',
  ).toBe(guide)
  expect(startText(projects)).toBe(`${guide}\n${onBoardText(projects)}`)
  expect(startText(projects, summarise(SESSION))).toBe(
    `${guide}\n${onBoardText(projects)}\nThis window already holds sr-k3f9qa (Help desk redesign): post to its board while the work is that session's; for a new piece of work, start a session.`,
  )
})

test("the board's thing called a piece of work, in any of its old shapes, is caught; the guide and the held line say a session is for one", () => {
  const projects = [summariseProject('northwind', [summarise(SESSION)])]
  const old = [
    'Mark the attached piece of work done.',
    'Joining a finished piece of work reopens it.',
    'There is no piece of work sr-k3f9qa on the board.',
    'No piece of work is attached to this window.',
    'Say where each piece of work is on the board.',
  ]

  old.forEach(text => expect(boardPieces(text), text).toEqual(['piece of work']))
  expect(boardPieces(startText(projects, summarise(SESSION)))).toEqual([])
})

/** A time in London, where the board words a snooze's time here. */
const local = wallClock(LONDON)

/** Monday 26 October 2026, 09:00 in London: when the snooze under test wakes. */
const MONDAY = local(2026, 10, 26, 9)

/** Four asks, the session snoozed until Monday. */
const SNOOZING: Line[] = [
  [T0, yesAsk('k1', 'Give the ok for phase 3', 'Go')],
  [T0, yesAsk('k2', 'Review the plan')],
  [T0, choiceAsk('k3', 'Keep it, or drop it?', ['Keep it', 'Drop it'])],
  [T0, yesAsk('k4', 'Tag the release', 'Done')],
  [T0 + MIN, snoozeSession(MONDAY, 'k1', 'k2', 'k3', 'k4')],
]

/** The asks at `now`, Lee's answer to the last on its way in a window's message. */
const snoozedAt = (now: number, ...more: Line[]) =>
  fold(
    {
      logs: { [W1]: file(...SNOOZING, ...more) },
      presence: {
        [W2]: beat(W2, {
          attachedAt: T0,
          seenAt: now,
          sending: [{ at: T0 + 2 * MIN, replies: [{ id: 'r1', item: 'k4', verdict: 'yes' }] }],
        }),
      },
    },
    now,
  )

const SNOOZED = snoozedAt(NOW)

test("a snoozed ask reads as snoozed by Lee until its time, whole and local, in place of waiting on Lee, one with Lee's answer on its way among them", () => {
  expect(inZone(LONDON, () => boardText(SNOOZED))).toContain(
    [
      'Open asks:',
      '- k1 wants a yes (Go), snoozed by the user until Mon 26 Oct 09:00 (leave it until then): Give the ok for phase 3',
      '- k2 wants a yes (Approve), snoozed by the user until Mon 26 Oct 09:00 (leave it until then): Review the plan',
      '- k3 wants one of its options, snoozed by the user until Mon 26 Oct 09:00 (leave it until then): Keep it, or drop it?; options: Keep it | Drop it',
      '- k4 wants a yes (Done), snoozed by the user until Mon 26 Oct 09:00 (leave it until then): Tag the release',
      'Parked:',
    ].join('\n'),
  )
  expect(boardText(snoozedAt(MONDAY)), 'its time come').not.toContain('snoozed')
})

test("Claude's listing counts snoozed asks apart from those waiting on Lee, one Lee's answer is on its way to among them, where Lee's counts leave that one out of both", () => {
  const told = toldSummary(SNOOZED)

  expect([told.waiting, told.snoozed]).toEqual([0, 4])
  expect([summarise(SNOOZED).waiting, summarise(SNOOZED).snoozed]).toEqual([0, 3])
  expect(onBoardText([summariseProject('northwind', [told])])).toBe(
    'On the board:\n- Northwind: sr-k3f9qa "Help desk redesign", 4 snoozed by the user',
  )
  expect(
    onBoardText([summariseProject('northwind', [{ ...told, waiting: 1, snoozed: 3 }])]),
    'some waiting too',
  ).toBe(
    'On the board:\n- Northwind: sr-k3f9qa "Help desk redesign", 1 waiting on the user, 3 snoozed by the user',
  )
  expect(
    toldSummary(snoozedAt(NOW, [T0 + 3 * MIN, finish('lee')])),
    'a finished session waits on Lee for nothing',
  ).toMatchObject({ waiting: 0, snoozed: 0 })
})
