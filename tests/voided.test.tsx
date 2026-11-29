/**
 * A message the window holds, judged again on its way (DESIGN.md, "Dropped
 * on the way", under "Ready to send"): at each look and as it goes, a reply
 * the fold has void leaves it, gone from Ready to send with no word, and
 * Claude is never given it. The message is written again from the lines
 * left, and one left with nothing is let go, as a take-back lets it go.
 */
import type { RenderPropsOf } from 'claude-code'
import { expect, test, tier } from './kit'
import { parseEntries, type SessionPaths } from '../core'
import { CLEAR_AFTER_DROP_MS } from '../hooks/answering'
import { SETTLE_MS } from '../hooks/deliver'
import { WATCH_MS } from '../hooks/window'
import { entered } from './answers'
import { readyHeading, readyRows } from './drawn'
import { CLI, CLOSES, LEAVES_OPEN, MIN, reviewRounds, SENDER, W1, W2, W3 } from './data'
import { drop, file, reopen, reply, resolve, type Line } from './lines'
import {
  asking,
  DOCKED,
  kindsIn,
  openAsk,
  postedId,
  pressYes,
  sendingIn,
  turnEnded,
  turnSettled,
  world,
  writeDoor,
  type Board,
  type World,
} from './world'

tier('user')

type Source = 'send' | 'inbox'

const SOURCES: readonly Source[] = ['send', 'inbox']

/** As long as the watch takes to fold what changed, and the next look to judge it. */
const LOOK = 2 * WATCH_MS

/** The board docked over a window tall enough for Ready to send to list everything here. */
const TALL: RenderPropsOf['Pane'] = { ...DOCKED, scroll: { offset: 0, bodyRows: 60 } }

/** Lee's message carrying his yes to each of these rounds of review. */
const message = (...rounds: number[]) =>
  ['From the board:', ...rounds.map(round => `- Review round ${round} → Approve${CLOSES}`)].join(
    '\n',
  )

/** The rows a send waiting for Claude's turn draws in Ready to send: its heading, each round's reply frozen, and its line. */
const held = (...rounds: number[]) => [
  '',
  'on its way to this session',
  ...rounds.flatMap(round => [`Review round ${round}`, '└ → Approve']),
  "⧗ Waiting for Claude's turn to end. ↺ take back",
]

/** The session begun, Claude asking `count` rounds of review, and the board drawn: a minute on, so no reply lands in the moment its ask was posted. */
const reviewing = async (w: World, count: number) => {
  const at = await asking(w, { asks: reviewRounds(count), props: TALL })

  await w.clock.advance(MIN)

  return at
}

/** Lee approves an ask, opening it first where the board holds it closed. */
const approve = async (w: World, ui: Board, id: string) => {
  if (w.state.pane?.selected !== w.item(id)) {
    await openAsk(w, ui, w.item(id))
  }

  await pressYes(ui, w.item(id))
}

type Holding = Awaited<ReturnType<typeof reviewing>>

/**
 * Lee's yes to each of `count` rounds of review, in a message the window
 * holds for Claude's turn: his send from the board, or the letters another
 * session's window wrote into this one's inbox (`r1`, `r2`, …), taken in.
 */
const holding: Record<Source, (w: World, count?: number) => Promise<Holding>> = {
  send: async (w, count = 1) => {
    const at = await reviewing(w, count)

    for (const id of at.ids) {
      await approve(w, at.ui, id)
    }

    await w.turnStarts('Carry on.')
    await at.ui.press({ key: 'send' })

    return at
  },
  inbox: async (w, count = 1) => {
    const at = await reviewing(w, count)
    const letters = at.ids.map((id, i): Line => [w.clock.now(), reply(`r${i + 1}`, id, 'yes')])

    await w.turnStarts('Carry on.')
    w.put(at.paths.letters(SENDER), file(...letters))
    await w.clock.advance(LOOK)

    return at
  },
}

