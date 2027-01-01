/**
 * Briefings in the terminal view (`.ledger/specs/briefings.md`, "The CLI and
 * the terminal view"): a session's row with them, their counts apart from
 * the asks', their colour; a page each after the asks' pages; and the three
 * answers, Brief me gone at once and its session opened, Seen it and Ignore
 * with two seconds to undo.
 */
import { expect, test } from './kit'
import { widthOf, type Size } from '../cli/panel/cells'
import { ansi, draw, text } from '../cli/panel/draw'
import type { Key, Press } from '../cli/panel/keys'
import { laneOf } from '../cli/panel/line'
import { newAsks } from '../cli/panel/notices'
import { openedIn, openedLines } from '../cli/panel/opened'
import { rgbOf, type Level, type Paint } from '../cli/panel/paint'
import { BEAT_MS, opening, step, type PanelEvent, type PanelState, type Write } from '../cli/panel/state'
import { SEND_MS, viewOf, type PanelRow } from '../cli/panel/view'
import { wordsOf } from '../cli/panel/writes'
import { feedOf, newRows, type Ask, type Briefing, type Feed, type Project, type Row } from '../core'
import { boardAsk, boardBriefing, boardRow, feedOfRows, META, MIN, SENDER, snoozedRow, T0, W1 } from './data'
import { beat, briefing, file, fold, reply, snoozeSession, yesAsk, type Line } from './lines'

const NOW = T0 + 60 * MIN

const SIZE: Size = { width: 39, height: 30 }

const [MIXED, LANDED, TURN, ASLEEP] = ['sr-nw0001', 'sr-co0002', 'sr-ts0003', 'sr-wg0004'] as const

const ROTA = boardAsk('k1', 'Approve the rota', { wants: 'yes', yes: 'Approve' }, NOW - 4 * MIN)

const SPEED = boardBriefing('b1', 'Search speed results landed', NOW - 12 * MIN, 'docs/search-speed.md')

const LOAD = boardBriefing('b1', 'Load test results landed', NOW - 9 * MIN)

const REBUILT = boardBriefing('b2', 'Index rebuild finished', NOW - 40 * MIN, 'PR #82')

/** Shift schedules' row: its asks, and its briefings counted beside them; of briefings alone with none. */
const mixedRow = (asks: readonly Ask[], briefings: readonly Briefing[]): Row =>
  asks.length === 0
    ? landedRow(MIXED, 'Shift schedules', briefings)
    : {
        ...boardRow(MIXED, 'ask', { name: 'Shift schedules', since: asks[0]?.openedAt }),
        lines: asks.map(ask => ({ key: `ask:${MIXED}:${ask.id}`, is: 'ask', ask: ask.id, first: { lead: ask.title }, since: ask.openedAt })),
        briefings: briefings.length,
      }

/** A session's row of briefings alone. */
const landedRow = (session: string, name: string, briefings: readonly Briefing[]): Row => ({
  ...boardRow(session, 'briefing', { name, since: briefings[0]?.openedAt }),
  lines: briefings.map(each => ({ key: `briefing:${session}:${each.id}`, is: 'briefing', briefing: each.id, first: { lead: each.title }, since: each.openedAt })),
  briefings: briefings.length,
})

/** What the board holds of its two sessions with briefings. */
type Holding = { asks?: readonly Ask[]; beside?: readonly Briefing[]; landed?: readonly Briefing[] }

/** Shift schedules asking, a briefing beside its ask; Load testing with two briefings; Release notes at your turn; Survey results asleep with a briefing. */
const board = ({ asks = [ROTA], beside = [SPEED], landed = [LOAD, REBUILT] }: Holding = {}): Feed =>
  feedOfRows(
    [
      ...(asks.length + beside.length === 0 ? [] : [mixedRow(asks, beside)]),
      ...(landed.length === 0 ? [] : [landedRow(LANDED, 'Load testing', landed)]),
      boardRow(TURN, 'yourTurn', { name: 'Release notes', since: NOW - 31 * MIN, first: { lead: 'Drafted the notes' } }),
    ],
    [snoozedRow(ASLEEP, ['briefing'], { name: 'Survey results' })],
    { [MIXED]: asks },
    { [MIXED]: beside, [LANDED]: landed },
  )

