/**
 * Briefings as the board and the band draw them: a section under Asks while
 * one is open, in a session's view and its project's, each opening to where
 * its detail is and its three buttons; their counts beside the asks', in
 * their own colour; and those closed in Resolved.
 */
import type { SitrepPane, SitrepPlace, SitrepProject, SitrepQueuedReply } from '../types'
import { expect, test, tier } from './kit'
import { keptProjects, type KeptProject } from '../hooks/board'
import { C, clip } from '../hooks/look'
import { projectPlace } from '../hooks/places'
import {
  ELSEWHERE,
  HELD,
  heldItem,
  HOUR,
  keyed,
  LEDGER,
  MIN,
  PROJECT,
  SHIFTS,
  T0,
  THEMES,
} from './data'
import { CONTROLS, glyphColors, readyRows, rowsOf } from './drawn'
import {
  briefing,
  delivered,
  drop,
  finish,
  markSeen,
  park,
  reopen,
  reply,
  resolve,
  snooze,
  snoozeSession,
  yesAsk,
  type Line,
} from './lines'
import type { Neighbour } from './filing'
import { band, pane, sceneFrom, type Desk, type Drawn } from './render'
import { ACROSS, DOCKED, INLINE } from './world'

tier('user')

const LANDED = 'Load test results landed'
const REF = 'docs/load-test.md'

const NOW = T0 + HOUR

/** An opened briefing's buttons, as drawn. */
const BUTTONS = '  [ Brief me ] [ Seen it ] [ ✕ ignore ]'

/** The board on the project's view, and on every project's. */
const ON_PROJECT: SitrepPlace = projectPlace(PROJECT.key)
const ON_ALL: SitrepPlace = { level: 'all' }

/** The ledger, open in another window, holding `lines`. */
const ledger = (...lines: Line[]): Neighbour => ({ meta: LEDGER, lines, seenAt: NOW })

/** The board drawn at NOW over this session's lines and the sessions beside it, its pane as given. */
const drawn = (
  lines: readonly Line[],
  shown: Partial<SitrepPane> = {},
  around: Desk['around'] = [],
) =>
  pane(sceneFrom({ lines, around, pane: shown, now: NOW }))

/** The widths of a phone's board, the last its text enlarged. */
const PHONE = [46, 40, 34] as const

/** The board drawn inline at NOW, `cells` across. */
const onPhone = (desk: Desk, cells: number) =>
  pane(sceneFrom({ ...desk, now: NOW }), { ...INLINE, bodyColumns: cells })

/** The keys of the view's sections and entries, in the order drawn. */
const blocks = async (ui: Drawn) =>
  (await ui.findAll({ type: 'Box' }))
    .map(each => each.key ?? '')
    .filter(key => key.startsWith('block:'))
    .map(key => key.slice('block:'.length))

/** The rows a block takes, across the docked board. */
const rowsIn = async (ui: Drawn, key: string) => rowsOf(await ui.find({ key }), ACROSS)

const ONE: Line = [T0, briefing('b1', LANDED, REF)]

test("a session's briefings are a section under its asks, the newest first, each a row in the briefing's own colour, counted apart from the asks", async () => {
  const ui = drawn([
    [T0, yesAsk('k1', 'Review round 1')],
    ONE,
    [T0 + MIN, briefing('b2', 'The export is fixed')],
    [T0, park('p1', 'A priority badge')],
  ])

  expect(await blocks(ui)).toEqual([
    'context',
    'asks',
    `ask:${heldItem('k1')}`,
    'briefings',
    `briefing:${heldItem('b2')}`,
    `briefing:${heldItem('b1')}`,
    'status',
    'parked',
    `parked:${heldItem('p1')}`,
    'end',
  ])
  expect(await rowsIn(ui, 'block:asks')).toEqual([
    '',
    expect.stringMatching(/^ASKS ─+ 1 waiting$/),
  ])
  expect(await rowsIn(ui, 'block:briefings')).toEqual([
    '',
    expect.stringMatching(/^BRIEFINGS ─+ 2 waiting$/),
  ])
  expect((await ui.find({ type: 'Text', text: 'BRIEFINGS' }))?.props.color).toBe(C.briefing)
  expect(await rowsIn(ui, `briefing:${heldItem('b1')}`)).toEqual([
    '● Load test results landed                          1h',
  ])
  expect(glyphColors(await ui.find({ key: `briefing:${heldItem('b1')}` }), '●')).toEqual([
    C.briefing,
  ])
})

