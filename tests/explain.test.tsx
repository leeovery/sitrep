/**
 * `? explain` on the pane: after `✕ ignore` on every ask waiting on Lee, and
 * sent at once, on its own, the rest of Ready to send left queued. For this
 * session it is a send of its own, sealed as any send is, the ask's buttons
 * giving way while it is; for another session's ask it goes into that
 * session's inbox, the ask's answers staying. A press never leaves an
 * explain in Ready to send: one that goes nowhere leaves it, saying why.
 */
import { expect, test, tier } from './kit'
import { parseEntries, sessionPaths } from '../core'
import { AROUND_MS } from '../hooks/around'
import { WATCH_MS } from '../hooks/window'
import { CONTROLS, readyHeading, readyRows, rowsOf } from './drawn'
import {
  CLOSES,
  EXPLAINS,
  LEDGER,
  MIN,
  PLUGIN_VERSION,
  PROJECT,
  REVIEW,
  reviewRound,
  reviewRounds,
  ROOT,
  SENDER,
  THEMES,
  W1,
  W2,
} from './data'
import { adds } from './answers'
import { delivered, file, reply, resolve, yesAsk } from './lines'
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

/** Themes' inbox file this window writes. */
const THEME_LETTERS = sessionPaths(ROOT, PROJECT.key, THEMES.id).letters(W1)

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

/** The ledger's window beating, attached now, on `version`, this sitrep's unless told: one on an older sitrep cannot read an explain. */
const ledgerBeats = (w: World, version = PLUGIN_VERSION) => {
  const now = w.clock.now()

  w.beat(LEDGER.id, { writer: W2, attachedAt: now, seenAt: now, version })
}

/** The ledger, open in another window, with an ask of its own, and the board on its project's view, its ask opened, a minute on. */
const onLedgersAsk = async (w: World, props = DOCKED) => {
  const ledger = w.elsewhere(LEDGER)

  ledger.write(yesAsk('k3', 'Review the ledger schema'))
  await w.begin()
  await w.clock.advance(MIN)
  ledgerBeats(w)

  const ui = await w.opened(props)
  const key = `${LEDGER.id}:k3`

  await toProject(ui)
  await ui.press({ key: `pick:${key}` })

  return { ledger, ui, key }
}

/** The toasts saying an explain went nowhere. */
const notExplained = (w: World) => w.toasts.filter(toast => toast.startsWith('Not explained'))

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
    ...CONTROLS,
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


test("explain on another session's ask goes into its inbox at once, its group lingering in Ready to send; the ask keeps its answers and Snooze, only `? explain` giving way until Claude there has it", async ($, on) => {
  const w = world($, on)
  const { ledger, ui, key } = await onLedgersAsk(w)

  await pressExplain(ui, key)

  const [letter] = repliesIn(w, LETTERS)

  expect(letter).toMatchObject({ item: 'k3', verdict: 'explain' })
  expect(w.state.queue).toEqual([])
  expect(w.submitted, "nothing for this session's Claude").toEqual([])
  expect(w.toasts).toEqual([
    "Explain sent to Invoice ledger: Claude explains it in that session's window.",
  ])
  expect(await ui.find({ type: 'Text', text: 'to Invoice ledger' })).toBeDefined()
  expect(rowsOf(await ui.find({ key: `ask:${key}` })).slice(0, 3)).toEqual([
    '● Invoice ledger: Review the ledger schema 1m',
    '└ ? explain · on its way',
    '  [ ✓ Approve ] [ ✎ comment ] [ ✕ ignore ] [ snooze ]',
  ])
  expect(await ui.find({ key: `explain:${key}` }), 'no second explain').toBeUndefined()

  ledger.write(delivered(letter?.id ?? ''))
  ledgerBeats(w)
  await w.clock.advance(AROUND_MS)

  expect(await ui.find({ type: 'Text', text: '· delivered just now' })).toBeDefined()
  expect(await ui.find({ key: `explain:${key}` }), 'explain offered again').toBeDefined()
})

