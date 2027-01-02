import { expect, test } from './kit'
import { ansi, draw, text } from '../cli/panel/draw'
import { widthOf } from '../cli/panel/cells'
import { layoutOf, topFor } from '../cli/panel/layout'
import { rgbOf, type Paint } from '../cli/panel/paint'
import { rowKey, type PanelAsk, type PanelRow, type PanelView } from '../cli/panel/view'

/** No colour at all, as with NO_COLOR: the frames below hold glyphs alone. */
const NONE: Paint = { level: 'none' }

/** 24-bit, with the terminal's answers: Nordfox's ink on its background. */
const NORDFOX: Paint = { level: 'truecolor', fg: rgbOf('#CDCECF'), bg: rgbOf('#2E3440') }

const ESC = '\u001b'

const row = (
  session: string,
  mark: PanelRow['mark'],
  name: string,
  project: string,
  status: string,
  time: string,
  more: Partial<PanelRow> = {},
): PanelRow => ({
  session,
  mark,
  isAway: false,
  isSnoozed: false,
  isNew: false,
  name,
  project,
  status: { text: status },
  lines: [more.status ?? { text: status }],
  time,
  ...more,
})

const HELP_DESK = row('sr-nw0001', 'ask', 'Help desk redesign', 'Northwind', '', '4m', {
  count: 2,
  status: { text: 'Thread replies, or keep them flat?', more: 1 },
})
const DATA_IMPORT = row('sr-lw0001', 'ask', 'Data import', 'Litware', 'Allow Bash: psql -f import.sql', '1m', {
  isAway: true,
})
const SHIFTS = row('sr-ct0001', 'turn', 'Shift schedules', 'Contoso', 'Approve the rota', '26m', { asks: [] })
const MOBILE = row('sr-wg0001', 'working', 'Mobile app', 'Woodgrove', 'Running npm test', '6m')
const LEDGER = row('sr-fb0001', 'onItsWork', 'Invoice ledger', 'Fabrikam', 'Waiting on 2 agents', '15m')
const ONBOARDING = row('sr-ts0001', 'ask', 'Onboarding flow', 'Tailspin', 'Pick the onboarding steps', 'tomorrow 09:00', {
  isSnoozed: true,
})

/** A board of every kind of row: Needs you's asks, one away, and a turn; Working's two; Snoozed's one, folded unless `isOpen`. */
const board = (more: Partial<PanelView> & { isOpen?: boolean } = {}): PanelView => {
  const { isOpen = false, ...view } = more

  return {
    sections: [
      {
        kind: 'needsYou',
        rows: [HELP_DESK, DATA_IMPORT, SHIFTS],
        counts: [
          { value: 3, need: 'ask' },
          { value: 1, need: 'turn' },
        ],
        isOpen: true,
      },
      { kind: 'working', rows: [MOBILE, LEDGER], counts: [{ value: 2 }], isOpen: true },
      { kind: 'snoozed', rows: [ONBOARDING], counts: [{ value: 1 }], isOpen },
    ],
    top: 0,
    board: 'read',
    ...view,
  }
}

/** A board of one section. */
const only = (kind: PanelView['sections'][number]['kind'], rows: PanelRow[], more: Partial<PanelView> = {}): PanelView => ({
  sections: [{ kind, rows, counts: [{ value: rows.length }], isOpen: true }],
  top: 0,
  board: 'read',
  ...more,
})

/** Six asks in Northwind, the newest first, then Mobile app working: more than a short terminal holds. */
const ASKS = ['Help desk redesign', 'Shift schedules', 'Invoice ledger', 'Onboarding flow', 'Mobile app', 'Data import'].map(
  (name, at) => row(`sr-nw000${at}`, 'ask', name, 'Northwind', 'Approve the rota', `${at + 1}m`),
)

/** The six asks, then Mobile app working, then Snoozed's one, folded unless `isOpen`, scrolled to `top`. */
const scrolled = (top: number, more: Partial<PanelView> & { isOpen?: boolean } = {}): PanelView => {
  const { isOpen = false, ...view } = more

  return {
    sections: [
      { kind: 'needsYou', rows: ASKS, counts: [{ value: 6, need: 'ask' }], isOpen: true },
      { kind: 'working', rows: [MOBILE], counts: [{ value: 1 }], isOpen: true },
      { kind: 'snoozed', rows: [ONBOARDING], counts: [{ value: 1 }], isOpen },
    ],
    top,
    board: 'read',
    ...view,
  }
}

/** The frame's glyphs, a string a terminal row, its trailing blanks trimmed. */
const frame = (view: PanelView, width: number, height: number, paint = NONE) =>
  text(draw(view, { width, height }, paint)).split('\n').slice(0, -1)

/** Terminal rows `from` up to `to` of the frame, as a terminal draws them at the paint's level. */
const drawn = (view: PanelView, width: number, height: number, paint: Paint, from: number, to: number) =>
  ansi(draw(view, { width, height }, paint).slice(from, to), paint.level).split('\n')

test('the board from row 1, under a blank top row: each heading with its counts, rule and chevron, each row on one line, and the key line', () => {
  expect(frame(board(), 39, 14)).toEqual([
    '',
    ' NEEDS YOU ●3 ●1 ─────────────────── ▿',
    ' ● Help desk redesi… 2  Northwind   4m',
    ' ○ Data import            Litware   1m',
    ' ● Approve the rota       Contoso  26m',
    '',
    ' WORKING 2 ───────────────────────── ▿',
    ' ✻ Running npm test     Woodgrove   6m',
    ' ◌ Waiting on 2 agents   Fabrikam  15m',
    '',
    ' SNOOZED 1 ───────────────────────── ▹',
    '',
    '',
    ' ↑↓ pick  s snoozed  q quit',
  ])
})

test("a row's words as the notch's: a row of asks its name and count, a Stopped row and a working one their status line, a Snoozed row its name and count", () => {
  const snoozedTurn = row('sr-wg0002', 'turn', 'Mobile app', 'Woodgrove', 'Drafted the screens', 'next week', {
    isSnoozed: true,
    count: 2,
  })

  expect(frame(only('needsYou', [HELP_DESK, SHIFTS]), 52, 8).slice(2, 4)).toEqual([
    ' ● Help desk redesign 2              Northwind   4m',
    ' ● Approve the rota                    Contoso  26m',
  ])
  expect(frame(only('working', [MOBILE, LEDGER]), 52, 8).slice(2, 4)).toEqual([
    ' ✻ Running npm test                  Woodgrove   6m',
    ' ◌ Waiting on 2 agents                Fabrikam  15m',
  ])
  expect(frame(only('snoozed', [ONBOARDING, snoozedTurn]), 52, 8).slice(2, 4)).toEqual([
    ' ● Onboarding flow         Tailspin  tomorrow 09:00',
    ' ● Mobile app 2           Woodgrove       next week',
  ])
})

test("a row's words in their looks: an ask's name bold in the terminal's ink, a Stopped row's status line regular in it, a working row's soft; the count, the project and the time grey", () => {
  const line = (view: PanelView) => drawn(view, 39, 8, NORDFOX, 2, 3)
  const grey = '38;2;122;130;171'

  expect(line(only('needsYou', [HELP_DESK]))).toEqual([
    ` ${ESC}[0;38;2;215;119;87m●${ESC}[0m ${ESC}[0;1mHelp desk redesi…${ESC}[0;${grey}m 2${ESC}[0m  ${ESC}[0;${grey}mNorthwind${ESC}[0m   ${ESC}[0;${grey}m4m${ESC}[0m`,
  ])
  expect(line(only('needsYou', [SHIFTS]))).toEqual([
    ` ${ESC}[0;38;2;122;162;247m●${ESC}[0m Approve the rota       ${ESC}[0;${grey}mContoso${ESC}[0m  ${ESC}[0;${grey}m26m${ESC}[0m`,
  ])
  expect(line(only('working', [MOBILE]))).toEqual([
    ` ${ESC}[0;38;2;169;177;214m✻${ESC}[0m ${ESC}[0;38;2;169;177;214mRunning npm test${ESC}[0m     ${ESC}[0;${grey}mWoodgrove${ESC}[0m   ${ESC}[0;${grey}m6m${ESC}[0m`,
  ])
})

test("a section's projects stand right-aligned in a column, ending 2 columns before its time's lane, and its lane is its widest time, 3 columns at the least", () => {
  const long = row('sr-nw0004', 'ask', 'Tax rates', 'Northwind', '', '12h')
  const later = row('sr-ct0003', 'turn', 'Mobile app', 'Contoso', 'Drafted the screens', 'Sat 09:00', { isSnoozed: true })
  const view: PanelView = {
    sections: [
      { kind: 'needsYou', rows: [DATA_IMPORT, long], counts: [{ value: 2, need: 'ask' }], isOpen: true },
      { kind: 'snoozed', rows: [later, ONBOARDING], counts: [{ value: 2 }], isOpen: true },
    ],
    top: 0,
    board: 'read',
  }

  expect(frame(view, 52, 10).slice(1, 8)).toEqual([
    ' NEEDS YOU ●2 ─────────────────────────────────── ▿',
    ' ○ Data import                         Litware   1m',
    ' ● Tax rates                         Northwind  12h',
    '',
    ' SNOOZED 2 ────────────────────────────────────── ▿',
    ' ● Mobile app               Contoso       Sat 09:00',
    ' ● Onboarding flow         Tailspin  tomorrow 09:00',
  ])
})

test('a row at every width, on one line at each; past 120 columns the layout stays 120 wide, at the left', () => {
  const rowAt = (width: number) => frame(only('needsYou', [HELP_DESK]), width, 8)[2]

  expect(rowAt(24)).toBe(' ● Help desk re… 2   4m')
  expect(rowAt(39)).toBe(' ● Help desk redesi… 2  Northwind   4m')
  expect(rowAt(69)).toBe(` ● Help desk redesign 2${' '.repeat(31)}Northwind   4m`)
  expect(rowAt(73)).toBe(` ● Help desk redesign 2${' '.repeat(35)}Northwind   4m`)
  expect(rowAt(114)).toBe(` ● Help desk redesign 2${' '.repeat(76)}Northwind   4m`)
  expect(rowAt(173)).toBe(` ● Help desk redesign 2${' '.repeat(82)}Northwind   4m`)
})

test('giving way as the width falls: the words cut to 12 cells, then the project cut to 4 cells, then gone', () => {
  const rowAt = (width: number) => frame(only('needsYou', [HELP_DESK]), width, 8)[2]

  expect(rowAt(40), 'whole').toBe(' ● Help desk redesign 2  Northwind   4m')
  expect(rowAt(39), 'the words cut').toBe(' ● Help desk redesi… 2  Northwind   4m')
  expect(rowAt(32), 'the words at 12 cells').toBe(' ● Help desk… 2  Northwind   4m')
  expect(rowAt(31), 'then the project cut').toBe(' ● Help desk… 2  Northwi…   4m')
  expect(rowAt(27), 'to 4 cells').toBe(' ● Help desk… 2  Nor…   4m')
  expect(rowAt(26), 'then gone, its room the words’').toBe(' ● Help desk rede… 2   4m')
})

test("giving way, past the project: a Snoozed wake loses its clock where that narrows the lane, then the words are cut to 6, then a section's times go", () => {
  const untilMoves = row('sr-wg0003', 'turn', 'Mobile app', 'Woodgrove', 'Drafted the screens', 'until it moves', {
    isSnoozed: true,
  })
  const rowsAt = (width: number) => frame(only('snoozed', [ONBOARDING, untilMoves]), width, 8).slice(2, 4)

  expect(rowsAt(45), 'whole').toEqual([' ● Onboarding flow  Tailspin  tomorrow 09:00', ' ● Mobile app      Woodgrove  until it moves'])
  expect(rowsAt(41), 'the words at 12 cells, the projects cut').toEqual([
    ' ● Onboarding…   Tailsp…  tomorrow 09:00',
    ' ● Mobile app  Woodgrove  until it moves',
  ])
  expect(rowsAt(37), 'a project gone, its room the words’').toEqual([
    ' ● Onboarding flow    tomorrow 09:00',
    ' ● Mobile app  Wood…  until it moves',
  ])
  expect(rowsAt(31), 'the words short of 12, in a lane no clock narrows, as `until it moves` sets it: the clocks kept').toEqual([
    ' ● Onboarding…  tomorrow 09:00',
    ' ● Mobile app   until it moves',
  ])
  expect(rowsAt(26), 'the words at 6').toEqual([' ● Onboa…  tomorrow 09:00', ' ● Mobil…  until it moves'])
  expect(rowsAt(25), 'then the times go').toEqual([' ● Onboarding flow', ' ● Mobile app'])

  const aloneAt = (width: number) => frame(only('snoozed', [ONBOARDING]), width, 8)[2]

  expect(aloneAt(32), 'the words at 12, the clock kept').toBe(' ● Onboarding…   tomorrow 09:00')
  expect(aloneAt(31), 'the words short of 12, in a lane the clock narrows: the clock goes').toBe(' ● Onboarding flow    tomorrow')
})