test('the section is drawn only while one waits: none with no briefing, with each closed, or in a finished session', async () => {
  const closed: readonly (readonly Line[])[] = [
    [],
    [ONE, [T0 + MIN, markSeen('b1')]],
    [ONE, [T0 + MIN, drop('b1')]],
    [ONE, [T0 + MIN, resolve('b1')]],
    [ONE, [T0 + MIN, reply('r1', 'b1', 'brief')], [T0 + MIN, delivered('r1')]],
    [ONE, [T0 + MIN, finish('lee')]],
  ]

  for (const lines of closed) {
    expect(await blocks(drawn(lines))).not.toContain('briefings')
    expect(await blocks(drawn(lines, { place: ON_PROJECT }))).not.toContain('briefings')
  }
})

test('opened, a briefing shows where its detail is, then Brief me, the primary, Seen it and ignore, on 1, 2 and x', async () => {
  const ui = drawn([ONE], { selected: heldItem('b1') })
  const button = async (press: string) =>
    (await ui.find({ key: `${press}:${heldItem('b1')}` }))?.props

  expect(await rowsIn(ui, `briefing:${heldItem('b1')}`)).toEqual([
    '● Load test results landed                          1h',
    '└ see docs/load-test.md',
    BUTTONS,
  ])
  expect(await button('brief')).toMatchObject({ variant: 'primary', hotkey: '1' })
  expect(await button('seen')).toMatchObject({ hotkey: '2' })
  expect((await button('seen'))?.variant).toBeUndefined()
  expect(await button('ignore')).toMatchObject({ dimColor: true, hotkey: 'x' })
  expect(await ui.find({ text: 'comment' }), 'no comment').toBeUndefined()
  expect(await ui.find({ text: 'explain' }), 'no explain').toBeUndefined()
  expect(await ui.find({ text: 'snooze' }), 'no snooze').toBeUndefined()
})

test("a project's view lists every session's briefings after its asks, the newest first, each naming its session", async () => {
  const ui = drawn([ONE], { place: ON_PROJECT, selected: `${LEDGER.id}:b1` }, [
    ledger([T0, yesAsk('k1', 'Review the schema')], [T0 + MIN, briefing('b1', 'The ledger balances')]),
  ])
  const keys = await blocks(ui)

  expect(keys.slice(keys.indexOf('asks'))).toEqual([
    'asks',
    `ask:${LEDGER.id}:k1`,
    'briefings',
    `briefing:${LEDGER.id}:b1`,
    `briefing:${heldItem('b1')}`,
    'end',
  ])
  expect(await rowsIn(ui, `briefing:${LEDGER.id}:b1`)).toEqual([
    '● Invoice ledger: The ledger balances              59m',
    '└ see docs/load-test.md',
    BUTTONS,
    '',
  ])
  expect(await rowsIn(ui, `briefing:${heldItem('b1')}`)).toEqual([
    '● Help desk redesign: Load test results landed      1h',
  ])
})

test("one brought back is listed and dated from when it was, ahead of any posted since it first was, in its session's view and its project's", async () => {
  const lines: Line[] = [
    ONE,
    [T0 + MIN, briefing('b2', 'The export is fixed')],
    [T0 + 2 * MIN, briefing('b3', 'The palette is chosen')],
    [T0 + 10 * MIN, markSeen('b1')],
    [T0 + 20 * MIN, reopen('b1')],
  ]
  const beside = [ledger([T0 + 15 * MIN, briefing('b1', 'The ledger balances')])]
  const listed = async (ui: Drawn) => (await blocks(ui)).filter(key => key.startsWith('briefing:'))
  const [b1, b2, b3] = ['b1', 'b2', 'b3'].map(id => `briefing:${heldItem(id)}`)

  const ui = drawn(lines, {}, beside)

  expect(await listed(ui)).toEqual([b1, b3, b2])
  expect((await rowsIn(ui, `block:${b1}`)).at(-1)).toMatch(/ 40m$/)
  expect(await listed(drawn(lines, { place: ON_PROJECT }, beside))).toEqual([
    b1,
    `briefing:${LEDGER.id}:b1`,
    b3,
    b2,
  ])
})