const press = (kind: Press): Key => ({ kind }) as Key

const digit = (n: number): Key => ({ kind: 'digit', n })

const [DOWN, RIGHT, ENTER, Z, X, E, U, S, O, Q] = (['down', 'right', 'enter', 'snooze', 'ignore', 'explain', 'undo', 'snoozed', 'open', 'quit'] as const).map(press) as [
  Key,
  Key,
  Key,
  Key,
  Key,
  Key,
  Key,
  Key,
  Key,
  Key,
]

const read = (feed: Feed = board(), size: Size = SIZE): PanelState => step(opening(size, NOW), { board: feed, news: [], now: NOW }).state

/** The events stepped in turn, a frame drawn after each `ms` after NOW, as the loop draws one. */
const steppedAt = (state: PanelState, ms: number, ...events: PanelEvent[]) =>
  events.reduce<PanelState>((sofar, event) => step(step(sofar, event).state, { drawn: NOW + ms }).state, state)

const pressedAt = (state: PanelState, ms: number, ...keys: Key[]) => steppedAt(state, ms, ...keys.map(key => ({ key, at: NOW + ms })))

const pressed = (state: PanelState, ...keys: Key[]) => pressedAt(state, 0, ...keys)

const boardedAt = (state: PanelState, feed: Feed, ms: number) => steppedAt(state, ms, { board: feed, news: [], now: NOW + ms })

/** Shift schedules' pages open at its ask. */
const openMixed = (feed: Feed = board(), size: Size = SIZE) => pressed(read(feed, size), DOWN, ENTER)

/** Load testing's pages open at its newest briefing. */
const openLanded = (feed: Feed = board(), size: Size = SIZE) => pressed(read(feed, size), DOWN, DOWN, ENTER)

const viewIn = (state: PanelState) => viewOf(state.feed, state, state.now, state.notHere)

const rowsIn = (state: PanelState): PanelRow[] => viewIn(state).sections.flatMap(section => section.rows)

/** The frame's glyphs, a string a row, as the state draws it without colour. */
const frameOf = (state: PanelState) => text(draw(viewIn(state), state.size, { level: 'none' })).split('\n').slice(0, -1)

const lineWith = (state: PanelState, words: string) => frameOf(state).findIndex(line => line.includes(words))

/** The frame's `count` lines from the first holding `words`. */
const linesFrom = (state: PanelState, words: string, count: number) => frameOf(state).slice(lineWith(state, words), lineWith(state, words) + count)

const tapOn = (state: PanelState, words: string): Key => {
  const y = lineWith(state, words)

  return { kind: 'tap', x: (frameOf(state)[y] ?? '').indexOf(words), y }
}

const shown = (state: PanelState) => state.asking?.ask

/** An answer to one of Load testing's briefings, as the view writes it. */
const answering = (answer: 'brief' | 'seen' | 'ignore', id = 'b1', session: string = LANDED): Write => ({ command: 'answerBriefing', session, briefing: id, answer })

// ---------------------------------------------------------------- the rows

test("a row of briefings says the newest's words, and how many where there are several; a row of asks says its briefings after its own count, never added to it", () => {
  const two = { ...ROTA, id: 'k2', title: 'Tag it', openedAt: NOW - 20 * MIN }
  const needsYou = (feed: Feed) => frameOf(read(feed, { width: 52, height: 20 })).slice(1, 5)

  expect(needsYou(board())).toEqual([
    ` NEEDS YOU ●1 ●3 ●1 ${'─'.repeat(29)} ▿`,
    ' ● Shift schedules ●1                Northwind   4m',
    ' ● Load test results landed ●2       Northwind   9m',
    ' ● Drafted the notes                 Northwind  31m',
  ])
  expect(needsYou(board({ asks: [ROTA, two], landed: [LOAD] }))).toEqual([
    ` NEEDS YOU ●2 ●2 ●1 ${'─'.repeat(29)} ▿`,
    ' ● Shift schedules 2 ●1              Northwind   4m',
    ' ● Load test results landed          Northwind   9m',
    ' ● Drafted the notes                 Northwind  31m',
  ])
})

