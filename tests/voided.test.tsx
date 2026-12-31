/**
 * A message the window holds, judged again on its way (DESIGN.md, "Dropped
 * on the way", under "Ready to send"): as it goes, and only then, a reply
 * its item stands settled for leaves it, gone from Ready to send with no
 * word, and Claude is never given it; while the turn runs it stays on its
 * way. The message is written again from the replies left, and one left
 * with nothing is let go, as a take-back lets it go.
 */
import type { RenderPropsOf } from 'claude-code'
import { expect, test, tier, type Engine } from './kit'
import { parseEntries, type Presence, type SessionPaths } from '../core'
import { CLEAR_AFTER_DROP_MS } from '../hooks/answering'
import { SETTLE_MS } from '../hooks/deliver'
import { WATCH_MS } from '../hooks/window'
import { adds, entered } from './answers'
import { readyHeading, readyRows } from './drawn'
import { CLI, CLOSES, LEAVES_OPEN, MIN, reviewRounds, SENDER, W1, W2, W3 } from './data'
import { beat, delivered, drop, file, reopen, reply, resolve, type Line } from './lines'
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

/** As long as the watch takes to fold what changed, and a look after it. */
const LOOK = 2 * WATCH_MS

/** The board docked over a window tall enough for Ready to send to list everything here. */
const TALL: RenderPropsOf['Pane'] = { ...DOCKED, scroll: { offset: 0, bodyRows: 60 } }

/** Lee's message carrying his yes to each of these rounds of review. */
const message = (...rounds: number[]) =>
  ['From the board:', ...rounds.map(round => `- Review round ${round} → Approve${CLOSES}`)].join(
    '\n',
  )

/** Lee's comment on the first round of review, as his message carries it. */
const COMMENTED = '- Review round 1 → comment: “After the copy pass”'

/** What a message says of an ask Lee's answer sent apart from it closes. */
const APART = '\n  An answer from the user to this ask, sent apart from this message, closes it.'

/** The rows a send waiting for Claude's turn draws in Ready to send: its heading, each round's reply frozen, and its line. */
const held = (...rounds: number[]) => [
  '',
  'on its way to this session',
  ...rounds.flatMap(round => [`Review round ${round}`, '└ → Approve']),
  "⧗ Goes in after Claude's current step. ↺ take back",
]

/** The session begun, Claude asking `count` rounds of review, and the board drawn: a minute on, so no reply lands in the moment its ask was posted. */
const reviewing = async (w: World, count: number) => {
  const at = await asking(w, { asks: reviewRounds(count), props: TALL })

  await w.clock.advance(MIN)

  return at
}

/** Lee opens an ask, where the board holds it closed. */
const opening = async (w: World, ui: Board, id: string) => {
  if (w.state.pane?.selected !== w.item(id)) {
    await openAsk(w, ui, w.item(id))
  }
}

