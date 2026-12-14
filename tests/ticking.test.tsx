import { expect, test, tier } from './kit'
import { parseEntries, sessionPaths } from '../core'
import { TAKEN } from '../hooks/answering'
import { AROUND_MS } from '../hooks/around'
import { WATCH_MS } from '../hooks/window'
import { C } from '../hooks/look'
import { at, entered } from './answers'
import { readyRows, rowsOf } from './drawn'
import {
  CLOSES,
  HELD,
  heldItem,
  LEDGER,
  MIN,
  PLUGIN_VERSION,
  PROJECT,
  ROOT,
  T0,
  W1,
  W2,
  type Asked,
} from './data'
import { askOf, delivered, multiAsk, reply } from './lines'
import { pane, sceneFrom } from './render'
import { asked, toProject, turnSettled, world, type Board, type World } from './world'

tier('user')

const TITLE = 'Choose the pages to rewrite'

const OPTIONS = ['Inbox', 'Settings', 'Reports', 'None of these']

const [INBOX, SETTINGS, REPORTS, NONE] = OPTIONS as [string, string, string, string]

/** The multi-choice ask, Claude leaning toward two of its options, named out of their order. */
const PAGES = {
  wants: 'multi',
  title: TITLE,
  options: OPTIONS,
  recommended: [REPORTS, INBOX],
} satisfies Asked

/** Each option as its button offers it, Claude's picks first, in the order offered. */
const BUTTONS = [INBOX, REPORTS, SETTINGS, NONE]

/** The board on the multi-choice ask, posted in the held session, opened as it lands. */
const onPages = async (w: World) => {
  const { paths } = await w.begin()
  const id = await asked(w, PAGES)

  return { id, paths, ui: await w.pane() }
}

/** The key of the button ticking an option, by its place among the buttons. */
const tickKey = (w: World, id: string, option: string) =>
  `tick:${w.item(id)}:${BUTTONS.indexOf(option)}`

/** Lee pressing the buttons of these options in turn. */
const ticks = async (w: World, ui: Board, id: string, ...options: string[]) => {
  for (const option of options) {
    await ui.press({ key: tickKey(w, id, option) })
  }
}

/** Lee's comment on his tick. */
const NOTE = 'Start with the empty states'

/** Every box empty, as the buttons read in their order. */
const EMPTY = ['□ Inbox', '□ Reports', '□ Settings', '□ None of these']

/** Each option's button as drawn, by its words, in the order drawn. */
const boxes = async (w: World, ui: Board, id: string) =>
  (await ui.findAll({ type: 'Button' }))
    .filter(each => each.key?.startsWith(`tick:${w.item(id)}:`) === true)
    .map(each => each.props.label)

/** The ledger's window beating, attached now, on `version`, this sitrep's unless told: one on an older sitrep cannot read a tick. */
const ledgerBeats = (w: World, version = PLUGIN_VERSION) => {
  const now = w.clock.now()

  w.beat(LEDGER.id, { writer: W2, attachedAt: now, seenAt: now, version })
}

/** The ask as the rows it draws, each trimmed. */
const askRows = async (w: World, ui: Board, id: string) =>
  rowsOf(await ui.find({ key: `ask:${w.item(id)}` })).map(row => row.trim())

/** The ask's last row hanging from its mark: where Lee's reply stands, while one does there. */
const lastRow = async (w: World, ui: Board, id: string) =>
  (await askRows(w, ui, id)).findLast(row => /^[├└]/.test(row))

