/**
 * Lee's three presses on a briefing, from the board. Brief me goes as an
 * explain does: at once, on its own, the rest of Ready to send left queued,
 * to this session's Claude or into another session's inbox, and one that
 * goes nowhere leaves Ready to send, saying why; but it is an answer, which
 * bars the other two while on its way and closes the briefing once Claude
 * has it. Seen it and ignore close one at the press, in this window's own
 * file, with nothing sent to Claude, and Resolved brings back any closed. And a
 * briefing landing calls for nothing: no toast, no pulse, no move.
 */
import { expect, test, tier } from './kit'
import { parseEntries, sessionPaths, type Body } from '../core'
import { AROUND_MS } from '../hooks/around'
import { WATCH_MS } from '../hooks/window'
import {
  briefMe,
  CLOSES,
  ELSEWHERE,
  LANDED,
  LEDGER,
  MIN,
  PLUGIN_VERSION,
  PROJECT,
  REF,
  REVIEW,
  ROOT,
  SENDER,
  W1,
  W2,
} from './data'
import { CONTROLS, readyHeading, readyRows, rowsOf } from './drawn'
import {
  briefing,
  delivered,
  drop,
  file,
  finish,
  markSeen,
  moveTo,
  reply,
  resolve,
  snoozeSession,
  type Line,
} from './lines'
import {
  asked,
  DOCKED,
  INLINE,
  kindsIn,
  landedHere,
  openAsk,
  pressYes,
  PROMPT,
  toProject,
  turnSettled,
  world,
  type Board,
  type World,
} from './world'

tier('user')

/** The line under a send held for Claude's turn, its take-back beside it. */
const HELD = "⧗ Goes in after Claude's current step. ↺ take back"

/** An opened briefing's buttons, as drawn. */
const BUTTONS = '  [ Brief me ] [ Seen it ] [ ✕ ignore ]'

/** The ledger's files: this window's inbox file there, and its own. */
const LEDGERS = sessionPaths(ROOT, PROJECT.key, LEDGER.id)
const LETTERS = LEDGERS.letters(W1)

/** This session with a briefing landed in it, then `bodies` (`landedHere`), and the board drawn with that briefing opened. */
const onBriefing = async (
  w: World,
  { bodies = [], props = DOCKED }: { bodies?: Body[]; props?: typeof DOCKED } = {},
) => {
  const { paths, write } = await landedHere(w, ...bodies)
  const ui = await w.opened(props)
  const key = w.item('b1')

  await ui.press({ key: `bpick:${key}` })

  return { paths, write, ui, key }
}

/** The ledger's window beating, attached now, on `version`, this sitrep's unless told. */
const ledgerBeats = (w: World, version = PLUGIN_VERSION) => {
  const now = w.clock.now()

  w.beat(LEDGER.id, { writer: W2, attachedAt: now, seenAt: now, version })
}

/** The ledger with a briefing of its own, open in another window unless told, and the board on its project's view, that briefing opened, a minute on. */
const onLedgers = async (w: World, { isOpen = true }: { isOpen?: boolean } = {}) => {
  const ledger = w.elsewhere(LEDGER)

  ledger.write(briefing('b1', 'The ledger balances'))
  await w.begin()
  await w.clock.advance(MIN)

  if (isOpen) {
    ledgerBeats(w)
  }

  const ui = await w.opened()
  const key = `${LEDGER.id}:b1`

  await toProject(ui)
  await ui.press({ key: `bpick:${key}` })

  return { ledger, ui, key }
}

/** The rows a briefing is drawn on, by its address; none once the section no longer lists it. */
const rowsAt = async (ui: Board, key: string) => rowsOf(await ui.find({ key: `briefing:${key}` }))

/** How a briefing of the held session stands, as its board has it. */
const stateOf = (w: World, id = 'b1') =>
  w.state.board?.briefings?.find(each => each.id === id)?.state

/** The toasts saying something went nowhere. */
const refusals = (w: World) => w.toasts.filter(toast => toast.startsWith('Not '))