test('the times go by section: a section whose words keep their least keeps its times, though another loses them', () => {
  const untilMoves = row('sr-wg0003', 'turn', 'Mobile app', 'Woodgrove', 'Drafted the screens', 'until it moves', {
    isSnoozed: true,
  })
  const view: PanelView = {
    sections: [
      { kind: 'needsYou', rows: [HELP_DESK], counts: [{ value: 2, need: 'ask' }], isOpen: true },
      { kind: 'snoozed', rows: [ONBOARDING, untilMoves], counts: [{ value: 2 }], isOpen: true },
    ],
    top: 0,
    board: 'read',
  }

  expect(frame(view, 24, 10).slice(2, 7)).toEqual([' ● Help desk re… 2   4m', '', ' SNOOZED 2 ────────── ▿', ' ● Onboarding flow', ' ● Mobile app'])
})

test('a cut never splits a wide glyph, never leaves a space before its `…`, and the name is cut before its count, never the count', () => {
  const wide = row('sr-nw0003', 'ask', '漢字漢字漢字漢字漢字漢字', 'Northwind', '', '4m', { count: 12 })
  const spaced = row('sr-nw0005', 'ask', 'Onboarding flow', 'Tailspin', '', '4m')

  expect(frame(only('needsYou', [wide]), 24, 8)[2]).toBe(' ● 漢字漢字漢… 12    4m')
  expect(frame(only('needsYou', [spaced]), 31, 8)[2]).toBe(' ● Onboarding…   Tailspin   4m')
})

test('scrolled from `top`, the rows above said by `▲ N more` under their section heading, kept at the top, and those below by `▼ N more`', () => {
  expect(frame(scrolled(0), 39, 8)).toEqual([
    ' NEEDS YOU ●6 ────────────────────── ▿',
    ' ● Help desk redesign   Northwind   1m',
    ' ● Shift schedules      Northwind   2m',
    ' ● Invoice ledger       Northwind   3m',
    ' ● Onboarding flow      Northwind   4m',
    ' ● Mobile app           Northwind   5m',
    ' ▼ 2 more',
    ' ↑↓ pick  s snoozed  q quit',
  ])
  expect(frame(scrolled(3), 39, 8)).toEqual([
    ' NEEDS YOU ●6 ────────────────────── ▿',
    ' ▲ 3 more',
    ' ● Onboarding flow      Northwind   4m',
    ' ● Mobile app           Northwind   5m',
    ' ● Data import          Northwind   6m',
    ' ▼ 1 more',
    '',
    ' ↑↓ pick  s snoozed  q quit',
  ])
  expect(frame(scrolled(2), 24, 8)).toEqual([
    ' NEEDS YOU ●6 ─────── ▿',
    ' ▲ 2 more',
    ' ● Invoice ledger    3m',
    ' ● Onboarding flow   4m',
    ' ● Mobile app        5m',
    ' ● Data import       6m',
    ' ▼ 1 more',
    ' ↑↓ pick  q quit',
  ])
})

test('below 13 rows, short of room, the blank rows between sections give way, then the body scrolls; from 13 they stay', () => {
  expect(frame(board(), 39, 9)).toEqual([
    ' NEEDS YOU ●3 ●1 ─────────────────── ▿',
    ' ● Help desk redesi… 2  Northwind   4m',
    ' ○ Data import            Litware   1m',
    ' ● Approve the rota       Contoso  26m',
    ' WORKING 2 ───────────────────────── ▿',
    ' ✻ Running npm test     Woodgrove   6m',
    ' ◌ Waiting on 2 agents   Fabrikam  15m',
    ' SNOOZED 1 ───────────────────────── ▹',
    ' ↑↓ pick  s snoozed  q quit',
  ])
  expect(frame(board(), 39, 8)).toEqual([
    ' NEEDS YOU ●3 ●1 ─────────────────── ▿',
    ' ● Help desk redesi… 2  Northwind   4m',
    ' ○ Data import            Litware   1m',
    ' ● Approve the rota       Contoso  26m',
    ' WORKING 2 ───────────────────────── ▿',
    ' ✻ Running npm test     Woodgrove   6m',
    ' ▼ 1 more',
    ' ↑↓ pick  s snoozed  q quit',
  ])
  expect(frame(scrolled(0), 39, 13).slice(6, 9)).toEqual([' ● Data import          Northwind   6m', '', ' WORKING 1 ───────────────────────── ▿'])
})

test('the blank top row gives way first, short of room: it stays only while every block fits under it, before the blank rows between sections', () => {
  expect(frame(board(), 39, 12).slice(0, 6)).toEqual([
    '',
    ' NEEDS YOU ●3 ●1 ─────────────────── ▿',
    ' ● Help desk redesi… 2  Northwind   4m',
    ' ○ Data import            Litware   1m',
    ' ● Approve the rota       Contoso  26m',
    '',
  ])
  expect(frame(board(), 39, 11), 'a row short: the top row goes, the blank rows between sections stay').toEqual([
    ' NEEDS YOU ●3 ●1 ─────────────────── ▿',
    ' ● Help desk redesi… 2  Northwind   4m',
    ' ○ Data import            Litware   1m',
    ' ● Approve the rota       Contoso  26m',
    '',
    ' WORKING 2 ───────────────────────── ▿',
    ' ✻ Running npm test     Woodgrove   6m',
    ' ◌ Waiting on 2 agents   Fabrikam  15m',
    '',
    ' SNOOZED 1 ───────────────────────── ▹',
    ' ↑↓ pick  s snoozed  q quit',
  ])
  expect(frame(scrolled(0), 39, 14).slice(0, 2)).toEqual(['', ' NEEDS YOU ●6 ────────────────────── ▿'])
  expect(frame(scrolled(0), 39, 13)[0], 'however tall the terminal, never at the cost of a row').toBe(' NEEDS YOU ●6 ────────────────────── ▿')
  expect(frame(board({ answer: PICKED }), 39, 15)[0], "an answer's rows take the top row's room too").toBe(' NEEDS YOU ●3 ●1 ─────────────────── ▿')
  expect(frame(board({ answer: PICKED }), 39, 16)[0]).toBe('')
})

test('a quiet board reads `All clear` and what it means, wrapped at 24 columns, centred a little above the middle', () => {
  expect(frame(only('needsYou', []), 39, 12)).toEqual([
    '',
    '',
    '',
    '               All clear',
    '',
    '        Nothing needs you, and',
    '          nothing is running.',
    '',
    '',
    '',
    '',
    ' q quit',
  ])
  expect(frame(only('needsYou', []), 24, 11).slice(2, 7)).toEqual([
    '       All clear',
    '',
    '   Nothing needs you,',
    '     and nothing is',
    '        running.',
  ])
})

test("a pick's answer sits above the key line, `!` then its words, wrapped at W−4 and hung; its rows come from the body", () => {
  const answer = "Shift schedules can't be opened here: its terminal has no tmux or zmx."

  expect(frame(board({ band: 'sr-ct0001', answer }), 39, 12)).toEqual([
    ' NEEDS YOU ●3 ●1 ─────────────────── ▿',
    ' ● Help desk redesi… 2  Northwind   4m',
    ' ○ Data import            Litware   1m',
    ' ● Approve the rota       Contoso  26m',
    ' WORKING 2 ───────────────────────── ▿',
    ' ✻ Running npm test     Woodgrove   6m',
    ' ▼ 1 more',
    '',
    " ! Shift schedules can't be opened",
    '   here: its terminal has no tmux or',
    '   zmx.',
    ' ↑↓ move  ⏎ expand  o open  q quit',
  ])
  expect(drawn(board({ answer }), 39, 12, NORDFOX, 8, 9)).toEqual([
    ` ${ESC}[0;1m!${ESC}[0m Shift schedules can't be opened`,
  ])
})

test('the key line names the keys that work now, `s` only while Snoozed holds rows, dropping whole hints from the right, `q quit` last', () => {
  const keys = (view: PanelView, width: number) => frame(view, width, 10).at(-1)

  expect(keys(board(), 39)).toBe(' ↑↓ pick  s snoozed  q quit')
  expect(keys(board({ band: 'sr-ct0001' }), 39)).toBe(' ↑↓ move  ⏎ expand  o open  q quit')
  expect(keys(board({ band: 'sr-ct0001' }), 24)).toBe(' ↑↓ move  q quit')
  expect(keys(only('working', [MOBILE]), 39)).toBe(' ↑↓ pick  q quit')
  expect(keys(only('working', []), 39)).toBe(' q quit')
  expect(drawn(only('working', [MOBILE]), 39, 8, NORDFOX, 7, 8)).toEqual([
    ` ${ESC}[0;1m↑↓${ESC}[0;38;2;122;130;171m pick${ESC}[0m  ${ESC}[0;1mq${ESC}[0;38;2;122;130;171m quit${ESC}[0m`,
  ])
})

test("the band lies over the chosen row's line, from column 1 to W−2: a ground in colour, reverse video without", () => {
  const ground = '48;2;52;61;75'

  expect(drawn(board({ band: 'sr-ct0001' }), 39, 18, NORDFOX, 4, 5)).toEqual([
    ` ${ESC}[0;38;2;122;162;247;${ground}m●${ESC}[0;${ground}m Approve the rota       ${ESC}[0;38;2;122;130;171;${ground}mContoso${ESC}[0;${ground}m  ${ESC}[0;38;2;122;130;171;${ground}m26m${ESC}[0m`,
  ])
  expect(drawn(board({ band: 'sr-ct0001' }), 39, 18, NONE, 4, 5)).toEqual([
    ` ${ESC}[0;7m● Approve the rota       ${ESC}[0;2;7mContoso${ESC}[0;7m  ${ESC}[0;2;7m26m${ESC}[0m`,
  ])
  expect(drawn(board({ band: 'sr-ct0001' }), 39, 18, NONE, 3, 6).map(line => line.includes(';7m')), 'the band on its row alone').toEqual([
    false,
    true,
    false,
  ])
})

/** A session whose name and status line a narrow row cuts short. */
const LONG = row('sr-nw0009', 'turn', 'Help desk redesign for every regional support office', 'Northwind', 'Drafted the reply templates for the billing queue', '31m')

/** A session with three lines waiting: two asks and a question with more to it. */
const SEVERAL = row('sr-nw0010', 'ask', 'Shift schedules', 'Contoso', 'Approve the rota', '4m', {
  count: 3,
  lines: [{ text: 'Approve the rota' }, { text: 'Keep the night shift at four people, or move to five?' }, { text: 'Which week first?', more: 2 }],
})

test("the chosen row expanded cuts nothing: its name, then its project and status line, wrap under the names' column, the time at the first line's right", () => {
  const view = only('needsYou', [LONG, SHIFTS], { band: 'sr-nw0009', expanded: 'sr-nw0009' })

  expect(frame(view, 39, 10)).toEqual([
    '',
    ' NEEDS YOU 2 ─────────────────────── ▿',
    ' ● Help desk redesign for every    31m',
    '   regional support office',
    '   Northwind · Drafted the reply',
    '   templates for the billing queue',
    ' ● Approve the rota       Contoso  26m',
    '',
    '',
    ' ↑↓ move  ⏎ fold  o open  q quit',
  ])
  expect(frame(view, 114, 10).slice(2, 4)).toEqual([
    ' ● Help desk redesign for every regional support office                                                       31m',
    '   Northwind · Drafted the reply templates for the billing queue',
  ])
})

test("a row of several lines expanded shows its project alone, then each line's words on a line of its own, a question's `+2` after it", () => {
  const view = only('needsYou', [SEVERAL], { band: 'sr-nw0010', expanded: 'sr-nw0010' })

  expect(frame(view, 39, 10).slice(1, 8)).toEqual([
    ' NEEDS YOU 1 ─────────────────────── ▿',
    ' ● Shift schedules 3                4m',
    '   Contoso',
    '   Approve the rota',
    '   Keep the night shift at four',
    '   people, or move to five?',
    '   Which week first? +2',
  ])
})