test("its counts are never cut: short of columns the words before them are", () => {
  const two = { ...ROTA, id: 'k2', openedAt: NOW - 20 * MIN }

  expect(linesFrom(read(board({ asks: [ROTA, two] }), { width: 30, height: 20 }), '● Shift', 2)).toEqual([' ● Shift… 2 ●1   Northw…   4m', ' ● Load tes… ●2  Northw…   9m'])
})

test("in Snoozed a row of briefings keeps a briefing's mark and says its session's name, the heading counting briefings apart from what else is asleep", () => {
  const feed = feedOfRows([], [snoozedRow(ASLEEP, ['briefing', 'briefing', 'yourTurn'], { name: 'Survey results' }), snoozedRow(TURN, ['ask', 'yourTurn'], { name: 'Release notes' })])
  const state = pressed(read(feed), S)

  expect(rowsIn(state).map(row => [row.mark, row.count, row.briefings])).toEqual([
    ['briefing', undefined, 2],
    ['ask', 2, undefined],
  ])
  expect(linesFrom(state, 'SNOOZED', 2)).toEqual([` SNOOZED 3 ●2 ${'─'.repeat(22)} ▿`, ' ● Survey r… ●2  Nort…  until it moves'])
})

const NORTHWIND: Project = { key: 'northwind', name: 'Northwind' }

/** Help desk redesign as core folds it from its window's lines and its inbox, on the board. */
const foldedBoard = (lines: readonly Line[], inbox: readonly Line[] = []) =>
  feedOf(
    [
      {
        project: NORTHWIND,
        sessions: [fold({ logs: { [W1]: file(...lines) }, inbox: inbox.length === 0 ? {} : { [SENDER]: file(...inbox) }, presence: { [W1]: beat(W1, { attachedAt: T0, seenAt: NOW }) } }, NOW)],
      },
    ],
    NOW,
  )

test('a row opens the briefings that wait, newest first after its asks: none on its way to Claude, and none while the session is snoozed', () => {
  const lines: Line[] = [
    [T0, briefing('b1', 'Load test results landed')],
    [T0 + MIN, briefing('b2', 'Import dry run landed', 'PR #82')],
    [T0 + 2 * MIN, briefing('b3', 'Search speed results landed')],
    [T0, yesAsk('k1', 'Ship it')],
  ]
  const pages = (feed: Feed) => rowsIn(read(feed)).map(row => [...(row.answerable ?? []), ...(row.landed ?? [])].map(page => `${page.id} ${page.age}`))

  expect(pages(foldedBoard(lines))).toEqual([['k1 1h', 'b3 58m', 'b2 59m', 'b1 1h']])
  expect(pages(foldedBoard(lines, [[T0 + 3 * MIN, reply('r1', 'b2', 'brief')]]))).toEqual([['k1 1h', 'b3 58m', 'b1 1h']])
  expect(pages(foldedBoard([...lines.slice(0, 3), [T0 + 3 * MIN, snoozeSession(NOW + MIN)]])).flat()).toEqual([])
})

// ---------------------------------------------------------------- its page

test("⏎ opens a briefing's page under its row: the session and its project, what landed, how long ago, where its detail is, and its answers; no Explain and no Snooze", () => {
  const state = openLanded()

  expect(linesFrom(state, '● Load testing', 10)).toEqual([
    ' ● Load testing ●2                   ▿',
    '   Northwind',
    '   Load test results landed',
    '   Landed 9m ago                  ━━ ━',
    '   see docs/load-test.md',
    '   1 Brief me',
    '   2 Seen it',
    '   x Ignore  o Open',
    ' ● Drafted the notes    Northwind  31m',
    '',
  ])
  expect(frameOf(state).at(-1)).toBe(' 1–2 answer  ←→ page  esc close')
})