/** What a file holds, without the ids and times its lines drew. */
const linesIn = (w: World, path: string) =>
  parseEntries(w.text(path)).map(line => ('item' in line ? [line.type, line.item] : [line.type]))

test("Brief me sends at once, on its own, to an idle Claude: it goes straight in, the approval queued before it stays for Lee's next send, and the briefing closes, leaving the section for Resolved", async ($, on) => {
  const w = world($, on)
  const { paths, ui, key } = await onBriefing(w)
  const id = await asked(w, REVIEW)

  await pressYes(ui, w.item(id))
  await ui.press({ key: `bpick:${key}` })
  await ui.press({ key: `brief:${key}` })

  expect(w.submitted).toEqual([briefMe()])
  expect(kindsIn(w, paths.log(W1))).toEqual(['ask', 'reply', 'delivered'])
  expect(w.state.queue, 'the approval still queued').toMatchObject([{ item: id, verdict: 'yes' }])
  expect(stateOf(w)).toBe('briefed')
  expect(await ui.find({ key: 'block:briefings' }), 'none left waiting').toBeUndefined()
  expect(await ui.find({ key: `resolved:${key}`, text: `${LANDED} · briefed` })).toBeDefined()

  await ui.press({ key: 'send' })
  await w.turnStarts(briefMe())
  await turnSettled(w)

  expect(w.submitted.at(-1)).toBe(`From the board:\n- ${REVIEW.title} → Approve${CLOSES}`)
})

test("Brief me pressed mid-turn is sealed as any send: held for Claude's current step with its take-back, its buttons given way, and counted on Lee no more; it goes once the turn ends", async ($, on) => {
  const w = world($, on)
  const { ui, key } = await onBriefing(w)
  const band = await w.band()

  expect(await band.find({ key: 'band:briefings', text: '1 briefing' })).toBeDefined()

  await w.turnStarts('Carry on.')
  await ui.press({ key: `brief:${key}` })
  await w.clock.advance(WATCH_MS)

  expect(w.submitted).toEqual([])
  expect(await readyRows(ui)).toEqual([
    readyHeading(1),
    '',
    'on its way to this session',
    LANDED,
    '└ brief me',
    HELD,
  ])
  expect(await rowsAt(ui, key)).toEqual([
    '● Load test results landed now',
    '├ see docs/load-test.md',
    '└ brief me · on its way',
  ])
  expect(await ui.find({ key: 'block:briefings', text: 'none waiting' })).toBeDefined()
  expect(await band.find({ key: 'band:briefings' }), 'counted nowhere').toBeUndefined()

  await turnSettled(w)

  expect(w.submitted).toEqual([briefMe()])
  expect(stateOf(w)).toBe('briefed')
})

test('a Brief me taken back rests in Ready to send under its briefing, with its ✕ and no ✎; taken out, the buttons are back; sent, it goes', async ($, on) => {
  const w = world($, on)
  const { ui, key } = await onBriefing(w)
  const takenBack = async () => {
    await ui.press({ key: `brief:${key}` })
    await ui.press({ key: w.takeBack() })
  }

  await w.turnStarts('Carry on.')
  await takenBack()

  expect(w.state.inFlight).toBeNull()
  expect(await readyRows(ui)).toEqual([
    readyHeading(1),
    '',
    'to this session',
    `${LANDED} ✕`,
    '└ brief me',
    ...CONTROLS,
  ])
  expect((await rowsAt(ui, key)).at(-1)).toBe('└ brief me · not sent yet ↺ undo')
  expect(await ui.find({ key: `rewrite:${key}` }), 'no words to edit').toBeUndefined()

  await ui.press({ key: `undo:${key}` })
  expect((await rowsAt(ui, key)).at(-1)).toBe(BUTTONS)

  await takenBack()
  await ui.press({ key: 'send' })
  await turnSettled(w)

  expect(w.submitted).toEqual([briefMe()])
})