test('the band lies over every line of an expanded row, from column 1 to W−2', () => {
  const view = only('needsYou', [SEVERAL], { band: 'sr-nw0010', expanded: 'sr-nw0010' })

  expect(drawn(view, 39, 10, NONE, 2, 8).every(line => line.startsWith(` ${ESC}[0;7m`) || line.startsWith(` ${ESC}[0;1;7m`))).toBe(true)
  expect(drawn(view, 39, 10, NONE, 3, 4)).toEqual([` ${ESC}[0;7m  ${ESC}[0;2;7mContoso${ESC}[0;7m                            ${ESC}[0m`])
})

test('an expanded row taller than the body is cut to it, its last line kept saying `…`', () => {
  const view = only('needsYou', [SEVERAL], { band: 'sr-nw0010', expanded: 'sr-nw0010' })

  expect(frame(view, 24, 8)).toEqual([
    ' ● Shift schedules   4m',
    '   3',
    '   Contoso',
    '   Approve the rota',
    '   Keep the night shift',
    '   at four people, or',
    '   …',
    ' ↑↓ move  q quit',
  ])
})

test("an expanded band row in a body of one row, an answer taking the others, falls to its one line and stays in view", () => {
  const view = only('needsYou', [SEVERAL], { band: 'sr-nw0010', expanded: 'sr-nw0010', answer: 'word '.repeat(30) })

  expect(layoutOf(view, { width: 39, height: 8 }).rows).toEqual([{ key: 'sr-nw0010', y: 0, height: 1 }])
  expect(frame(view, 39, 8)[0]).toBe(' ● Shift schedules 3      Contoso   4m')
  expect(drawn(view, 39, 8, NONE, 0, 1)[0]?.startsWith(` ${ESC}[0;7m●`)).toBe(true)
})

/** The snooze menu open under Shift schedules, Later today picked. */
const MENU: NonNullable<PanelView['menu']> = {
  row: 'sr-ct0001',
  at: 1,
  top: 0,
  options: [
    { title: 'In an hour', time: '15:00', until: 1 },
    { title: 'Later today', time: '17:00', until: 2 },
    { title: 'Tonight', time: '18:00', until: 3 },
    { title: 'Tomorrow', time: '09:00', until: 4 },
    { title: 'This weekend', time: 'Sat 09:00', until: 5 },
    { title: 'Next week', time: 'Mon 09:00', until: 6 },
    { title: 'Until it moves', time: '' },
  ],
}

test("the snooze menu stands under the chosen row, a choice a line after its number in grey, its time at the right in grey, the band on the choice picked; the key line is the menu's own", () => {
  const view = board({ band: 'sr-ct0001', menu: MENU })

  expect(frame(view, 39, 18).slice(0, 14)).toEqual([
    ' NEEDS YOU ●3 ●1 ─────────────────── ▿',
    ' ● Help desk redesi… 2  Northwind   4m',
    ' ○ Data import            Litware   1m',
    ' ● Approve the rota       Contoso  26m',
    '   1 In an hour                  15:00',
    '   2 Later today                 17:00',
    '   3 Tonight                     18:00',
    '   4 Tomorrow                    09:00',
    '   5 This weekend            Sat 09:00',
    '   6 Next week               Mon 09:00',
    '   7 Until it moves',
    '',
    ' WORKING 2 ───────────────────────── ▿',
    ' ✻ Running npm test     Woodgrove   6m',
  ])
  expect(frame(view, 39, 20).at(-1)).toBe(' ↑↓ pick  ⏎ snooze  esc cancel')
  expect(drawn(view, 39, 18, NONE, 3, 6)).toEqual([
    ` ● Approve the rota       ${ESC}[0;2mContoso${ESC}[0m  ${ESC}[0;2m26m${ESC}[0m`,
    `   ${ESC}[0;2m1${ESC}[0m In an hour                  ${ESC}[0;2m15:00${ESC}[0m`,
    ` ${ESC}[0;7m  ${ESC}[0;2;7m2${ESC}[0;7m ${ESC}[0;1;7mLater today${ESC}[0;7m                 ${ESC}[0;2;7m17:00${ESC}[0m`,
  ])
})

test('a choice and its time fit as they can: past the width the time goes, then the name is cut', () => {
  const view = board({ band: 'sr-ct0001', menu: MENU })

  expect(frame(view, 24, 18).slice(4, 11)).toEqual([
    '   1 In an hour   15:00',
    '   2 Later today  17:00',
    '   3 Tonight      18:00',
    '   4 Tomorrow     09:00',
    '   5 This weekend',
    '   6 Next week',
    '   7 Until it moves',
  ])
})

test('the first nine choices are numbered, in grey, and those past them are not, their words in line with the numbered; a name is cut, never its number', () => {
  const titles = ['One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten', 'Until the whole of it has moved']
  const options = titles.map((title, at) => ({ title, time: '', until: at }))
  const view = board({ band: 'sr-ct0001', menu: { row: 'sr-ct0001', at: 0, top: 0, options } })

  expect(frame(view, 24, 24).slice(5, 16)).toEqual([
    '   1 One',
    '   2 Two',
    '   3 Three',
    '   4 Four',
    '   5 Five',
    '   6 Six',
    '   7 Seven',
    '   8 Eight',
    '   9 Nine',
    '     Ten',
    '     Until the whole o…',
  ])
  expect(drawn(view, 39, 24, NORDFOX, 6, 7)).toEqual([`   ${ESC}[0;38;2;122;130;171m2${ESC}[0m Two`])
})

test('the key line names z for the band\'s row: snooze on one that needs you, wake in Snoozed, nothing on a working row', () => {
  const keys = (view: PanelView) => frame(view, 69, 22).at(-1)

  expect(keys(board({ band: 'sr-ct0001' }))).toBe(' ↑↓ move  ⏎ expand  o open  z snooze  s snoozed  q quit')
  expect(keys(board({ band: 'snoozed:sr-ts0001', isOpen: true }))).toBe(' ↑↓ move  ⏎ expand  o open  z wake  s snoozed  q quit')
  expect(keys(board({ band: 'sr-wg0001' }))).toBe(' ↑↓ move  ⏎ expand  o open  s snoozed  q quit')
  expect(keys(board({ band: 'sr-ct0001', menu: MENU }))).toBe(' ↑↓ pick  ⏎ snooze  esc cancel')
  expect(frame(board({ band: 'sr-ct0001', menu: MENU }), 24, 22).at(-1)).toBe(' ↑↓ pick  esc cancel')
})

test("the band names a row by its key: a session's Snoozed row is its own", () => {
  const view = board({ isOpen: true, band: 'snoozed:sr-ts0001' })
  const snoozed = drawn(view, 39, 20, NONE, 11, 12)

  expect(snoozed[0]?.startsWith(` ${ESC}[0;2;7m●`)).toBe(true)
  expect(drawn(board({ isOpen: true, band: 'sr-ts0001' }), 39, 20, NONE, 11, 12)[0]).not.toContain(';7m●')
})

test("an away row's words dim as one, its mark kept full and hollow; without colour a bold name stays bold, never faint", () => {
  expect(drawn(board(), 39, 18, NORDFOX, 3, 4)).toEqual([
    ` ${ESC}[0;38;2;215;119;87m○${ESC}[0m ${ESC}[0;1;38;2;143;146;151mData import${ESC}[0m            ${ESC}[0;38;2;92;100;129mLitware${ESC}[0m   ${ESC}[0;38;2;92;100;129m1m${ESC}[0m`,
  ])
  expect(drawn(board(), 39, 18, NONE, 3, 4)).toEqual([
    ` ○ ${ESC}[0;1mData import${ESC}[0m            ${ESC}[0;2mLitware${ESC}[0m   ${ESC}[0;2m1m${ESC}[0m`,
  ])
})

test("on the band, an away row's words dim toward the band's ground, not the terminal's background", () => {
  const ground = '48;2;52;61;75'

  expect(drawn(board({ band: 'sr-lw0001' }), 39, 18, NORDFOX, 3, 4)).toEqual([
    ` ${ESC}[0;38;2;215;119;87;${ground}m○${ESC}[0;${ground}m ${ESC}[0;1;38;2;145;149;156;${ground}mData import${ESC}[0;${ground}m            ${ESC}[0;38;2;95;103;134;${ground}mLitware${ESC}[0;${ground}m   ${ESC}[0;38;2;95;103;134;${ground}m1m${ESC}[0m`,
  ])
})

test("a Snoozed row dims its mark alone, filled even away; its name grey, an ask bold, and its project as any row's", () => {
  const away = row('sr-wg0002', 'turn', 'Mobile app', 'Woodgrove', 'Drafted the screens', 'next week', {
    isSnoozed: true,
    isAway: true,
  })
  const grey = '38;2;122;130;171'

  expect(drawn(only('snoozed', [ONBOARDING, away]), 39, 8, NORDFOX, 2, 4)).toEqual([
    ` ${ESC}[0;38;2;149;93;78m●${ESC}[0m ${ESC}[0;1;${grey}mOnboarding…${ESC}[0m   ${ESC}[0;${grey}mTail…${ESC}[0m  ${ESC}[0;${grey}mtomorrow 09:00${ESC}[0m`,
    ` ${ESC}[0;38;2;92;119;176m●${ESC}[0m ${ESC}[0;${grey}mMobile app${ESC}[0m  ${ESC}[0;${grey}mWoodgr…${ESC}[0m       ${ESC}[0;${grey}mnext week${ESC}[0m`,
  ])
})

test("a new ask's mark is `◉`, bold orange, its row washed at 24-bit where the mix can be made; the band wins over the wash", () => {
  const arriving = row('sr-ct0002', 'ask', 'Data import', 'Contoso', 'Approve the rota', 'now', { isNew: true })
  const view = (band?: string): PanelView => ({ ...only('needsYou', [arriving]), ...(band === undefined ? {} : { band }) })
  const wash = `48;2;83;67;69`
  const grey = '38;2;122;130;171'

  expect(drawn(view(), 39, 8, NORDFOX, 2, 3)).toEqual([
    ` ${ESC}[0;1;38;2;215;119;87;${wash}m◉${ESC}[0;${wash}m ${ESC}[0;1;${wash}mData import${ESC}[0;${wash}m            ${ESC}[0;${grey};${wash}mContoso${ESC}[0;${wash}m  ${ESC}[0;${grey};${wash}mnow${ESC}[0m`,
  ])
  expect(drawn(view(), 39, 8, { level: 'truecolor' }, 2, 3)).toEqual([
    ` ${ESC}[0;1;38;2;215;119;87m◉${ESC}[0m ${ESC}[0;1mData import${ESC}[0m            ${ESC}[0;${grey}mContoso${ESC}[0m  ${ESC}[0;${grey}mnow${ESC}[0m`,
  ])
  expect(drawn(view(), 39, 8, NONE, 2, 3)).toEqual([
    ` ${ESC}[0;1m◉${ESC}[0m ${ESC}[0;1mData import${ESC}[0m            ${ESC}[0;2mContoso${ESC}[0m  ${ESC}[0;2mnow${ESC}[0m`,
  ])
  expect(drawn(view('sr-ct0002'), 39, 8, NORDFOX, 2, 3)[0]).toContain('48;2;52;61;75m')
  expect(drawn(view('sr-ct0002'), 39, 8, NORDFOX, 2, 3)[0]).not.toContain(wash)
})

test('the headings: grey words, the needs-you counts in bold orange and blue, the rule and chevron faint', () => {
  expect(drawn(board(), 39, 18, NORDFOX, 1, 2)).toEqual([
    ` ${ESC}[0;38;2;122;130;171mNEEDS YOU${ESC}[0m ${ESC}[0;38;2;215;119;87m●${ESC}[0;1;38;2;215;119;87m3${ESC}[0m ${ESC}[0;38;2;122;162;247m●${ESC}[0;1;38;2;122;162;247m1${ESC}[0m ${ESC}[0;38;2;86;95;137m───────────────────${ESC}[0m ${ESC}[0;38;2;86;95;137m▿${ESC}[0m`,
  ])
  expect(drawn(board(), 39, 18, NONE, 6, 7)).toEqual([
    ` WORKING ${ESC}[0;2m2${ESC}[0m ${ESC}[0;2m─────────────────────────${ESC}[0m ${ESC}[0;2m▿${ESC}[0m`,
  ])
})

