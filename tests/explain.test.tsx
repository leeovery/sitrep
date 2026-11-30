/**
 * `? explain` on the pane: after `✕ ignore` on every ask waiting on Lee, and
 * sent at once, on its own, the rest of Ready to send left queued. For this
 * session it is a send of its own, sealed as any send is; for another
 * session's ask it goes into that session's inbox. While it is on its way
 * the ask's buttons give way; once Claude has it they are back.
 */
import { expect, test, tier } from './kit'
import { parseEntries, sessionPaths } from '../core'
import { AROUND_MS } from '../hooks/around'
import { WATCH_MS } from '../hooks/window'
import { readyHeading, readyRows, rowsOf } from './drawn'
import {
  CLOSES,
  EXPLAINS,
  LEDGER,
  MIN,
  PROJECT,
  REVIEW,
  reviewRound,
  reviewRounds,
  ROOT,
  W1,
} from './data'
import { delivered, reply, resolve, yesAsk } from './lines'
import {
  asked,
  asking,
  DOCKED,
  INLINE,
  kindsIn,
  openAsk,
  pressYes,
  toProject,
  turnSettled,
  world,
  type Board,
  type World,
} from './world'

tier('user')

/** Lee's message carrying his explain of the review asked in `title`. */
const explaining = (title: string) => `From the board:\n- ${title} → explain${EXPLAINS}`

/** The line under a send held for Claude's turn, its take-back beside it. */
const HELD = "⧗ Goes in after Claude's current step. ↺ take back"

/** The ledger's inbox file this window writes. */
const LETTERS = sessionPaths(ROOT, PROJECT.key, LEDGER.id).letters(W1)

/** The press of an ask's `? explain`, by its address, asserted drawn first. */
const pressExplain = async (ui: Board, key: string) => {
  expect(
    await ui.find({ key: `explain:${key}`, text: '? explain' }),
    `${key}'s explain`,
  ).toBeDefined()
  await ui.press({ key: `explain:${key}` })
}

/** Three reviews asked, the board drawn, and the first approved: queued, not sent. */
const approvedFirst = async (w: World) => {
  const reviewing = await asking(w, { asks: reviewRounds(3) })
  const [first = ''] = reviewing.ids

  await openAsk(w, reviewing.ui, w.item(first))
  await pressYes(reviewing.ui, w.item(first))

  return reviewing
}

/** The ledger, open in another window, with an ask of its own, and the board on its project's view, its ask opened, a minute on. */
const onLedgersAsk = async (w: World, props = DOCKED) => {
  const ledger = w.elsewhere(LEDGER)

  ledger.write(yesAsk('k3', 'Review the ledger schema'))
  await w.begin()
  await w.clock.advance(MIN)
  ledger.beat()

  const ui = await w.opened(props)
  const key = `${LEDGER.id}:k3`

  await toProject(ui)
  await ui.press({ key: `pick:${key}` })

  return { ledger, ui, key }
}

/** The replies a file holds. */
const repliesIn = (w: World, path: string) =>
  parseEntries(w.text(path)).flatMap(line => (line.type === 'reply' ? [line] : []))

test('every ask waiting on Lee offers `? explain` after `✕ ignore`, dim as ignore, with no key of its own', async ($, on) => {
  const w = world($, on)
  const { id, ui } = await asking(w)
  const explain = await ui.find({ key: `explain:${w.item(id)}` })

  expect(rowsOf(await ui.find({ key: `ask:${w.item(id)}` }))[1]).toBe(
    '  [ ✓ Approve ] [ ✎ comment ] [ ✕ ignore ] [ ? explain ] [ snooze ]',
  )
  expect(explain?.props).toMatchObject({ dimColor: true })
  expect(explain?.props.variant).toBeUndefined()
  expect(explain?.props.hotkey).toBeUndefined()
})

test("an ask standing replied, Lee's comment Claude's to act on, offers no `? explain`: it waits on Claude", async ($, on) => {
  const w = world($, on)
  const { paths, id, ui } = await asking(w)

  w.writer(paths)(reply('c1', id, 'comment', { note: 'Which page?' }), delivered('c1'))
  await w.clock.advance(WATCH_MS)

  expect(w.state.board?.asks[0]?.state).toBe('replied')
  expect(await ui.find({ key: `ignore:${w.item(id)}` }), 'its buttons stand').toBeDefined()
  expect(await ui.find({ key: `explain:${w.item(id)}` })).toBeUndefined()
})