test('Brief me on an inline board closes it once claimed, so Lee sees the chat', async ($, on) => {
  const w = world($, on)
  const { ui, key } = await onBriefing(w, { props: INLINE })

  await ui.press({ key: `brief:${key}` })

  expect(w.submitted).toEqual([briefMe()])
  expect(w.panes.has('sitrep')).toBe(false)
})

test("Brief me on another session's briefing goes into its inbox at once, a toast saying so, and every button gives way until Claude there has it", async ($, on) => {
  const w = world($, on)
  const { ledger, ui, key } = await onLedgers(w)

  await ui.press({ key: `brief:${key}` })

  const [letter] = parseEntries(w.text(LETTERS))

  expect(letter).toMatchObject({ type: 'reply', item: 'b1', verdict: 'brief' })
  expect(w.submitted, "nothing for this session's Claude").toEqual([])
  expect(w.state.queue).toEqual([])
  expect(w.toasts).toEqual([
    "Brief me sent to Invoice ledger: Claude will brief you in that session's chat.",
  ])
  expect((await rowsAt(ui, key)).slice(1)).toEqual([
    '├ see docs/load-test.md',
    '└ brief me · on its way',
  ])

  ledger.write(delivered(letter?.type === 'reply' ? letter.id : ''))
  ledgerBeats(w)
  await w.clock.advance(AROUND_MS)

  expect(await rowsAt(ui, key)).toEqual([])
})

test("Brief me on a briefing whose session no window has open says it comes once that session is carried on, as Ready to send has it waiting", async ($, on) => {
  const w = world($, on)
  const { ui, key } = await onLedgers(w, { isOpen: false })

  await ui.press({ key: `brief:${key}` })

  expect(linesIn(w, LETTERS)).toEqual([['reply', 'b1']])
  expect(w.toasts).toEqual([
    'Brief me sent to Invoice ledger: Claude will brief you once that session is carried on.',
  ])
  expect(await readyRows(ui)).toContainEqual(expect.stringContaining('goes in when it reopens'))
})

test("two quick presses of Brief me on another session's briefing write one letter, and say nothing of the second", async ($, on) => {
  const w = world($, on)
  const { ui, key } = await onLedgers(w)

  await Promise.all([ui.press({ key: `brief:${key}` }), ui.press({ key: `brief:${key}` })])

  expect(linesIn(w, LETTERS)).toEqual([['reply', 'b1']])
  expect(w.state.queue).toEqual([])
  expect(refusals(w)).toEqual([])
})

test("Brief me is refused, in Explain's words, while the window that would deliver it runs an older sitrep: nothing written", async ($, on) => {
  const w = world($, on)
  const { ui, key } = await onLedgers(w)

  await w.clock.advance(AROUND_MS)
  ledgerBeats(w, '0.1.0')
  await ui.press({ key: `brief:${key}` })

  expect(w.files.has(LETTERS)).toBe(false)
  expect(w.state.queue ?? []).toEqual([])
  expect(refusals(w)).toEqual([
    'Not briefed: a window holding this session runs an older sitrep: run /reload-plugins in it first.',
  ])
})

const CLOSED_FIRST: readonly [how: string, line: Body, why: string][] = [
  ['Claude closed', resolve('b1'), 'Claude closed it already.'],
  ['Lee marked seen elsewhere', markSeen('b1'), 'you marked it seen already.'],
  ['Lee ignored elsewhere', drop('b1'), 'you ignored it already.'],
  ['whose session was finished', finish('claude'), 'its session is finished.'],
]

for (const [how, line, why] of CLOSED_FIRST) {
  test(`Brief me on a briefing ${how} before the board read it sends nothing, leaves nothing in Ready to send, and says why`, async ($, on) => {
    const w = world($, on)
    const { ledger, ui, key } = await onLedgers(w)

    ledger.write(line)
    await ui.press({ key: `brief:${key}` })

    expect(w.files.has(LETTERS)).toBe(false)
    expect(w.state.queue).toEqual([])
    expect(refusals(w)).toEqual([`Not briefed: ${why}`])
  })
}

