/**
 * What the rows make of a session's briefings (`.ledger/specs/briefings.md`,
 * "Rows, and what `watch` prints"): a count beside an ask's or a stop's
 * lines, else a row of their own between the asks and the turns, whose
 * session stands where it stood; asleep with the session, in Snoozed; and
 * never anything needing Lee, nor new.
 */
import { expect, test } from './kit'
import {
  feedOf,
  FORGET_MS,
  inPanelOrder,
  newRows,
  rowOf,
  sessionState,
  snoozedRowOf,
  type Project,
  type Session,
  type WindowState,
} from '../core'
import { boardRow, META, MIN, SENDER, T0, W1, W2 } from './data'
import {
  beat,
  briefing,
  drop,
  file,
  finish,
  fold,
  markSeen,
  reopen,
  reply,
  snooze,
  snoozeSession,
  status,
  yesAsk,
  type Line,
} from './lines'

const NOW = T0 + 60 * MIN
const WAKES = T0 + 120 * MIN
const NORTHWIND: Project = { key: 'northwind', name: 'Northwind' }

const LOAD_TEST: Line = [T0 + MIN, briefing('b1', 'Load test results landed')]
const DRY_RUN: Line = [T0 + 2 * MIN, briefing('b2', 'Import dry run landed', 'PR #82')]
const REVIEW: Line = [T0 + 3 * MIN, yesAsk('k1', 'Review round 1')]
const LEFT: Line = [T0, status(['Pick the palette'])]

const working: WindowState = { is: 'working', since: T0 + 5 * MIN, tool: { name: 'Bash', subject: 'bun test' } }
const yourTurn: WindowState = { is: 'yourTurn', since: T0 + 10 * MIN }
const stopped: WindowState = {
  is: 'permission',
  since: T0 + 4 * MIN,
  tool: { name: 'Bash', subject: 'gh pr create' },
}

/** The session of these lines at `now`, held by a window in the state given, or by none; `inbox`, what Lee's answers left there. */
const sessionOf = (
  lines: readonly Line[],
  state?: WindowState,
  { inbox = [], now = NOW }: { inbox?: readonly Line[]; now?: number } = {},
) =>
  fold(
    {
      logs: { [W1]: file(...lines) },
      inbox: inbox.length === 0 ? {} : { [SENDER]: file(...inbox) },
      presence: state === undefined ? {} : { [W1]: beat(W1, { attachedAt: T0, seenAt: now, state }) },
    },
    now,
  )

const rowFor = (session: Session, now = NOW) => rowOf(NORTHWIND, session, now)

const feedAt = (session: Session, now = NOW) =>
  feedOf([{ project: NORTHWIND, sessions: [session] }], now)

const keys = (row: { lines: readonly { key: string }[] } | undefined) =>
  row?.lines.map(line => line.key)

const ASK_KEY = `ask:${META.id}:k1`
const TURN_KEY = `turn:${META.id}`
const B1_KEY = `briefing:${META.id}:b1`
const B2_KEY = `briefing:${META.id}:b2`

test('a session with an ask or a stop is the row it was, its briefings a count beside its lines and never one of them, and counted apart in the head', () => {
  for (const [session, without] of [
    [sessionOf([LOAD_TEST, DRY_RUN, REVIEW], working), sessionOf([REVIEW], working)],
    [sessionOf([LOAD_TEST, DRY_RUN], stopped), sessionOf([], stopped)],
    [sessionOf([LOAD_TEST, DRY_RUN, REVIEW]), sessionOf([REVIEW])],
  ] as const) {
    expect(rowFor(without)?.briefings).toBe(0)
    expect(rowFor(session)).toEqual({ ...rowFor(without), briefings: 2 })
    expect(feedAt(without).head).toEqual({ needYou: 1, briefings: 0, sessions: 1 })
    expect(feedAt(session).head).toEqual({ needYou: 1, briefings: 2, sessions: 1 })
  }
})

test('a session with briefings and neither is a row of them in their own section while its window works, the newest first, carrying the line its turn has without them', () => {
  const session = sessionOf([LOAD_TEST, DRY_RUN], working)
  const without = rowFor(sessionOf([], working))

  expect(rowFor(session)).toEqual({
    session: META.id,
    section: 'briefing',
    isAway: false,
    project: 'northwind',
    name: META.name,
    projectName: 'Northwind',
    lines: [
      {
        key: B2_KEY,
        is: 'briefing',
        briefing: 'b2',
        first: { lead: 'Import dry run landed' },
        since: T0 + 2 * MIN,
      },
      {
        key: B1_KEY,
        is: 'briefing',
        briefing: 'b1',
        first: { lead: 'Load test results landed' },
        since: T0 + MIN,
      },
    ],
    briefings: 2,
    turn: without?.lines[0],
    second: `Northwind · ${META.name}`,
    since: T0 + 2 * MIN,
  })
  expect(feedAt(session).head).toEqual({ needYou: 0, briefings: 2, sessions: 1 })
})