/** Where the options' row stands among the ask's rows: the first led by a box. */
const optionsAt = async (w: World, ui: Board, id: string) =>
  (await askRows(w, ui, id)).findIndex(row => /^\[ [□■] /.test(row))

/** The row drawn under the options of an opened ask: while a tick waits, where Lee's reply stands. */
const underOptions = async (w: World, ui: Board, id: string) =>
  (await askRows(w, ui, id))[(await optionsAt(w, ui, id)) + 1]

test("a multi-choice ask offers each option as an empty box to tick, in the button's own colour, none primary, Claude's picks first, marked recommended in the darker lilac, each on its digit, no hint under them", async ($, on) => {
  const w = world($, on)
  const { id, ui } = await onPages(w)
  const drawn = await ui.findAll({ type: 'Button' })
  const option = (i: number) => drawn.find(each => each.key === `tick:${w.item(id)}:${i}`)

  expect(BUTTONS.map((_, i) => option(i)?.text)).toEqual([
    '□ Inbox · recommended',
    '□ Reports · recommended',
    '□ Settings',
    '□ None of these',
  ])
  expect(BUTTONS.map((_, i) => option(i)?.props.variant)).toEqual([
    undefined,
    undefined,
    undefined,
    undefined,
  ])
  expect(BUTTONS.map((_, i) => option(i)?.props.hotkey)).toEqual(['1', '2', '3', '4'])
  expect(
    (await ui.findAll({ type: 'Text', text: '· recommended' })).map(each => each.props.color),
  ).toEqual([C.recommended, C.recommended])
  expect(await ui.findAll({ type: 'Text', text: /□/ })).toEqual([])
  expect(drawn.map(each => each.key).filter(key => key?.endsWith(w.item(id)))).toEqual([
    `pick:${w.item(id)}`,
    `comment:${w.item(id)}`,
    `ignore:${w.item(id)}`,
    `explain:${w.item(id)}`,
    `snooze:${w.item(id)}`,
  ])
  expect((await askRows(w, ui, id)).slice(1)).toEqual([
    '[ □ Inbox · recommended ] [ □ Reports · recommended ] [ □ Settings ] [ □ None of these ] [ ✎ comment ] [ ✕ ignore ] [ ? explain ] [ snooze ]',
  ])
})

test("the first tick queues one tick in Ready to send; each press after ticks or unticks in it, in place, in the ask's order of its options; the buttons stay", async ($, on) => {
  const w = world($, on)
  const { id, ui } = await onPages(w)

  await ticks(w, ui, id, NONE)
  expect(w.state.queue).toEqual([{ ...at(w, id), verdict: 'tick', ticked: [NONE] }])
  expect(await boxes(w, ui, id)).toEqual([
    '□ Inbox',
    '□ Reports',
    '□ Settings',
    '■ None of these',
  ])

  await ticks(w, ui, id, SETTINGS, INBOX)
  expect(w.state.queue).toEqual([
    { ...at(w, id), verdict: 'tick', ticked: [INBOX, SETTINGS, NONE] },
  ])
  expect(await boxes(w, ui, id)).toEqual([
    '■ Inbox',
    '□ Reports',
    '■ Settings',
    '■ None of these',
  ])

  await ticks(w, ui, id, SETTINGS)
  expect(w.state.queue).toEqual([{ ...at(w, id), verdict: 'tick', ticked: [INBOX, NONE] }])
  expect(await underOptions(w, ui, id)).toBe(
    '→ Inbox, None of these · not sent yet ↺ undo ✎ comment',
  )
  expect(await readyRows(ui)).toContain('└ → Inbox, None of these ✎ comment')
})

test("colour says what is ticked and nothing else: a ticked option is the primary, one not ticked, recommended or not, a plain button, each box drawn in the button's own colour, so none turns into a block of its own under the pointer", async ($, on) => {
  const w = world($, on)
  const { id, ui } = await onPages(w)
  const option = async (i: number) =>
    (await ui.findAll({ type: 'Button' })).find(each => each.key === `tick:${w.item(id)}:${i}`)

  await ticks(w, ui, id, REPORTS, SETTINGS)

  const drawn = await Promise.all(BUTTONS.map((_, i) => option(i)))

  expect(drawn.map(each => each?.text)).toEqual([
    '□ Inbox · recommended',
    '■ Reports · recommended',
    '■ Settings',
    '□ None of these',
  ])
  expect(drawn.map(each => each?.props.variant)).toEqual([undefined, 'primary', 'primary', undefined])
  expect(await ui.findAll({ type: 'Text', text: /[□■]/ })).toEqual([])
  expect(
    (await ui.findAll({ type: 'Text', text: '· recommended' })).map(each => each.props.color),
  ).toEqual([C.recommended, C.recommended])
})

test("while the tick waits, the ask offers only its boxes: its comment, ignore, explain and snooze give way to the tick's row, drawn after them", async ($, on) => {
  const w = world($, on)
  const { id, ui } = await onPages(w)

  await ticks(w, ui, id, REPORTS)

  const keys = (await ui.findAll({ type: 'Button' }))
    .map(each => each.key ?? '')
    .filter(key => key.endsWith(w.item(id)) || key.startsWith(`tick:${w.item(id)}`))
    .filter(key => !/^(ready|unready)/.test(key))

  expect(keys).toEqual([
    `pick:${w.item(id)}`,
    ...BUTTONS.map(option => tickKey(w, id, option)),
    `undo:${w.item(id)}`,
    `rewrite:${w.item(id)}`,
  ])
})

test("opened, the first tick moves no option: the tick's row is drawn under them, the rest of the buttons giving way to it, and nothing hangs from the ask's mark", async ($, on) => {
  const w = world($, on)
  const { id, ui } = await onPages(w)
  const before = await askRows(w, ui, id)
  const options = await optionsAt(w, ui, id)

  await ticks(w, ui, id, REPORTS)

  const after = await askRows(w, ui, id)

  expect(await optionsAt(w, ui, id)).toBe(options)
  expect(after.slice(0, options)).toEqual(before.slice(0, options))
  expect(after.slice(options + 1)).toEqual(['→ Reports · not sent yet ↺ undo ✎ comment'])
  expect(await lastRow(w, ui, id)).toBeUndefined()
})

/** The ask's rows above its options stay as they are, the options on their row, through Lee's first tick and its ↺ undo. */
const holdsStill = async (w: World, ui: Board, id: string) => {
  const before = await askRows(w, ui, id)
  const options = await optionsAt(w, ui, id)
  const above = before.slice(0, options + 1)

  await ticks(w, ui, id, REPORTS)
  expect(await optionsAt(w, ui, id)).toBe(options)
  expect((await askRows(w, ui, id)).slice(0, options)).toEqual(before.slice(0, options))
  expect(await underOptions(w, ui, id)).toMatch(/^→ Reports · not sent yet/)

  await ui.press({ key: `undo:${w.item(id)}` })
  expect((await askRows(w, ui, id)).slice(0, options + 1)).toEqual(above)
}

test("with Lee's comment standing in the tree, the first tick and ↺ undo move no option: the comment stays above the boxes", async ($, on) => {
  const w = world($, on)
  const { id, paths, ui } = await onPages(w)

  w.writer(paths)(reply('r1', id, 'comment', { note: 'Looks off' }), delivered('r1'))
  await w.clock.advance(WATCH_MS)
  expect(await askRows(w, ui, id)).toContain('└ you commented: “Looks off”. Claude has it.')

  await holdsStill(w, ui, id)
})

test('with where to look and a ref in the tree, the first tick and ↺ undo move no option', async ($, on) => {
  const w = world($, on)

  await w.begin()

  const id = await asked(w, { ...PAGES, where: 'In Paper: page round 1', ref: 'docs/pages.md' })
  const ui = await w.pane()

  expect((await askRows(w, ui, id)).slice(1, 3)).toEqual([
    '├ In Paper: page round 1',
    '└ see docs/pages.md',
  ])

  await holdsStill(w, ui, id)
})

test("with Snooze's question in the boxes' place and a tick waiting, the tick's row hangs from the ask's mark, drawn once", async () => {
  const item = heldItem('k1')
  const ui = pane(
    sceneFrom({
      lines: [[T0, askOf('k1', PAGES)]],
      pane: { selected: `snooze:${item}` },
      queue: [{ project: PROJECT.key, session: HELD.id, item: 'k1', verdict: 'tick', ticked: [REPORTS] }],
    }),
  )
  const rows = rowsOf(await ui.find({ key: `ask:${item}` })).map(row => row.trim())

  expect(await ui.find({ key: `snooze-no:${item}` })).toBeDefined()
  expect((await ui.findAll({ type: 'Button' })).filter(each => each.key?.startsWith('tick:'))).toEqual([])
  expect(rows.filter(row => row.includes('→ Reports'))).toEqual([
    '└ → Reports · not sent yet ↺ undo ✎ comment',
  ])
})

test("closed, the ask keeps its waiting tick's row hanging from its mark, as any reply's", async ($, on) => {
  const w = world($, on)
  const { id, ui } = await onPages(w)

  await ticks(w, ui, id, REPORTS)
  await ui.press({ key: `pick:${w.item(id)}` })

  expect(await boxes(w, ui, id)).toEqual([])
  expect(await lastRow(w, ui, id)).toBe('└ → Reports · not sent yet ↺ undo ✎ comment')
})

test("while Lee writes a comment on his tick in the prompt, the boxes give way and the tick's row hangs from the ask's mark", async ($, on) => {
  const w = world($, on)
  const { id, ui } = await onPages(w)

  await ticks(w, ui, id, REPORTS)
  await ui.press({ key: `rewrite:${w.item(id)}` })

  expect(await boxes(w, ui, id)).toEqual([])
  expect((await askRows(w, ui, id)).filter(row => /^[├└]/.test(row))[0]).toMatch(
    /^├ → Reports · not sent yet/,
  )
})

test('unticking the last takes the tick out of Ready to send, every box empty again', async ($, on) => {
  const w = world($, on)
  const { id, ui } = await onPages(w)

  await ticks(w, ui, id, INBOX, REPORTS, INBOX, REPORTS)

  expect(w.state.queue).toEqual([])
  expect(await ui.find({ type: 'Text', text: /READY TO SEND/ })).toBeUndefined()
  expect(await boxes(w, ui, id)).toEqual(EMPTY)
  expect(await lastRow(w, ui, id)).toBeUndefined()
})

test('unticking the last takes its comment out with it, as ↺ undo does: the next tick starts bare', async ($, on) => {
  const w = world($, on)
  const { id, ui } = await onPages(w)

  await ticks(w, ui, id, INBOX)
  await ui.press({ key: `rewrite:${w.item(id)}` })
  await entered(w, $, NOTE)
  await ticks(w, ui, id, INBOX)
  expect(w.state.queue).toEqual([])

  await ticks(w, ui, id, SETTINGS)
  expect(w.state.queue).toEqual([{ ...at(w, id), verdict: 'tick', ticked: [SETTINGS] }])
})

test('↺ undo takes the whole tick out, every box empty again', async ($, on) => {
  const w = world($, on)
  const { id, ui } = await onPages(w)

  await ticks(w, ui, id, INBOX, SETTINGS)
  await ui.press({ key: `undo:${w.item(id)}` })

  expect(w.state.queue).toEqual([])
  expect(await boxes(w, ui, id)).toEqual(EMPTY)
})

test('✎ comment on a queued tick has the next Enter go with it, as its note, and the boxes still tick', async ($, on) => {
  const w = world($, on)
  const { id, ui } = await onPages(w)

  await ticks(w, ui, id, SETTINGS)
  await ui.press({ key: `rewrite:${w.item(id)}` })
  expect(w.state.answering).toMatchObject({ item: id, as: 'comment' })
  expect(await entered(w, $, NOTE)).toEqual({ drop: TAKEN.comment })
  expect(w.state.queue).toEqual([
    { ...at(w, id), verdict: 'tick', ticked: [SETTINGS], note: NOTE },
  ])
  expect(await underOptions(w, ui, id)).toBe(
    `→ Settings, with a comment: “${NOTE}” · not sent yet ↺ undo ✎ edit`,
  )

  await ticks(w, ui, id, INBOX)
  expect(w.state.queue).toEqual([
    {
      ...at(w, id),
      verdict: 'tick',
      ticked: [INBOX, SETTINGS],
      note: NOTE,
    },
  ])
})

test("a send writes the tick with its options in the ask's order, Claude reads how many of how many and each under it, and the ask closes", async ($, on) => {
  const w = world($, on)
  const { id, paths, ui } = await onPages(w)

  await ticks(w, ui, id, NONE, SETTINGS)
  await ui.press({ key: 'send' })

  expect(w.prompts.map(each => each.text)).toEqual([
    `From the board:\n- ${TITLE} → 2 of 4:\n  - Settings\n  - None of these${CLOSES}`,
  ])
  expect(
    parseEntries(w.text(paths.log(W1))).filter(line => line.type === 'reply'),
  ).toMatchObject([{ item: id, verdict: 'tick', ticked: [SETTINGS, NONE] }])
  expect(w.state.queue).toEqual([])
  expect(w.state.board?.asks[0]?.state).toBe('closed')
})

test('a tick in a send held for Claude\'s turn is frozen: the boxes give way to it, on its way, until it closes the ask', async ($, on) => {
  const w = world($, on)
  const { id, ui } = await onPages(w)

  await ticks(w, ui, id, REPORTS)
  await w.turnStarts('Carry on.')
  await ui.press({ key: 'send' })

  expect(w.state.inFlight).toMatchObject({ isHeld: true })
  expect(await boxes(w, ui, id)).toEqual([])
  expect(await lastRow(w, ui, id)).toBe('└ → Reports · on its way')
  expect((await askRows(w, ui, id)).filter(row => row.includes('→ Reports'))).toHaveLength(1)

  await turnSettled(w)
  expect(w.state.board?.asks[0]?.state).toBe('closed')
})

test("another session's multi-choice ask, ticked from its view, goes into its inbox with the options ticked, and its boxes give way", async ($, on) => {
  const w = world($, on)
  const ledger = w.elsewhere(LEDGER)

  ledger.write(multiAsk('k5', 'Choose the ledger exports', ['CSV', 'PDF', 'JSON'], ['PDF']))
  await w.begin()
  await w.clock.advance(MIN)
  ledgerBeats(w)

  const ui = await w.opened()
  const there = w.item('k5', LEDGER.id)

  await toProject(ui)
  await ui.press({ key: `go:${LEDGER.id}` })
  await ui.press({ key: `pick:${there}` })
  await ui.press({ key: `tick:${there}:2` })
  await ui.press({ key: `tick:${there}:0` })
  expect(w.state.queue).toMatchObject([{ session: LEDGER.id, item: 'k5', ticked: ['PDF', 'JSON'] }])

  await ui.press({ key: 'send' })

  const letters = sessionPaths(ROOT, PROJECT.key, LEDGER.id).letters(W1)

  expect(parseEntries(w.text(letters)).filter(line => line.type === 'reply')).toMatchObject([
    { item: 'k5', verdict: 'tick', ticked: ['PDF', 'JSON'] },
  ])
  expect(w.state.queue).toEqual([])
  expect(
    (await ui.findAll({ type: 'Button' })).filter(each => each.key?.startsWith(`tick:${there}`)),
  ).toEqual([])
})

test("Claude's edit to the options keeps the ticks on options still there, in their new order; one leaving none takes a bare tick out", async ($, on) => {
  const w = world($, on)
  const { id, ui } = await onPages(w)

  await ticks(w, ui, id, INBOX, SETTINGS, REPORTS)
  await w.call('edit', { item: id, options: [REPORTS, 'Billing', INBOX] })
  expect(w.state.queue).toEqual([{ ...at(w, id), verdict: 'tick', ticked: [REPORTS, INBOX] }])
  expect(await underOptions(w, ui, id)).toBe(
    '→ Reports, Inbox · not sent yet ↺ undo ✎ comment',
  )

  await w.call('edit', { item: id, options: ['Billing', 'Help'] })
  expect(w.state.queue).toEqual([])
  expect(await ui.find({ type: 'Text', text: /READY TO SEND/ })).toBeUndefined()
})

test('an edit leaving a tick with a comment none of its options keeps it queued as it was, unfitting; the next tick keeps the comment', async ($, on) => {
  const w = world($, on)
  const { id, ui } = await onPages(w)
  const commented = { ...at(w, id), verdict: 'tick', ticked: [INBOX, REPORTS], note: NOTE }

  await ticks(w, ui, id, INBOX, REPORTS)
  await ui.press({ key: `rewrite:${w.item(id)}` })
  await entered(w, $, NOTE)
  await w.call('edit', { item: id, options: ['Billing', 'Help'] })

  expect(w.state.queue).toEqual([commented])
  expect(await underOptions(w, ui, id)).toMatch(/^→ Inbox, Reports, with a comment/)

  await ui.press({ key: `tick:${w.item(id)}:0` })
  expect(w.state.queue).toEqual([{ ...commented, ticked: ['Billing'] }])
})

test("a tick a send carries is left as it went, whatever Claude's edit does to the options meanwhile", async ($, on) => {
  const w = world($, on)
  const { id, ui } = await onPages(w)

  await ticks(w, ui, id, INBOX, REPORTS)
  await w.turnStarts('Carry on.')
  await ui.press({ key: 'send' })
  await w.call('edit', { item: id, options: [REPORTS, 'Billing'] })

  expect(w.state.queue).toEqual([{ ...at(w, id), verdict: 'tick', ticked: [INBOX, REPORTS] }])
})

test("a queue whose ticks stand as their asks do is written to by no read of the board: neither the looks around nor the held session's board changing", async ($, on) => {
  const w = world($, on)
  const { id, ui } = await onPages(w)

  await ticks(w, ui, id, INBOX)

  const written = w.writes.queue

  await w.clock.advance(AROUND_MS)
  await w.call('edit', { item: id, title: `${TITLE}, first` })
  await w.clock.advance(AROUND_MS)

  expect(w.state.board?.asks[0]?.title).toBe(`${TITLE}, first`)
  expect(w.writes.queue).toBe(written)
})

test("a tick on another session's ask whose delivering window runs an older sitrep queues nothing, and says to reload it", async ($, on) => {
  const w = world($, on)
  const ledger = w.elsewhere(LEDGER)

  ledger.write(multiAsk('k5', 'Choose the ledger exports', ['CSV', 'PDF']))
  await w.begin()
  await w.clock.advance(MIN)
  ledgerBeats(w, '0.1.0')

  const ui = await w.opened()
  const there = w.item('k5', LEDGER.id)

  await toProject(ui)
  await ui.press({ key: `go:${LEDGER.id}` })
  await ui.press({ key: `pick:${there}` })
  await ui.press({ key: `tick:${there}:0` })

  expect(w.state.queue ?? []).toEqual([])
  expect(w.toasts).toContain(
    'Not ticked: a window holding this session runs an older sitrep: run /reload-plugins in it first.',
  )
})

test('an edit making the ask single leaves the tick unfitting, as any reply: kept, but no send carries it', async ($, on) => {
  const w = world($, on)
  const { id, ui } = await onPages(w)

  await ticks(w, ui, id, INBOX)
  await w.call('edit', { item: id, wants: 'single', recommended: REPORTS })

  expect(w.state.queue).toEqual([{ ...at(w, id), verdict: 'tick', ticked: [INBOX] }])
  expect(await ui.find({ type: 'Text', text: /READY TO SEND/ })).toBeUndefined()
  expect(
    (await ui.findAll({ type: 'Button' })).filter(each => each.key?.startsWith('tick:')),
  ).toEqual([])
})