test('Brief me on a briefing whose session was moved to another project before the board read it reaches that session all the same', async ($, on) => {
  const w = world($, on)
  const { ledger, ui, key } = await onLedgers(w)

  ledger.write(moveTo(ELSEWHERE.key))
  await ui.press({ key: `brief:${key}` })

  expect(linesIn(w, LETTERS)).toEqual([['reply', 'b1']])
  expect(w.state.queue).toEqual([])
  expect(refusals(w)).toEqual([])
})

test("Brief me pressed while the inbox's message is in flight claims nothing behind it: it leaves Ready to send, its buttons back, and the toast says to press again", async ($, on) => {
  const w = world($, on)
  const { paths, ui, key } = await onBriefing(w)
  const id = await asked(w, REVIEW)

  await w.turnStarts('Carry on.')
  w.put(paths.letters(SENDER), file([w.clock.now(), reply('r1', id, 'yes')]))
  await w.clock.advance(2 * WATCH_MS)
  expect(w.flights()).toMatchObject([{ source: 'inbox', isHeld: true }])

  await ui.press({ key: `bpick:${key}` })
  await ui.press({ key: `brief:${key}` })

  expect(refusals(w)).toEqual([
    'Not briefed: replies from another session are going in first. Press Brief me again once they are in.',
  ])
  expect(w.state.queue).toEqual([])
  expect((await rowsAt(ui, key)).at(-1)).toBe(BUTTONS)
})

test('a send Claude Code refuses lets a Brief me and an explain held behind it go as well, each saying why: both leave Ready to send, the other reply comes back', async ($, on) => {
  const w = world($, on)
  const { ui, key } = await onBriefing(w)
  const first = await asked(w, { ...REVIEW, title: 'Review round 1' })
  const second = await asked(w, { ...REVIEW, title: 'Review round 2' })

  await w.turnStarts('Carry on.')
  await openAsk(w, ui, w.item(first))
  await pressYes(ui, w.item(first))
  await ui.press({ key: 'send' })
  await openAsk(w, ui, w.item(second))
  await ui.press({ key: `explain:${w.item(second)}` })
  await ui.press({ key: `bpick:${key}` })
  await ui.press({ key: `brief:${key}` })
  expect(w.flights()).toHaveLength(3)

  w.dropPrompts('the session is closing')
  await turnSettled(w)

  expect(w.flights()).toEqual([])
  expect(w.state.queue?.map(({ item, verdict }) => [item, verdict])).toEqual([[first, 'yes']])
  expect(refusals(w)).toEqual([
    'Not sent: the session is closing. Your replies are still on the board.',
    'Not explained: the session is closing.',
    'Not briefed: the session is closing.',
  ])
  expect(stateOf(w), 'waiting still').toBe('waiting')
})

test("a Brief me taken back, while another of Lee's is on its way from the notch, says so, and send offers nothing", async ($, on) => {
  const w = world($, on)
  const { paths, ui, key } = await onBriefing(w)

  await w.turnStarts('Carry on.')
  await ui.press({ key: `brief:${key}` })
  await ui.press({ key: w.takeBack() })
  w.put(paths.letters(SENDER), file([w.clock.now(), reply('r1', 'b1', 'brief')]))
  await w.clock.advance(2 * WATCH_MS)

  expect((await rowsAt(ui, key)).at(-1)).toBe(
    '└ brief me · not sent: a Brief me is on its way ↺ undo',
  )
  expect(await ui.find({ key: 'send' })).toBeUndefined()
})

test('a Brief me held as the conversation ends for a resume is let go, back in Ready to send as a take-back leaves it, the briefing waiting still', async ($, on) => {
  const w = world($, on)
  const { ui, key } = await onBriefing(w)

  await w.turnStarts('Carry on.')
  await ui.press({ key: `brief:${key}` })
  await $.session.end({ reason: 'resume', sessionId: W1, resume: { id: W1 } })
  await w.clock.advance(2 * WATCH_MS)

  expect(w.state.inFlight).toBeNull()
  expect(w.submitted).toEqual([])
  expect(w.state.queue).toMatchObject([{ item: 'b1', verdict: 'brief' }])
  expect(refusals(w)).toEqual([])
})