test('one snoozed with its session comes after those waiting, quieted, saying when it wakes, counted only as snoozed, its buttons there still', async () => {
  const ui = drawn([ONE], { place: ON_PROJECT, selected: `${LEDGER.id}:b1` }, [
    ledger([T0 + MIN, briefing('b1', 'The ledger balances')], [T0 + MIN, snoozeSession(undefined)]),
  ])
  const keys = await blocks(ui)
  const row = `briefing:${LEDGER.id}:b1`

  expect(keys.slice(keys.indexOf('briefings'))).toEqual([
    'briefings',
    `briefing:${heldItem('b1')}`,
    row,
    'end',
  ])
  expect((await rowsIn(ui, 'block:briefings')).at(-1)).toMatch(/ 1 waiting · 1 snoozed$/)
  expect(await rowsIn(ui, row)).toEqual([
    '● Invoice ledger: The ledger balances              59m',
    '├ see docs/load-test.md',
    '└ snoozed until it moves',
    BUTTONS,
  ])
  expect(glyphColors(await ui.find({ key: row }), '●')).toEqual([C.grey])
  expect((await ui.find({ key: `bpick:${LEDGER.id}:b1` }))?.props.dimColor).toBe(true)
})

/** The Texts of an element, each with its colour. */
const coloured = async (ui: Drawn, text: string) =>
  (await ui.findAll({ type: 'Text', text })).map(each => each.props.color)

/** Two briefings here beside an ask, one in the ledger, and one in Contoso. */
const AROUND: Desk = {
  now: NOW,
  lines: [[T0, yesAsk('k1', 'Review round 1')], ONE, [T0, briefing('b2', 'The export is fixed')]],
  around: [
    ledger([T0, briefing('b1', 'The ledger balances')]),
    { meta: SHIFTS, project: ELSEWHERE.key, lines: [ONE], seenAt: NOW },
  ],
}

const aroundAt = (place: SitrepPlace | null) => pane(sceneFrom({ ...AROUND, pane: { place } }))

test("the tabs count briefings beside the asks, in the briefing's colour, lit or not: this session's, and every session's", async () => {
  const counts = async (place: SitrepPlace | null, tab: string) => {
    const box = await aroundAt(place).find({ key: `${tab}:box` })

    return [rowsOf(box), glyphColors(box, '1'), glyphColors(box, '2'), glyphColors(box, '4')]
  }

  expect(await counts(null, 'tab:session')).toEqual([
    [' ⌂ Help desk redesign 1 2'],
    [C.ask],
    [C.briefing],
    [],
  ])
  expect(await counts(null, 'tab:all')).toEqual([
    [' ≡ All projects 1 4'],
    [C.grey],
    [],
    [C.briefing],
  ])
  expect(await counts(ON_ALL, 'tab:session')).toEqual([
    [' ⌂ Help desk redesign 1 2'],
    [C.grey],
    [C.briefing],
    [],
  ])
})

test("All projects and a project's view say how many briefings wait on each row, in the briefing's colour, after its asks, and in all", async () => {
  const all = aroundAt(ON_ALL)
  const project = aroundAt(ON_PROJECT)

  expect(await all.find({ text: '· 1 waiting on you · 4 briefings' })).toBeDefined()
  expect(rowsOf(await all.find({ key: `allproj:${PROJECT.key}` }), ACROSS)).toEqual([
    'Northwind                         1 waiting 3 briefings',
    '├ Help desk redesign ⌂ 1 waiting 2 briefings',
    '└ Invoice ledger 1 briefing',
  ].map(row => expect.stringMatching(new RegExp(`^${row.replace(/ +/g, ' +')}$`))))
  expect(rowsOf(await all.find({ key: `allproj:${ELSEWHERE.key}` }), ACROSS)).toEqual([
    expect.stringMatching(/^Contoso +1 briefing$/),
    '└ Shift schedules 1 briefing',
  ])
  expect(new Set(await coloured(all, '1 briefing'))).toContain(C.briefing)

  expect(await project.find({ text: '· 1 waiting on you · 3 briefings' })).toBeDefined()
  expect((await rowsIn(project, `sess:${LEDGER.id}`))[0]).toMatch(/^Invoice ledger +1 briefing$/)
  expect((await rowsIn(project, `sess:${HELD.id}`))[0]).toMatch(
    /^Help desk redesign ⌂ +1 waiting 2 briefings$/,
  )
})