test("Lee's explain from the notch on its way to this session's ask leaves its answers and Snooze, only `? explain` giving way", async ($, on) => {
  const w = world($, on)
  const { paths, id, ui } = await asking(w)
  const key = w.item(id)

  await w.turnStarts('Carry on.')
  w.put(paths.letters(SENDER), file([w.clock.now(), reply('e1', id, 'explain')]))
  await w.clock.advance(2 * WATCH_MS)

  expect(w.flights()).toMatchObject([{ source: 'inbox', isHeld: true }])
  expect(rowsOf(await ui.find({ key: `ask:${key}` })).slice(1, 3)).toEqual([
    '└ ? explain · on its way',
    '  [ ✓ Approve ] [ ✎ comment ] [ ✕ ignore ] [ snooze ]',
  ])
})

test("explain on another session's ask sends it alone: replies queued to a third session and to this one stay queued, no letter or prompt for them", async ($, on) => {
  const w = world($, on)
  const ledger = w.elsewhere(LEDGER)
  const themes = w.elsewhere(THEMES)

  ledger.write(yesAsk('k3', 'Review the ledger schema'))
  themes.write(yesAsk('k4', 'Pick the dark palette', 'Done'))
  await w.begin()

  const own = await asked(w, REVIEW)

  await w.clock.advance(MIN)
  ledgerBeats(w)

  const ui = await w.opened()

  await toProject(ui)

  for (const key of [`${THEMES.id}:k4`, w.item(own)]) {
    await ui.press({ key: `pick:${key}` })
    await ui.press({ key: `yes:${key}` })
  }

  await ui.press({ key: `pick:${LEDGER.id}:k3` })
  await pressExplain(ui, `${LEDGER.id}:k3`)

  expect(repliesIn(w, LETTERS)).toMatchObject([{ item: 'k3', verdict: 'explain' }])
  expect(w.files.has(THEME_LETTERS), 'no letter to the third session').toBe(false)
  expect(w.submitted, 'no prompt for this session').toEqual([])
  expect(w.state.queue?.map(({ session, item, verdict }) => [session, item, verdict])).toEqual([
    [THEMES.id, 'k4', 'yes'],
    [w.state.attachment?.session, own, 'yes'],
  ])
})

test("explain on an inline board for another session's ask closes it once the letter is written", async ($, on) => {
  const w = world($, on)
  const { ui, key } = await onLedgersAsk(w, INLINE)

  await pressExplain(ui, key)

  expect(repliesIn(w, LETTERS)).toMatchObject([{ item: 'k3', verdict: 'explain' }])
  expect(w.panes.has('sitrep')).toBe(false)
})

test('explain on an ask Claude closed before the board read it sends nothing, and leaves nothing in Ready to send: the toast says why', async ($, on) => {
  const w = world($, on)
  const { ledger, ui, key } = await onLedgersAsk(w)

  ledger.write(resolve('k3', 'Went another way'))
  await pressExplain(ui, key)

  expect(w.files.has(LETTERS), 'no letter written').toBe(false)
  expect(w.toasts).toEqual(['Not explained: Claude closed that ask.'])
  expect(w.state.queue).toEqual([])
})

test("explain pressed while the inbox's message is in flight claims nothing behind it: it leaves Ready to send, the replies queued before it stay, and the toast says to press again", async ($, on) => {
  const w = world($, on)
  const { paths, ids, ui } = await asking(w, { asks: reviewRounds(3) })
  const [first = '', second = '', third = ''] = ids

  await w.turnStarts('Carry on.')
  w.put(paths.letters(SENDER), file([w.clock.now(), reply('r1', first, 'yes')]))
  await w.clock.advance(2 * WATCH_MS)
  expect(w.flights()).toMatchObject([{ source: 'inbox', isHeld: true }])

  await openAsk(w, ui, w.item(second))
  await pressYes(ui, w.item(second))
  await openAsk(w, ui, w.item(third))
  await pressExplain(ui, w.item(third))

  expect(notExplained(w)).toEqual([
    'Not explained: replies from another session are going in first. Press explain again once they are in.',
  ])
  expect(w.state.queue?.map(({ item, verdict }) => [item, verdict])).toEqual([[second, 'yes']])
  expect(w.flights().map(flight => flight.source)).toEqual(['inbox'])
  expect(await ui.find({ key: `explain:${w.item(third)}` }), 'to press again').toBeDefined()
})