test('a Brief me held as a /clear ends the conversation goes into the next, and closes its briefing once', async ($, on) => {
  const w = world($, on)
  const { paths, ui, key } = await onBriefing(w)

  await w.turnStarts('Carry on.')
  await ui.press({ key: `brief:${key}` })
  await $.session.end({ reason: 'clear', sessionId: W1, resume: { id: W1 } })
  await w.clock.settle()

  expect(w.submitted).toEqual([briefMe()])
  expect(w.state.inFlight).toBeNull()
  expect(w.state.queue).toEqual([])
  expect(linesIn(w, paths.log(W1))).toEqual([['reply', 'b1'], ['delivered']])
})

const SECONDS = [
  ['a Brief me', ['brief']],
  ['an explain', ['explain']],
  ['an explain or a Brief me', ['explain', 'brief']],
] as const

for (const [named, verdicts] of SECONDS) {
  test(`send, where all it holds has one like it on its way from the notch, written since the board's look, names what was left: ${named}`, async ($, on) => {
    const w = world($, on)
    const { paths, ui, key } = await onBriefing(w)
    const id = await asked(w, REVIEW)
    const at = { brief: key, explain: w.item(id) }
    const letters = verdicts.map((verdict, i): Line => [
      w.clock.now(),
      reply(`r${i}`, { brief: 'b1', explain: id }[verdict], verdict),
    ])

    await w.turnStarts('Carry on.')
    for (const verdict of verdicts) {
      if (w.state.pane?.selected !== at[verdict]) {
        await ui.press({ key: `${{ brief: 'bpick', explain: 'pick' }[verdict]}:${at[verdict]}` })
      }
      await ui.press({ key: `${verdict}:${at[verdict]}` })
      await ui.press({ key: w.takeBack() })
    }
    w.put(paths.letters(SENDER), file(...letters))
    await ui.press({ key: 'send' })

    expect(w.toasts.filter(toast => toast.startsWith('Nothing to send'))).toEqual([
      `Nothing to send: the items replied to have ${named} on its way already. Your replies are still on the board.`,
    ])
  })
}

test("a Brief me taken back, its briefing given Claude by another of Lee's since, says so of a briefing in Ready to send, not of an ask", async ($, on) => {
  const w = world($, on)
  const { write, ui, key } = await onBriefing(w)

  await w.turnStarts('Carry on.')
  await ui.press({ key: `brief:${key}` })
  await ui.press({ key: w.takeBack() })
  write(reply('r1', 'b1', 'brief'), delivered('r1'))
  await w.clock.advance(2 * WATCH_MS)

  expect(await readyRows(ui)).toContain('└ brief me · not sent: Claude has one already')
})

test("a briefing Lee ignores elsewhere says so of his Brief me in Ready to send: one taken back is not sent, one in another session's inbox not delivered", async ($, on) => {
  const w = world($, on)
  const ledger = w.elsewhere(LEDGER)

  ledger.write(briefing('b1', 'The ledger balances'))

  const { write, ui, key } = await onBriefing(w)

  ledgerBeats(w)
  await w.turnStarts('Carry on.')
  await ui.press({ key: `brief:${key}` })
  await ui.press({ key: w.takeBack() })
  await toProject(ui)
  await ui.press({ key: `bpick:${LEDGER.id}:b1` })
  await ui.press({ key: `brief:${LEDGER.id}:b1` })
  expect(linesIn(w, LETTERS)).toEqual([['reply', 'b1']])

  write(drop('b1'))
  ledger.write(drop('b1'))
  await w.clock.advance(AROUND_MS)

  const rows = await readyRows(ui)

  expect(rows).toContain('└ brief me · not sent: you ignored it')
  expect(rows).toContain('└ brief me · not delivered: you ignored it')
})

const AWAY = [
  ['Seen it', 'seen', 'seen', 'seen'],
  ['ignore', 'ignore', 'drop', 'ignored'],
] as const