test("a session's name is cut to leave the whole of its counts their room", async () => {
  const named = { ...LEDGER, name: 'Invoice ledger for every customer since 2019' }
  const lines: Line[] = [[T0, yesAsk('k1', 'Review the schema')], ONE]
  const around: Neighbour[] = [{ meta: named, lines, seenAt: NOW }]

  for (const [place, key] of [
    [ON_PROJECT, `sess:${LEDGER.id}`],
    [ON_ALL, `allsess:${LEDGER.id}`],
  ] as const) {
    const [row = ''] = await rowsIn(drawn([], { place }, around), key)

    expect(row, key).toMatch(/^Invoice ledger.*… +1 waiting 1 briefing$/)
    expect(row.length, key).toBeLessThanOrEqual(ACROSS)
  }
})

test("with nothing on its row's right, a session's name has the row, this window's less its home mark", async () => {
  const long = 'Invoice ledger for every customer since 2019, closed months among them'
  const around: Neighbour[] = [{ meta: { ...LEDGER, name: long }, lines: [], seenAt: NOW }]
  const renamed: Line = [T0, { type: 'status', name: long, summary: 'Renamed', now: [] }]
  const ui = drawn([renamed], { place: ON_PROJECT }, around)
  const row = async (id: string) => (await rowsIn(ui, `sess:${id}`))[0]?.trimEnd()

  expect(await row(LEDGER.id)).toBe(clip(long, ACROSS))
  expect(await row(HELD.id)).toBe(`${clip(long, ACROSS - 2)} ⌂`)
})

/** The band's rows over a scene, `columns` across. */
const bandRow = async (desk: Desk, columns: number) =>
  rowsOf(await band(sceneFrom({ now: NOW, ...desk }), columns).find({ type: 'Box' }))

test("the band has one count of briefings over every session, this one's among them; elsewhere goes on counting asks; narrow, the words drop", async () => {
  const around = [
    ...(AROUND.around ?? []),
    {
      meta: { ...SHIFTS, id: 'sr-0sh1f2' },
      project: ELSEWHERE.key,
      lines: [[T0, yesAsk('k1', 'Sign the rota')] as Line],
      seenAt: NOW,
    },
  ]
  const ui = band(sceneFrom({ ...AROUND, around }), 100)

  expect(rowsOf(await ui.find({ type: 'Box' }))).toEqual([
    '● 1 ask  1 elsewhere  ● 4 briefings  hide board',
  ])
  expect(glyphColors(await ui.find({ type: 'Box' }), '●')).toEqual([C.ask, C.briefing])
  expect(await bandRow({ ...AROUND, around }, 63)).toEqual(['● 1  +1  ● 4  hide board'])
  expect(await bandRow({ lines: [ONE] }, 100)).toEqual(['● 0 asks  ● 1 briefing  hide board'])
  expect(await bandRow({}, 100), 'none waiting').toEqual(['● 0 asks  hide board'])
})

/** What the band's row takes of its width, by how the board's own button reads: every count at two digits, and replies come in. */
const BANDS = {
  '▸ show board': { isOpen: false },
  'hide board': { isOpen: true },
  '[ ✕ close ]': { isOpen: true, placement: { terminal: 'inline' } },
} as const

/** `count` asks or briefings, each its own line. */
const several = (count: number, line: (id: string) => Line[1]) =>
  Array.from({ length: count }, (_, i): Line => [T0, line(`m${i}`)])

for (const [button, shownAs] of Object.entries(BANDS)) {
  for (const count of [1, 12]) {
    test(`the band keeps to its row from 50 to 100 across, ${button} at its end, ${count} of everything and ${count} come in: its words where they fit, else each count alone`, async () => {
      const desk: Desk = {
        lines: [
          ...several(count, id => yesAsk(id, 'Review it')),
          ...several(count, id => briefing(`b${id}`, LANDED)),
        ],
        around: [ledger(...several(count, id => yesAsk(id, 'Pick one')))],
        flash: count,
        pane: shownAs,
      }
      const [words = ''] = await bandRow(desk, 100)
      const some = count === 1 ? ['reply', 'ask', 'briefing'] : ['replies', 'asks', 'briefings']
      const [reply, ask, landed] = some

      expect(words).toBe(
        `✦ ${count} ${reply} from the board  ● ${count} ${ask}  ${count} elsewhere  ● ${count} ${landed}  ${button}`,
      )

      for (let columns = 50; columns <= 100; columns += 1) {
        expect(await bandRow(desk, columns), `${columns} across`).toEqual([
          columns >= words.length
            ? words
            : `✦ ${count}  ● ${count}  +${count}  ● ${count}  ${button}`,
        ])
      }
    })
  }
}