test('the rule goes below 3 cells, its counts and chevron kept', () => {
  const many: PanelView = {
    sections: [
      {
        kind: 'needsYou',
        rows: [SHIFTS],
        counts: [
          { value: 123, need: 'ask' },
          { value: 45, need: 'turn' },
        ],
        isOpen: true,
      },
    ],
    top: 0,
    board: 'read',
  }

  expect(frame(many, 24, 8)[1]).toBe(' NEEDS YOU ●123 ●45   ▿')
})

test("there is no title: row 0 stays blank, a stale board's too, and a stale board says when it was read at the key line's right end, the keys cut to the room left of it", () => {
  const empty = { sections: [], top: 0 }

  expect(frame({ ...empty, board: 'stale', asOf: '12:04' }, 39, 10).at(-1)).toBe(' q quit                    as of 12:04')
  expect(frame({ ...empty, board: 'read', asOf: '12:04' }, 39, 10).at(-1)).toBe(' q quit')
  expect(frame(board({ board: 'stale', asOf: '12:04' }), 39, 18).at(-1)).toBe(' ↑↓ pick  q quit           as of 12:04')
  expect(frame(board({ board: 'stale', asOf: '12:04', band: 'sr-ct0001' }), 52, 18).at(-1)).toBe(' ↑↓ move  ⏎ expand  o open  q quit      as of 12:04')
  expect(frame(board({ board: 'stale', asOf: '12:04', band: 'sr-ct0001' }), 24, 18).at(-1)).toBe(' q quit     as of 12:04')
  expect(frame(board({ board: 'stale', asOf: '12:04' }), 39, 18).slice(0, 2)).toEqual(['', ' NEEDS YOU ●3 ●1 ─────────────────── ▿'])
})

test("before any board, the body says it's looking, or why it can't read one, centred under the top row while they fit under it", () => {
  const empty = { sections: [], top: 0 }

  expect(frame({ ...empty, board: 'looking' }, 39, 10)).toEqual([
    '',
    '',
    '',
    '         Looking for sessions…',
    '',
    '',
    '',
    '',
    '',
    ' q quit',
  ])
  expect(
    frame({ ...empty, board: 'looking', reason: "EACCES: permission denied, scandir '/Users/me/.local/state'" }, 39, 13).slice(
      3,
      7,
    ),
  ).toEqual([
    "         Can't read the board",
    '',
    '  EACCES: permission denied, scandir',
    "       '/Users/me/.local/state'",
  ])
  expect(frame({ ...empty, board: 'looking', reason: 'EACCES: permission denied, scandir' }, 24, 8).slice(0, 5)).toEqual([
    '',
    "  Can't read the board",
    '',
    '   EACCES: permission',
    '    denied, scandir',
  ])
})

test('below 24 columns or 8 rows only `Too small`, at the margin, cut to the width, under the blank top row while there is one', () => {
  const tooSmall = (width: number, height: number) => frame(board(), width, height)

  expect(tooSmall(23, 10)).toEqual(['', ' Too small', ...Array<string>(8).fill('')])
  expect(tooSmall(24, 7)).toEqual(['', ' Too small', ...Array<string>(5).fill('')])
  expect(tooSmall(24, 2)).toEqual(['', ' Too small'])
  expect(tooSmall(24, 1)).toEqual([' Too small'])
  expect(tooSmall(8, 8)[1]).toBe(' Too s…')
  expect(tooSmall(24, 8)[0]).toBe(' NEEDS YOU ●3 ●1 ──── ▿')
})

test('the lines as text: each its glyphs, trimmed, a newline after each; as escapes: a reset where a line ends styled, a newline between', () => {
  const lines = draw(only('working', [MOBILE]), { width: 24, height: 8 }, NONE)

  expect(text(lines)).toBe(['', ' WORKING 1 ────────── ▿', ' ✻ Running npm te…   6m', '', '', '', '', ' ↑↓ pick  q quit', ''].join('\n'))
  expect(ansi(lines, 'none').split('\n')).toEqual([
    '',
    ` WORKING ${ESC}[0;2m1${ESC}[0m ${ESC}[0;2m──────────${ESC}[0m ${ESC}[0;2m▿${ESC}[0m`,
    ` ✻ Running npm te…   ${ESC}[0;2m6m${ESC}[0m`,
    '',
    '',
    '',
    '',
    ` ${ESC}[0;1m↑↓${ESC}[0;2m pick${ESC}[0m  ${ESC}[0;1mq${ESC}[0;2m quit${ESC}[0m`,
  ])
})

const PICKED = "Shift schedules can't be opened here: its terminal has no tmux or zmx."

const NO_FOLDER =
  "Shift schedules's last window did not say which folder it ran in, as a window on an older sitrep does not, so sitrep has nothing to put for {dir}."

test('every element at every width: the stale notice, the pinned heading and its counts, `▲`, `▼`, the band, the answer and the key line', () => {
  const view = scrolled(2, { band: 'sr-nw0003', answer: PICKED, board: 'stale', asOf: '12:04' })

  expect(frame(view, 24, 12)).toEqual([
    ' NEEDS YOU ●6 ─────── ▿',
    ' ▲ 2 more',
    ' ● Invoice ledger    3m',
    ' ● Onboarding flow   4m',
    ' ● Mobile app        5m',
    ' ▼ 2 more',
    '',
    ' ! Shift schedules',
    "   can't be opened",
    '   here: its terminal',
    '   has no tmux or zmx.',
    ' q quit     as of 12:04',
  ])
  expect(frame(view, 39, 12)).toEqual([
    ' NEEDS YOU ●6 ────────────────────── ▿',
    ' ▲ 2 more',
    ' ● Invoice ledger       Northwind   3m',
    ' ● Onboarding flow      Northwind   4m',
    ' ● Mobile app           Northwind   5m',
    ' ● Data import          Northwind   6m',
    ' ▼ 1 more',
    '',
    " ! Shift schedules can't be opened",
    '   here: its terminal has no tmux or',
    '   zmx.',
    ' ↑↓ move  q quit           as of 12:04',
  ])
  expect(frame(view, 69, 12)).toEqual([
    ' NEEDS YOU ●6 ──────────────────────────────────────────────────── ▿',
    ' ▲ 2 more',
    ' ● Invoice ledger                                     Northwind   3m',
    ' ● Onboarding flow                                    Northwind   4m',
    ' ● Mobile app                                         Northwind   5m',
    ' ● Data import                                        Northwind   6m',
    ' ▼ 1 more',
    '',
    '',
    " ! Shift schedules can't be opened here: its terminal has no tmux or",
    '   zmx.',
    ' ↑↓ move  ⏎ expand  o open  s snoozed  q quit            as of 12:04',
  ])
  expect(frame(view, 73, 12)).toEqual([
    ' NEEDS YOU ●6 ──────────────────────────────────────────────────────── ▿',
    ' ▲ 2 more',
    ' ● Invoice ledger                                         Northwind   3m',
    ' ● Onboarding flow                                        Northwind   4m',
    ' ● Mobile app                                             Northwind   5m',
    ' ● Data import                                            Northwind   6m',
    ' ▼ 1 more',
    '',
    '',
    " ! Shift schedules can't be opened here: its terminal has no tmux or",
    '   zmx.',
    ' ↑↓ move  ⏎ expand  o open  s snoozed  q quit                as of 12:04',
  ])
  expect(frame(view, 114, 12)).toEqual([
    ' NEEDS YOU ●6 ───────────────────────────────────────────────────────────────────────────────────────────────── ▿',
    ' ▲ 2 more',
    ' ● Invoice ledger                                                                                  Northwind   3m',
    ' ● Onboarding flow                                                                                 Northwind   4m',
    ' ● Mobile app                                                                                      Northwind   5m',
    ' ● Data import                                                                                     Northwind   6m',
    ' WORKING 1 ──────────────────────────────────────────────────────────────────────────────────────────────────── ▿',
    ' ✻ Running npm test                                                                                Woodgrove   6m',
    ' SNOOZED 1 ──────────────────────────────────────────────────────────────────────────────────────────────────── ▹',
    '',
    " ! Shift schedules can't be opened here: its terminal has no tmux or zmx.",
    ' ↑↓ move  ⏎ expand  o open  s snoozed  q quit                                                         as of 12:04',
  ])
  expect(frame(view, 173, 12)).toEqual([
    ' NEEDS YOU ●6 ─────────────────────────────────────────────────────────────────────────────────────────────────────── ▿',
    ' ▲ 2 more',
    ' ● Invoice ledger                                                                                        Northwind   3m',
    ' ● Onboarding flow                                                                                       Northwind   4m',
    ' ● Mobile app                                                                                            Northwind   5m',
    ' ● Data import                                                                                           Northwind   6m',
    ' WORKING 1 ────────────────────────────────────────────────────────────────────────────────────────────────────────── ▿',
    ' ✻ Running npm test                                                                                      Woodgrove   6m',
    ' SNOOZED 1 ────────────────────────────────────────────────────────────────────────────────────────────────────────── ▹',
    '',
    " ! Shift schedules can't be opened here: its terminal has no tmux or zmx.",
    ' ↑↓ move  ⏎ expand  o open  s snoozed  q quit                                                               as of 12:04',
  ])
})

test("the quiet board at every width, centred in the body's place", () => {
  expect(frame(only('needsYou', []), 24, 9)).toEqual([
    '',
    '       All clear',
    '',
    '   Nothing needs you,',
    '     and nothing is',
    '        running.',
    '',
    '',
    ' q quit',
  ])
  expect(frame(only('needsYou', []), 39, 8)).toEqual([
    '',
    '               All clear',
    '',
    '        Nothing needs you, and',
    '          nothing is running.',
    '',
    '',
    ' q quit',
  ])
  expect(frame(only('needsYou', []), 69, 8)).toEqual([
    '',
    '                              All clear',
    '',
    '                       Nothing needs you, and',
    '                         nothing is running.',
    '',
    '',
    ' q quit',
  ])
  expect(frame(only('needsYou', []), 73, 8)).toEqual([
    '',
    '                                All clear',
    '',
    '                         Nothing needs you, and',
    '                           nothing is running.',
    '',
    '',
    ' q quit',
  ])
  expect(frame(only('needsYou', []), 114, 8)).toEqual([
    '',
    '                                                    All clear',
    '',
    '                                              Nothing needs you, and',
    '                                               nothing is running.',
    '',
    '',
    ' q quit',
  ])
  expect(frame(only('needsYou', []), 173, 8)).toEqual([
    '',
    '                                                       All clear',
    '',
    '                                                 Nothing needs you, and',
    '                                                  nothing is running.',
    '',
    '',
    ' q quit',
  ])
})

test('scrolled with the blank rows between sections kept, at 13 rows and more', () => {
  expect(frame(scrolled(2, { isOpen: true }), 39, 13)).toEqual([
    ' NEEDS YOU ●6 ────────────────────── ▿',
    ' ▲ 2 more',
    ' ● Invoice ledger       Northwind   3m',
    ' ● Onboarding flow      Northwind   4m',
    ' ● Mobile app           Northwind   5m',
    ' ● Data import          Northwind   6m',
    '',
    ' WORKING 1 ───────────────────────── ▿',
    ' ✻ Running npm test     Woodgrove   6m',
    '',
    ' SNOOZED 1 ───────────────────────── ▿',
    ' ● Onboarding…   Tail…  tomorrow 09:00',
    ' ↑↓ pick  s snoozed  q quit',
  ])
})

test('`top` past the end goes no further than the greatest that still fills the body', () => {
  expect(layoutOf(scrolled(99, { isOpen: true }), { width: 39, height: 8 }).lastTop).toBe(5)
  expect(frame(scrolled(99, { isOpen: true }), 39, 8)).toEqual(frame(scrolled(5, { isOpen: true }), 39, 8))
  expect(frame(scrolled(99, { isOpen: true }), 39, 8)).toEqual([
    ' NEEDS YOU ●6 ────────────────────── ▿',
    ' ▲ 5 more',
    ' ● Data import          Northwind   6m',
    ' WORKING 1 ───────────────────────── ▿',
    ' ✻ Running npm test     Woodgrove   6m',
    ' SNOOZED 1 ───────────────────────── ▿',
    ' ● Onboarding…   Tail…  tomorrow 09:00',
    ' ↑↓ pick  s snoozed  q quit',
  ])
  expect(layoutOf(scrolled(99, { isOpen: true }), { width: 39, height: 40 }).top).toBe(0)
})