test("a row of briefings at Lee's turn carries when the turn ended and what Claude left, though the turn is asleep; an away one, dimmed, carries none", () => {
  const held = sessionOf([LEFT, LOAD_TEST], yourTurn)
  const turnAsleep = sessionOf(
    [LEFT, LOAD_TEST, REVIEW, [T0 + 20 * MIN, snooze('k1', WAKES)]],
    yourTurn,
  )
  const away = rowFor(sessionOf([LEFT, LOAD_TEST]))

  expect(rowFor(held)?.turn).toEqual({
    key: TURN_KEY,
    is: 'yourTurn',
    writer: W1,
    first: { lead: 'Pick the palette' },
    since: T0 + 10 * MIN,
  })
  expect(rowFor(turnAsleep)).toEqual(rowFor(held))
  expect(keys(snoozedRowOf(NORTHWIND, turnAsleep, NOW))).toEqual([ASK_KEY, TURN_KEY])
  expect(away).toMatchObject({
    section: 'briefing',
    isAway: true,
    second: 'No window holds it. Carry it on in Claude.',
  })
  expect(away?.turn).toBeUndefined()
})

test("a briefing changes nothing of a session's state, nor when that began, its turn asleep or not; the feed lists it among the session's briefings", () => {
  const asleep: Line[] = [REVIEW, [T0 + 20 * MIN, snooze('k1', WAKES)]]

  for (const [state, lines] of [
    [working, []],
    [yourTurn, []],
    [yourTurn, asleep],
    [stopped, []],
    [undefined, []],
  ] as const) {
    const session = sessionOf([LEFT, LOAD_TEST, ...lines], state)
    const without = sessionOf([LEFT, [T0 + MIN, status(['Pick the palette'])], ...lines], state)
    const [listed] = feedAt(session).projects[0]?.sessions ?? []
    const [plain] = feedAt(without).projects[0]?.sessions ?? []

    expect(sessionState(session, NOW)).toBe(sessionState(without, NOW))
    expect(listed).toMatchObject({
      state: plain?.state,
      since: plain?.since,
      doing: plain?.doing,
      briefings: 1,
      briefingItems: [{ id: 'b1', ref: 'docs/load-test.md' }],
    })
  }
})

test("the feed's briefings of a session are in the order of its row's lines, the newest opened first, and say when each was, though an ask has the row", () => {
  const broughtBack: Line[] = [
    LOAD_TEST,
    DRY_RUN,
    [T0 + 3 * MIN, briefing('b3', 'Palette study landed')],
    [T0 + 20 * MIN, markSeen('b1')],
    [T0 + 50 * MIN, reopen('b1')],
  ]
  const listed = (lines: readonly Line[]) =>
    feedAt(sessionOf(lines)).projects[0]?.sessions[0]?.briefingItems.map(({ id, at, openedAt }) => ({
      id,
      at,
      openedAt,
    }))
  const newestFirst = [
    { id: 'b1', at: T0 + MIN, openedAt: T0 + 50 * MIN },
    { id: 'b3', at: T0 + 3 * MIN, openedAt: T0 + 3 * MIN },
    { id: 'b2', at: T0 + 2 * MIN, openedAt: T0 + 2 * MIN },
  ]

  expect(listed(broughtBack)).toEqual(newestFirst)
  expect(listed([...broughtBack, REVIEW])).toEqual(newestFirst)
  expect(rowFor(sessionOf(broughtBack))?.lines.map(line => [line.briefing, line.since])).toEqual(
    newestFirst.map(({ id, openedAt }) => [id, openedAt]),
  )
})

test('the rows in order: asks, then briefings, then turns, then working, the away ones of each after those held, each the newest first', () => {
  const shuffled = [
    boardRow('working', 'working'),
    boardRow('turn', 'yourTurn', { since: T0 + 90 * MIN }),
    boardRow('away-new', 'briefing', { since: T0 + 9 * MIN, isAway: true }),
    boardRow('landed-old', 'briefing', { since: T0 }),
    boardRow('ask-away', 'ask', { isAway: true }),
    boardRow('landed-new', 'briefing', { since: T0 + 5 * MIN }),
    boardRow('away-old', 'briefing', { since: T0 + MIN, isAway: true }),
    boardRow('ask', 'ask'),
  ]

  expect(inPanelOrder(shuffled).map(row => row.session)).toEqual([
    'ask',
    'ask-away',
    'landed-new',
    'landed-old',
    'away-new',
    'away-old',
    'turn',
    'working',
  ])
})

