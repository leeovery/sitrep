/**
 * What counts of a briefing, and what it never touches: apart from the asks
 * on a session, its project and Claude's listing; quiet while its session is
 * snoozed, and gone once it is finished; keeping its session current; what
 * Claude's board text says of it; and the board's own clock.
 */
import { expect, test } from './kit'
import {
  allProjects,
  boardText,
  checkSnooze,
  CURRENT_MS,
  feedOf,
  isCurrent,
  latestSeen,
  newRows,
  nextBoardChange,
  nextFoldChange,
  onBoardText,
  resolvedItems,
  summarise,
  summariseProject,
  toldSummary,
  type Project,
  type Session,
} from '../core'
import { META, MIN, SENDER, T0, W1 } from './data'
import {
  beat,
  briefing,
  delivered,
  drop,
  file,
  finish,
  fold,
  markSeen,
  park,
  reopen,
  reply,
  resolve,
  snoozeSession,
  yesAsk,
  type Line,
} from './lines'

const NOW = T0 + 60 * MIN
const WAKES = T0 + 120 * MIN

const NORTHWIND: Project = { key: 'northwind', name: 'Northwind' }

/** Two briefings posted as the session starts. */
const TWO: Line[] = [
  [T0, briefing('b1', 'Load test results landed')],
  [T0, briefing('b2', 'Import dry run landed', 'PR #82')],
]

const sessionOf = (lines: readonly Line[], inbox: readonly Line[] = [], now = NOW) =>
  fold(
    {
      logs: { [W1]: file(...lines) },
      inbox: inbox.length === 0 ? {} : { [SENDER]: file(...inbox) },
    },
    now,
  )

/** Two briefings, one of them answered, the Brief me on its way. */
const ANSWERED = sessionOf(TWO, [[T0 + MIN, reply('r1', 'b1', 'brief')]])

/** Two briefings, their session snoozed until WAKES. */
const asleep = (now = NOW, ...after: Line[]) =>
  sessionOf([...TWO, [T0 + MIN, snoozeSession(WAKES)], ...after], [], now)

/** What a session counts of its asks and of its briefings. */
const counted = (session: Session) => {
  const { waiting, snoozed, asked, briefings, unbriefed } = summarise(session)

  return { waiting, snoozed, asked, briefings, unbriefed }
}

const NO_ASKS = { waiting: 0, snoozed: 0, asked: 0 }

test('briefings count apart from asks, on a session and on its project', () => {
  const session = sessionOf([...TWO, [T0, yesAsk('k1', 'Review round 1')]])
  const project = summariseProject('northwind', [summarise(session), summarise(ANSWERED)])

  expect(counted(session)).toEqual({
    waiting: 1,
    snoozed: 0,
    asked: 1,
    briefings: 2,
    unbriefed: 2,
  })
  expect(project).toMatchObject({ waiting: 1, asked: 1, briefings: 3, unbriefed: 4 })
})

test('a briefing his Brief me is on its way to counts on Lee no more, and a finished session counts none', () => {
  expect(counted(ANSWERED)).toEqual({ ...NO_ASKS, briefings: 1, unbriefed: 2 })
  expect(counted(sessionOf([...TWO, [T0 + MIN, finish('lee')]]))).toEqual({
    ...NO_ASKS,
    briefings: 0,
    unbriefed: 0,
  })
})

test('a session with only briefings waiting can be snoozed: its briefings count nowhere until it wakes, and are never among the asks snoozed', () => {
  const awake = sessionOf(TWO)

  expect(checkSnooze(awake, { ask: [], until: WAKES }, NOW)).toEqual({
    ok: true,
    value: { type: 'snoozeSession', until: WAKES, asks: [] },
  })
  expect(checkSnooze(sessionOf([...TWO, [T0, markSeen('b1')], [T0, drop('b2')]]), { ask: [] }, NOW).ok).toBe(
    false,
  )
  expect(counted(asleep())).toEqual({ ...NO_ASKS, briefings: 0, unbriefed: 2 })
  expect(counted(asleep(WAKES))).toEqual({ ...NO_ASKS, briefings: 2, unbriefed: 2 })
})