test('Resolved lists closed briefings with the closed asks, the newest closed first, each saying how it closed', async () => {
  const closing = (at: number, id: string, title: string, ...lines: Line[1][]): Line[] => [
    [T0, briefing(id, title, REF)],
    ...lines.map((line): Line => [T0 + at * MIN, line]),
  ]
  const ui = drawn(
    [
      ...closing(1, 'b1', 'Load tests', reply('r1', 'b1', 'brief'), delivered('r1')),
      ...closing(2, 'b2', 'The export', markSeen('b2')),
      [T0, yesAsk('k1', 'Review round 1')],
      [T0 + 3 * MIN, resolve('k1')],
      ...closing(4, 'b3', 'The badge', drop('b3')),
      ...closing(5, 'b4', 'The rota', resolve('b4', 'You took it up in the chat')),
    ],
    { shown: { [`resolved:${HELD.id}`]: 'all' }, selected: `resolved:${heldItem('b4')}` },
  )
  const keys = await blocks(ui)
  const rows = await Promise.all(
    keys.slice(keys.indexOf('resolved') + 1, -2).map(key => rowsIn(ui, key)),
  )

  expect(await ui.find({ type: 'Text', text: '5 resolved' })).toBeDefined()
  expect(rows).toEqual([
    [
      expect.stringMatching(/^● The rota · resolved by Claude +55m$/),
      '├ You took it up in the chat',
      '└ see docs/load-test.md',
    ],
    [expect.stringMatching(/^● The badge · ignored +56m$/)],
    [expect.stringMatching(/^● Review round 1 +57m$/)],
    [expect.stringMatching(/^● The export · seen +58m$/)],
    [expect.stringMatching(/^● Load tests · briefed +59m$/)],
  ])
})

test('opened in Resolved, one seen or ignored has the press that brings it back; one briefed or closed by Claude has none, nor any in a finished session', async () => {
  const offersBack = async (...lines: Line[1][]) => {
    const at = lines.map((line): Line => [T0 + MIN, line])
    const ui = drawn([ONE, ...at], { selected: `resolved:${heldItem('b1')}` })

    expect((await rowsIn(ui, `closed:${heldItem('b1')}`)).length, 'opened').toBeGreaterThan(1)

    return (await ui.find({ key: `back:${heldItem('b1')}`, text: 'bring it back' })) !== undefined
  }

  expect(await offersBack(markSeen('b1'))).toBe(true)
  expect(await offersBack(drop('b1'))).toBe(true)
  expect(await offersBack(resolve('b1'))).toBe(false)
  expect(await offersBack(reply('r1', 'b1', 'brief'), delivered('r1'))).toBe(false)
  expect(await offersBack(markSeen('b1'), finish('lee'))).toBe(false)
})

test("a Brief me taken back is held back in Ready to send once its session is finished, this window's own among them, and sends nothing", async () => {
  const queue: SitrepQueuedReply[] = [
    { project: PROJECT.key, session: HELD.id, item: 'b1', verdict: 'brief' },
  ]
  const ready = (lines: readonly Line[]) => readyRows(pane(sceneFrom({ lines, queue, now: NOW })))

  expect(await ready([ONE])).toContain(CONTROLS.at(-1))

  const finished = await ready([ONE, [T0 + MIN, finish('claude')]])

  expect(finished).toContain('└ brief me · not sent: session finished')
  expect(finished).not.toContain(CONTROLS.at(-1))
})

test('the question before a finish says briefings stop counting where the session has any open, a Brief me on its way to one or not, and only asks where it has none', async () => {
  const asked = async (...lines: Line[]) => {
    const ui = drawn(
      [],
      {
        place: { level: 'session', project: PROJECT.key, session: THEMES.id },
        selected: `finish:${THEMES.id}`,
      },
      [{ meta: THEMES, lines: [[T0, yesAsk('k1', 'Pick the dark palette')], ...lines] }],
    )

    return (await ui.find({ type: 'Text', text: /^Finish / }))?.text
  }
  const both = 'Finish Themes? Its open asks and briefings stop counting.'

  expect(await asked(ONE)).toBe(both)
  expect(await asked(ONE, [T0 + MIN, reply('r1', 'b1', 'brief')])).toBe(both)
  expect(await asked()).toBe('Finish Themes? Its open asks stop counting.')
  expect(await asked(ONE, [T0 + MIN, markSeen('b1')])).toBe(
    'Finish Themes? Its open asks stop counting.',
  )
})