test("the layout gives the body's rows, where each row in view stands by its key, and the greatest `top`", () => {
  const layout = layoutOf(scrolled(3, { band: 'sr-nw0003', answer: PICKED }), { width: 39, height: 11 })

  expect(layout.body).toEqual({ from: 0, to: 6 })
  expect(layout.words).toEqual({ from: 0, to: 6 })
  expect(layout.answer).toEqual({
    from: 7,
    lines: ["Shift schedules can't be opened", 'here: its terminal has no tmux or', 'zmx.'],
  })
  expect(layout.rows).toEqual([
    { key: 'sr-nw0003', y: 2, height: 1 },
    { key: 'sr-nw0004', y: 3, height: 1 },
    { key: 'sr-nw0005', y: 4, height: 1 },
  ])
  expect(layout.lastTop).toBe(5)
})

test('an answer taller than the body keeps the key line, takes the rows above it, less its blank row, and cuts its last line', () => {
  expect(frame(board({ band: 'sr-ct0001', answer: NO_FOLDER }), 24, 8)).toEqual([
    '',
    " ! Shift schedules's",
    '   last window did not',
    '   say which folder it',
    '   ran in, as a window',
    '   on an older sitrep',
    '   does not, so sitrep…',
    ' ⏎ expand  q quit',
  ])
  expect(frame(board({ band: 'sr-ct0001', answer: NO_FOLDER }), 24, 12)).toEqual([
    ' ● Help desk re… 2   4m',
    ' ▼ 4 more',
    '',
    " ! Shift schedules's",
    '   last window did not',
    '   say which folder it',
    '   ran in, as a window',
    '   on an older sitrep',
    '   does not, so sitrep',
    '   has nothing to put',
    '   for {dir}.',
    ' ↑↓ move  q quit',
  ])
})

test('centred words stand in the rows the body leaves, above the answer and the key line, their last line cut where they run over', () => {
  const reason = "EACCES: permission denied, open '/Users/me/.local/state/sitrep/projects/northwind/sessions/sr-nw0001.json'"

  expect(frame(only('needsYou', [], { answer: PICKED }), 24, 8)).toEqual([
    '',
    '       All clear',
    '',
    ' ! Shift schedules',
    "   can't be opened",
    '   here: its terminal',
    '   has no tmux or zmx.',
    ' q quit',
  ])
  expect(frame(only('needsYou', [], { answer: PICKED }), 39, 9)).toEqual([
    '               All clear',
    '',
    '        Nothing needs you, and',
    '          nothing is running.',
    '',
    " ! Shift schedules can't be opened",
    '   here: its terminal has no tmux or',
    '   zmx.',
    ' q quit',
  ])
  expect(frame({ sections: [], top: 0, board: 'looking', reason }, 24, 8)).toEqual([
    "  Can't read the board",
    '',
    '   EACCES: permission',
    '      denied, open',
    "  '/Users/me/.local/st",
    '  ate/sitrep/projects/',
    '  northwind/sessions/…',
    ' q quit',
  ])
  expect(frame(only('needsYou', []), 24, 8)).toEqual([
    '',
    '       All clear',
    '',
    '   Nothing needs you,',
    '     and nothing is',
    '        running.',
    '',
    ' q quit',
  ])
})

test("without colour an ask's count is bold and a turn's regular, as their names are", () => {
  expect(drawn(board(), 39, 18, NONE, 1, 2)).toEqual([
    ` NEEDS YOU ●${ESC}[0;1m3${ESC}[0m ●1 ${ESC}[0;2m───────────────────${ESC}[0m ${ESC}[0;2m▿${ESC}[0m`,
  ])
})

test("at 256 colours: the palette's nearest, the dims mixed, the band a ground, and no wash", () => {
  const arriving: PanelRow = { ...DATA_IMPORT, session: 'sr-lw0002', isAway: false, isNew: true }
  const view = board({ band: 'sr-ct0001' })
  const [needsYou, ...rest] = view.sections

  expect(
    drawn({ ...view, sections: [{ ...needsYou!, rows: [arriving, ...needsYou!.rows] }, ...rest] }, 39, 14, { ...NORDFOX, level: '256' }, 0, 14),
  ).toEqual([
    '',
    ` ${ESC}[0;38;5;103mNEEDS YOU${ESC}[0m ${ESC}[0;38;5;173m●${ESC}[0;1;38;5;173m3${ESC}[0m ${ESC}[0;38;5;111m●${ESC}[0;1;38;5;111m1${ESC}[0m ${ESC}[0;38;5;60m───────────────────${ESC}[0m ${ESC}[0;38;5;60m▿${ESC}[0m`,
    ` ${ESC}[0;1;38;5;173m◉${ESC}[0m ${ESC}[0;1mData import${ESC}[0m            ${ESC}[0;38;5;103mLitware${ESC}[0m   ${ESC}[0;38;5;103m1m${ESC}[0m`,
    ` ${ESC}[0;38;5;173m●${ESC}[0m ${ESC}[0;1mHelp desk redesi…${ESC}[0;38;5;103m 2${ESC}[0m  ${ESC}[0;38;5;103mNorthwind${ESC}[0m   ${ESC}[0;38;5;103m4m${ESC}[0m`,
    ` ${ESC}[0;38;5;173m○${ESC}[0m ${ESC}[0;1;38;5;246mData import${ESC}[0m            ${ESC}[0;38;5;60mLitware${ESC}[0m   ${ESC}[0;38;5;60m1m${ESC}[0m`,
    ` ${ESC}[0;38;5;111;48;5;237m●${ESC}[0;48;5;237m Approve the rota       ${ESC}[0;38;5;103;48;5;237mContoso${ESC}[0;48;5;237m  ${ESC}[0;38;5;103;48;5;237m26m${ESC}[0m`,
    '',
    ` ${ESC}[0;38;5;103mWORKING${ESC}[0m ${ESC}[0;38;5;103m2${ESC}[0m ${ESC}[0;38;5;60m─────────────────────────${ESC}[0m ${ESC}[0;38;5;60m▿${ESC}[0m`,
    ` ${ESC}[0;38;5;146m✻${ESC}[0m ${ESC}[0;38;5;146mRunning npm test${ESC}[0m     ${ESC}[0;38;5;103mWoodgrove${ESC}[0m   ${ESC}[0;38;5;103m6m${ESC}[0m`,
    ` ${ESC}[0;38;5;103m◌${ESC}[0m ${ESC}[0;38;5;146mWaiting on 2 agents${ESC}[0m   ${ESC}[0;38;5;103mFabrikam${ESC}[0m  ${ESC}[0;38;5;103m15m${ESC}[0m`,
    '',
    ` ${ESC}[0;38;5;103mSNOOZED${ESC}[0m ${ESC}[0;38;5;103m1${ESC}[0m ${ESC}[0;38;5;60m─────────────────────────${ESC}[0m ${ESC}[0;38;5;60m▹${ESC}[0m`,
    '',
    ` ${ESC}[0;1m↑↓${ESC}[0;38;5;103m move${ESC}[0m  ${ESC}[0;1m⏎${ESC}[0;38;5;103m expand${ESC}[0m  ${ESC}[0;1mo${ESC}[0;38;5;103m open${ESC}[0m  ${ESC}[0;1mq${ESC}[0;38;5;103m quit${ESC}[0m`,
  ])
})

test("at 16 colours: the terminal's own, the rule faint, the dims faint, the band reverse video", () => {
  expect(drawn(board({ band: 'sr-ct0001' }), 39, 14, { ...NORDFOX, level: '16' }, 0, 14)).toEqual([
    '',
    ` ${ESC}[0;90mNEEDS YOU${ESC}[0m ${ESC}[0;33m●${ESC}[0;1;33m3${ESC}[0m ${ESC}[0;34m●${ESC}[0;1;34m1${ESC}[0m ${ESC}[0;2;90m───────────────────${ESC}[0m ${ESC}[0;2;90m▿${ESC}[0m`,
    ` ${ESC}[0;33m●${ESC}[0m ${ESC}[0;1mHelp desk redesi…${ESC}[0;90m 2${ESC}[0m  ${ESC}[0;90mNorthwind${ESC}[0m   ${ESC}[0;90m4m${ESC}[0m`,
    ` ${ESC}[0;33m○${ESC}[0m ${ESC}[0;1mData import${ESC}[0m            ${ESC}[0;2;90mLitware${ESC}[0m   ${ESC}[0;2;90m1m${ESC}[0m`,
    ` ${ESC}[0;7;34m●${ESC}[0;7m Approve the rota       ${ESC}[0;7;90mContoso${ESC}[0;7m  ${ESC}[0;7;90m26m${ESC}[0m`,
    '',
    ` ${ESC}[0;90mWORKING${ESC}[0m ${ESC}[0;90m2${ESC}[0m ${ESC}[0;2;90m─────────────────────────${ESC}[0m ${ESC}[0;2;90m▿${ESC}[0m`,
    ` ✻ Running npm test     ${ESC}[0;90mWoodgrove${ESC}[0m   ${ESC}[0;90m6m${ESC}[0m`,
    ` ${ESC}[0;90m◌${ESC}[0m Waiting on 2 agents   ${ESC}[0;90mFabrikam${ESC}[0m  ${ESC}[0;90m15m${ESC}[0m`,
    '',
    ` ${ESC}[0;90mSNOOZED${ESC}[0m ${ESC}[0;90m1${ESC}[0m ${ESC}[0;2;90m─────────────────────────${ESC}[0m ${ESC}[0;2;90m▹${ESC}[0m`,
    '',
    '',
    ` ${ESC}[0;1m↑↓${ESC}[0;90m move${ESC}[0m  ${ESC}[0;1m⏎${ESC}[0;90m expand${ESC}[0m  ${ESC}[0;1mo${ESC}[0;90m open${ESC}[0m  ${ESC}[0;1mq${ESC}[0;90m quit${ESC}[0m`,
  ])
})

/** Seven asks: the six, and one more in Contoso. */
const SEVEN: PanelView = {
  sections: [
    {
      kind: 'needsYou',
      rows: [...ASKS, row('sr-ct0006', 'ask', 'Help desk redesign', 'Contoso', 'Approve the rota', '7m')],
      counts: [{ value: 7, need: 'ask' }],
      isOpen: true,
    },
  ],
  top: 0,
  board: 'read',
}

test('with 4 body rows a scrolled body shows its pinned heading and `▲` over its row, `▼` under it; with 3, `▲` alone over it; with 2, the row and `▼` alone', () => {
  const seven = (answer: string): PanelView => ({ ...SEVEN, top: 1, answer })

  expect(frame(seven('Short. And a second line of words, to wrap.'), 33, 8)).toEqual([
    ' NEEDS YOU ●7 ──────────────── ▿',
    ' ▲ 1 more',
    ' ● Shift schedu…  Northwind   2m',
    ' ▼ 5 more',
    '',
    ' ! Short. And a second line of',
    '   words, to wrap.',
    ' ↑↓ pick  q quit',
  ])
  expect(layoutOf(seven('Short. And a second line of words, to wrap.'), { width: 33, height: 8 }).rows).toEqual([
    { key: 'sr-nw0001', y: 2, height: 1 },
  ])
  expect(frame(seven('Short. And a second line of words, to wrap, and then a third line of them.'), 33, 8).slice(0, 3)).toEqual([
    ' ▲ 1 more',
    ' ● Shift schedu…  Northwind   2m',
    ' ▼ 5 more',
  ])
  expect(
    frame(seven('Short. And a second line of words, to wrap, and then a third line of them, and a fourth line too.'), 33, 8).slice(0, 3),
  ).toEqual([' ● Shift schedu…  Northwind   2m', ' ▼ 5 more', ''])
})

test('a band low in Working, scrolled, with an answer that leaves the body little room, stays in sight', () => {
  const needs = ['Help desk redesign', 'Shift schedules', 'Data import'].map((name, at) =>
    row(`sr-nw010${at}`, 'ask', name, 'Northwind', 'Approve the rota', `${at + 1}m`),
  )
  const working = ['Mobile app', 'Invoice ledger', 'Onboarding flow', 'Data import'].map((name, at) =>
    row(`sr-wg010${at}`, 'working', name, 'Woodgrove', 'Running npm test', `${at + 1}m`),
  )
  const view: PanelView = {
    sections: [
      { kind: 'needsYou', rows: needs, counts: [{ value: 3, need: 'ask' }], isOpen: true },
      { kind: 'working', rows: working, counts: [{ value: 4 }], isOpen: true },
    ],
    band: 'sr-wg0101',
    top: 4,
    answer: NO_FOLDER,
    board: 'read',
  }

  expect(frame(view, 24, 14)).toEqual([
    ' WORKING 4 ────────── ▿',
    ' ▲ 4 more',
    ' ✻ Running npm te…   2m',
    ' ▼ 2 more',
    '',
    " ! Shift schedules's",
    '   last window did not',
    '   say which folder it',
    '   ran in, as a window',
    '   on an older sitrep',
    '   does not, so sitrep',
    '   has nothing to put',
    '   for {dir}.',
    ' ↑↓ move  q quit',
  ])
  expect(layoutOf(view, { width: 24, height: 14 }).rows).toEqual([{ key: 'sr-wg0101', y: 2, height: 1 }])
})