test('posting or reopening a briefing wakes no snooze, and it waits quietly with the rest; an ask wakes it, and every briefing counts again', () => {
  const posted = asleep(NOW, [T0 + 2 * MIN, briefing('b3', 'Palette study landed')])
  const reopened = asleep(NOW, [T0 + 2 * MIN, markSeen('b1')], [T0 + 3 * MIN, reopen('b1')])
  const asked = asleep(NOW, [T0 + 2 * MIN, yesAsk('k1', 'Review round 1')])

  expect(counted(posted)).toEqual({ ...NO_ASKS, briefings: 0, unbriefed: 3 })
  expect(posted.briefings.map(each => each.snoozedUntil)).toEqual([WAKES, WAKES, WAKES])
  expect(counted(reopened)).toEqual({ ...NO_ASKS, briefings: 0, unbriefed: 2 })
  expect(counted(asked)).toEqual({
    waiting: 1,
    snoozed: 0,
    asked: 1,
    briefings: 2,
    unbriefed: 2,
  })
})

test('a Brief me wakes its session, the snooze with a time or until it moves: the asks it held and the other briefings count again, and it stays woken once Claude has it', () => {
  const given: Line = [T0 + 3 * MIN, reply('r1', 'b1', 'brief')]

  for (const until of [WAKES, undefined]) {
    const held: Line[] = [
      ...TWO,
      [T0, yesAsk('k1', 'Review round 1')],
      [T0 + MIN, snoozeSession(until, 'k1')],
    ]
    const woken = { waiting: 1, snoozed: 0, asked: 1 }

    expect(counted(sessionOf(held))).toMatchObject({ waiting: 0, snoozed: 1, briefings: 0 })
    expect(counted(sessionOf(held, [given]))).toEqual({ ...woken, briefings: 1, unbriefed: 2 })
    expect(counted(sessionOf([...held, given, [T0 + 4 * MIN, delivered('r1')]]))).toEqual({
      ...woken,
      briefings: 1,
      unbriefed: 1,
    })
    expect(sessionOf(held, [given]).snooze).toBeUndefined()
  }
})

test('a Seen it and an Ignore wake nothing: the session sleeps on, and what else it holds with it', () => {
  for (const line of [markSeen('b1'), drop('b1')]) {
    const session = asleep(NOW, [T0 + 2 * MIN, line])

    expect(counted(session)).toEqual({ ...NO_ASKS, briefings: 0, unbriefed: 1 })
    expect(session.snooze).toMatchObject({ until: WAKES })
  }
})

test('a briefing waiting keeps its session current past the seven days, snoozed or not, as an ask does; once it closes the session goes', () => {
  const late = T0 + CURRENT_MS + 60 * MIN
  const longAsleep = sessionOf([...TWO, [T0 + MIN, snoozeSession(undefined)]], [], late)
  const closed = sessionOf([...TWO, [T0 + MIN, markSeen('b1')], [T0 + MIN, drop('b2')]], [], late)

  expect(isCurrent(summarise(sessionOf(TWO, [], late)), late)).toBe(true)
  expect(isCurrent(summarise(longAsleep), late)).toBe(true)
  expect(isCurrent(summarise(closed), late)).toBe(false)
  expect(isCurrent(summarise(sessionOf([...TWO, [T0 + MIN, finish('lee')]])), NOW)).toBe(false)
})

test('a project with a briefing waiting stays out of the folded line, snoozed or not, its place after those with asks and before those only open', () => {
  const held = (key: string, session: Session, isOpen = false) =>
    summariseProject(key, [{ ...summarise(session), isOpen }])
  const { projects, folded } = allProjects([
    held('open', sessionOf([]), true),
    held('asleep', asleep()),
    held('one', ANSWERED),
    held('two', sessionOf(TWO)),
    held('asked', sessionOf([[T0, yesAsk('k1', 'Review round 1')]])),
    held('quiet', sessionOf([])),
  ])

  expect(projects.map(each => each.key)).toEqual(['asked', 'two', 'one', 'open', 'asleep'])
  expect(folded.map(each => each.key)).toEqual(['quiet'])
})