test("the key line says ⏎ opens a row's briefings, and its asks where it has any", () => {
  const wide = read(board(), { width: 60, height: 30 })

  expect(frameOf(pressed(wide, DOWN)).at(-1)).toBe(' ↑↓ move  ⏎ asks  o open  z snooze  s snoozed  q quit')
  expect(frameOf(pressed(wide, DOWN, DOWN)).at(-1)).toBe(' ↑↓ move  ⏎ briefings  o open  z snooze  s snoozed  q quit')
})

test("a briefing landed within the minute landed just now; its detail's place wraps whole", () => {
  const state = openLanded(board({ landed: [boardBriefing('b1', 'Load test results landed', NOW, 'docs/load-test.md, the runs under 500 users')] }))

  expect(linesFrom(state, 'Landed', 3)).toEqual(['   Landed just now', '   see docs/load-test.md, the runs', '   under 500 users'])
})

test("the briefings' pages follow the asks': paged past the last ask, and turned to as the last is answered, the same row open; closed after the last of them", () => {
  const opened = openMixed()
  const sent = step(pressed(opened, digit(1)), { tick: NOW + SEND_MS }).state
  const landed = boardedAt(sent, board({ asks: [], beside: [SPEED] }), SEND_MS + 1_000)
  const marked = step(pressedAt(landed, 5_000, digit(2)), { tick: NOW + 5_000 + SEND_MS }).state

  expect([shown(opened), shown(pressed(opened, RIGHT)), shown(pressed(opened, RIGHT, RIGHT))]).toEqual(['k1', 'b1', 'b1'])
  expect(linesFrom(opened, 'Asked', 1)).toEqual(['   Asked 4m ago                   ━━ ━'])
  expect([sent.asking, landed.asking]).toEqual([
    { row: MIXED, ask: 'b1' },
    { row: MIXED, ask: 'b1' },
  ])
  expect([marked.band, marked.asking]).toEqual([MIXED, undefined])
})

test('short of rows its page gives way: the head to one line, which says whose it is, then where its detail is, then the line of its age, then the foot, then its answers from the last', () => {
  const state = openLanded(board({ landed: [LOAD] }))
  const view = viewIn(state)
  const row = rowsIn(state).find(each => each.session === LANDED) as PanelRow
  const opened = openedIn(view, row)
  const kinds = (room: number) => (opened === undefined ? [] : openedLines(opened, SIZE.width, laneOf([row], SIZE.width), room).map(line => line.part))

  expect(kinds(8)).toEqual(['head', 'project', 'title', 'age', 'see', 'answer', 'answer', 'foot'])
  expect(kinds(7)).toEqual(['folded', 'title', 'age', 'see', 'answer', 'answer', 'foot'])
  expect(kinds(6)).toEqual(['folded', 'title', 'age', 'answer', 'answer', 'foot'])
  expect(kinds(5)).toEqual(['folded', 'title', 'answer', 'answer', 'foot'])
  expect(kinds(4)).toEqual(['folded', 'title', 'answer', 'answer'])
  expect(kinds(3)).toEqual(['folded', 'title', 'answer'])
  expect(frameOf(pressed(read(board({ asks: [], beside: [], landed: [LOAD] }), { width: 39, height: 8 }), DOWN, ENTER))[0]).toBe(' ● Load testing         Northwind    ▿')
})

test("a briefing's page, and its answer sending, fit every width from 24 columns, `u undo` whole", () => {
  for (let width = 24; width <= 60; width++) {
    for (const keys of [[], [digit(2)], [X]]) {
      const state = pressed(openLanded(board(), { width, height: 30 }), ...keys)
      const lines = frameOf(state)

      expect(lines.filter(line => widthOf(line) > width - 1), String(width)).toEqual([])
      expect(lines.some(line => line.startsWith('   ') && line.endsWith(keys.length === 0 ? 'o Open' : 'u undo')), String(width)).toBe(true)
    }
  }
})