/** The replies of the window's own lines in the session, by the item each answers, and the replies its marks name. */
const writtenIn = (w: World, paths: SessionPaths) => {
  const lines = parseEntries(w.text(paths.log(W1)))

  return {
    replied: lines.flatMap(line => (line.type === 'reply' ? [line.item] : [])),
    marked: lines.flatMap(line => (line.type === 'delivered' ? line.replies : [])),
  }
}

/** A reply the held session's board holds, by its id: where it stands, and why it is void. */
const standing = (w: World, id: string) => {
  const found = w.state.board?.replies.find(each => each.id === id)

  return { delivery: found?.delivery, voided: found?.voided }
}

for (const source of SOURCES) {
  test(`${source}: Claude closes the ask while the window holds Lee's reply to it: at the next look the reply leaves the message, which, left with nothing, is let go with no word, and nothing goes in`, async ($, on) => {
    const w = world($, on)
    const { paths, id, ui } = await holding[source](w)
    const toasts = [...w.toasts]

    expect(w.flights(), 'held').toMatchObject([{ source, isHeld: true }])

    await w.call('resolve', { item: id, reason: 'Done in the chat' })
    await w.clock.advance(LOOK)

    expect(w.flights(), 'let go at the next look').toEqual([])
    expect(w.state.queue ?? [], 'gone from Ready to send').toEqual([])
    expect(await readyRows(ui), 'nothing left to draw').toEqual([])
    expect(sendingIn(w, paths), 'said no more').toBeUndefined()
    expect(w.toasts, 'with no word').toEqual(toasts)

    await turnSettled(w)
    await w.clock.advance(LOOK)

    expect(w.submitted, 'nothing goes in').toEqual([])
    expect(kindsIn(w, paths.log(W1))).toEqual(['ask', 'resolve'])
  })

  test(`${source}: of two replies held, one to an ask Claude closed meanwhile, only the other goes in, the message written again without the closed one's line, and the mark names only it`, async ($, on) => {
    const w = world($, on)
    const { paths, ids, ui } = await holding[source](w, 2)
    const [first = '', second = ''] = ids

    await w.call('resolve', { item: first, reason: 'Done in the chat' })
    await w.clock.advance(LOOK)

    expect(w.flights(), 'the message, written again').toMatchObject([
      { replies: [{ item: second }], text: message(2), isHeld: true },
    ])

    if (source === 'send') {
      expect(await readyRows(ui), 'the held group draws the other alone').toEqual([
        readyHeading(1),
        ...held(2),
      ])
      expect(w.state.queue?.map(each => each.item)).toEqual([second])
      expect(sendingIn(w, paths)?.map(each => each.replies.map(sent => sent.item))).toEqual([
        [second],
      ])
    }

    await turnSettled(w)

    expect(w.submitted).toEqual([message(2)])

    const written = writtenIn(w, paths)
    const sent = w.state.board?.replies.find(each => each.item === second)?.id

    expect(written.replied, 'the closed one never written down').toEqual(
      source === 'send' ? [second] : [],
    )
    expect(written.marked, 'the mark names only what went').toEqual([sent])
    expect(w.state.queue ?? []).toEqual([])

    if (source === 'inbox') {
      expect(standing(w, 'r1'), "void in the inbox: the sender's box says Claude closed it").toEqual(
        { delivery: 'void', voided: 'resolved' },
      )
    }
  })

  test(`${source}: an ask edited while the window holds Lee's yes to it, so the yes fits it no more, loses the yes at the next look, and waits on Lee with its new buttons`, async ($, on) => {
    const w = world($, on)
    const { paths, id, ui } = await holding[source](w)

    await w.call('edit', { item: id, wants: 'choice', options: ['Now', 'Later'] })
    await w.clock.advance(LOOK)

    expect(w.flights(), 'let go').toEqual([])
    expect(w.state.queue ?? []).toEqual([])
    expect(w.state.board?.waiting, 'waiting on Lee').toBe(1)
    expect(await ui.find({ key: `choose:${w.item(id)}:0` }), 'its new buttons').toBeDefined()

    await turnSettled(w)

    expect(w.submitted).toEqual([])
    expect(writtenIn(w, paths).marked).toEqual([])

    if (source === 'inbox') {
      expect(standing(w, 'r1')).toEqual({ delivery: 'void', voided: 'changed' })
    }
  })
}