for (const [name, press, line, state] of AWAY) {
  test(`${name} closes this session's briefing at the press, through the hold: no question, nothing to Claude or Ready to send; Resolved says ${state}, and its press there brings it back as it was`, async ($, on) => {
    const w = world($, on)
    const { paths, ui, key } = await onBriefing(w)

    await ui.press({ key: `${press}:${key}` })

    expect(linesIn(w, paths.log(W1))).toEqual([[line, 'b1']])
    expect(stateOf(w)).toBe(state)
    expect(w.submitted).toEqual([])
    expect(w.state.queue ?? []).toEqual([])
    expect(w.state.pane?.selected).toBeNull()
    expect(await rowsAt(ui, key)).toEqual([])
    expect(w.toasts).toEqual([])

    await ui.press({ key: `resolved:${key}` })
    expect(rowsOf(await ui.find({ key: `closed:${key}` }))).toEqual([
      `● ${LANDED} · ${state} now`,
      '└ see docs/load-test.md',
      '  [ bring it back ]',
    ])

    await ui.press({ key: `back:${key}` })
    expect(linesIn(w, paths.log(W1))).toEqual([
      [line, 'b1'],
      ['reopen', 'b1'],
    ])
    expect(stateOf(w)).toBe('waiting')
    expect(await ui.find({ key: 'block:resolved' })).toBeUndefined()

    await ui.press({ key: `bpick:${key}` })
    expect((await rowsAt(ui, key)).at(-1)).toBe(BUTTONS)
  })

  test(`${name} on another session's briefing is written there, in this window's own file, nothing in its inbox, and it leaves the view`, async ($, on) => {
    const w = world($, on)
    const { ui, key } = await onLedgers(w)

    await ui.press({ key: `${press}:${key}` })

    expect(linesIn(w, LEDGERS.log(W1))).toEqual([[line, 'b1']])
    expect(w.files.has(LETTERS)).toBe(false)
    expect(w.submitted).toEqual([])
    expect(await rowsAt(ui, key)).toEqual([])

    await ui.press({ key: `go:${LEDGER.id}` })
    await ui.press({ key: `resolved:${key}` })
    await ui.press({ key: `back:${key}` })

    expect(linesIn(w, LEDGERS.log(W1))).toEqual([
      [line, 'b1'],
      ['reopen', 'b1'],
    ])
    expect(await rowsAt(ui, key)).toHaveLength(1)
  })

  test(`${name} pressed on a frame drawn before the board read Lee's Brief me from elsewhere writes nothing, and says why`, async ($, on) => {
    const w = world($, on)
    const { ui, key } = await onLedgers(w)

    w.put(LEDGERS.letters(SENDER), file([w.clock.now(), reply('r1', 'b1', 'brief')]))
    await ui.press({ key: `${press}:${key}` })

    expect(w.files.has(LEDGERS.log(W1))).toBe(false)
    expect(refusals(w)).toEqual([
      `${press === 'seen' ? 'Not marked seen' : 'Not ignored'}: your Brief me for it is on its way to Claude.`,
    ])
  })
}

const CLOSED_BY_CLAUDE: readonly [how: string, closing: Body[], ending: string][] = [
  ['Claude gave', [reply('r1', 'b1', 'brief'), delivered('r1')], 'briefed'],
  ['Claude resolved', [resolve('b1')], 'resolved by Claude'],
]