/** A project as a load that drew no briefings kept it in `$.state`: none of its sessions listing theirs. */
const unlisted = ({ sessions, ...project }: KeptProject): SitrepProject => ({
  ...project,
  sessions: sessions.map(({ briefingItems: _, ...session }) => session),
})

/** What each session of these projects lists as its briefings. */
const itemsIn = (projects: readonly KeptProject[]) =>
  projects.flatMap(({ sessions }) => sessions.map(({ briefingItems }) => briefingItems))

test("projects kept by a load that drew no briefings, as a /reload-plugins leaves them, list none until the next look, and the project's view draws", async () => {
  const scene = await sceneFrom({ ...AROUND, pane: { place: ON_PROJECT } })
  const read = [...(scene?.projects ?? [])]
  const kept = keptProjects(read.map(unlisted))
  const ui = pane(scene && { ...scene, projects: kept })

  expect(itemsIn(read).map(each => each.length)).toEqual([1, 1])
  expect(itemsIn(kept)).toEqual([[], []])
  expect((await blocks(ui)).filter(key => key.startsWith('briefing:'))).toEqual([
    `briefing:${heldItem('b1')}`,
    `briefing:${heldItem('b2')}`,
  ])
  expect(keptProjects(read)).toBe(read)
})

test('inline, the section is drawn the same', async () => {
  const ui = pane(
    sceneFrom({ lines: [ONE], now: NOW, pane: { selected: heldItem('b1') } }),
    { ...DOCKED, placement: 'inline' },
  )

  expect(await rowsIn(ui, `briefing:${heldItem('b1')}`)).toContain(BUTTONS)
})

test('while a briefing waits and no ask does, Asks says only that no ask waits, and the top lines count the briefing alone; with neither, nothing waits', async () => {
  const said = async (lines: readonly Line[], place: SitrepPlace | null) => {
    const ui = drawn(lines, { place })
    const text = [
      ...(await rowsIn(ui, 'block:context')),
      ...(await rowsIn(ui, 'block:asks')),
    ].join('\n')

    return ['nothing waiting', 'none waiting', '1 briefing'].filter(words => text.includes(words))
  }
  const line = async (lines: readonly Line[], place: SitrepPlace | null, text: string) =>
    (await drawn(lines, { place }).find({ type: 'Text', text })) !== undefined

  expect(await said([ONE], null)).toEqual(['none waiting'])
  expect(await said([ONE], ON_PROJECT)).toEqual(['none waiting', '1 briefing'])
  expect(await said([ONE], ON_ALL)).toEqual(['1 briefing'])
  expect(await said([], null)).toEqual(['nothing waiting'])
  expect(await said([], ON_PROJECT)).toEqual(['nothing waiting'])
  expect(await said([], ON_ALL)).toEqual(['nothing waiting'])

  for (const place of [null, ON_PROJECT]) {
    expect(await line([ONE], place, 'No asks waiting.')).toBe(true)
    expect(await line([ONE], place, 'Nothing waiting on you.')).toBe(false)
    expect(await line([], place, 'Nothing waiting on you.')).toBe(true)
  }
})

/** An ask and a briefing here, and more of both in the ledger. */
const BUSY: Desk = {
  lines: [[T0, yesAsk('k1', 'Review round 1')], ONE],
  around: [ledger([T0, yesAsk('k1', 'Pick one')], ONE)],
}