/** Lee's own words on his reply to the review, as each is queued: a comment, or a yes with one. */
const WORDED: Record<string, (w: World, ui: Board, id: string) => Promise<unknown>> = {
  'a comment': (w, ui, id) => ui.press({ key: `comment:${w.item(id)}` }),
  'a yes with a comment': async (w, ui, id) => {
    await pressYes(ui, w.item(id))
    await ui.press({ key: `rewrite:${w.item(id)}` })
  },
}

for (const [worded, queue] of Object.entries(WORDED)) {
  test(`send: ${worded} of Lee's to an ask Claude closes while the window holds it is gone as a bare yes is, his words with it, with no word`, async ($, on) => {
    const w = world($, on)
    const { paths, id, ui } = await reviewing(w, 1)

    await queue(w, ui, id)
    await entered(w, $, 'After the copy pass')
    await w.clock.advance(CLEAR_AFTER_DROP_MS)
    expect(w.state.queue, 'his words queued').toMatchObject([{ note: 'After the copy pass' }])

    await w.turnStarts('Carry on.')
    await ui.press({ key: 'send' })

    const toasts = [...w.toasts]

    await w.call('resolve', { item: id, reason: 'Done in the chat' })
    await w.clock.advance(LOOK)

    expect(w.flights()).toEqual([])
    expect(w.state.queue, 'not back in Ready to send').toEqual([])
    expect(w.toasts).toEqual(toasts)

    await turnSettled(w)

    expect(w.submitted).toEqual([])
    expect(kindsIn(w, paths.log(W1))).toEqual(['ask', 'resolve'])
  })
}

test('inbox: the session finished while the window holds its inbox replies: they leave the message, which is let go, nothing goes in, and they stay void in the inbox, unmarked', async ($, on) => {
  const w = world($, on)
  const { paths } = await holding.inbox(w)

  await w.call('finish', { reason: 'All done' })
  await w.clock.advance(LOOK)

  expect(w.flights(), 'let go').toEqual([])

  await turnSettled(w)
  await w.clock.advance(LOOK)

  expect(w.submitted).toEqual([])
  expect(writtenIn(w, paths).marked).toEqual([])
  expect(standing(w, 'r1')).toEqual({ delivery: 'void', voided: 'finished' })
})

test("inbox: of Lee's comment and his yes to one ask, held together, the yes an edit of the ask voids leaves, and the message is written again as one carrying the comment alone, leaving the ask open", async ($, on) => {
  const w = world($, on)
  const { paths, id } = await reviewing(w, 1)
  const comment = `- Review round 1 → comment: “After the copy pass”`

  await w.turnStarts('Carry on.')
  w.put(
    paths.letters(SENDER),
    file(
      [w.clock.now(), reply('r1', id, 'comment', { note: 'After the copy pass' })],
      [w.clock.now(), reply('r2', id, 'yes')],
    ),
  )
  await w.clock.advance(LOOK)

  expect(w.flights(), 'the yes closes the ask').toMatchObject([
    { text: `From the board:\n${comment}\n- Review round 1 → Approve${CLOSES}`, isHeld: true },
  ])

  await w.call('edit', { item: id, wants: 'choice', options: ['Now', 'Later'] })
  await w.clock.advance(LOOK)

  const alone = `From the board:\n${comment}${LEAVES_OPEN}`

  expect(w.flights(), 'the comment alone, leaving the ask open').toMatchObject([
    { replies: [{ id: 'r1' }], text: alone, isHeld: true },
  ])

  await turnSettled(w)

  expect(w.submitted).toEqual([alone])
  expect(writtenIn(w, paths).marked).toEqual(['r1'])
  expect(standing(w, 'r2')).toEqual({ delivery: 'void', voided: 'changed' })
})