test('every row can be brought into view, whole, at every room the body has from 1 row up', () => {
  const view = scrolled(0, { isOpen: true })
  const keys = view.sections.flatMap(section => section.rows.map(rowKey))
  const rooms = new Set<number>()

  for (let height = 8; height <= 22; height++) {
    for (let words = 0; words <= 40; words += 4) {
      const answered = { ...view, ...(words === 0 ? {} : { answer: 'word '.repeat(words) }) }
      const size = { width: 30, height }
      const { body } = layoutOf(answered, size)
      const room = body.to - body.from

      rooms.add(room)

      if (room >= 1) {
        for (const key of keys) {
          const top = topFor(answered, size, key)

          expect(top).not.toBeUndefined()
          expect(layoutOf({ ...answered, top: top ?? 0 }, size).rows.map(each => each.key)).toContain(key)
        }
      }
    }
  }

  expect([1, 2, 3, 4, 5, 6, 7, 8, 9, 10].every(room => rooms.has(room))).toBe(true)
})

test('`topFor` gives the `top` nearest the view\'s that shows the row whole: the band at the start, the middle and the end, and under an answer', () => {
  const size = { width: 39, height: 8 }

  expect(topFor(scrolled(3), size, 'sr-nw0000')).toBe(0)
  expect(topFor(scrolled(0), size, 'sr-nw0003')).toBe(0)
  expect(topFor(scrolled(0), size, 'sr-nw0005')).toBe(2)
  expect(topFor(scrolled(4), size, 'sr-nw0002')).toBe(2)
  expect(topFor(scrolled(0), size, 'sr-wg0001')).toBe(4)
  expect(topFor(scrolled(0, { answer: PICKED }), size, 'sr-nw0001')).toBe(1)
  expect(topFor(scrolled(0, { answer: PICKED }), size, 'sr-nw0004')).toBe(4)
  expect(topFor(scrolled(0), size, 'snoozed:sr-ts0001')).toBeUndefined()
  expect(topFor(scrolled(0), size, 'sr-nw9999')).toBeUndefined()
})

test('`▼` stands under the rows it counts, never under a blank row', () => {
  const five: PanelView = {
    sections: [
      { kind: 'needsYou', rows: ASKS.slice(0, 5), counts: [{ value: 5, need: 'ask' }], isOpen: true },
      { kind: 'working', rows: [MOBILE], counts: [{ value: 1 }], isOpen: true },
    ],
    top: 1,
    board: 'read',
  }

  expect(frame(five, 30, 8)).toEqual([
    ' NEEDS YOU ●5 ───────────── ▿',
    ' ▲ 1 more',
    ' ● Shift sched…  Northw…   2m',
    ' ● Invoice led…  Northw…   3m',
    ' ● Onboarding…   Northw…   4m',
    ' ● Mobile app  Northwind   5m',
    ' ▼ 1 more',
    ' ↑↓ pick  q quit',
  ])
})

test('`↑↓` is offered only while a row is in view: not over a folded Snoozed alone, nor while an answer fills the body', () => {
  const folded: PanelView = { ...only('snoozed', [ONBOARDING]), sections: [{ ...only('snoozed', [ONBOARDING]).sections[0]!, isOpen: false }] }

  expect(frame(folded, 39, 10).at(-1)).toBe(' s snoozed  q quit')
  expect(frame(only('working', [MOBILE], { answer: NO_FOLDER }), 24, 8).at(-1)).toBe(' q quit')
})

test('a squeezed quiet board cuts its words at 24 columns, as it wraps them', () => {
  expect(frame(only('needsYou', [], { answer: NO_FOLDER }), 69, 8)).toEqual([
    '                              All clear',
    '',
    '                       Nothing needs you, and…',
    '',
    " ! Shift schedules's last window did not say which folder it ran in,",
    '   as a window on an older sitrep does not, so sitrep has nothing to',
    '   put for {dir}.',
    ' q quit',
  ])
})

test('the chevron never overwrites a count: past W−3 it goes', () => {
  const many: PanelView = {
    sections: [
      {
        kind: 'needsYou',
        rows: [SHIFTS],
        counts: [
          { value: 12345, need: 'ask' },
          { value: 567, need: 'turn' },
        ],
        isOpen: true,
      },
    ],
    top: 0,
    board: 'read',
  }

  expect(frame(many, 24, 8)[1]).toBe(' NEEDS YOU ●12345 ●567')
})

test('a wide glyph or an emoji at the right edge is cut whole, nothing drawn past W−2', () => {
  const wide = row('sr-nw0011', 'ask', 'Data 漢字漢字漢字 import 👍👍', 'Northwind', '', '4m')
  const emoji = row('sr-nw0012', 'turn', 'Help desk redesign', 'Contoso', 'Approve 👍👍👍👍👍👍', '1m')
  const lines = (width: number) => frame(only('needsYou', [wide, emoji]), width, 8)

  expect(lines(25).slice(2, 4)).toEqual([' ● Data 漢字漢字漢…   4m', ' ● Approve 👍👍👍…    1m'])
  expect(lines(27).slice(2, 4)).toEqual([' ● Data 漢字漢…  Nor…   4m', ' ● Approve 👍…   Con…   1m'])
  expect([24, 25, 26, 27, 28].every(width => lines(width).every(line => widthOf(line) <= width - 1))).toBe(true)
})

test('a body never ends on an open heading: a section that has no room for a row under its heading leaves it for `▼`', () => {
  const view: PanelView = {
    sections: [
      { kind: 'needsYou', rows: ASKS.slice(0, 5), counts: [{ value: 5, need: 'ask' }], isOpen: true },
      { kind: 'working', rows: [MOBILE, LEDGER], counts: [{ value: 2 }], isOpen: true },
    ],
    top: 0,
    board: 'read',
  }

  expect(frame(view, 30, 8)).toEqual([
    ' NEEDS YOU ●5 ───────────── ▿',
    ' ● Help desk r…  Northw…   1m',
    ' ● Shift sched…  Northw…   2m',
    ' ● Invoice led…  Northw…   3m',
    ' ● Onboarding…   Northw…   4m',
    ' ● Mobile app  Northwind   5m',
    ' ▼ 2 more',
    ' ↑↓ pick  q quit',
  ])
})

test('with no room for a row, `top` goes back to 0 and the answer stands alone; with room for one, the row at `top` stands alone, its `▼` given way', () => {
  const view: PanelView = {
    sections: [
      { kind: 'needsYou', rows: ASKS.slice(0, 4), counts: [{ value: 4, need: 'ask' }], isOpen: true },
      { kind: 'working', rows: [MOBILE, LEDGER, { ...MOBILE, session: 'sr-wg0002' }], counts: [{ value: 3 }], isOpen: true },
    ],
    top: 3,
    answer: 'word '.repeat(40),
    board: 'read',
  }
  const words = Array<string>(8).fill('word word word word word').map((line, at) => (at === 0 ? ` ! ${line}` : `   ${line}`))

  expect(layoutOf(view, { width: 30, height: 10 }).top).toBe(0)
  expect(frame(view, 30, 10)).toEqual(['', ...words, ' q quit'])
  expect(frame(view, 30, 11)).toEqual([' ● Onboarding…   Northw…   4m', '', ...words, ' ↑↓ pick  q quit'])
})

test('an answer of all the rows there are leaves the body empty, never running backwards, at 13 rows and more', () => {
  const layout = layoutOf(board({ answer: 'word '.repeat(80) }), { width: 24, height: 16 })

  expect(layout.answer.lines.length).toBe(14)
  expect(layout.body).toEqual({ from: 0, to: 0 })
  expect(layout.placed.length).toBe(0)
})

test('short of room, the menu draws the choices around the pick, scrolled as the layout keeps them: the last picked, the first gone', () => {
  const view = only('needsYou', [SHIFTS], { band: 'sr-ct0001', menu: { ...MENU, at: 6, top: 0 } })

  expect(frame(view, 39, 8)).toEqual([
    ' ● Approve the rota       Contoso  26m',
    '   2 Later today                 17:00',
    '   3 Tonight                     18:00',
    '   4 Tomorrow                    09:00',
    '   5 This weekend            Sat 09:00',
    '   6 Next week               Mon 09:00',
    '   7 Until it moves',
    ' ↑↓ pick  ⏎ snooze  esc cancel',
  ])
  expect(drawn(view, 39, 8, NONE, 6, 7)).toEqual([` ${ESC}[0;7m  ${ESC}[0;2;7m7${ESC}[0;7m ${ESC}[0;1;7mUntil it moves${ESC}[0;7m                   ${ESC}[0m`])
})

test('an expanded row the menu leaves one line draws its folded first line, never `…`, so the menu says whose it is', () => {
  const view = only('needsYou', [SEVERAL], { band: 'sr-nw0010', expanded: 'sr-nw0010', menu: { ...MENU, row: 'sr-nw0010' } })

  expect(frame(view, 39, 8).slice(0, 2)).toEqual([' ● Shift schedules 3      Contoso   4m', '   1 In an hour                  15:00'])
})

// ---------------------------------------------------------------- a row's asks, opened under it

const THREAD: PanelAsk = {
  id: 'k1',
  title: 'Thread replies, or keep them flat?',
  wants: 'single',
  answers: ['Threaded', 'Flat', 'Flat, with a quote of the one it answers'],
  sends: ['Threaded', 'Flat', 'Flat, with a quote of the one it answers'],
  picks: ['Threaded'],
  age: '4m',
}

const OFFICE: PanelAsk = { id: 'k2', title: 'Which office moves to the new desk first?', wants: 'words', answers: [], sends: [], age: '12m' }

const ROTA: PanelAsk = { id: 'k1', title: 'Approve the rota for the first week of December', wants: 'yes', answers: ['Approve'], sends: ['Approve'], age: '26m' }

/** Help desk redesign's two asks, a choice and a words ask; Shift schedules' yes; Data import at a prompt alone. */
const ASKING = { ...HELP_DESK, asks: ['k1', 'k2'], answerable: [THREAD, OFFICE] }
const ROTA_ROW = row('sr-ct0002', 'ask', 'Shift schedules', 'Contoso', 'Approve the rota for the first week of December', '26m', { asks: ['k1'], answerable: [ROTA] })
const PROMPT = { ...DATA_IMPORT, isAway: false }

/** Needs you's three rows, the band on the one given, in its row's place, its asks open at `at` unless `isOpen` is false. */
const asking = (
  band: PanelRow,
  { at = 0, isOpen = true, offersSnooze = true, rows = [PROMPT, ASKING, ROTA_ROW].map(each => (rowKey(each) === rowKey(band) ? band : each)) }: { at?: number; isOpen?: boolean; offersSnooze?: boolean; rows?: PanelRow[] } = {},
): PanelView => ({
  sections: [
    {
      kind: 'needsYou',
      rows,
      counts: [
        { value: 5, need: 'ask' },
        { value: 2, need: 'turn' },
      ],
      isOpen: true,
    },
  ],
  band: rowKey(band),
  ...(isOpen ? { paging: { row: rowKey(band), at, offersSnooze } } : {}),
  top: 0,
  board: 'read',
})

test("on the band's row, where the view answers one of its asks, `▹` stands in the time's place, in the terminal's ink, bold; on no other row", () => {
  const closed = asking(ASKING, { isOpen: false })

  expect(frame(closed, 39, 8).slice(2, 5)).toEqual([
    ' ● Data import            Litware   1m',
    ' ● Help desk redesi… 2  Northwind    ▹',
    ' ● Shift schedules        Contoso  26m',
  ])
  expect(drawn(closed, 39, 8, NONE, 3, 4)).toEqual([` ${ESC}[0;7m● ${ESC}[0;1;7mHelp desk redesi…${ESC}[0;2;7m 2${ESC}[0;7m  ${ESC}[0;2;7mNorthwind${ESC}[0;7m    ${ESC}[0;1;7m▹${ESC}[0m`])
  expect(frame(asking(PROMPT, { isOpen: false }), 39, 8)[2]).toBe(' ● Data import            Litware   1m')
})