test("Claude's listing says how many briefings a session has for the user, after its asks, as its board text lists them: one answered but not delivered still counts, none while the session is snoozed", () => {
  const one = sessionOf([...TWO.slice(0, 1), [T0, yesAsk('k1', 'Review round 1')]])
  const listed = (session: Session) =>
    onBoardText([summariseProject('northwind', [toldSummary(session)])]).split('\n')[1]
  const named = `- Northwind: ${META.id} "${META.name}"`

  expect(listed(sessionOf(TWO))).toBe(`${named}, 2 briefings for the user`)
  expect(listed(one)).toBe(`${named}, 1 waiting on the user, 1 briefing for the user`)
  expect(listed(ANSWERED)).toBe(`${named}, 2 briefings for the user`)
  expect(listed(asleep())).toBe(named)
  expect(listed(sessionOf([...TWO, [T0 + MIN, finish('lee')]]))).toBe(named)
})

/** The board text's sections, each by its heading, with its lines. */
const sectionsOf = (session: Session) =>
  Object.fromEntries(
    boardText(session)
      .split(/\n(?=[^-])/)
      .map(section => [section.split('\n')[0], section.split('\n').slice(1)]),
  )

test('the board text lists the briefings waiting with their ids and refs, apart from the asks, then the titles of those the user has seen, the latest first; one ignored, briefed or closed by Claude only leaves it', () => {
  const sections = sectionsOf(
    sessionOf([
      ...TWO,
      ...['b3', 'b4', 'b5', 'b6'].map((id): Line => [T0, briefing(id, `Briefing ${id} landed`)]),
      [T0 + 2 * MIN, markSeen('b3')],
      [T0 + 3 * MIN, markSeen('b4')],
      [T0 + 3 * MIN, drop('b5')],
      [T0 + 3 * MIN, resolve('b6')],
    ]),
  )

  expect(sections['Open asks:']).toEqual(['- none'])
  expect(sections['Briefings for the user:']).toEqual([
    '- b1: Load test results landed; ref: docs/load-test.md',
    '- b2: Import dry run landed; ref: PR #82',
  ])
  expect(sections['Briefings the user has seen, the latest first:']).toEqual([
    '- Briefing b4 landed',
    '- Briefing b3 landed',
  ])
  expect(JSON.stringify(sections)).not.toMatch(/Briefing b[56]/)
})

test('the board text names the latest ten seen, by count and never by age: the clock alone never changes it', () => {
  const ids = Array.from({ length: 12 }, (_, at) => `b${at + 1}`)
  const lines = ids.flatMap((id, at): Line[] => [
    [T0, briefing(id, `Briefing ${id} landed`)],
    [T0 + (at + 1) * MIN, markSeen(id)],
  ])
  const at = (now: number) => boardText(sessionOf(lines, [], now))

  expect(latestSeen(sessionOf(lines)).map(each => each.id)).toEqual(ids.slice(2).reverse())
  expect(at(NOW + 365 * 24 * 60 * MIN)).toBe(at(NOW))
})

test("the board text reads the same with the user's Brief me on its way, and through a snooze: Claude is told of neither", () => {
  const plain = boardText(sessionOf(TWO))

  expect(boardText(ANSWERED)).toBe(plain)
  expect(boardText(asleep())).toBe(plain)
  expect(boardText(asleep(WAKES))).toBe(plain)
})