// ---------------------------------------------------------------- its answers

test('1 writes Brief me at once and opens the session, as e does an explain: nothing held; the briefing leaves the pages at once, the next shown', () => {
  const opened = openLanded()
  const { state, open, write } = step(opened, { key: digit(1), at: NOW })
  const last = step(pressed(opened, RIGHT), { key: digit(1), at: NOW })

  expect([open, write]).toEqual([LANDED, answering('brief')])
  expect([state.sending, shown(state)]).toEqual([undefined, 'b2'])
  expect([last.write, shown(last.state)]).toEqual([answering('brief', 'b2'), 'b1'])
  expect(wordsOf(answering('brief'))).toEqual(['--session', LANDED, '--brief', '--', 'b1'])
})

test("a second 1 pressed at once never briefs on the next, which waits a beat as any page the board changes does; a beat on, it does", () => {
  const { state } = step(openLanded(), { key: digit(1), at: NOW })

  expect(step(state, { key: digit(1), at: NOW + BEAT_MS - 1 }).write).toBeUndefined()
  expect(step(state, { key: digit(1), at: NOW + BEAT_MS }).write).toEqual(answering('brief', 'b2'))
})

test("Brief me refused says the command's words, and the briefing is back among the pages; once the board has it on its way, it is gone", () => {
  const why = 'Your Brief me for that briefing is on its way to Claude already.'
  const { state, write } = step(openLanded(), { key: digit(1), at: NOW })
  const idsIn = (each: PanelState) => rowsIn(each).find(row => row.session === LANDED)?.landed?.map(page => page.id)
  const refused = step(state, { written: why, write }).state
  const taken = boardedAt(state, board({ landed: [REBUILT] }), 1_000)

  expect([idsIn(state), idsIn(refused), refused.answer]).toEqual([['b2'], ['b1', 'b2'], why])
  expect([idsIn(taken), taken.sent]).toEqual([['b2'], undefined])
})

test('2 holds Seen it and x Ignore for two seconds, the sending line saying what each does; then each is written, once, opening nothing', () => {
  for (const [key, line, check, answer] of [
    [digit(2), '   Marking seen  ◔  u undo', '   2 Seen it                         ✓', 'seen'],
    [X, '   Ignoring  ◔  u undo', undefined, 'ignore'],
  ] as const) {
    const pressedOne = step(openLanded(), { key, at: NOW })
    const held = steppedAt(pressedOne.state, 0)
    const gone = step(held, { tick: NOW + SEND_MS })

    expect([pressedOne.open, pressedOne.write], answer).toEqual([undefined, undefined])
    expect(frameOf(held)).toContain(line)
    expect(frameOf(held).find(each => each.includes('✓'))).toBe(check)
    expect(frameOf(held).at(-1)).toBe(' u undo  esc close')
    expect(step(held, { tick: NOW + SEND_MS - 1 }).write).toBeUndefined()
    expect([gone.write, gone.open, shown(gone.state)], answer).toEqual([answering(answer), undefined, 'b2'])
    expect(step(gone.state, { tick: NOW + 2 * SEND_MS }).write).toBeUndefined()
    expect(wordsOf(answering(answer))).toEqual(['--session', LANDED, `--${answer}`, '--', 'b1'])
  }
})

test('u takes Seen it or Ignore back, writing nothing, the page as it was; q sends the one held at once', () => {
  const opened = openLanded()

  for (const key of [digit(2), X]) {
    const held = pressed(opened, key)
    const undone = pressed(held, U)

    expect(frameOf(undone)).toEqual(frameOf(opened))
    expect(step(undone, { tick: NOW + SEND_MS }).write).toBeUndefined()
    expect(step(held, { key: Q, at: NOW }).write).toEqual(answering(key === X ? 'ignore' : 'seen'))
  }
})