test("⏎ opens a row's asks under it, as round 5 drew them: its head, `▿` in the time's place, its project, the ask's title, when it was asked and the page dots, its answers numbered, Claude's pick first with its tag, and the foot", () => {
  expect(frame(asking(ASKING), 39, 15)).toEqual([
    '',
    ' NEEDS YOU ●5 ●2 ─────────────────── ▿',
    ' ● Data import            Litware   1m',
    ' ● Help desk redesign 2              ▿',
    '   Northwind',
    '   Thread replies, or keep them flat?',
    '   Asked 4m ago                   ━━ ━',
    '   1 Threaded · Recommended',
    '   2 Flat',
    '   3 Flat, with a quote of the one it',
    '     answers',
    '   x Ignore  e Explain  o Open',
    ' ● Shift schedules        Contoso  26m',
    '',
    ' 1–3 answer  ←→ ask  esc close',
  ])
  expect(frame(asking(ASKING), 69, 13).slice(3, 11)).toEqual([
    ' ● Help desk redesign 2                                            ▿',
    '   Northwind',
    '   Thread replies, or keep them flat?',
    '   Asked 4m ago                                                 ━━ ━',
    '   1 Threaded · Recommended',
    '   2 Flat',
    '   3 Flat, with a quote of the one it answers',
    '   x Ignore  z Snooze  e Explain  o Open',
  ])
})

test('the title and the name wrap whole under the names\' column, the name leaving room for `▿` on its first line', () => {
  const long = { ...LONG, mark: 'ask' as const, asks: ['k1'], answerable: [{ ...ROTA, title: 'Approve the rota for the first week of December, nights and weekends included' }] }

  expect(frame(asking(long, { rows: [long] }), 39, 12).slice(2, 10)).toEqual([
    ' ● Help desk redesign for every      ▿',
    '   regional support office',
    '   Northwind',
    '   Approve the rota for the first week',
    '   of December, nights and weekends',
    '   included',
    '   Asked 26m ago',
    '   1 Approve',
  ])
})

test("Claude's pick's tag stands after its words, or on a line of its own within the two where they leave no room; past two lines the words are cut before it, so it always shows", () => {
  const picked = (pick: string) => {
    const ask: PanelAsk = { ...THREAD, answers: [pick, 'Flat'], picks: [pick] }

    return frame(asking({ ...ASKING, answerable: [ask] }), 39, 14).slice(7, 10)
  }

  expect(picked('Thread every reply under its ask')).toEqual(['   1 Thread every reply under its ask', '     · Recommended', '   2 Flat'])
  expect(picked('Thread every reply under the ask it answers, quoting the reply before it')).toEqual([
    '   1 Thread every reply under the ask',
    '     it answers, quotin… · Recommended',
    '   2 Flat',
  ])
  expect(frame(asking(ASKING), 39, 15)[9], 'any other answer wraps to two lines, cut past them').toBe('   3 Flat, with a quote of the one it')
  expect(frame(asking({ ...ASKING, answerable: [{ ...THREAD, answers: ['Threaded', 'Flat, with a quote of the one it answers and of the one before that one'] }] }), 39, 14).slice(8, 10)).toEqual([
    '   2 Flat, with a quote of the one it',
    '     answers and of the one before th…',
  ])
})

test("Claude's pick in lilac, its tag in the lighter lilac, any other answer in the terminal's ink, each number grey: at 24-bit, 256 and 16 colours, and none at all without colour", () => {
  const line = (paint: Paint) => drawn(asking(ASKING), 39, 15, paint, 7, 9)
  const ground = '48;2;52;61;75'

  expect(line(NORDFOX)).toEqual([
    ` ${ESC}[0;${ground}m  ${ESC}[0;38;2;122;130;171;${ground}m1${ESC}[0;${ground}m ${ESC}[0;38;2;177;185;249;${ground}mThreaded${ESC}[0;38;2;154;162;238;${ground}m · Recommended${ESC}[0;${ground}m           ${ESC}[0m`,
    ` ${ESC}[0;${ground}m  ${ESC}[0;38;2;122;130;171;${ground}m2${ESC}[0;${ground}m Flat                             ${ESC}[0m`,
  ])
  expect(line({ ...NORDFOX, level: '256' })[0]).toBe(
    ` ${ESC}[0;48;5;237m  ${ESC}[0;38;5;103;48;5;237m1${ESC}[0;48;5;237m ${ESC}[0;38;5;147;48;5;237mThreaded${ESC}[0;38;5;111;48;5;237m · Recommended${ESC}[0;48;5;237m           ${ESC}[0m`,
  )
  expect(line({ ...NORDFOX, level: '16' })[0]).toBe(` ${ESC}[0;7m  ${ESC}[0;7;90m1${ESC}[0;7m ${ESC}[0;7;94mThreaded${ESC}[0;2;7;34m · Recommended${ESC}[0;7m           ${ESC}[0m`)
  expect(line(NONE)[0]).toBe(` ${ESC}[0;7m  ${ESC}[0;2;7m1${ESC}[0;7m Threaded${ESC}[0;2;7m · Recommended${ESC}[0;7m           ${ESC}[0m`)
})