for (const [how, closing, ending] of CLOSED_BY_CLAUDE) {
  test(`a briefing ${how} comes back from Resolved as one he put away does: waiting, dated from the press, told to Claude as waiting, and his Brief me goes in again and closes it`, async ($, on) => {
    const w = world($, on)
    const { paths, write, ui, key } = await onBriefing(w)
    const told = async () => (await $.prompt.submit(PROMPT)).context?.[0]

    write(...closing)
    await w.clock.advance(WATCH_MS)
    await told()

    await ui.press({ key: `resolved:${key}` })
    expect(rowsOf(await ui.find({ key: `closed:${key}` }))[0]).toBe(`● ${LANDED} · ${ending} now`)

    await w.clock.advance(MIN)

    const at = w.clock.now()

    await ui.press({ key: `back:${key}` })
    expect(linesIn(w, paths.log(W1))).toEqual([['reopen', 'b1']])
    expect(w.state.board?.briefings).toMatchObject([{ state: 'waiting', openedAt: at }])
    expect(await told()).toContain(`Briefings for the user:\n- b1: ${LANDED}; ref: ${REF}`)

    await w.turnStarts(PROMPT.text)

    const submitted = w.submitted.length

    await ui.press({ key: `bpick:${key}` })
    await ui.press({ key: `brief:${key}` })
    await turnSettled(w)

    expect(w.submitted.slice(submitted)).toEqual([briefMe()])
    expect(stateOf(w)).toBe('briefed')
  })

  test(`a briefing ${how} in another session comes back there, in this window's own file`, async ($, on) => {
    const w = world($, on)
    const { ledger, ui, key } = await onLedgers(w)

    ledger.write(...closing)
    await w.clock.advance(AROUND_MS)
    await ui.press({ key: `go:${LEDGER.id}` })
    await ui.press({ key: `resolved:${key}` })
    await ui.press({ key: `back:${key}` })

    expect(linesIn(w, LEDGERS.log(W1))).toEqual([['reopen', 'b1']])
    expect(await rowsAt(ui, key)).toHaveLength(1)
  })
}

test("Claude reads of one seen from the board with Lee's next prompt, no turn started for it, and its coming back with the one after", async ($, on) => {
  const w = world($, on)
  const { ui, key } = await onBriefing(w)
  const told = async () => (await $.prompt.submit(PROMPT)).context?.[0]

  expect(await told()).toContain(`Briefings for the user:\n- b1: ${LANDED}; ref: ${REF}`)

  const submitted = [...w.submitted]

  await ui.press({ key: `seen:${key}` })
  await w.clock.advance(4 * WATCH_MS)
  expect(w.submitted, 'no turn started').toEqual(submitted)

  const seen = await told()

  expect(seen).toContain(`Briefings the user has seen, the latest first:\n- ${LANDED}`)
  expect(seen).not.toContain('b1')

  await ui.press({ key: `resolved:${key}` })
  await ui.press({ key: `back:${key}` })

  const back = await told()

  expect(back).toContain(`- b1: ${LANDED}`)
  expect(back).not.toContain('Briefings the user has seen')
})

test('a briefing landing brings no toast and no pulse, and opens nothing on the board nor moves it; an ask landing does', async ($, on) => {
  const w = world($, on)
  const { paths } = await w.begin()
  const write = w.writer(paths)
  const ui = await w.opened()
  const quiet = () => [w.toasts.length, w.state.pulse?.frames ?? 0, w.state.pane?.selected ?? null]

  await ui.press({ key: 'tab:all' })

  const place = w.state.pane?.place

  write(briefing('b1', LANDED))
  await w.clock.advance(WATCH_MS)

  expect(stateOf(w)).toBe('waiting')
  expect(quiet()).toEqual([0, 0, null])
  expect(w.state.pane?.place).toEqual(place)

  await asked(w, REVIEW)
  expect(quiet()).not.toEqual([0, 0, null])
})

/** Where the board stands once Lee presses the band's count of briefings, from a project's view. */
const pressedCount = async (w: World, ui: Board) => {
  await toProject(ui)
  await (await w.band()).press({ key: 'band:briefings' })

  return w.state.pane?.place ?? null
}

test("the band's count of briefings opens this session where one waits here", async ($, on) => {
  const w = world($, on)

  const { ui } = await onBriefing(w)

  expect(await pressedCount(w, ui)).toBeNull()
})

test("the band's count of briefings opens All projects where they wait only elsewhere, one here snoozed waiting nowhere", async ($, on) => {
  const w = world($, on)

  w.elsewhere(LEDGER).write(briefing('b1', 'The ledger balances'))

  const { ui } = await onBriefing(w, { bodies: [snoozeSession(undefined)] })

  await w.clock.advance(AROUND_MS)

  expect(await pressedCount(w, ui)).toEqual({ level: 'all' })
})