test("two quick presses of explain on this session's ask claim one send, which goes in once, and say nothing of the second", async ($, on) => {
  const w = world($, on)
  const { id, ui } = await asking(w, { asks: [reviewRound(1)] })
  const key = w.item(id)

  await w.turnStarts('Carry on.')
  await Promise.all([
    ui.press({ key: `explain:${key}` }),
    ui.press({ key: `explain:${key}` }),
  ])

  expect(w.flights().map(({ replies }) => replies.map(each => each.item))).toEqual([[id]])
  expect(w.state.queue?.map(({ item, verdict }) => [item, verdict])).toEqual([[id, 'explain']])
  expect(notExplained(w)).toEqual([])

  await turnSettled(w)

  expect(w.submitted).toEqual([explaining('Review round 1')])
})

test("two quick presses of explain on another session's ask write one letter, leave nothing in Ready to send, and say nothing of the second", async ($, on) => {
  const w = world($, on)
  const { ui, key } = await onLedgersAsk(w)

  await Promise.all([
    ui.press({ key: `explain:${key}` }),
    ui.press({ key: `explain:${key}` }),
  ])

  expect(repliesIn(w, LETTERS)).toMatchObject([{ item: 'k3', verdict: 'explain' }])
  expect(w.state.queue).toEqual([])
  expect(notExplained(w)).toEqual([])
})

test("explain pressed on a frame drawn before the board read Lee's explain from the notch does nothing, and says nothing", async ($, on) => {
  const w = world($, on)
  const { ui, key } = await onLedgersAsk(w)
  const inbox = sessionPaths(ROOT, PROJECT.key, LEDGER.id).letters(SENDER)

  w.put(inbox, file([w.clock.now(), reply('e1', 'k3', 'explain')]))
  await pressExplain(ui, key)

  expect(w.files.has(LETTERS), 'no letter of this window').toBe(false)
  expect(w.state.queue ?? [], 'nothing queued').toEqual([])
  expect(notExplained(w)).toEqual([])
})

test("explain pressed together with the ask's yes never loses the yes, nor sends it: it stays queued for Lee's send", async ($, on) => {
  const w = world($, on)
  const { id, ui } = await asking(w)
  const key = w.item(id)

  await Promise.all([ui.press({ key: `yes:${key}` }), ui.press({ key: `explain:${key}` })])
  await w.clock.settle()

  expect(w.state.queue?.map(({ item, verdict }) => [item, verdict])).toEqual([[id, 'yes']])
  expect(w.submitted.filter(text => text.includes('→ Approve'))).toEqual([])
})

test("an explain taken back, while another of Lee's to the ask is on its way from the notch, says it is not sent, and send offers nothing", async ($, on) => {
  const w = world($, on)
  const { paths, id, ui } = await asking(w, { asks: [reviewRound(1)] })
  const key = w.item(id)

  await w.turnStarts('Carry on.')
  await pressExplain(ui, key)
  await ui.press({ key: w.takeBack() })
  w.put(paths.letters(SENDER), file([w.clock.now(), reply('e1', id, 'explain')]))
  await w.clock.advance(2 * WATCH_MS)

  expect(w.flights()).toMatchObject([{ source: 'inbox', isHeld: true }])
  expect(rowsOf(await ui.find({ key: `ask:${key}` })).slice(0, 2)).toEqual([
    '● Review round 1 now',
    '└ ? explain · not sent: an explain is on its way ↺ undo',
  ])
  expect(await ui.find({ key: 'send' })).toBeUndefined()
})

test("explain pressed while Lee writes a comment on another ask leaves the prompt's mode standing, with nothing queued", async ($, on) => {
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
  expect(w.state.queue, "nothing queued, the mode's ask's least of all").toEqual([])
})