test("explain sends at once, on its own, to an idle Claude: it goes straight in, the reply queued before it stays for Lee's next send, and the ask's buttons are back", async ($, on) => {
  const w = world($, on)
  const { paths, ids, ui } = await approvedFirst(w)
  const [first = '', second = ''] = ids

  await openAsk(w, ui, w.item(second))
  await pressExplain(ui, w.item(second))

  expect(w.submitted).toEqual([explaining('Review round 2')])
  expect(kindsIn(w, paths.log(W1))).toEqual(['ask', 'ask', 'ask', 'reply', 'delivered'])
  expect(w.state.queue, 'the approval still queued').toMatchObject([
    { item: first, verdict: 'yes' },
  ])
  expect(w.state.board?.asks.find(ask => ask.id === second)?.state, 'still waiting').toBe('waiting')
  expect(await ui.find({ key: 'send' }), 'the approval still to send').toBeDefined()
  expect(await ui.find({ key: `explain:${w.item(second)}` }), 'its buttons back').toBeDefined()

  await ui.press({ key: 'send' })
  await w.turnStarts(explaining('Review round 2'))
  await turnSettled(w)

  expect(w.submitted).toEqual([
    explaining('Review round 2'),
    `From the board:\n- Review round 1 → Approve${CLOSES}`,
  ])
})

test("explain pressed mid-turn is sealed as any send: held for Claude's current step with its take-back, the ask's buttons given way; it goes once the turn ends, and the buttons are back", async ($, on) => {
  const w = world($, on)
  const { paths, id, ui } = await asking(w, { asks: [reviewRound(1)] })
  const key = w.item(id)

  await w.turnStarts('Carry on.')
  await pressExplain(ui, key)

  expect(w.submitted).toEqual([])
  expect(await readyRows(ui)).toEqual([
    readyHeading(1),
    '',
    'on its way to this session',
    'Review round 1',
    '└ ? explain',
    HELD,
  ])
  expect(rowsOf(await ui.find({ key: `ask:${key}` }))).toEqual([
    '● Review round 1 now',
    '└ ? explain · on its way',
  ])

  await turnSettled(w)

  expect(w.submitted).toEqual([explaining('Review round 1')])
  expect(kindsIn(w, paths.log(W1))).toEqual(['ask', 'reply', 'delivered'])
  expect(await readyRows(ui)).toEqual([])
  expect(await ui.find({ key: `explain:${key}` }), 'its buttons back').toBeDefined()
})

test('explain taken back is queued under its ask as any bare reply, with its ✕ and no ✎; send sends it', async ($, on) => {
  const w = world($, on)
  const { id, ui } = await asking(w, { asks: [reviewRound(1)] })
  const key = w.item(id)

  await w.turnStarts('Carry on.')
  await pressExplain(ui, key)
  await ui.press({ key: w.takeBack() })

  expect(w.state.inFlight).toBeNull()
  expect(w.state.queue).toMatchObject([{ item: id, verdict: 'explain' }])
  expect(await readyRows(ui)).toEqual([
    readyHeading(1),
    '',
    'to this session',
    'Review round 1 ✕',
    '└ ? explain',
    '',
    '[ send to Claude ] [ cancel all ]',
  ])
  expect(await ui.find({ key: `unready:${key}` }), 'its ✕').toBeDefined()
  expect(await ui.find({ key: `readyrewrite:${key}` }), 'no words to edit').toBeUndefined()
  expect(await ui.find({ key: `explain:${key}` }), 'its buttons still given way').toBeUndefined()

  await ui.press({ key: 'send' })
  await turnSettled(w)

  expect(w.submitted).toEqual([explaining('Review round 1')])
})