test("the band lies over every line of the opened row and its asks, from column 1 to W−2, so they read as one card; without colour, reverse video", () => {
  const lines = drawn(asking(ASKING), 39, 15, NONE, 3, 12)

  expect(lines.every(line => line.startsWith(` ${ESC}[0;7m`) && line.endsWith(`${ESC}[0m`))).toBe(true)
  expect(lines.map(line => line.replace(/\x1b\[[0-9;]*m/g, '').length)).toEqual(Array.from({ length: 9 }, () => 38))
  expect(drawn(asking(ASKING), 39, 15, NONE, 2, 3)[0]?.includes(';7m'), 'the row above is not banded').toBe(false)
  expect(drawn(asking(ASKING), 39, 15, NORDFOX, 4, 5)).toEqual([` ${ESC}[0;48;2;52;61;75m  ${ESC}[0;38;2;122;130;171;48;2;52;61;75mNorthwind${ESC}[0;48;2;52;61;75m                          ${ESC}[0m`])
})

test('the page dots end at W−2, where the row has more than one ask: the one shown `━━` in bold orange, each other `━` faint, a space between; one ask has none', () => {
  const ground = '48;2;52;61;75'

  expect(frame(asking(ASKING, { at: 1 }), 39, 15)[7]).toBe('   Asked 12m ago                  ━ ━━')
  expect(drawn(asking(ASKING), 39, 15, NORDFOX, 6, 7)[0]).toContain(
    `${ESC}[0;1;38;2;215;119;87;${ground}m━━${ESC}[0;${ground}m ${ESC}[0;38;2;86;95;137;${ground}m━${ESC}[0m`,
  )
  expect(drawn(asking(ASKING), 39, 15, NONE, 6, 7)[0]).toContain(`${ESC}[0;1;7m━━${ESC}[0;7m ${ESC}[0;2;7m━${ESC}[0m`)
  expect(frame(asking(ROTA_ROW), 39, 15)[8]).toBe('   Asked 26m ago')
})

test('a yes has one answer, its yes; the key line says `1 answer`', () => {
  expect(frame(asking(ROTA_ROW), 39, 15).slice(4, 14)).toEqual([
    ' ● Shift schedules                   ▿',
    '   Contoso',
    '   Approve the rota for the first week',
    '   of December',
    '   Asked 26m ago',
    '   1 Approve',
    '   x Ignore  e Explain  o Open',
    '',
    '',
    '',
  ])
  expect(frame(asking(ROTA_ROW), 39, 15).at(-1)).toBe(' 1 answer  esc close')
})

test('a words ask, and a choice with no options, has no answers: its title, its age, then the foot; the key line names no digits', () => {
  const lonely = { ...ASKING, count: 1, answerable: [{ ...THREAD, answers: [] }] }

  expect(frame(asking(ASKING, { at: 1 }), 39, 15).slice(3, 10)).toEqual([
    ' ● Help desk redesign 2              ▿',
    '   Northwind',
    '   Which office moves to the new desk',
    '   first?',
    '   Asked 12m ago                  ━ ━━',
    '   x Ignore  e Explain  o Open',
    ' ● Shift schedules        Contoso  26m',
  ])
  expect(frame(asking(ASKING, { at: 1 }), 39, 15).at(-1)).toBe(' ←→ ask  esc close')
  expect(frame(asking(lonely), 39, 15).slice(5, 8)).toEqual(['   Thread replies, or keep them flat?', '   Asked 4m ago', '   x Ignore  e Explain  o Open'])
  expect(frame(asking(lonely), 39, 15).at(-1)).toBe(' esc close')
})

test('the foot names Snooze only while Snooze offers a time; its keys bold in the terminal\'s ink, its words grey', () => {
  expect(frame(asking(ASKING, { offersSnooze: false }), 69, 13)[10]).toBe('   x Ignore  e Explain  o Open')
  expect(drawn(asking(ASKING), 69, 13, NONE, 10, 11)).toEqual([
    ` ${ESC}[0;7m  ${ESC}[0;1;7mx${ESC}[0;2;7m Ignore${ESC}[0;7m  ${ESC}[0;1;7mz${ESC}[0;2;7m Snooze${ESC}[0;7m  ${ESC}[0;1;7me${ESC}[0;2;7m Explain${ESC}[0;7m  ${ESC}[0;1;7mo${ESC}[0;2;7m Open${ESC}[0;7m${' '.repeat(28)}${ESC}[0m`,
  ])
})

test('short of columns the foot drops whole hints, `z Snooze` first, then `e Explain`, then `x Ignore`, `o Open` kept; it never runs past W−2', () => {
  const widths = [24, 30, 31, 40, 41]
  const footAt = (width: number) => {
    const lines = frame(asking(ASKING), width, 20)

    return lines.find(line => line.includes(' Open')) ?? ''
  }

  expect(widths.map(footAt)).toEqual([
    '   x Ignore  o Open',
    '   x Ignore  o Open',
    '   x Ignore  e Explain  o Open',
    '   x Ignore  e Explain  o Open',
    '   x Ignore  z Snooze  e Explain  o Open',
  ])
  expect(widths.every(width => footAt(width).length <= width - 1)).toBe(true)
})

test('the page dots go where they would leave `Asked …` less than its whole words: the asks still page by `←→`, as the key line says', () => {
  const asks = Array.from({ length: 14 }, (_, at): PanelAsk => ({ ...OFFICE, id: `k${at + 1}`, age: '4m' }))
  const crowded = { ...ASKING, count: 14, answerable: asks }
  const askedAt = (width: number) => frame(asking(crowded, { rows: [crowded] }), width, 15).find(line => line.startsWith('   Asked')) ?? ''
  const at69 = askedAt(69)

  expect(askedAt(30)).toBe('   Asked 4m ago')
  expect(frame(asking(crowded, { rows: [crowded] }), 30, 15).at(-1)).toBe(' ←→ ask  esc close')
  expect([at69.startsWith('   Asked 4m ago '), at69.endsWith(`━━${' ━'.repeat(13)}`), at69.length]).toEqual([true, true, 68])
})

test("Claude's pick is the first answer alone: another option whose words clean to the same is drawn as any other", () => {
  const twins = { ...ASKING, answerable: [{ ...THREAD, answers: ['Now', 'Now', 'Later'], picks: ['Now'] }] }
  const [first = '', second = ''] = drawn(asking(twins), 39, 15, NORDFOX, 7, 9)

  expect(first).toContain(`${ESC}[0;38;2;177;185;249;48;2;52;61;75mNow`)
  expect(second).not.toContain('38;2;177;185;249')
  expect(frame(asking(twins), 39, 15).slice(7, 10)).toEqual(['   1 Now · Recommended', '   2 Now', '   3 Later'])
})

test("an expanded band row that has come to hold asks draws `▹` in its time's place, as its folded line would", () => {
  const view = { ...asking(ASKING, { isOpen: false }), expanded: rowKey(ASKING) }

  expect(frame(view, 39, 15).slice(3, 5)).toEqual([' ● Help desk redesign 2              ▹', '   Northwind · Thread replies, or keep'])
})

test('only the first nine answers are numbered, as the digits send them; the key line says `1–9 answer`', () => {
  const many = { ...ASKING, answerable: [{ ...THREAD, answers: Array.from({ length: 10 }, (_, at) => `Option ${at + 1}`), picks: ['Option 1'] }] }
  const lines = frame(asking(many, { rows: [many] }), 39, 20)

  expect(lines.slice(14, 16)).toEqual(['   9 Option 9', '     Option 10'])
  expect(lines.at(-1)).toBe(' 1–9 answer  esc close')
})

test("the key line, with a row's asks open, keeps `esc close` last where it is short of room", () => {
  expect(frame(asking(ASKING), 24, 20).at(-1)).toBe(' 1–3 answer  esc close')
  expect(frame(asking(ASKING), 31, 20).at(-1)).toBe(' 1–3 answer  ←→ ask  esc close')
})

test("an away row's head dims as the row's words do, toward the band's ground; the ask under it is drawn whole, to be read and answered", () => {
  const away = { ...ASKING, isAway: true }
  const ground = '48;2;52;61;75'
  const [head = '', project = '', title = '', asked = ''] = drawn(asking(away, { rows: [away] }), 39, 15, NORDFOX, 2, 6)

  expect(head).toContain(`${ESC}[0;1;38;2;145;149;156;${ground}mHelp desk redesign${ESC}[0;38;2;95;103;134;${ground}m 2`)
  expect(project).toContain(`${ESC}[0;38;2;95;103;134;${ground}mNorthwind`)
  expect(title).toContain(`${ESC}[0;1;${ground}mThread replies, or keep them flat?`)
  expect(asked).toContain(`${ESC}[0;38;2;122;130;171;${ground}mAsked 4m ago`)
})

test("a head's spaces take the pen of the word after them, as the row's one line draws them: bold in the name, grey before the count", () => {
  const [head = ''] = drawn(asking(ASKING, { rows: [ASKING] }), 39, 15, NONE, 2, 3)

  expect(head).toContain(`${ESC}[0;1;7mHelp desk redesign${ESC}[0;2;7m 2`)
})

test("an away row's arrow dims with its row's words, folded and open", () => {
  const away = { ...ASKING, isAway: true }
  const dimmedArrow = (glyph: string) => `${ESC}[0;1;38;2;145;149;156;48;2;52;61;75m${glyph}${ESC}[0m`

  expect(drawn(asking(away, { rows: [away], isOpen: false }), 39, 15, NORDFOX, 2, 3)[0]).toContain(dimmedArrow('▹'))
  expect(drawn(asking(away, { rows: [away] }), 39, 15, NORDFOX, 2, 3)[0]).toContain(dimmedArrow('▿'))
})

/** An ask whose block gives way step by step: a head of two lines, a title of two, three answers of one, and the foot: 9 lines whole. */
const STEPPED_ASK: PanelAsk = { id: 'k1', title: 'Which office moves to the new desk first, and when?', wants: 'single', answers: ['North', 'South', 'East'], sends: ['North', 'South', 'East'], age: '4m' }
const STEPPED = { ...ASKING, answerable: [STEPPED_ASK, OFFICE] }

/** The opened row's lines at a height, an answer of `said` lines taking rows above the key line. */
const blockAt = (height: number, said = 0) => {
  const answer = Array.from({ length: said }, () => 'a'.repeat(35)).join(' ')
  const view = { ...asking(STEPPED, { rows: [STEPPED] }), ...(said === 0 ? {} : { answer }) }
  const { rows } = layoutOf(view, { width: 39, height })
  const placed = rows.find(each => each.key === rowKey(STEPPED))

  return placed === undefined ? [] : frame(view, 39, height).slice(placed.y, placed.y + placed.height)
}

test("short of rows the opened row gives way: the head to the row's one line, then the title to its first line cut, then the `Asked` line, then the foot, then the answers from the last; the row's one line always says whose they are", () => {
  const whole = [
    ' ● Help desk redesign 2              ▿',
    '   Northwind',
    '   Which office moves to the new desk',
    '   first, and when?',
    '   Asked 4m ago                   ━━ ━',
    '   1 North',
    '   2 South',
    '   3 East',
    '   x Ignore  e Explain  o Open',
  ]
  const folded = ' ● Help desk redesi… 2  Northwind    ▿'
  const cut = '   Which office moves to the new desk…'
  const answers = ['   1 North', '   2 South', '   3 East']

  expect(blockAt(10)).toEqual(whole)
  expect(blockAt(9)).toEqual([folded, ...whole.slice(2)])
  expect(blockAt(8)).toEqual([folded, cut, ...whole.slice(4)])
  expect(blockAt(9, 1)).toEqual([folded, cut, ...answers, '   x Ignore  e Explain  o Open'])
  expect(blockAt(8, 1)).toEqual([folded, cut, ...answers])
  expect(blockAt(8, 2)).toEqual([folded, cut, ...answers.slice(0, 2)])
  expect(blockAt(8, 3)).toEqual([folded, cut, ...answers.slice(0, 1)])
  expect(blockAt(8, 4)).toEqual([folded, cut])
  expect(blockAt(8, 5)).toEqual([folded])
})

test('the opened row is kept whole in sight, the layout moving the least that shows it, as it keeps any band', () => {
  const late = { ...ASKING, session: 'sr-nw0099' }
  const view = { ...asking(late), sections: [{ ...asking(late).sections[0]!, rows: [...ASKS, PROMPT, late, ROTA_ROW] }] }
  const size = { width: 39, height: 14 }
  const top = topFor(view, size, rowKey(late)) ?? -1
  const isWhole = (at: number) => layoutOf({ ...view, top: at }, size).rows.some(each => each.key === rowKey(late) && each.height === 9)

  expect([top > 0, isWhole(top), isWhole(top - 1)]).toEqual([true, true, false])
})

// ---------------------------------------------------------------- an answer sending

/** The answer at `index` of the band's ask shown, as the view says it sending: its words as shown and as they send. */
const heldOf = (band: PanelRow, at: number, index: number) => {
  const ask = band.answerable?.[at]

  return { words: ask?.answers[index] ?? '', sends: ask?.sends[index] ?? '' }
}

/** The band's asks open on Thread replies, the answer at `answer` held, the ring as given; an ignore with none. */
const sendingOn = (answer: number | undefined, ring = '◑', band: PanelRow = ASKING, at = 0): PanelView => ({
  ...asking(band, { at }),
  sending: { row: rowKey(band), page: band.answerable?.[at]?.id ?? '', ring, ...(answer === undefined ? {} : { answer: heldOf(band, at, answer) }) },
})

test("an answer held keeps its lines, its check at W−2, the sending line in the foot's place, the key line `u undo  esc close`, as round 5 drew it", () => {
  expect(frame(sendingOn(1), 39, 15).slice(3, 15)).toEqual([
    ' ● Help desk redesign 2              ▿',
    '   Northwind',
    '   Thread replies, or keep them flat?',
    '   Asked 4m ago                   ━━ ━',
    '   1 Threaded · Recommended',
    '   2 Flat                            ✓',
    '   3 Flat, with a quote of the one it',
    '     answers',
    '   Sending Flat  ◑  u undo',
    ' ● Shift schedules        Contoso  26m',
    '',
    ' u undo  esc close',
  ])
  expect(frame(sendingOn(2), 39, 15).slice(9, 11)).toEqual(['   3 Flat, with a quote of the one…  ✓', '     answers'])
})

test("the answer held is ink on white, the background's colour on the terminal's ink, from its number's column to W−2, its check with it, the band not under it; its tag in ink part of the way to the ground; reverse video at 16 colours and without colour", () => {
  const ground = '48;2;52;61;75'
  const held = '38;2;46;52;64;48;2;205;206;207'

  expect(drawn(sendingOn(1), 39, 15, NORDFOX, 8, 9)).toEqual([`   ${ESC}[0;${held}m2 Flat                            ✓${ESC}[0m`])
  expect(drawn(sendingOn(0), 39, 15, NORDFOX, 7, 8)).toEqual([
    `   ${ESC}[0;${held}m1 Threaded${ESC}[0;38;2;110;114;121;48;2;205;206;207m · Recommended${ESC}[0;${held}m          ✓${ESC}[0m`,
  ])
  expect(drawn(sendingOn(1), 39, 15, NORDFOX, 7, 8)[0]).toContain(`${ESC}[0;${ground}m  `)
  expect(drawn(sendingOn(1), 39, 15, { ...NORDFOX, level: '256' }, 8, 9)).toEqual([`   ${ESC}[0;38;5;237;48;5;252m2 Flat                            ✓${ESC}[0m`])
  expect(drawn(sendingOn(1), 39, 15, { ...NORDFOX, level: '16' }, 8, 9)).toEqual([`   ${ESC}[0;7m2 Flat                            ✓${ESC}[0m`])
  expect(drawn(sendingOn(1), 39, 15, NONE, 8, 9)).toEqual([`   ${ESC}[0;7m2 Flat                            ✓${ESC}[0m`])
  expect(drawn(sendingOn(1), 39, 15, { level: 'truecolor', bg: rgbOf('#2E3440') }, 8, 9), 'without the ink answered').toEqual([`   ${ESC}[0;7m2 Flat                            ✓${ESC}[0m`])
})

test("the sending line: `Sending` grey, the answer's words in the terminal's ink, the ring orange, `u` bold and `undo` grey, on the band", () => {
  const ground = '48;2;52;61;75'

  expect(drawn(sendingOn(1), 39, 15, NORDFOX, 11, 12)).toEqual([
    ` ${ESC}[0;${ground}m  ${ESC}[0;38;2;122;130;171;${ground}mSending${ESC}[0;${ground}m Flat  ${ESC}[0;38;2;215;119;87;${ground}m◑${ESC}[0;${ground}m  ${ESC}[0;1;${ground}mu${ESC}[0;38;2;122;130;171;${ground}m undo${ESC}[0;${ground}m            ${ESC}[0m`,
  ])
  expect(drawn(sendingOn(1), 39, 15, NONE, 11, 12)).toEqual([` ${ESC}[0;7m  ${ESC}[0;2;7mSending${ESC}[0;7m Flat  ◑  ${ESC}[0;1;7mu${ESC}[0;2;7m undo${ESC}[0;7m            ${ESC}[0m`])
})

test('an ignore held turns no answer white: its line reads `Ignoring`, then the ring and `u undo`', () => {
  const lines = frame(sendingOn(undefined, '◔'), 39, 15)

  expect(lines.slice(7, 12)).toEqual(['   1 Threaded · Recommended', '   2 Flat', '   3 Flat, with a quote of the one it', '     answers', '   Ignoring  ◔  u undo'])
  expect(lines.some(line => line.includes('✓'))).toBe(false)
})

test("the sending line cuts the answer's words to leave the ring and `u undo` whole, down to 24 columns", () => {
  const long = { ...ASKING, answerable: [{ ...THREAD, answers: ['Thread every reply under the one it answers'], sends: ['Thread every reply under the one it answers'] }] }
  const lineAt = (width: number) => frame(sendingOn(0, '◕', long), width, 20).find(line => line.includes('Sending')) ?? ''

  expect(lineAt(39)).toBe('   Sending Thread every re…  ◕  u undo')
  expect(lineAt(24)).toBe('   Sending …  ◕  u undo')
  expect([39, 30, 24].every(width => lineAt(width).length <= width - 1)).toBe(true)
})

test("the answer sending shows on its own ask alone: paged to another, the asks show that ask's foot, the key line still `u undo  esc close`", () => {
  const view = { ...sendingOn(1), paging: { row: rowKey(ASKING), at: 1, offersSnooze: true } }

  expect(frame(view, 39, 15).slice(5, 9)).toEqual(['   Which office moves to the new desk', '   first?', '   Asked 12m ago                  ━ ━━', '   x Ignore  e Explain  o Open'])
  expect(frame(view, 39, 15).at(-1)).toBe(' u undo  esc close')
})

test("the ask's snooze menu stands in the foot's place, a choice a line, the band leaving the card for the choice picked", () => {
  const options = [
    { title: 'In an hour', time: '15:00', until: 1 },
    { title: 'Later today', time: '17:00', until: 2 },
  ]
  const view: PanelView = { ...asking(ASKING), menu: { row: rowKey(ASKING), options, at: 1, top: 0 } }
  const lines = frame(view, 39, 15)

  expect(lines.slice(8, 13)).toEqual(['   2 Flat', '   3 Flat, with a quote of the one it', '     answers', '   1 In an hour                  15:00', '   2 Later today                 17:00'])
  expect(lines.at(-1)).toBe(' ↑↓ pick  ⏎ snooze  esc cancel')
  expect(drawn(view, 39, 15, NONE, 3, 12).some(line => line.includes(';7m')), 'the card unbanded').toBe(false)
  expect(drawn(view, 39, 15, NONE, 12, 13)[0]).toContain(`${ESC}[0;1;7mLater today`)
})