for (const [who, writer] of [
  ['the CLI', CLI],
  ['another window', SENDER],
] as const) {
  test(`send: Lee's answer from ${who}, written into the inbox before the claim but read only after it, bars the held yes: it leaves at the next look, and his other answer goes in alone`, async ($, on) => {
    const w = world($, on)
    const { paths, id } = await holding.send(w)
    const claimedAt = w.flights()[0]?.claimedAt ?? 0

    w.put(paths.letters(writer), file([claimedAt - 1, reply('r9', id, 'yes')]))
    await w.clock.advance(LOOK)

    expect(w.flights().filter(each => each.source === 'send'), 'let go').toEqual([])
    expect(w.state.queue).toEqual([])

    await turnSettled(w)
    await w.clock.advance(2 * LOOK)

    expect(w.submitted, 'Claude has one answer').toEqual([message(1)])
    expect(writtenIn(w, paths)).toEqual({ replied: [], marked: ['r9'] })
  })
}

test("send: Lee's answer from elsewhere written after the claim is barred by it: the held yes goes in, and the answer never does", async ($, on) => {
  const w = world($, on)
  const { paths, id } = await holding.send(w)
  const claimedAt = w.flights()[0]?.claimedAt ?? 0

  w.put(paths.letters(CLI), file([claimedAt + 1, reply('r9', id, 'yes')]))
  await w.clock.advance(LOOK)

  expect(w.flights(), 'held still').toMatchObject([{ source: 'send', isHeld: true }])

  await turnSettled(w)
  await w.clock.advance(LOOK)

  expect(w.submitted).toEqual([message(1)])
  expect(writtenIn(w, paths).replied).toEqual([id])
  expect(standing(w, 'r9')).toEqual({ delivery: 'void', voided: 'answered' })
})

test('send: judged again as it goes, with no look between: a close landing in the second before the submit still takes the reply out, and nothing goes in', async ($, on) => {
  const w = world($, on)
  // Every step from the session's start keeps to the looks' beat, so no look
  // comes in the second the message waits: the next is WATCH_MS on.
  const { paths, id } = await holding.send(w)

  await turnEnded(w)
  w.put(paths.log(W2), file([w.clock.now(), resolve(id, 'Done in the other window')]))
  await w.clock.advance(SETTLE_MS)

  expect(w.submitted, 'nothing submitted').toEqual([])
  expect(w.flights(), 'let go').toEqual([])
  expect(w.state.queue).toEqual([])

  await w.clock.advance(LOOK)
  expect(w.submitted).toEqual([])
})

test("send: a log of the session failing to read while the window holds Lee's send drops nothing on that read, though it shows his ask closed and the item he picks up dropped: the look leaves the send whole, and as it goes his yes goes as claimed, his pick-up held back in Ready to send", async ($, on) => {
  const w = world($, on)
  const { paths, id, ui } = await reviewing(w, 1)
  const parked = postedId(await w.call('park', { title: 'Export the ledger as CSV' }))
  const isParked = () => w.state.board?.items.find(each => each.id === parked)?.state

  // Closed in one window's file and opened again in another's, which the read in part leaves out.
  w.put(paths.log(W2), file([w.clock.now(), resolve(id)], [w.clock.now(), drop(parked)]))
  await w.clock.advance(WATCH_MS)
  w.put(paths.log(W3), file([w.clock.now(), reopen(id)], [w.clock.now(), reopen(parked)]))
  await w.clock.advance(LOOK)
  await approve(w, ui, id)
  await ui.press({ key: `ppick:${w.item(parked)}` })
  await ui.press({ key: `pickup:${w.item(parked)}` })
  await w.turnStarts('Carry on.')
  await ui.press({ key: 'send' })

  const sent = w.flights()

  expect(sent, 'held, carrying both').toMatchObject([
    { replies: [{ item: id }, { item: parked, verdict: 'pickup' }], isHeld: true },
  ])

  w.refuseReads(path => path === paths.log(W3))
  w.put(paths.log(W3), w.text(paths.log(W3)))
  await w.clock.advance(LOOK)

  expect(isParked(), 'read in part, the item seems dropped').toBe('dropped')
  expect(w.flights(), 'the look drops nothing').toEqual(sent)
  expect(w.state.queue?.map(each => each.item)).toEqual([id, parked])

  await turnSettled(w)

  expect(w.submitted, 'the yes goes as claimed, alone').toEqual([message(1)])
  expect(writtenIn(w, paths).replied).toEqual([id])
  expect(
    w.state.queue?.map(each => [each.item, each.verdict]),
    'the pick-up held back in Ready to send',
  ).toEqual([[parked, 'pickup']])

  w.refuseReads()
  await w.clock.advance(LOOK)

  expect(isParked(), 'read whole, parked all along').toBe('parked')
})