/** Lee approves an ask, opening it first where the board holds it closed. */
const approve = async (w: World, ui: Board, id: string) => {
  await opening(w, ui, id)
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

/** What Claude does to an ask within the turn, then undoes. */
const UNDONE: Record<string, ((w: World, id: string) => Promise<unknown>)[]> = {
  'a resolve then a reopen': [
    (w, id) => w.call('resolve', { item: id, reason: 'Done in the chat' }),
    (w, id) => w.call('reopen', { item: id, reason: 'One more look' }),
  ],
  'an edit then an edit back': [
    (w, id) => w.call('edit', { item: id, wants: 'single', options: ['Now', 'Later'] }),
    (w, id) => w.call('edit', { item: id, wants: 'yes', yes: 'Approve' }),
  ],
}

for (const source of SOURCES) {
  test(`${source}: Claude closes the ask while the window holds Lee's reply to it: the reply stays on its way while the turn runs, the looks taking nothing out; as the turn ends it leaves, and the message, left with nothing, is let go with no word, nothing going in`, async ($, on) => {
    const w = world($, on)
    const { paths, id, ui } = await holding[source](w)
    const toasts = [...w.toasts]

    await w.call('resolve', { item: id, reason: 'Done in the chat' })
    await w.clock.advance(LOOK)

    expect(w.flights(), 'held still, the turn running').toMatchObject([{ source, isHeld: true }])

    if (source === 'send') {
      expect(await readyRows(ui), 'on its way in Ready to send').toEqual([
        readyHeading(1),
        ...held(1),
      ])
      expect(w.state.queue?.map(each => each.item)).toEqual([id])
    }

    await turnSettled(w)

    expect(w.flights(), 'let go as the turn ends').toEqual([])
    expect(w.state.queue ?? [], 'gone from Ready to send').toEqual([])
    expect(await readyRows(ui), 'nothing left to draw').toEqual([])
    expect(sendingIn(w, paths), 'said no more').toBeUndefined()
    expect(w.toasts, 'with no word').toEqual(toasts)

    await w.clock.advance(LOOK)

    expect(w.submitted, 'nothing goes in').toEqual([])
    expect(kindsIn(w, paths.log(W1))).toEqual(['ask', 'resolve'])
  })

  test(`${source}: of two replies held, one to an ask Claude closed meanwhile, only the other goes in as the turn ends, the message written again without the closed one's line, and the mark names only it`, async ($, on) => {
    const w = world($, on)
    const { paths, ids, ui } = await holding[source](w, 2)
    const [first = '', second = ''] = ids

    await w.call('resolve', { item: first, reason: 'Done in the chat' })
    await w.clock.advance(LOOK)

    expect(w.flights(), 'both held, the turn running').toMatchObject([
      { replies: [{ item: first }, { item: second }], text: message(1, 2), isHeld: true },
    ])

    if (source === 'send') {
      expect(await readyRows(ui)).toEqual([readyHeading(2), ...held(1, 2)])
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

  test(`${source}: an ask edited while the window holds Lee's yes to it, so the yes fits it no more, loses the yes as the turn ends, and waits on Lee with its new buttons`, async ($, on) => {
    const w = world($, on)
    const { paths, id, ui } = await holding[source](w)

    await w.call('edit', { item: id, wants: 'single', options: ['Now', 'Later'] })
    await w.clock.advance(LOOK)

    expect(w.flights(), 'held still, the turn running').toMatchObject([{ source, isHeld: true }])

    await turnSettled(w)

    expect(w.flights(), 'let go').toEqual([])
    expect(w.state.queue ?? []).toEqual([])
    expect(w.state.board?.waiting, 'waiting on Lee').toBe(1)
    expect(await ui.find({ key: `choose:${w.item(id)}:0` }), 'its new buttons').toBeDefined()
    expect(w.submitted).toEqual([])
    expect(writtenIn(w, paths).marked).toEqual([])

    if (source === 'inbox') {
      expect(standing(w, 'r1')).toEqual({ delivery: 'void', voided: 'changed' })
    }
  })

  for (const [undone, steps] of Object.entries(UNDONE)) {
    test(`${source}: ${undone} Claude makes within the turn, a look between and after, leaves Lee's yes on its way: it goes in as the turn ends`, async ($, on) => {
      const w = world($, on)
      const { id } = await holding[source](w)

      for (const step of steps) {
        await step(w, id)
        await w.clock.advance(LOOK)
      }

      expect(w.flights(), 'held whole').toMatchObject([
        { replies: [{ item: id }], text: message(1), isHeld: true },
      ])

      await turnSettled(w)

      expect(w.submitted).toEqual([message(1)])
      expect(w.state.queue ?? []).toEqual([])
    })
  }
}

/** How Lee queues his words on his reply to an ask. */
type Wording = (w: World, ui: Board, id: string) => Promise<unknown>

/** Lee's comment on an ask, as queued. */
const commenting: Wording = (w, ui, id) => ui.press({ key: `comment:${w.item(id)}` })

/** Lee's own words on his reply to the review, as each is queued: a comment, or a yes with one. */
const WORDED: Record<string, Wording> = {
  'a comment': commenting,
  'a yes with a comment': async (w, ui, id) => {
    await pressYes(ui, w.item(id))
    await ui.press({ key: `rewrite:${w.item(id)}` })
  },
}

/** The session begun, Claude asking one round of review, and Lee's words on it queued as `queue` queues them, then sent while a turn runs. */
const wordsHeld = async (w: World, engine: Engine, queue: Wording) => {
  const at = await reviewing(w, 1)

  await queue(w, at.ui, at.id)
  await entered(w, engine, 'After the copy pass')
  await w.clock.advance(CLEAR_AFTER_DROP_MS)
  expect(w.state.queue, 'his words queued').toMatchObject([{ note: 'After the copy pass' }])

  await w.turnStarts('Carry on.')
  await at.ui.press({ key: 'send' })

  return at
}

for (const [worded, queue] of Object.entries(WORDED)) {
  test(`send: ${worded} of Lee's to an ask Claude closes while the window holds it is gone as the turn ends, as a bare yes is, his words with it, with no word`, async ($, on) => {
    const w = world($, on)
    const { paths, id } = await wordsHeld(w, $, queue)
    const toasts = [...w.toasts]

    await w.call('resolve', { item: id, reason: 'Done in the chat' })
    await w.clock.advance(LOOK)

    expect(w.state.queue, 'in Ready to send while the turn runs').toMatchObject([{ item: id }])

    await turnSettled(w)

    expect(w.flights()).toEqual([])
    expect(w.state.queue, 'not back in Ready to send').toEqual([])
    expect(w.toasts).toEqual(toasts)
    expect(w.submitted).toEqual([])
    expect(kindsIn(w, paths.log(W1))).toEqual(['ask', 'resolve'])
  })
}

/**
 * Lee's yes to the ask `id` from the CLI, written just after the claim at
 * `claimedAt`, and delivered by another window of the session, which writes
 * `after` after its mark.
 */
const answeredElsewhere = (
  w: World,
  paths: SessionPaths,
  id: string,
  claimedAt: number,
  ...after: Line[]
) => {
  w.put(paths.letters(CLI), file([claimedAt + 1, reply('r9', id, 'yes')]))
  w.put(paths.log(W2), file([claimedAt + 2, delivered('r9')], ...after))
}

test("send: Lee's comment held while his answer from elsewhere is delivered first goes in all the same: the answer closed the ask, and a comment on its way still goes in", async ($, on) => {
  const w = world($, on)
  const { paths, id } = await wordsHeld(w, $, commenting)
  const claimedAt = w.flights()[0]?.claimedAt ?? 0
  const comment = `From the board:\n${COMMENTED}${LEAVES_OPEN}`

  expect(w.flights()).toMatchObject([{ text: comment, isHeld: true }])

  answeredElsewhere(w, paths, id, claimedAt)
  await w.clock.advance(LOOK)

  expect(w.state.board?.asks[0]?.state, 'closed by the answer').toBe('closed')

  await turnSettled(w)

  expect(w.submitted).toEqual([comment])
  expect(writtenIn(w, paths).replied).toEqual([id])
})

test("send: Lee's comment held, his answer from elsewhere delivered first, and Claude's resolve of the ask landing after that close: the resolve voids the comment, as the fold voids those on their way, Lee's close standing, and nothing goes in", async ($, on) => {
  const w = world($, on)
  const { paths, id } = await wordsHeld(w, $, commenting)
  const claimedAt = w.flights()[0]?.claimedAt ?? 0

  answeredElsewhere(w, paths, id, claimedAt, [claimedAt + 3, resolve(id, 'Done in the other window')])
  await w.clock.advance(LOOK)

  expect(w.state.board?.asks[0]?.closedBy, "Lee's close stands").toBe('answer')

  await turnSettled(w)

  expect(w.submitted).toEqual([])
  expect(w.flights()).toEqual([])
  expect(w.state.queue).toEqual([])
})

test("send: of Lee's comment on one ask and his yes to another, the yes Claude's close drops, and his answer from elsewhere closing the first: the message written again says that answer, sent apart, closes the first ask, never that it stands open", async ($, on) => {
  const w = world($, on)
  const { paths, ids, ui } = await reviewing(w, 2)
  const [first = '', second = ''] = ids

  await opening(w, ui, first)
  await commenting(w, ui, first)
  await entered(w, $, 'After the copy pass')
  await w.clock.advance(CLEAR_AFTER_DROP_MS)
  await approve(w, ui, second)
  await w.turnStarts('Carry on.')
  await ui.press({ key: 'send' })

  expect(w.flights()).toMatchObject([
    { text: `From the board:\n${COMMENTED}${LEAVES_OPEN}\n- Review round 2 → Approve${CLOSES}` },
  ])

  answeredElsewhere(w, paths, first, w.flights()[0]?.claimedAt ?? 0)
  await w.call('resolve', { item: second, reason: 'Done in the chat' })
  await turnSettled(w)

  expect(w.submitted).toEqual([`From the board:\n${COMMENTED}${APART}`])
})

test('inbox: the session finished while the window holds its inbox replies: they leave the message as the turn ends, which is let go, nothing goes in, and they stay void in the inbox, unmarked', async ($, on) => {
  const w = world($, on)
  const { paths } = await holding.inbox(w)

  await w.call('finish', { reason: 'All done' })
  await w.clock.advance(LOOK)

  expect(w.flights(), 'held still, the turn running').toMatchObject([{ isHeld: true }])

  await turnSettled(w)

  expect(w.flights(), 'let go').toEqual([])

  await w.clock.advance(LOOK)

  expect(w.submitted).toEqual([])
  expect(writtenIn(w, paths).marked).toEqual([])
  expect(standing(w, 'r1')).toEqual({ delivery: 'void', voided: 'finished' })
})

test("send: the session finished while the window holds Lee's send goes in all the same: Lee may answer a finished held session's asks, and its Claude is right there", async ($, on) => {
  const w = world($, on)
  const { paths, id } = await holding.send(w)

  await w.call('finish', { reason: 'All done' })
  await w.clock.advance(LOOK)
  await turnSettled(w)

  expect(w.submitted).toEqual([message(1)])
  expect(writtenIn(w, paths).replied).toEqual([id])
})

test("inbox: of Lee's comment and his yes to one ask, held together, the yes an edit of the ask voids leaves as the turn ends, and the message is written again as one carrying the comment alone, leaving the ask open", async ($, on) => {
  const w = world($, on)
  const { paths, id } = await reviewing(w, 1)
  const both = `From the board:\n${COMMENTED}\n- Review round 1 → Approve${CLOSES}`

  await w.turnStarts('Carry on.')
  w.put(
    paths.letters(SENDER),
    file(
      [w.clock.now(), reply('r1', id, 'comment', { note: 'After the copy pass' })],
      [w.clock.now(), reply('r2', id, 'yes')],
    ),
  )
  await w.clock.advance(LOOK)

  expect(w.flights(), 'the yes closes the ask').toMatchObject([{ text: both, isHeld: true }])

  await w.call('edit', { item: id, wants: 'single', options: ['Now', 'Later'] })
  await w.clock.advance(LOOK)

  expect(w.flights(), 'held whole, the turn running').toMatchObject([{ text: both }])

  await turnSettled(w)

  expect(w.submitted, 'the comment alone, leaving the ask open').toEqual([
    `From the board:\n${COMMENTED}${LEAVES_OPEN}`,
  ])
  expect(writtenIn(w, paths).marked).toEqual(['r1'])
  expect(standing(w, 'r2')).toEqual({ delivery: 'void', voided: 'changed' })
})

for (const [who, writer] of [
  ['the CLI', CLI],
  ['another window', SENDER],
] as const) {
  test(`send: Lee's answer from ${who}, written into the inbox before the claim but read only after it, bars the held yes only while on its way: the yes goes as claimed, and Claude has it alone, the other going void`, async ($, on) => {
    const w = world($, on)
    const { paths, id } = await holding.send(w)
    const claimedAt = w.flights()[0]?.claimedAt ?? 0

    w.put(paths.letters(writer), file([claimedAt - 1, reply('r9', id, 'yes')]))
    await w.clock.advance(LOOK)

    expect(w.flights(), 'held still').toMatchObject([{ source: 'send', isHeld: true }])

    await turnSettled(w)
    await w.clock.advance(2 * LOOK)

    expect(w.submitted, 'Claude has one answer').toEqual([message(1)])
    expect(writtenIn(w, paths).replied).toEqual([id])
    expect(standing(w, 'r9')).toEqual({ delivery: 'void', voided: 'answered' })
  })
}

for (const when of ['taken back within the turn', 'on its way still as the turn ends']) {
  test(`send: Lee's yes barred only by another window's earlier claim of an answer, ${when}, goes in as claimed, and settles the ask`, async ($, on) => {
    const w = world($, on)
    const { paths, id } = await holding.send(w)
    const claimedAt = w.flights()[0]?.claimedAt ?? 0
    const other = (sending: Presence['sending']) =>
      w.put(
        paths.heartbeat(W2),
        beat(W2, { attachedAt: claimedAt - MIN, seenAt: w.clock.now(), sending }),
      )

    other([{ at: claimedAt - 1, replies: [{ id: 'r8', item: id, verdict: 'yes' }] }])
    await w.clock.advance(LOOK)

    expect(w.state.board?.waiting, 'on its way: waiting on Lee nowhere').toBe(0)

    if (when === 'taken back within the turn') {
      other(undefined)
      await w.clock.advance(LOOK)
    }

    await turnSettled(w)

    expect(w.submitted).toEqual([message(1)])
    expect(writtenIn(w, paths).replied).toEqual([id])
    expect(w.state.board?.asks[0]?.state).toBe('closed')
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

test("send: a log of the session failing to read while the window holds Lee's send drops nothing on that read, though it shows his ask closed and the item he picks up dropped: as it goes his yes goes as claimed, his pick-up held back in Ready to send", async ($, on) => {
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

  expect(w.flights(), 'held, carrying both').toMatchObject([
    { replies: [{ item: id }, { item: parked, verdict: 'pickup' }], isHeld: true },
  ])

  w.refuseReads(path => path === paths.log(W3))
  w.put(paths.log(W3), w.text(paths.log(W3)))
  await w.clock.advance(LOOK)

  expect(isParked(), 'read in part, the item seems dropped').toBe('dropped')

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

/** Lee's yes to two rounds of review, the first closed by Claude since, sent while a turn runs: the board, the queue as sent, and the take-back. */
const oneClosed = async (w: World) => {
  const { ids, paths, ui } = await reviewing(w, 2)
  const [first = '', second = ''] = ids

  for (const id of ids) {
    await approve(w, ui, id)
  }

  const queued = w.state.queue

  await w.turnStarts('Carry on.')
  await ui.press({ key: 'send' })
  await w.call('resolve', { item: first, reason: 'Done in the chat' })

  return { paths, second, ui, queued, takeBack: w.takeBack() }
}

test("a take-back landing before the submit's judging it raced: the submit finds the send gone, and every reply is back in Ready to send as taken back, the closed ask's too", async ($, on) => {
  const w = world($, on)
  const going = writeDoor(on)
  const { ui, queued, takeBack } = await oneClosed(w)

  going.hold(([send]) => send?.isHeld === false)

  const ended = turnSettled(w)

  await going.arrived
  await ui.press({ key: takeBack })
  going.open()
  await ended
  await w.clock.settle()

  expect(w.flights()).toEqual([])
  expect(w.state.queue, 'as taken back').toEqual(queued)
  expect(w.submitted).toEqual([])
})

test("the submit's judging landing before a take-back it raced: the take-back finds the send gone in, Claude Code's, and takes nothing back: the closed ask's reply gone, the other gone in", async ($, on) => {
  const w = world($, on)
  const takingBack = writeDoor(on)
  const { paths, second, ui, takeBack } = await oneClosed(w)

  takingBack.hold(flights => flights.length === 0)

  const pressed = ui.press({ key: takeBack })

  await takingBack.arrived
  await turnSettled(w)
  takingBack.open()
  await pressed
  await w.clock.settle()

  expect(w.submitted).toEqual([message(2)])
  expect(writtenIn(w, paths).replied).toEqual([second])
  expect(w.state.queue ?? []).toEqual([])
})

/** An added comment, as Lee's message carries it. */
const ADDED = '- Comment, on no ask in particular: “Keep the copy short”'

test('of a held send, a comment on no item is still the last line once a reply settled meanwhile leaves it', async ($, on) => {
  const w = world($, on)
  const { paths, ids, ui } = await reviewing(w, 2)
  const [first = '', second = ''] = ids

  await approve(w, ui, first)
  await adds(w, $, ui, 'Keep the copy short')
  await approve(w, ui, second)
  await w.turnStarts('Carry on.')
  await ui.press({ key: 'send' })
  await w.call('resolve', { item: first, reason: 'Done in the chat' })
  await w.clock.advance(LOOK)
  await turnSettled(w)
  expect(w.submitted).toEqual([`${message(2)}\n${ADDED}`])
  expect(writtenIn(w, paths).replied).toEqual([second])
  expect(w.state.queue).toEqual([])
})

test('a held send whose every reply is settled still goes, carrying the comment on no item alone, and writes nothing of it', async ($, on) => {
  const w = world($, on)
  const { paths, id, ui } = await reviewing(w, 1)

  await approve(w, ui, id)
  await adds(w, $, ui, 'Keep the copy short')
  await w.turnStarts('Carry on.')
  await ui.press({ key: 'send' })

  const taken = w.takeBack()

  await w.call('resolve', { item: id, reason: 'Done in the chat' })
  await w.clock.advance(LOOK)
  expect(w.takeBack(), 'the same send still').toBe(taken)
  await turnSettled(w)

  expect(w.submitted).toEqual([`From the board:\n${ADDED}`])
  expect(kindsIn(w, paths.log(W1))).toEqual(['ask', 'resolve'])
  expect(w.state.queue).toEqual([])
  expect(w.flights()).toEqual([])
})