for (const cells of PHONE) {
  test(`${cells} across, the top line of every project and of one keeps both its counts whole, the title giving way`, async () => {
    for (const place of [ON_ALL, ON_PROJECT]) {
      const ui = onPhone({ ...BUSY, pane: { place } }, cells)
      const rows = rowsOf(await ui.find({ key: 'block:context' }), cells)
      const line = rows.find(row => row.includes('2 briefings')) ?? ''

      expect(line).toMatch(/^\S.* · 2 waiting( on you)? · 2 briefings$/)
      expect(line.length).toBeLessThanOrEqual(cells - 2)
    }
  })

  test(`${cells} across, the tab row keeps every count and its close, a label giving way for its glyph alone, each tab still there to press`, async () => {
    const ui = onPhone({ ...BUSY, pane: { place: null } }, cells)
    const [row = ''] = rowsOf(await ui.find({ type: 'Box' }), cells)

    expect(row).toMatch(/^ {2}⌂.* 1 1 {2}≡.* 2 2 +\[ ✕ close \]$/)
    expect(row.length).toBeLessThanOrEqual(cells - 1)
    expect(row, 'no name cut to a letter or two').not.toMatch(/⌂ \S{1,2}…/)
    expect(await ui.find({ key: 'tab:session' })).toBeDefined()
    expect(await ui.find({ key: 'tab:all' })).toBeDefined()
  })

  test(`${cells} across, a closed row cuts its title and keeps how it ended whole, in Resolved; opened, it has the whole of both`, async () => {
    const title = 'The export no longer times out on the biggest ledgers'
    const closed: Line[] = [
      [T0, briefing('b1', title, REF)],
      [T0 + MIN, markSeen('b1')],
      [T0, briefing('b2', title, REF)],
      [T0 + MIN, resolve('b2')],
    ]
    const shownAll = { [`resolved:${HELD.id}`]: 'all' } as const
    const ui = onPhone({ lines: closed, pane: { shown: shownAll } }, cells)
    const rows = rowsOf(await ui.find({ type: 'Box' }), cells)

    for (const how of ['seen', 'resolved by Claude']) {
      expect(
        rows.filter(row => row.includes(`… · ${how}  `)),
        how,
      ).toEqual([expect.stringMatching(/● T.*59m$/)])
    }

    const opened = onPhone(
      { lines: closed, pane: { shown: shownAll, selected: `resolved:${heldItem('b1')}` } },
      cells,
    )
    const whole = rowsOf(await opened.find({ type: 'Box' }), cells)
      .join(' ')
      .replace(/ +59m|│/g, '')
      .replace(/ +/g, ' ')

    expect(whole).toContain(`${title} · seen`)
  })

  test(`${cells} across, a section's heading stays on its row: one snoozed is counted whole`, async () => {
    const ui = onPhone(
      { lines: [ONE, [T0 + MIN, snoozeSession(NOW + HOUR)]], pane: { place: ON_PROJECT } },
      cells,
    )
    const [, heading = ''] = rowsOf(await ui.find({ key: 'block:briefings' }), cells)

    expect(heading).toMatch(/^BRIEFINGS ─+ 1 snoozed$/)
    expect(heading.length).toBeLessThanOrEqual(cells - 2)
  })
}

test('with no briefing anywhere the tabs are drawn as they were: every label kept, however short this session’s is cut', async () => {
  const row = async (cells: number) =>
    rowsOf(
      await onPhone({ lines: [[T0, yesAsk('k1', 'Review round 1')]] }, cells).find({ type: 'Box' }),
      cells,
    )[0]

  expect(await row(46)).toBe('  ⌂ Help des… 1  ≡ All projects 1 [ ✕ close ]')
  expect(await row(40)).toBe('  ⌂ He… 1  ≡ All projects 1 [ ✕ close ]')
})

test('a top line with nothing to count keeps the whole of its title, its words cut short; one with asks alone keeps their count', async () => {
  const winter = keyed('shift-schedules-for-winter')
  const line = async (waiting: number) => {
    const ui = onPhone(
      {
        around: [
          {
            meta: { ...SHIFTS, id: 'sr-0w1nt3', project: winter },
            project: winter,
            lines: several(waiting, id => yesAsk(id, 'Sign the rota')),
            seenAt: NOW,
          },
        ],
        pane: { place: projectPlace(winter) },
      },
      34,
    )

    return rowsOf(await ui.find({ key: 'block:context' }), 34)
  }

  expect(await line(0)).toContain('Shift-schedules-for-winter · no…')
  expect(await line(12)).toContain('Shift-schedules-fo… · 12 waiting')
})

test('a heading short of room gives up its rule before its words', async () => {
  const note = async (cells: number) => {
    const lines: Line[] = [
      [T0, yesAsk('k1', 'Review round 1')],
      [T0, snooze('k1', NOW + HOUR)],
    ]
    const ui = onPhone({ lines }, cells)

    return rowsOf(await ui.find({ key: 'block:asks' }), cells)[1]
  }

  expect(await note(37)).toBe('ASKS ── nothing waiting · 1 snoozed')
  expect(await note(36)).toBe('ASKS ─ nothing waiting · 1 snoozed')
  expect(await note(34)).toBe('ASKS nothing waiting · 1 snoozed')
})