test('while one answer is held no other goes, Brief me among them', () => {
  const held = pressed(openLanded(), digit(2), RIGHT)
  const { open, write, state } = step(held, { key: digit(1), at: NOW })

  expect([open, write, state.sending?.ask]).toEqual([undefined, undefined, 'b1'])
})

test("Seen it refused says why, and the briefing is back", () => {
  const gone = step(pressed(openLanded(), digit(2)), { tick: NOW + SEND_MS })
  const refused = step(gone.state, { written: 'Claude closed that briefing already.', write: gone.write }).state

  expect([rowsIn(refused)[1]?.landed?.length, refused.answer]).toEqual([2, 'Claude closed that briefing already.'])
})

test('e, z, space and a digit past its answers do nothing on a briefing; o opens its session', () => {
  const opened = openLanded()

  for (const key of [E, Z, press('space'), digit(3)]) {
    expect(step(opened, { key, at: NOW }), JSON.stringify(key)).toEqual({ state: opened })
  }

  expect(step(opened, { key: O, at: NOW })).toEqual({ state: opened, open: LANDED })
})

test('a tap answers a briefing as its key does, once the page has stood a beat', () => {
  const opened = openLanded()
  const tapped = (words: string, ms = BEAT_MS) => step(opened, { key: tapOn(opened, words), at: NOW + ms })

  expect([tapped('Brief me').write, tapped('Brief me').open]).toEqual([answering('brief'), LANDED])
  expect(tapped('Brief me', BEAT_MS - 1).write).toBeUndefined()
  expect(tapped('Seen it').state.sending?.answer).toEqual({ words: 'Seen it', sends: 'seen' })
  expect(tapped('Ignore').state.sending).toMatchObject({ ask: 'b1' })
  expect(tapped('docs/load-test.md').state.asking).toEqual(opened.asking)
})

test('a briefing reworded as it is shown starts the beat, so a key meant for the old words does nothing', () => {
  const edited = boardedAt(openLanded(), board({ landed: [{ ...LOAD, ref: 'docs/load-test-2.md' }, REBUILT] }), 1_000)

  expect(step(edited, { key: digit(1), at: NOW + 1_000 + BEAT_MS - 1 }).write).toBeUndefined()
  expect(step(edited, { key: digit(1), at: NOW + 1_000 + BEAT_MS }).write).toEqual(answering('brief'))
})

// ---------------------------------------------------------------- snooze, and landing

test("z on a row of briefings alone opens the snooze menu, as on a stopped session's, naming no asks; asleep, z wakes it", () => {
  const menu = pressed(read(), DOWN, DOWN, Z)
  const asleep = pressed(read(), S, press('end'))

  expect(menu.menu).toMatchObject({ row: LANDED, session: LANDED, asks: [] })
  expect(step(menu, { key: digit(menu.menu?.options.length ?? 0), at: NOW }).write, 'Until it moves').toEqual({ command: 'snooze', session: LANDED, asks: [] })
  expect(step(asleep, { key: Z, at: NOW }).write).toEqual({ command: 'wake', session: ASLEEP })
})

test('a briefing landing is silent: nothing new on the board, no notification, and no wash on its row', () => {
  const before = foldedBoard([])
  const after = foldedBoard([[T0 + MIN, briefing('b1', 'Load test results landed')]])
  const { news } = newRows(newRows(undefined, before, NOW).shown, after, NOW)

  expect(after.rows.map(row => row.section)).toEqual(['briefing'])
  expect(news).toEqual([])
  expect(newAsks(after, after.rows.flatMap(row => row.lines.map(line => line.key)))).toEqual([])
  expect(rowsIn(step(read(before), { board: after, news, now: NOW }).state).map(row => row.isNew)).toEqual([false])
})

// ---------------------------------------------------------------- its colour

const NORDFOX = { fg: rgbOf('#CDCECF'), bg: rgbOf('#2E3440') }