test("explain on another session's ask whose delivering window runs an older sitrep writes nothing, and says to reload it", async ($, on) => {
  const w = world($, on)
  const { ui, key } = await onLedgersAsk(w)

  await w.clock.advance(AROUND_MS)
  ledgerBeats(w, '0.1.0')
  await pressExplain(ui, key)

  expect(w.files.has(LETTERS), 'no letter written').toBe(false)
  expect(w.state.queue ?? []).toEqual([])
  expect(notExplained(w)).toEqual([
    'Not explained: a window holding this session runs an older sitrep: run /reload-plugins in it first.',
  ])
})

test("explain on another session's ask, pressed while Lee has stopped Claude's turn, leaves the send held for this session held", async ($, on) => {
  const w = world($, on)
  const ledger = w.elsewhere(LEDGER)
  const own = `From the board:\n- ${REVIEW.title} → Approve${CLOSES}`

  ledger.write(yesAsk('k3', 'Review the ledger schema'))
  await w.begin()

  const posted = await asked(w, REVIEW)

  await w.clock.advance(MIN)
  ledgerBeats(w)

  const ui = await w.opened()

  await pressYes(ui, w.item(posted))
  await w.turnStarts('Carry on.')
  await ui.press({ key: 'send' })
  w.dropPrompts('the session was stopped and nobody has sent input since')
  await turnSettled(w, { isAborted: true })
  expect(w.state.stopped).toBe(true)

  w.dropPrompts()
  await toProject(ui)
  await ui.press({ key: `pick:${LEDGER.id}:k3` })
  await pressExplain(ui, `${LEDGER.id}:k3`)
  await w.clock.settle()

  expect(repliesIn(w, LETTERS)).toMatchObject([{ item: 'k3', verdict: 'explain' }])
  expect(w.submitted, 'only the refused one').toEqual([own])
  expect(w.state.stopped).toBe(true)
  expect(w.flights()).toMatchObject([{ source: 'send', isHeld: true }])
})

test('an explain whose send Claude Code refuses leaves Ready to send, the toast saying why, with no word of replies left on the board', async ($, on) => {
  const w = world($, on)
  const { id, ui } = await asking(w)

  w.dropPrompts('the session is closing')
  await pressExplain(ui, w.item(id))

  expect(w.state.inFlight).toBeNull()
  expect(w.state.queue).toEqual([])
  expect(w.toasts.filter(toast => toast.startsWith('Not'))).toEqual([
    'Not explained: the session is closing.',
  ])
})

test('a send Claude Code refuses lets the explain held behind it go as well: the explain leaves Ready to send, the other replies come back', async ($, on) => {
  const w = world($, on)
  const { ids, ui } = await approvedFirst(w)
  const [first = '', second = ''] = ids

  await w.turnStarts('Carry on.')
  await ui.press({ key: 'send' })
  await openAsk(w, ui, w.item(second))
  await pressExplain(ui, w.item(second))
  w.dropPrompts('the session is closing')
  await turnSettled(w)

  expect(w.flights()).toEqual([])
  expect(w.state.queue?.map(({ item, verdict }) => [item, verdict])).toEqual([[first, 'yes']])
  expect(w.toasts.filter(toast => toast.startsWith('Not'))).toEqual([
    'Not sent: the session is closing. Your replies are still on the board.',
    'Not explained: the session is closing.',
  ])
})

test('explain sends alone: a comment added on no item stays in Ready to send with the rest', async ($, on) => {
  const w = world($, on)
  const { ids, ui } = await approvedFirst(w)
  const [, second = ''] = ids

  await adds(w, $, ui, 'Keep the copy short')
  await openAsk(w, ui, w.item(second))
  await pressExplain(ui, w.item(second))

  expect(w.submitted).toEqual([explaining('Review round 2')])
  expect(w.state.queue).toMatchObject([
    { item: ids[0], verdict: 'yes' },
    { verdict: 'added', note: 'Keep the copy short' },
  ])
})