test('explain pressed behind a send held already is the next sealed send, and goes in after it', async ($, on) => {
  const w = world($, on)
  const { ids, ui } = await approvedFirst(w)
  const [first = '', second = ''] = ids

  await w.turnStarts('Carry on.')
  await ui.press({ key: 'send' })
  await openAsk(w, ui, w.item(second))
  await pressExplain(ui, w.item(second))

  expect(
    w.flights().map(({ replies, isHeld }) => ({ items: replies.map(each => each.item), isHeld })),
  ).toEqual([
    { items: [first], isHeld: true },
    { items: [second], isHeld: true },
  ])

  await turnSettled(w)
  await w.turnStarts(`From the board:\n- Review round 1 → Approve${CLOSES}`)
  await turnSettled(w)

  expect(w.submitted).toEqual([
    `From the board:\n- Review round 1 → Approve${CLOSES}`,
    explaining('Review round 2'),
  ])
})

test('explain on an inline board closes it once claimed, so Lee sees the chat', async ($, on) => {
  const w = world($, on)

  await w.begin()

  const id = await asked(w, REVIEW)
  const ui = await w.opened(INLINE)

  await pressExplain(ui, w.item(id))

  expect(w.submitted).toEqual([explaining(REVIEW.title)])
  expect(w.panes.has('sitrep')).toBe(false)
  expect(w.state.pane?.isOpen).toBe(false)
})

test("explain on another session's ask goes into its inbox at once, its group lingering in Ready to send; the ask's buttons give way until Claude there has it", async ($, on) => {
  const w = world($, on)
  const { ledger, ui, key } = await onLedgersAsk(w)

  await pressExplain(ui, key)

  const [letter] = repliesIn(w, LETTERS)

  expect(letter).toMatchObject({ item: 'k3', verdict: 'explain' })
  expect(w.state.queue).toEqual([])
  expect(w.submitted, "nothing for this session's Claude").toEqual([])
  expect(w.toasts).toContain('Sent 1 reply to Invoice ledger.')
  expect(await ui.find({ type: 'Text', text: 'to Invoice ledger' })).toBeDefined()
  expect(rowsOf(await ui.find({ key: `ask:${key}` }))).toEqual([
    '● Invoice ledger: Review the ledger schema 1m',
    '└ ? explain · on its way',
  ])

  ledger.write(delivered(letter?.id ?? ''))
  ledger.beat()
  await w.clock.advance(AROUND_MS)

  expect(await ui.find({ type: 'Text', text: '· delivered just now' })).toBeDefined()
  expect(await ui.find({ key: `explain:${key}` }), 'its buttons back').toBeDefined()
})

test("explain on another session's ask from an inline board closes it once the letter is written", async ($, on) => {
  const w = world($, on)
  const { ui, key } = await onLedgersAsk(w, INLINE)

  await pressExplain(ui, key)

  expect(repliesIn(w, LETTERS)).toMatchObject([{ item: 'k3', verdict: 'explain' }])
  expect(w.panes.has('sitrep')).toBe(false)
})

test("explain on an ask Claude closed before the board read it sends nothing: the toast says why, and it stays in Ready to send saying so", async ($, on) => {
  const w = world($, on)
  const { ledger, ui, key } = await onLedgersAsk(w)

  ledger.write(resolve('k3', 'Went another way'))
  await pressExplain(ui, key)

  expect(w.files.has(LETTERS), 'no letter written').toBe(false)
  expect(w.toasts).toContain(
    'Nothing to send: the items replied to are answered or closed already. Your replies are still on the board.',
  )
  expect(w.state.queue).toMatchObject([{ item: 'k3', verdict: 'explain' }])
})

test("explain pressed while Lee writes a comment on another ask leaves the prompt's mode standing", async ($, on) => {
  const w = world($, on)
  const { ids, ui } = await asking(w, { asks: reviewRounds(2) })
  const [first = '', second = ''] = ids

  await openAsk(w, ui, w.item(first))
  await ui.press({ key: `comment:${w.item(first)}` })

  const mode = w.state.answering

  expect(mode).toMatchObject({ item: first, as: 'comment' })

  await openAsk(w, ui, w.item(second))
  await pressExplain(ui, w.item(second))

  expect(w.submitted).toEqual([explaining('Review round 2')])
  expect(w.state.answering).toEqual(mode)
})