test("in a finished session the board text marks each briefing as one that can't be answered, whether a window holds it or not; an ask only where none does", () => {
  const finished = sessionOf([
    ...TWO.slice(0, 1),
    [T0, yesAsk('k1', 'Run it', 'Done')],
    [T0 + MIN, finish('lee')],
  ])

  expect(boardText(finished, [], false)).toContain(
    "- k1 wants a yes (Done), can't be answered (the session is finished): Run it",
  )
  expect(boardText(finished)).toContain('- k1 wants a yes (Done), waiting on the user: Run it')

  for (const isHeld of [true, false]) {
    expect(boardText(finished, [], isHeld)).toContain(
      "- b1, can't be answered (the session is finished): Load test results landed; ref: docs/load-test.md",
    )
  }

  expect(boardText(sessionOf(TWO), [], false), 'a session not finished, as held').toBe(
    boardText(sessionOf(TWO)),
  )
})

test('a board with no briefing waiting or seen reads as it did before there were any, so no Claude is told of a change that is none', () => {
  const ignored = sessionOf([...TWO, [T0 + MIN, drop('b1')], [T0 + MIN, drop('b2')]])

  expect(boardText(ignored)).toBe(boardText(sessionOf([])))
  expect(boardText(ignored)).not.toContain('riefing')
})

test('Resolved holds the asks and the briefings closed, the newest closed first, each saying how it closed; an ignored ask stays out, an ignored briefing in', () => {
  const session = sessionOf([
    ...TWO,
    [T0, briefing('b3', 'Palette study landed')],
    [T0, briefing('b4', 'Copy review landed')],
    [T0, briefing('b5', 'Still to come')],
    [T0, yesAsk('k1', 'Review round 1')],
    [T0, yesAsk('k2', 'Ship it')],
    [T0 + MIN, markSeen('b1')],
    [T0 + 2 * MIN, resolve('k1')],
    [T0 + 3 * MIN, drop('b2')],
    [T0 + 4 * MIN, resolve('b3')],
    [T0 + 5 * MIN, reply('r1', 'b4', 'brief')],
    [T0 + 5 * MIN, reply('r2', 'k2', 'ignore')],
    [T0 + 6 * MIN, { type: 'delivered', replies: ['r1', 'r2'] }],
  ])

  expect(resolvedItems(session).map(item => [item.id, item.state])).toEqual([
    ['b4', 'briefed'],
    ['b3', 'closed'],
    ['b2', 'ignored'],
    ['k1', 'closed'],
    ['b1', 'seen'],
  ])
})

test('a briefing is no row, no count and nothing new on the feed, and its session keeps the state it had', () => {
  const at = (lines: readonly Line[]) =>
    feedOf(
      [
        {
          project: NORTHWIND,
          sessions: [
            fold(
              {
                logs: { [W1]: file(...lines) },
                presence: {
                  [W1]: beat(W1, {
                    attachedAt: T0,
                    seenAt: NOW,
                    state: { is: 'working', since: T0 },
                  }),
                },
              },
              NOW,
            ),
          ],
        },
      ],
      NOW,
    )
  const before = at([[T0, park('p1', 'A dark theme')]])
  const after = at([[T0, park('p1', 'A dark theme')], ...TWO])

  expect(after.rows).toEqual(before.rows)
  expect(after.snoozed).toEqual([])
  expect(after.head).toEqual(before.head)
  expect(newRows(newRows(undefined, before, NOW).shown, after, NOW).news).toEqual([])
  expect(after.projects[0]?.sessions[0]).toMatchObject({ state: 'working', asks: [] })
})

test('the board next changes, and is folded again, as the snooze of a session with only briefings runs out; one with no time never does', () => {
  const session = asleep()
  const untilItMoves = sessionOf([...TWO, [T0 + MIN, snoozeSession(undefined)]])

  expect(nextBoardChange(session, NOW)).toBe(WAKES)
  expect(nextFoldChange(session, NOW)).toBe(WAKES)
  expect(nextBoardChange(untilItMoves, NOW)).toBeUndefined()
  expect(nextFoldChange(untilItMoves, NOW)).toBeUndefined()
})

test('a finished session is folded again as the snooze standing on its briefings runs out, though its board shows none', () => {
  const session = asleep(NOW, [T0 + 2 * MIN, finish('lee')])

  expect(nextBoardChange(session, NOW)).toBeUndefined()
  expect(nextFoldChange(session, NOW)).toBe(WAKES)
})
