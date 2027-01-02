import { expect, test } from './kit'
import type { Size } from '../cli/panel/cells'
import { tapsOn } from '../cli/panel/page'
import { draw, text } from '../cli/panel/draw'
import { PALETTE, type Paint } from '../cli/panel/paint'
import { NAME } from '../cli/panel/line'
import type { Key, Press } from '../cli/panel/keys'
import { layoutOf } from '../cli/panel/layout'
import { BEAT_MS, opening, step, type PanelEvent, type PanelState, type Write } from '../cli/panel/state'
import { pageKey, SEND_MS, viewOf } from '../cli/panel/view'
import { wordsOf } from '../cli/panel/writes'
import type { Ask, Feed, Row, RowKind } from '../core'
import { boardAsk, boardRow, feedOfRows, MIN, T0 } from './data'

/**
 * A multi-choice ask open in the terminal view: Help desk redesign asking
 * which reports to write, Claude leaning toward two of four, before a words
 * ask; Shift schedules asking a yes; Data import at a prompt alone; and
 * Release notes at your turn.
 */
const NOW = T0 + 60 * MIN

const SIZE: Size = { width: 39, height: 30 }

const [ASKING, YES, PROMPT, TURN, ABOVE] = ['sr-nw0001', 'sr-co0002', 'sr-lw0003', 'sr-ts0004', 'sr-fa0005'] as const

const OPTIONS = ['Queues', 'Times', 'Scores', 'None of these']

const REPORTS = boardAsk('k1', 'Which reports?', { wants: 'multi', options: OPTIONS, recommended: ['Queues', 'Times'] }, NOW - 4 * MIN)

const OFFICE = boardAsk('k2', 'Which office moves first?', { wants: 'words' }, NOW - 12 * MIN)

const ROTA = boardAsk('k1', 'Approve the rota', { wants: 'yes', yes: 'Approve' }, NOW - 26 * MIN)

const THREAD = boardAsk('k1', 'Thread replies?', { wants: 'single', options: ['Flat', 'Threaded'] }, NOW - 2 * MIN)

/** A row's line: an ask's naming its id and timed as it was asked, a window's stop timed half an hour ago. */
const lineOf = (session: string, is: RowKind, index: number, ask?: Ask): Row['lines'][number] => ({
  key: `${is}:${session}:${ask?.id ?? index}`,
  is,
  ...(ask === undefined ? {} : { ask: ask.id }),
  first: { lead: ask?.title ?? 'Allow Bash' },
  since: ask?.openedAt ?? NOW - 30 * MIN,
})

/** A row asking these, the newest first. */
const askingRow = (session: string, name: string, asks: readonly Ask[]): Row => ({
  ...boardRow(session, 'ask', { name, since: asks[0]?.openedAt ?? NOW }),
  lines: asks.map((ask, at) => lineOf(session, 'ask', at, ask)),
})

const OTHERS: Row[] = [
  askingRow(YES, 'Shift schedules', [ROTA]),
  boardRow(PROMPT, 'permission', { name: 'Data import', since: NOW - 30 * MIN }),
  boardRow(TURN, 'yourTurn', { name: 'Release notes', since: NOW - 31 * MIN }),
]

/** The board with Help desk redesign asking these, every other row under it, and, given `above`, Email templates asking a single choice above it. */
const board = (asks: readonly Ask[] = [REPORTS, OFFICE], above = false): Feed =>
  feedOfRows(
    [...(above ? [askingRow(ABOVE, 'Email templates', [THREAD])] : []), askingRow(ASKING, 'Help desk redesign', asks), ...OTHERS],
    [],
    { [ASKING]: asks, [YES]: [ROTA], ...(above ? { [ABOVE]: [THREAD] } : {}) },
  )

const press = (kind: Press): Key => ({ kind }) as Key