test('a briefing is never new: posted, reopened, back after days, or woken with its session', () => {
  const ANSWERED: Line = [T0 + 4 * MIN, markSeen('b1')]
  const before = newRows(undefined, feedAt(sessionOf([], working)), NOW).shown
  const asleep = newRows(before, feedAt(sessionOf([LOAD_TEST, [T0 + 5 * MIN, snoozeSession(WAKES)]])), NOW).shown
  const news = (session: Session, now = NOW) => newRows(asleep, feedAt(session, now), now).news

  expect(newRows(before, feedAt(sessionOf([LOAD_TEST], working)), NOW).news).toEqual([])
  expect(news(sessionOf([LOAD_TEST, ANSWERED, [T0 + 6 * MIN, reopen('b1')]]))).toEqual([])
  expect(
    news(sessionOf([LOAD_TEST, [T0 + 5 * MIN, snoozeSession(WAKES)]], undefined, { now: WAKES }), WAKES),
  ).toEqual([])
  expect(news(sessionOf([LOAD_TEST]), NOW + FORGET_MS + MIN)).toEqual([])
  expect(news(sessionOf([LOAD_TEST, REVIEW])), 'an ask beside one still is').toEqual([ASK_KEY])
})

test("a briefing answered leaves the row, and the last one leaves the session the row it had: on Lee's Brief me on its way, his Seen it or his Ignore", () => {
  const brief = { inbox: [[T0 + 20 * MIN, reply('r1', 'b1', 'brief')]] as Line[] }
  const turn = rowFor(sessionOf([LEFT], yourTurn))

  expect(keys(rowFor(sessionOf([LEFT, LOAD_TEST, DRY_RUN], yourTurn, brief)))).toEqual([B2_KEY])
  expect(rowFor(sessionOf([LEFT, LOAD_TEST], yourTurn, brief))).toEqual(turn)
  expect(feedAt(sessionOf([LEFT, LOAD_TEST], yourTurn, brief)).projects[0]?.sessions[0]).toMatchObject({
    briefings: 0,
    briefingItems: [{ id: 'b1', answerOnItsWay: { verdict: 'brief' } }],
  })

  for (const body of [markSeen('b1'), drop('b1')]) {
    expect(rowFor(sessionOf([LEFT, LOAD_TEST, [T0 + 20 * MIN, body]], yourTurn))).toEqual(turn)
  }
  expect(rowFor(sessionOf([LOAD_TEST, [T0 + 20 * MIN, finish('lee')]], yourTurn))).toBeUndefined()
})

test('a session snoozed with briefings and no ask is in Snoozed by them, away or held, its turn beside them, and no row, until it wakes', () => {
  const lines: Line[] = [LEFT, LOAD_TEST, DRY_RUN, [T0 + 20 * MIN, snoozeSession(WAKES)]]
  const away = feedAt(sessionOf(lines))
  const woken = feedAt(sessionOf(lines, undefined, { now: WAKES }), WAKES)

  expect([away.rows, away.head]).toEqual([[], { needYou: 0, briefings: 0, sessions: 0 }])
  expect(away.snoozed).toMatchObject([
    {
      session: META.id,
      isAway: true,
      wakesAt: WAKES,
      lines: [
        {
          key: B1_KEY,
          is: 'briefing',
          briefing: 'b1',
          first: { lead: 'Load test results landed' },
          since: T0 + MIN,
          wakesAt: WAKES,
        },
        { key: B2_KEY },
      ],
    },
  ])
  expect(keys(feedAt(sessionOf(lines, yourTurn)).snoozed[0])).toEqual([B1_KEY, B2_KEY, TURN_KEY])
  expect([woken.snoozed, keys(woken.rows[0])]).toEqual([[], [B2_KEY, B1_KEY]])
})

test("an ask asleep has the Snoozed row it has without its session's briefings, which it says nothing of; a stop's row counts none of them while they sleep", () => {
  const snoozing: Line = [T0 + 20 * MIN, snoozeSession(WAKES, 'k1')]
  const session = sessionOf([REVIEW, LOAD_TEST, snoozing], stopped)

  expect(snoozedRowOf(NORTHWIND, session, NOW)).toEqual(
    snoozedRowOf(NORTHWIND, sessionOf([REVIEW, snoozing], stopped), NOW),
  )
  expect(rowFor(session)).toMatchObject({ section: 'needsYou', lines: [{ is: 'permission' }], briefings: 0 })
})