test('send: a message submitted is Claude Code’s and goes as it is: a look after its ask closed takes nothing out, and its mark lets the yes in', async ($, on) => {
  const w = world($, on)
  const { paths, id } = await holding.send(w)
  const turn = w.holdPrompts()
  const ended = turnSettled(w)

  await turn.arrived
  await w.call('resolve', { item: id, reason: 'Done in the chat' })
  await w.clock.advance(LOOK)

  expect(w.flights(), 'still on its way').toMatchObject([
    { replies: [{ item: id }], isHeld: false },
  ])

  turn.end()
  await ended
  await w.clock.settle()

  expect(w.submitted).toEqual([message(1)])
  expect(kindsIn(w, paths.log(W1))).toEqual(['ask', 'resolve', 'reply', 'delivered'])
  expect(w.state.board?.replies.find(each => each.item === id)?.delivery).toBe('delivered')
})

test("a take-back landing before a look's judging it raced: the judging finds the send gone, and every reply is back in Ready to send as taken back", async ($, on) => {
  const w = world($, on)
  const judging = writeDoor(on)
  const { ids, ui } = await reviewing(w, 2)
  const [first = ''] = ids

  for (const id of ids) {
    await approve(w, ui, id)
  }

  const queued = w.state.queue

  await w.turnStarts('Carry on.')
  await ui.press({ key: 'send' })

  const takeBack = w.takeBack()

  await w.call('resolve', { item: first, reason: 'Done in the chat' })
  judging.hold(([send]) => send?.replies.length === 1)
  await w.clock.advance(LOOK)
  await judging.arrived
  await ui.press({ key: takeBack })
  judging.open()
  await w.clock.settle()

  expect(w.flights()).toEqual([])
  expect(w.state.queue, 'as taken back').toEqual(queued)

  await turnSettled(w)
  expect(w.submitted).toEqual([])
})

test("a look's judging landing before a take-back it raced: the take-back finds the send written again and takes it back, the closed ask's reply gone, the other back in Ready to send", async ($, on) => {
  const w = world($, on)
  const takingBack = writeDoor(on)
  const { ids, ui } = await reviewing(w, 2)
  const [first = '', second = ''] = ids

  for (const id of ids) {
    await approve(w, ui, id)
  }

  await w.turnStarts('Carry on.')
  await ui.press({ key: 'send' })
  await w.call('resolve', { item: first, reason: 'Done in the chat' })
  takingBack.hold(flights => flights.length === 0)

  const pressed = ui.press({ key: w.takeBack() })

  await takingBack.arrived
  await w.clock.advance(LOOK)
  takingBack.open()
  await pressed
  await w.clock.settle()

  expect(w.flights(), 'taken back').toEqual([])
  expect(w.state.queue?.map(each => each.item)).toEqual([second])

  await turnSettled(w)
  expect(w.submitted).toEqual([])
})