const [DOWN, UP, LEFT, RIGHT, ENTER, SPACE, ESC, U, X] = (['down', 'up', 'left', 'right', 'enter', 'space', 'esc', 'undo', 'ignore'] as const).map(press) as [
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

const digit = (n: number): Key => ({ kind: 'digit', n })

const tap = (y: number, x: number): Key => ({ kind: 'tap', x, y })

const read = (feed: Feed = board(), size: Size = SIZE): PanelState => step(opening(size, NOW), { board: feed, news: [], now: NOW }).state

/** When the loop draws after an event: a key as pressed, a board as stepped in, the clock as it moved; else on the state's clock. */
const drawnAfter = (state: PanelState, event: PanelEvent) => {
  if ('key' in event) {
    return event.at ?? state.now
  }

  if ('board' in event) {
    return event.at ?? event.now
  }

  return 'tick' in event ? event.tick : state.now
}

/** The events stepped in turn, a frame drawn after each, as the loop draws one. */
const stepped = (state: PanelState, ...events: PanelEvent[]) =>
  events.reduce<PanelState>((sofar, event) => step(step(sofar, event).state, { drawn: drawnAfter(sofar, event) }).state, state)

const pressed = (state: PanelState, ...keys: Key[]) => stepped(state, ...keys.map(key => ({ key })))

/** The keys pressed `ms` after NOW, each a step of its own. */
const pressedAt = (state: PanelState, ms: number, ...keys: Key[]) => stepped(state, ...keys.map(key => ({ key, at: NOW + ms })))

/** The band on the row at `index` among the open rows, from none. */
const onRow = (state: PanelState, index: number) => pressed(state, ...Array.from({ length: index + 1 }, () => DOWN))

/** The board read, the band on Help desk redesign, and its asks open. */
const open = (feed: Feed = board(), size: Size = SIZE) => pressed(onRow(read(feed, size), 0), ENTER)

/** Queues and Scores ticked, the focus left on Scores. */
const ticked = (state: PanelState = open()) => pressed(state, digit(1), digit(3))

/** Queues and Scores held, sending, Send pressed by ⏎. */
const sending = () => pressed(ticked(), DOWN, DOWN, ENTER)

/** The clock `ms` after NOW, as the panel's ticks step it: the state, and the line it asks to write. */
const tickedAt = (state: PanelState, ms: number) => step(state, { tick: NOW + ms })

const boardedAt = (state: PanelState, feed: Feed, ms: number) => stepped(state, { board: feed, news: [], now: NOW + ms })

const viewIn = (state: PanelState) => viewOf(state.feed, state, state.now, state.notHere)

/** The frame's glyphs, a string a row, as the state draws it without colour. */
const frameOf = (state: PanelState, size = state.size) => text(draw(viewIn(state), size, { level: 'none' })).split('\n').slice(0, -1)

/** The terminal row of the frame's first line holding `words`. */
const lineWith = (state: PanelState, words: string) => frameOf(state).findIndex(line => line.includes(words))

/** The frame's lines from the first holding `from` to the first holding `to`, both among them. */
const linesBetween = (state: PanelState, from: string, to: string) => frameOf(state).slice(lineWith(state, from), lineWith(state, to) + 1)

/** A tap on the frame's first line holding `words`, at the column they start at. */
const tapOn = (state: PanelState, words: string) => {
  const y = lineWith(state, words)

  return tap(y, frameOf(state)[y]?.indexOf(words) ?? -1)
}

/** The options ticked on Help desk redesign's multi-choice, as the view shows them. */
const tickedIn = (state: PanelState) => viewIn(state).paging?.ticking?.ticked

/** The stop with the focus, as the view shows it. */
const focusIn = (state: PanelState) => viewIn(state).paging?.ticking?.focus

/** Where the band is, and the asks open, if any. */
const shown = (state: PanelState) => [state.band, state.paging?.page]

/** The Send line: its words in the numbers' column, the focus before them. */
const sendLine = (words: string, focus = ' ') => `  ${focus}${words}`

/** Queues and Scores, as `sitrep answer --tick` takes them, with what their ask wanted as shown. */
const TICKS: Write = { command: 'tick', session: ASKING, ask: 'k1', wants: 'multi', ticked: ['Queues', 'Scores'] }

// ---------------------------------------------------------------- drawing

test("a multi-choice's options lead with a box, their words from column 7, Claude's picks each with ` · Recommended`; the Send line under them, `Choose any` in the numbers' column; the focus on the first option as the asks open", () => {
  const opened = open()

  expect(linesBetween(opened, 'Which reports?', 'x Ignore')).toEqual([
    '   Which reports?',
    '   Asked 4m ago                   ━━ ━',
    '  ›1 □ Queues · Recommended',
    '   2 □ Times · Recommended',
    '   3 □ Scores',
    '   4 □ None of these',
    sendLine('Choose any'),
    '   x Ignore  e Explain  o Open',
  ])
  expect(frameOf(opened).at(-1)).toBe(' 1–4 tick  ←→ ask  esc close')
})

test("ticked, an option's box is `■`, and the Send line reads `Send 2`, the count of ticks, in the numbers' column: `Choose any` faint, `Send 2` in the ink, and the boxes empty in grey", () => {
  const runsOf = (state: PanelState, glyph: string) =>
    draw(viewIn(state), SIZE, { level: 'none' })
      .flat()
      .filter(run => run.text.includes(glyph))

  expect(linesBetween(ticked(), '1 ■', 'Send 2')).toEqual([
    '   1 ■ Queues · Recommended',
    '   2 □ Times · Recommended',
    '  ›3 ■ Scores',
    '   4 □ None of these',
    sendLine('Send 2'),
  ])
  expect(runsOf(open(), 'Choose any').map(run => run.pen.faint)).toEqual([true])
  expect(runsOf(ticked(), 'Send 2').map(run => run.pen.faint)).toEqual([undefined])
  expect(runsOf(ticked(), '□').every(run => run.pen.faint === true)).toBe(true)
  expect(runsOf(ticked(), '■').some(run => run.pen.faint === true)).toBe(false)
})

/** Each run of the frame's lines from the first holding `from` to the first holding `to`, blanks left out: its words and its ink, and whether it is faint. */
const inksBetween = (state: PanelState, paint: Paint, from: string, to: string) => {
  const [first, last] = [lineWith(state, from), lineWith(state, to)]

  return draw(viewIn(state), state.size, paint)
    .slice(first, last + 1)
    .map(line => line.filter(run => run.text.trim() !== '').map(({ text, pen }) => [text.trim(), pen.fg, pen.faint === true]))
}

test("colour says what is ticked and nothing else: a ticked option's box and words in the pick's lilac; one not ticked in the ink, recommended or not, its box grey and its ` · Recommended` in the pick tag's tone", () => {
  const [pick, tag, grey] = [{ rgb: PALETTE.pick }, { rgb: PALETTE.pickTag }, { rgb: PALETTE.grey }]

  expect(inksBetween(ticked(), { level: 'truecolor' }, '1 ■', '4 □')).toEqual([
    [['1', grey, false], ['■', pick, false], ['Queues', pick, false], ['· Recommended', tag, false]],
    [['2', grey, false], ['□', grey, false], ['Times', undefined, false], ['· Recommended', tag, false]],
    [['›', undefined, false], ['3', grey, false], ['■', pick, false], ['Scores', pick, false]],
    [['4', grey, false], ['□', grey, false], ['None of these', undefined, false]],
  ])
})

test("at 16 colours, a ticked option's box and words are the terminal's bright blue, one not ticked has its words in the ink, the tag faint blue either way", () => {
  const [pick, tag, grey] = [{ ansi: 12 }, { ansi: 4 }, { ansi: 8 }]

  expect(inksBetween(ticked(), { level: '16' }, '1 ■', '4 □')).toEqual([
    [['1', grey, false], ['■', pick, false], ['Queues', pick, false], ['· Recommended', tag, true]],
    [['2', grey, false], ['□', grey, false], ['Times', undefined, false], ['· Recommended', tag, true]],
    [['›', undefined, false], ['3', grey, false], ['■', pick, false], ['Scores', pick, false]],
    [['4', grey, false], ['□', grey, false], ['None of these', undefined, false]],
  ])
})

/** A multi-choice whose words wrap at 39 columns: Claude's pick's tag on a line of its own, the second option's words on two. */
const WRAPPING = boardAsk(
  'k1',
  'Which reports?',
  { wants: 'multi', options: ['Open tickets by queue', 'Customer satisfaction by the week', 'None of these'], recommended: ['Open tickets by queue'] },
  NOW - 4 * MIN,
)

test("a ticked option's words keep the pick's lilac on every line they wrap to, and a ticked pick's ` · Recommended` on a line of its own keeps the tag's tone", () => {
  const state = pressed(open(board([WRAPPING, OFFICE])), digit(1), digit(2))
  const [pick, tag, grey] = [{ rgb: PALETTE.pick }, { rgb: PALETTE.pickTag }, { rgb: PALETTE.grey }]

  expect(linesBetween(state, '1 ■', '3 □')).toEqual([
    '   1 ■ Open tickets by queue',
    '       · Recommended',
    '  ›2 ■ Customer satisfaction by the',
    '       week',
    '   3 □ None of these',
  ])
  expect(inksBetween(state, { level: 'truecolor' }, '1 ■', '3 □')).toEqual([
    [['1', grey, false], ['■', pick, false], ['Open tickets by queue', pick, false]],
    [['· Recommended', tag, false]],
    [['›', undefined, false], ['2', grey, false], ['■', pick, false], ['Customer satisfaction by the', pick, false]],
    [['week', pick, false]],
    [['3', grey, false], ['□', grey, false], ['None of these', undefined, false]],
  ])
})

test("a single choice, a yes and a words ask draw as before: no box, no focus, no Send line; their digits answer", () => {
  const single = open(board([THREAD]))

  expect(linesBetween(single, '1 Flat', 'x Ignore')).toEqual(['   1 Flat', '   2 Threaded', '   x Ignore  e Explain  o Open'])
  expect(frameOf(pressed(single, DOWN)).at(-1)).toBe(' 1 answer  esc close')
  expect(frameOf(pressed(open(), RIGHT)).some(line => line.includes('Send'))).toBe(false)
  expect(viewIn(single).paging?.ticking).toBeUndefined()
})

// ---------------------------------------------------------------- ticking

test('a digit ticks its option and takes the focus there; again, unticks it; ticks never send', () => {
  const once = pressed(open(), digit(3))

  expect([tickedIn(once), focusIn(once)]).toEqual([[2], 2])
  expect([tickedIn(pressed(once, digit(3))), focusIn(pressed(once, digit(3)))]).toEqual([[], 2])
  expect(tickedIn(ticked())).toEqual([0, 2])
  expect(ticked().sending).toBeUndefined()
})

test('space or ⏎ ticks or unticks the option with the focus; ⏎ never closes the asks of a multi-choice, esc does', () => {
  const spaced = pressed(open(), DOWN, SPACE)
  const entered = pressed(open(), DOWN, ENTER)

  expect([tickedIn(spaced), tickedIn(entered)]).toEqual([[1], [1]])
  expect(tickedIn(pressed(spaced, SPACE))).toEqual([])
  expect(tickedIn(pressed(entered, ENTER))).toEqual([])
  expect(shown(pressed(open(), ENTER, ENTER))).toEqual([ASKING, 'k1'])
  expect(shown(pressed(open(), ESC))).toEqual([ASKING, undefined])
})

test('on any other ask, space does nothing and ⏎ closes the asks, as ever', () => {
  const single = open(board([THREAD]))

  expect(pressed(single, SPACE)).toEqual(single)
  expect(pressed(open(), RIGHT, SPACE).paging).toEqual({ row: ASKING, page: 'k2' })
  expect(shown(pressed(single, ENTER))).toEqual([ASKING, undefined])
  expect(shown(pressed(open(), RIGHT, ENTER))).toEqual([ASKING, undefined])
})

test('with the asks closed, or the snooze menu open, space does nothing', () => {
  const banded = onRow(read(), 0)
  const menu = pressed(banded, press('snooze'))

  expect(pressed(banded, SPACE)).toEqual(banded)
  expect(pressed(menu, SPACE)).toEqual(menu)
})

test('a tap on an option ticks or unticks it, on any line of it, the focus taken there, once it has stood a beat; a tap as the asks open does nothing', () => {
  const opened = open()
  const scores = tapOn(opened, 'Scores')
  const once = pressedAt(opened, BEAT_MS, scores)

  expect([tickedIn(once), focusIn(once)]).toEqual([[2], 2])
  expect(tickedIn(pressedAt(once, BEAT_MS, scores)), 'a second tap at once unticks it').toEqual([])
  expect(tickedIn(pressedAt(opened, BEAT_MS, tap(lineWith(opened, 'Scores'), 36)))).toEqual([2])
  expect(tickedIn(pressedAt(opened, BEAT_MS - 1, scores))).toEqual([])
})

// ---------------------------------------------------------------- the walk

test('↓ walks the options, then Send once one is ticked, then on to the next row, its asks open; with none ticked, it passes Send by', () => {
  const walked = (state: PanelState, steps: number) => pressed(state, ...Array.from({ length: steps }, () => DOWN))

  expect([1, 2, 3].map(steps => focusIn(walked(open(), steps)))).toEqual([1, 2, 3])
  expect(shown(walked(open(), 4))).toEqual([YES, 'k1'])
  expect(focusIn(walked(ticked(), 2)), 'Send').toBe(4)
  expect(shown(walked(ticked(), 2))).toEqual([ASKING, 'k1'])
  expect(shown(walked(ticked(), 3))).toEqual([YES, 'k1'])
  expect(frameOf(walked(ticked(), 2))[lineWith(ticked(), 'Send 2')]).toBe(sendLine('Send 2', '›'))
})

test('↑ walks back the same way; at the first option, on to the row above, as the arrows go; at the first row, nothing', () => {
  const above = open(board([REPORTS, OFFICE], true), SIZE)
  const onReports = pressed(onRow(read(board([REPORTS, OFFICE], true)), 1), ENTER)

  expect(shown(above)).toEqual([ABOVE, 'k1'])
  expect(focusIn(pressed(ticked(), UP))).toBe(1)
  expect(shown(pressed(onReports, UP))).toEqual([ABOVE, 'k1'])
  expect(pressed(open(), UP)).toEqual(open())
})

test("coming by ↑ onto a multi-choice, the focus lands on its last stop: Send where one is ticked, the last option where none is", () => {
  const unticked = pressed(open(), DOWN, DOWN, DOWN, DOWN, UP)

  expect(shown(unticked)).toEqual([ASKING, 'k1'])
  expect(focusIn(unticked)).toBe(3)
  expect(shown(pressed(ticked(), DOWN, DOWN, DOWN))).toEqual([YES, 'k1'])
  expect(focusIn(pressed(ticked(), DOWN, DOWN, DOWN, UP))).toBe(4)
})

test("coming by ↓, or opening the asks onto it, the focus starts on the first option; paging onto it too", () => {
  const above = pressed(onRow(read(board([REPORTS, OFFICE], true)), 0), ENTER)

  expect(focusIn(pressed(above, DOWN))).toBe(0)
  expect(focusIn(open())).toBe(0)
  expect(focusIn(pressed(open(), DOWN, DOWN, RIGHT, LEFT))).toBe(0)
})

// ---------------------------------------------------------------- the ticks lasting

test('ticks last while the asks stay open: paging away and back, walking to another row and back', () => {
  expect(tickedIn(pressed(ticked(), RIGHT, LEFT))).toEqual([0, 2])
  expect(tickedIn(pressed(ticked(), DOWN, DOWN, DOWN, UP))).toEqual([0, 2])
})

test('the asks closing drops the ticks: esc, a page key, a tap off the ask, ↓ onto a row with none the view answers', () => {
  const reopened = (state: PanelState) => tickedIn(pressed(state, ENTER))

  expect(reopened(pressed(ticked(), ESC))).toEqual([])
  expect(reopened(pressed(ticked(), press('pageDown'), press('home')))).toEqual([])
  expect(reopened(pressedAt(ticked(), 0, tap(lineWith(ticked(), 'Release notes'), 5), press('home')))).toEqual([])
  expect(pressed(ticked(), DOWN, DOWN, DOWN, DOWN).ticks).toBeUndefined()
})

test("an edit keeps the ticks on the options still offered; the ask leaving, or wanting other than multi, drops them", () => {
  const edited = boardedAt(ticked(), board([{ ...REPORTS, options: ['Queues', 'Times', 'Charts'] }, OFFICE]), 500)
  const single = boardedAt(ticked(), board([{ ...REPORTS, wants: 'single' }, OFFICE]), 500)
  const back = boardedAt(single, board(), 1_000)

  expect(tickedIn(edited)).toEqual([0])
  expect(tickedIn(back), 'multi again, none ticked').toEqual([])
  expect(boardedAt(ticked(), board([OFFICE]), 500).ticks).toBeUndefined()
})

test('no tick changes while an answer is held: digits, space, ⏎ and taps on options do nothing; the arrows still walk', () => {
  const held = sending()

  for (const key of [digit(2), SPACE, ENTER, tapOn(held, 'Times')]) {
    expect(tickedIn(pressedAt(held, BEAT_MS, key)), key.kind).toEqual([0, 2])
  }

  expect(focusIn(pressed(held, UP))).toBe(3)
})

// ---------------------------------------------------------------- sending

test("⏎ or space on Send holds the options ticked, in the answers' order: their rows ink on white with a check, the foot `Sending Queues, Scores  ◔  u undo`, the key line `u undo  esc close`", () => {
  const held = sending()

  expect(held.sending).toEqual({ row: ASKING, session: ASKING, page: 'k1', wants: 'multi', answer: { words: 'Queues, Scores', ticks: ['Queues', 'Scores'] }, at: NOW })
  expect(pressed(ticked(), DOWN, DOWN, SPACE).sending).toEqual(held.sending)
  expect(linesBetween(held, '1 ■', 'Sending')).toEqual([
    `${'   1 ■ Queues · Recommended'.padEnd(37)}✓`,
    '   2 □ Times · Recommended',
    `${'   3 ■ Scores'.padEnd(37)}✓`,
    '   4 □ None of these',
    sendLine('Send 2', '›'),
    '   Sending Queues, Scores  ◔  u undo',
  ])
  expect(frameOf(held).at(-1)).toBe(' u undo  esc close')
})

test('a tap on `Send 2` sends as ⏎ on it does, once it has stood a beat, on its words alone; `Choose any` takes no tap', () => {
  const y = lineWith(ticked(), 'Send 2')
  const at = (x: number) => pressedAt(ticked(), BEAT_MS, tap(y, x)).sending?.answer

  expect(at(NAME)).toEqual({ words: 'Queues, Scores', ticks: ['Queues', 'Scores'] })
  expect(at(NAME + 'Send 2'.length - 1)).toEqual({ words: 'Queues, Scores', ticks: ['Queues', 'Scores'] })
  expect([at(NAME - 1), at(NAME + 'Send 2'.length)], 'the focus column, and the cell past its words').toEqual([undefined, undefined])
  expect(tapsOn({ part: 'send', index: 4, text: 'Choose any', isReady: false, isFocus: true })).toEqual([])
})

test("the sending line's words are cut to leave the ring and `u undo` whole", () => {
  const all = pressed(open(), digit(1), digit(2), digit(3), digit(4), DOWN, ENTER)

  expect(frameOf(all)[lineWith(all, 'Sending')]).toBe('   Sending Queues, Times,…  ◔  u undo')
})

test("at two seconds the ticks go as `sitrep answer --tick` takes them, with what the ask wanted as shown, and the asks step to the session's next ask", () => {
  const gone = tickedAt(sending(), SEND_MS)

  expect(tickedAt(sending(), SEND_MS - 1).write).toBeUndefined()
  expect(gone.write).toEqual(TICKS)
  expect(gone.state.paging).toEqual({ row: ASKING, page: 'k2' })
})

test('each option ticked is a `--tick` of its own, its words whole however they read, the ask after `--`', () => {
  expect(wordsOf({ ...TICKS, ticked: ['Queues', '--force'] })).toEqual(['--session', ASKING, '--wants', 'multi', '--tick', 'Queues', '--tick', '--force', '--', 'k1'])
})

test('u takes the send back within its two seconds, nothing going, the ticks and the focus as they were', () => {
  const undone = pressed(sending(), U)

  expect(undone.sending).toBeUndefined()
  expect(tickedAt(undone, SEND_MS).write).toBeUndefined()
  expect([tickedIn(undone), focusIn(undone)]).toEqual([[0, 2], 4])
})

/** A refusal of the write that went. */
const refusedOf = ({ state, write }: { state: PanelState; write?: Write }) => step(state, { written: 'Not ticked: the ask changed.', write }).state

test("a refusal says the command's words in the answer line and brings the ask back, its ticks kept", () => {
  const refused = refusedOf(tickedAt(sending(), SEND_MS))

  expect(refused.answer).toBe('Not ticked: the ask changed.')
  expect(tickedIn(pressed(refused, LEFT))).toEqual([0, 2])
})

/** Help desk redesign asking the multi-choice alone, its asks open, Queues and Scores held, sending. */
const sendingAlone = () => pressed(ticked(open(board([REPORTS]))), DOWN, DOWN, ENTER)

test("on a row whose only ask the multi-choice is, its ticks outlast the asks closing as the send goes: a refusal brings the ask back, its ticks as they were", () => {
  const gone = tickedAt(sendingAlone(), SEND_MS)
  const refused = refusedOf(gone)

  expect(gone.write).toEqual(TICKS)
  expect(gone.state.paging).toBeUndefined()
  expect(tickedIn(pressed(refused, ENTER))).toEqual([0, 2])
})

test("the ticks of a send gone stay while its reply is on its way, the asks closed or open on the next ask, and go once the board no longer lists its ask, as the panel steps nothing for a write done", () => {
  const gone = tickedAt(sendingAlone(), SEND_MS)
  const paged = tickedAt(sending(), SEND_MS)
  const key = pageKey(ASKING, 'k1')

  expect([gone.state.ticks?.has(key), paged.state.ticks?.has(key)]).toEqual([true, true])
  expect(boardedAt(gone.state, board([OFFICE]), SEND_MS + 500).ticks).toBeUndefined()
  expect(boardedAt(paged.state, board([OFFICE]), SEND_MS + 500).ticks).toBeUndefined()
})

test('esc while the send is held, then u: the asks closed meanwhile, the ticks come back as they were; let go instead, a refusal finds them too', () => {
  const closed = pressed(sendingAlone(), ESC)
  const undone = pressed(closed, U)

  expect(shown(closed)).toEqual([ASKING, undefined])
  expect(tickedIn(pressed(undone, ENTER))).toEqual([0, 2])
  expect(tickedIn(pressed(refusedOf(tickedAt(closed, SEND_MS)), ENTER))).toEqual([0, 2])
  expect(pressed(ticked(open(board([REPORTS]))), ESC).ticks, 'ticks not sent drop as the asks close').toBeUndefined()
})

test('x still ignores a multi-choice, ticks or none', () => {
  expect(tickedAt(pressed(ticked(), X), SEND_MS).write).toEqual({ command: 'ignore', session: ASKING, ask: 'k1', wants: 'multi' })
})

// ---------------------------------------------------------------- the beat

test("within 300ms of the board changing the ask shown, a digit, space and ⏎ on a multi-choice do nothing; ⏎ on any other ask still closes", () => {
  const edited = boardedAt(open(), board([{ ...REPORTS, title: 'Which reports, nightly?' }, OFFICE]), 1_000)
  const single = boardedAt(open(board([THREAD])), board([{ ...THREAD, title: 'Thread the replies?' }]), 1_000)

  for (const key of [digit(1), SPACE, ENTER]) {
    expect(tickedIn(pressedAt(edited, 1_000 + BEAT_MS - 1, key)), key.kind).toEqual([])
    expect(tickedIn(pressedAt(edited, 1_000 + BEAT_MS, key)), key.kind).toEqual([0])
  }

  expect(pressedAt(single, 1_000 + 1, ENTER).paging).toBeUndefined()
})

// ---------------------------------------------------------------- short of room

/** A multi-choice of six options, which outgrow a short terminal. */
const SIX = boardAsk('k1', 'Which reports?', { wants: 'multi', options: ['A', 'B', 'C', 'D', 'E', 'F'] }, NOW - 4 * MIN)

/** Help desk redesign's six options open in a terminal `height` rows tall. */
const short = (height: number) => open(board([SIX, OFFICE]), { width: 39, height })

test('short of rows, the Send line stays with the answers: the foot gives way first, then the answers from the last, Send under those left', () => {
  const has = (height: number, words: string) => frameOf(short(height)).some(line => line.includes(words))

  expect([has(11, 'x Ignore'), has(11, '6 □'), has(11, 'Choose any')]).toEqual([true, true, true])
  expect([has(10, 'x Ignore'), has(10, '6 □'), has(10, 'Choose any')]).toEqual([false, true, true])
  expect([has(8, '5 □'), has(8, '4 □'), has(8, 'Choose any')]).toEqual([false, true, true])
  expect(layoutOf(viewIn(short(8)), short(8).size).rows.find(row => row.key === ASKING)?.height).toBe(7)
})

test('short of rows, a digit ticks only an option drawn', () => {
  expect(tickedIn(pressed(short(8), digit(5)))).toEqual([])
  expect(tickedIn(pressed(short(8), digit(4)))).toEqual([3])
})

test('short of rows, the walk passes only the options drawn: from the last drawn, on to Send where one is ticked, else on to the next row; ↑ from Send back to the last drawn', () => {
  const onFourth = pressed(short(8), DOWN, DOWN, DOWN)
  const onSend = pressed(short(8), digit(1), DOWN, DOWN, DOWN, DOWN)

  expect(frameOf(short(8)).some(line => line.includes('5 □')), 'the fifth not drawn').toBe(false)
  expect(focusIn(onFourth)).toBe(3)
  expect(shown(pressed(onFourth, DOWN))).toEqual([YES, 'k1'])
  expect(focusIn(onSend)).toBe(6)
  expect(frameOf(onSend).find(line => line.includes('Send 1'))).toBe(sendLine('Send 1', '›'))
  expect(focusIn(pressed(onSend, UP))).toBe(3)
  expect(shown(pressed(onSend, DOWN))).toEqual([YES, 'k1'])
})

// ---------------------------------------------------------------- the focus through an edit

/** Four options of two lines each, of which 39×10 draws the first three. */
const LONG = boardAsk(
  'k1',
  'Which reports?',
  { wants: 'multi', options: ['Open tickets by queue and by agent', 'Agent response times by the hour', 'Customer satisfaction by the week', 'None of the reports listed here'] },
  NOW - 4 * MIN,
)

/** Shift schedules' asks open under Help desk redesign's four long options, in 39×10. */
const belowLong = () => pressed(onRow(read(board([LONG, OFFICE]), { width: 39, height: 10 }), 1), ENTER)

test('arriving by ↑ short of rows, the focus lands on the last stop drawn: the last option drawn with none ticked, Send where one is', () => {
  const arrived = pressed(belowLong(), UP)
  const ticked = pressed(arrived, digit(1), DOWN, DOWN, DOWN, DOWN, UP)

  expect(frameOf(arrived).some(line => line.includes('4 □')), 'the fourth not drawn').toBe(false)
  expect(focusIn(arrived)).toBe(2)
  expect(focusLine(arrived)).toBe('  ›3 □ Customer satisfaction by the')
  expect(tickedIn(pressed(arrived, SPACE))).toEqual([2])
  expect(focusIn(pressed(arrived, digit(1), DOWN, DOWN, DOWN)), 'Send, past the three drawn').toBe(4)
  expect(shown(pressed(arrived, digit(1), DOWN, DOWN, DOWN, DOWN))).toEqual([YES, 'k1'])
  expect(focusIn(ticked)).toBe(4)
})

test('the focus is held by its option\'s words from the moment it lands: opened, paged onto, or come to by ↓, an option added in front leaves it where it was', () => {
  const above = pressed(onRow(read(board([REPORTS, OFFICE], true)), 0), ENTER, DOWN)
  const charts = board([{ ...REPORTS, options: ['Charts', ...OPTIONS], recommended: ['Charts', 'Queues', 'Times'] }, OFFICE])

  for (const [how, state] of [['opened', open()], ['paged', pressed(open(), RIGHT, LEFT)], ['by ↓', above]] as const) {
    expect(state.paging?.focus, how).toEqual({ option: 'Queues', at: 0 })
    expect(focusLine(boardedAt(state, charts, 500)), how).toBe('  ›2 □ Queues · Recommended')
  }
})

test('arriving by ↑ with none ticked, the focus holds the last option it lands on: an option added after it leaves it there', () => {
  const arrived = pressed(open(), DOWN, DOWN, DOWN, DOWN, UP)

  expect(arrived.paging?.focus).toEqual({ option: 'None of these', at: 3 })
  expect(focusLine(offering(arrived, [...OPTIONS, 'Charts']))).toBe('  ›4 □ None of these')
})

/** Help desk redesign's multi-choice offering these options instead, stepped in half a second on. */
const offering = (state: PanelState, options: string[]) => boardedAt(state, board([{ ...REPORTS, options }, OFFICE]), 500)

/** The frame's line holding the focus. */
const focusLine = (state: PanelState) => frameOf(state).find(line => line.startsWith('  ›'))

test('the focus holds its option by its words: an edit taking an option away before it leaves it on the same option', () => {
  const onScores = pressed(open(), DOWN, DOWN)
  const edited = offering(onScores, ['Times', 'Scores', 'None of these'])

  expect(focusIn(edited)).toBe(1)
  expect(focusLine(edited)).toBe('  ›2 □ Scores')
})

test('an edit taking the focused option away puts the focus on the nearest stop to where it stood', () => {
  const edited = offering(pressed(open(), DOWN, DOWN), ['Queues', 'Times', 'None of these'])

  expect(focusLine(edited)).toBe('  ›3 □ None of these')
  expect(focusLine(offering(pressed(open(), DOWN, DOWN, DOWN), ['Queues', 'Times']))).toBe('  ›2 □ Times · Recommended')
})

test('the focus on Send stays on Send as an edit adds an option', () => {
  const onSend = pressed(ticked(), DOWN, DOWN)
  const edited = offering(onSend, [...OPTIONS, 'Charts'])

  expect(focusIn(edited)).toBe(5)
  expect(focusLine(edited)).toBe(sendLine('Send 2', '›'))
})