const WHITE = { fg: rgbOf('#1F2328'), bg: rgbOf('#FFFFFF') }

/** The frame's line holding `words`, as a terminal draws it in this paint. */
const drawnLine = (state: PanelState, words: string, paint: Paint, level: Level = paint.level) =>
  ansi([draw(viewIn(state), state.size, paint)[lineWith(state, words)] ?? []], level)

test("a briefing is pink: its mark, its count in the heading and beside its asks', `see`, its page dot and its ring, each ask's as it was", () => {
  const colour: Paint = { level: 'truecolor', ...NORDFOX }
  const pink = '38;2;225;126;185'
  const orange = '38;2;215;119;87'
  const two = { ...ROTA, id: 'k2', openedAt: NOW - 20 * MIN }
  const mixed = read(board({ asks: [ROTA, two] }), { width: 52, height: 20 })
  const inked = (state: PanelState, words: string) => drawnLine(state, words, colour)

  expect(inked(mixed, 'NEEDS YOU')).toContain(`\x1b[0;${orange}m●\x1b[0;1;${orange}m2\x1b[0m \x1b[0;${pink}m●\x1b[0;1;${pink}m3\x1b[0m `)
  expect(inked(mixed, 'Shift')).toMatch(new RegExp(`^ \\x1b\\[0;${orange}m●.*\\x1b\\[0;${orange}m 2\\x1b\\[0;${pink}m ●1\\x1b`))
  expect(inked(mixed, 'Load test')).toMatch(new RegExp(`^ \\x1b\\[0;${pink}m●\\x1b\\[0m Load test results landed\\x1b\\[0;${pink}m ●2\\x1b`))
  expect(inked(openLanded(), 'see docs')).toContain(`${pink};48`)
  expect(inked(openLanded(), 'Landed')).toMatch(new RegExp(`1;${pink};[\\d;]+m━━`))
  expect(inked(openMixed(), 'Asked')).toMatch(new RegExp(`1;${orange};[\\d;]+m━━`))
  expect(inked(pressed(openLanded(), digit(2)), 'Marking')).toMatch(new RegExp(`${pink};[\\d;]+m◔`))
  expect(inked(pressed(openMixed(), digit(1)), 'Sending')).toMatch(new RegExp(`${orange};[\\d;]+m◔`))
})

test("at 16 colours a briefing is bright magenta, and plain magenta on a light background, where the bright is too pale", () => {
  const markIn = (paint: Paint) => /^ \x1b\[([\d;]+)m●/.exec(drawnLine(read(), 'Load test', paint, '16'))?.[1]

  expect(markIn({ level: '16', ...NORDFOX })).toBe('0;95')
  expect(markIn({ level: '16' })).toBe('0;95')
  expect(markIn({ level: 'truecolor', ...WHITE })).toBe('0;35')
})

test("without colour a briefing is faint, its mark and its counts, apart from an ask's bold and a turn's regular", () => {
  const plain: Paint = { level: 'none' }

  expect(drawnLine(read(), 'NEEDS YOU', plain)).toContain('●\x1b[0;1m1\x1b[0m \x1b[0;2m●3\x1b[0m ●1 ')
  expect(drawnLine(read(), 'Load test', plain)).toContain(' \x1b[0;2m●\x1b[0m Load')
  expect(drawnLine(read(), 'Shift', plain)).toContain('\x1b[0;1mShift schedules\x1b[0;2m ●1')
})

test('nothing of a briefing lights in Snoozed: its counts are grey', () => {
  const state = pressed(read(), S)
  const grey = '\x1b[0;38;2;122;130;171m'

  expect(drawnLine(state, 'SNOOZED', { level: 'truecolor', ...NORDFOX })).toBe(
    ` ${grey}SNOOZED\x1b[0m ${grey}●1\x1b[0m \x1b[0;38;2;86;95;137m${'─'.repeat(24)}\x1b[0m \x1b[0;38;2;86;95;137m▿\x1b[0m`,
  )
})
