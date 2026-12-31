/**
 * A message the window holds while Claude is mid-turn, submitted at
 * Claude's next step after a tool of its own returned, the turn stopped
 * there, or a second after the main conversation's turn ends, at once for a
 * turn stopped; and Lee's take-back of his own send while it is held: one
 * update of the claim decides between the two, so a take-back and the
 * message going racing never both win, and never lose the message.
 */
import type { SessionEndReason } from 'claude-code'
import { expect, test, tier, type Engine } from './kit'
import { parsePresence, type SessionPaths } from '../core'
import { AFTER_NOWHERE_MS, QUIET_MS, SETTLE_MS, STEP_MS } from '../hooks/deliver'
import { WATCH_MS } from '../hooks/window'
import type { SitrepInFlight } from '../types'
import { AGENT, CLOSES, MIN, SENDER, W1, W2 } from './data'
import { addedAs, adds } from './answers'
import { CONTROLS, readyRows } from './drawn'
import { file, reply, yesAsk } from './lines'
import {
  asked,
  asking,
  asksOnBand,
  CONVERSATION,
  DOCKED,
  kindsIn,
  lost,
  pressYes,
  PROMPT,
  sendingIn,
  slowPrompt,
  steppedAfterTool,
  toolRan,
  turnEnded,
  turnSettled,
  TYPED,
  world,
  writeDoor,
  type World,
} from './world'

tier('user')

type Source = 'send' | 'inbox'

const MESSAGE = `From the board:\n- Review Tickets & Replies, round 1 → Approve${CLOSES}`

const HELD = "⧗ Goes in after Claude's current step."

/** A held send's take-back, by its words: found by its key (`w.takeBack()`) where it must be that send's. */
const TAKE_BACK = '↺ take back'

/** What the window's own file holds once the message is written down, by its source. */
const WRITTEN: Record<Source, string[]> = {
  send: ['ask', 'reply', 'delivered'],
  inbox: ['ask', 'delivered'],
}

type Asking = Awaited<ReturnType<typeof asking>>

/** Lee's prompt typed after `TYPED`. */
const TYPED_NEXT = 'Lee typed this next.'

/** A message another Claude session sends this one. */
const PEER = 'Another session asks how the export is going.'

/** The text a turn may start with in place of the prompt's own: a command's body, as Claude Code renders it. */
const RENDERED = 'Review the release notes, as the release command asks.'

/**
 * Lee's yes to the review: queued on the board, or in the inbox from another
 * session's window. `claim` has the window claim its message: a press of
 * send, or the looks that take the letter in.
 */
const replying: Record<Source, (w: World) => Promise<Asking & { claim: () => Promise<unknown> }>> =
  {
    send: async w => {
      const at = await asking(w)

      await at.ui.press({ key: `yes:${w.item(at.id)}` })

      return { ...at, claim: () => at.ui.press({ key: 'send' }) }
    },
    inbox: async w => {
      const at = await asking(w)

      w.put(at.paths.letters(SENDER), file([w.clock.now(), reply('r1', at.id, 'yes')]))

      return { ...at, claim: () => w.clock.advance(2 * WATCH_MS) }
    },
  }

/** That the session is as a message written down once leaves it, as `because` says: its lines, the ask closed, nothing in flight. */
const expectWrittenOnce = (w: World, paths: SessionPaths, source: Source, because: string) => {
  expect(w.submitted, `${because}: submitted once`).toEqual([MESSAGE])
  expect(kindsIn(w, paths.log(W1)), `${because}: its lines`).toEqual(WRITTEN[source])
  expect(w.state.board?.asks[0]?.state, `${because}: the ask closed`).toBe('closed')
  expect(w.state.inFlight, `${because}: nothing in flight`).toBeNull()
}

/** That the window holds its message, `prompt` alone submitted, as `because` says. */
const expectHeldBehind = (w: World, prompt: string, because: string) => {
  expect(w.submitted, `${because}: that prompt alone`).toEqual([prompt])
  expect(w.state.inFlight, `${because}: the window holds it`).toMatchObject({ isHeld: true })
}

/** That the window holds its message, Lee's prompt (`TYPED`) alone submitted, as `because` says. */
const expectHeldBehindTyped = (w: World, because: string) => expectHeldBehind(w, TYPED, because)

/** That the window holds its message, nothing submitted, as `because` says. */
const expectHeld = (w: World, source: Source, because: string) => {
  expect(w.submitted, `${because}: nothing submitted`).toEqual([])
  expect(w.state.inFlight, `${because}: the window holds it`).toMatchObject({
    source,
    isHeld: true,
    isTaken: false,
  })
}

for (const source of ['send', 'inbox'] as const) {
  test(`${source}: claimed while Claude is mid-turn, the message is held, nothing submitted however long the turn runs; a second after it ends it goes in, written down once`, async ($, on) => {
    const w = world($, on)
    const { paths, claim } = await replying[source](w)

    await w.turnStarts('Carry on.')
    await claim()
    await w.clock.advance(QUIET_MS + MIN)
    expectHeld(w, source, 'held however long the turn runs')

    await turnSettled(w)
    expectWrittenOnce(w, paths, source, 'goes in a second after the turn ends')

    await w.clock.advance(QUIET_MS + WATCH_MS)
    expectWrittenOnce(w, paths, source, 'written down once, nothing after')
  })

  test(`${source}: claimed between turns, the message goes in at once`, async ($, on) => {
    const w = world($, on)
    const { paths, claim } = await replying[source](w)

    await w.turnStarts('Carry on.')
    await turnSettled(w)
    await claim()
    await w.clock.settle()
    expectWrittenOnce(w, paths, source, 'goes in at once')
  })

  test(`${source}: held as the turn ends, the message goes a second after it, not before`, async ($, on) => {
    const w = world($, on)
    const { paths, claim } = await replying[source](w)

    await w.turnStarts('Carry on.')
    await claim()
    await turnEnded(w)
    await w.clock.advance(SETTLE_MS - 1)
    expectHeld(w, source, 'held through the second')

    await w.clock.advance(1)
    expectWrittenOnce(w, paths, source, 'goes as the second ends')
  })

  test(`${source}: a turn starting within the second after the last one ended, as a prompt Lee typed meanwhile, holds the message to its own end, and it goes a second after that`, async ($, on) => {
    const w = world($, on)
    const { paths, claim } = await replying[source](w)

    await w.turnStarts('Carry on.')
    await claim()
    await turnEnded(w)
    await w.clock.advance(SETTLE_MS / 2)
    await w.turnStarts('Lee typed this meanwhile.')
    await w.clock.advance(QUIET_MS)
    expectHeld(w, source, "held through the typed prompt's turn")

    await turnEnded(w)
    await w.clock.advance(SETTLE_MS - 1)
    expectHeld(w, source, 'held through the second after that turn')

    await w.clock.advance(1)
    expectWrittenOnce(w, paths, source, 'goes as that second ends')
  })

  test(`${source}: a turn's end heard only after the next turn began, as a prompt Lee typed starting its turn while the window's hook on the end still waited, ends nothing: the message waits for that turn's own end`, async ($, on) => {
    const w = world($, on)
    const { paths, claim } = await replying[source](w)

    await w.turnStarts('Carry on.')
    await claim()
    await w.turnStarts('Lee typed this meanwhile.')
    await w.turnEnds({ turn: 1 })
    await w.clock.advance(QUIET_MS)
    expectHeld(w, source, "held through the typed prompt's turn")
    expect(parsePresence(w.text(paths.heartbeat(W1)), W1)?.state?.is, 'working still').toBe(
      'working',
    )

    await turnSettled(w)
    expectWrittenOnce(w, paths, source, 'goes a second after that turn ends')
  })

  test(`${source}: a turn's end and the next prompt's start dispatched together, the end's hook behind the window's own work, end nothing of the next turn: the message waits for its end`, async ($, on) => {
    const w = world($, on)
    const { paths, claim } = await replying[source](w)

    await w.turnStarts('Carry on.')
    await claim()
    await Promise.all([w.turnEnds(), w.turnStarts('Lee typed this meanwhile.')])
    await w.clock.advance(QUIET_MS)
    expectHeld(w, source, "held through the typed prompt's turn")

    await turnSettled(w)
    expectWrittenOnce(w, paths, source, 'goes a second after that turn ends')
  })

  test(`${source}: a wait on the second that ends a moment early, against the clock, waits again for what is left`, async ($, on) => {
    let isEarly = false

    // Ahead of the world, whose clock answers every wait.
    on('clock.after', { ms: SETTLE_MS }, ($, e, next) => next(isEarly ? { ...e, ms: e.ms - 1 } : e))

    const w = world($, on)
    const { paths, claim } = await replying[source](w)

    await w.turnStarts('Carry on.')
    await claim()
    isEarly = true
    await turnEnded(w)
    isEarly = false
    await w.clock.advance(SETTLE_MS - 1)
    expectHeld(w, source, 'held through the second, its wait ended early')

    await w.clock.advance(1)
    expectWrittenOnce(w, paths, source, 'goes as the second ends')
  })

  for (const isTurnFirst of [false, true]) {
    for (const starts of [TYPED, RENDERED]) {
      test(`${source}: a prompt Lee typed between turns, slow through its hooks past the second, holds the message for the turn it goes on to, that turn ${starts === TYPED ? 'starting with its text' : "starting with a text of its own, as a command's rendered body"} ${isTurnFirst ? 'before its hooks settle' : 'after its hooks settle'}`, async ($, on) => {
        const typing = slowPrompt(on)
        const w = world($, on)
        const { paths, claim } = await replying[source](w)

        await w.turnStarts('Carry on.')
        await claim()
        await turnEnded(w)

        const typed = $.prompt.submit({ ...PROMPT, text: TYPED })

        await typing.arrived
        await w.clock.advance(SETTLE_MS + WATCH_MS)
        expectHeld(w, source, "held while Lee's prompt is on its way")

        if (isTurnFirst) {
          await w.turnStarts(starts)
        }

        typing.goOn()
        await typed

        if (!isTurnFirst) {
          await w.clock.advance(SETTLE_MS + WATCH_MS)
          expectHeldBehindTyped(w, 'held after its hooks settle, until its turn starts')
          await w.turnStarts(starts)
        }

        await w.clock.advance(QUIET_MS)
        expectHeldBehindTyped(w, 'held through its turn')

        await turnSettled(w)
        expect(w.submitted, 'goes a second after its turn ends').toEqual([TYPED, MESSAGE])
        expect(kindsIn(w, paths.log(W1))).toEqual(WRITTEN[source])
      })
    }
  }

  test(`${source}: a message claimed while a prompt Lee typed between turns is in its hooks waits for that prompt's turn, though the hooks settle before it starts`, async ($, on) => {
    const typing = slowPrompt(on)
    const w = world($, on)
    const { paths, claim } = await replying[source](w)

    await w.clock.advance(2 * SETTLE_MS)

    const typed = $.prompt.submit({ ...PROMPT, text: TYPED })

    await typing.arrived
    await claim()
    await w.clock.settle()
    expectHeld(w, source, "held while Lee's prompt is in its hooks")

    typing.goOn()
    await typed
    await w.clock.advance(SETTLE_MS + WATCH_MS)
    expectHeldBehindTyped(w, 'held after its hooks settle, its turn not yet started')

    await w.turnStarts(TYPED)
    await turnSettled(w)
    expect(w.submitted, 'goes a second after its turn ends').toEqual([TYPED, MESSAGE])
    expect(kindsIn(w, paths.log(W1))).toEqual(WRITTEN[source])
  })

  test(`${source}: a prompt Lee typed mid-turn and folded into the running turn, starting none of its own, holds nothing past that turn: the message goes a second after it ends`, async ($, on) => {
    const w = world($, on)
    const { paths, claim } = await replying[source](w)

    await w.turnStarts('Carry on.')
    await claim()
    await $.prompt.submit({ ...PROMPT, text: TYPED })
    await turnEnded(w)
    await w.clock.advance(SETTLE_MS - 1)
    expectHeldBehindTyped(w, 'held through the second')

    await w.clock.advance(1)
    expect(w.submitted, 'goes as the second ends').toEqual([TYPED, MESSAGE])
    expect(kindsIn(w, paths.log(W1))).toEqual(WRITTEN[source])
  })

  test(`${source}: a prompt Lee typed whose hook fails after the prompt went on holds as one that went on`, async ($, on) => {
    let isRefused = false

    on('state.set', { plugin: 'sitrep', key: 'seen' }, ($, e, next) =>
      isRefused ? { deny: 'the state is read-only' } : next(e),
    )

    const typing = slowPrompt(on)
    const w = world($, on)
    const { paths, claim } = await replying[source](w)

    await w.turnStarts('Carry on.')
    await claim()
    await turnEnded(w)
    // An ask from another window, for Lee's prompt to carry and the board to fail to keep as told.
    w.put(paths.log(W2), file([w.clock.now(), yesAsk('k9', 'Review the export')]))
    isRefused = true

    const typed = $.prompt.submit({ ...PROMPT, text: TYPED })

    await typing.arrived
    typing.goOn()
    await typed
    await w.clock.advance(SETTLE_MS + WATCH_MS)
    expect(w.state.inFlight, 'held until its turn starts').toMatchObject({ isHeld: true })

    isRefused = false
    await w.turnStarts(TYPED)
    await turnSettled(w)
    expect(w.submitted.at(-1), 'goes a second after its turn ends').toBe(MESSAGE)
  })

  test(`${source}: a prompt Lee typed as the turn ended, dropped beneath, lets the message go a second after the turn's end`, async ($, on) => {
    const typing = slowPrompt(on)
    const w = world($, on)
    const { paths, claim } = await replying[source](w)

    await w.turnStarts('Carry on.')
    await claim()
    await turnEnded(w)

    const typed = $.prompt.submit({ ...PROMPT, text: TYPED })

    await typing.arrived
    typing.drop()
    await typed
    await w.clock.advance(SETTLE_MS - 1)
    expectHeld(w, source, 'held to the end of the second')

    await w.clock.advance(1)
    expectWrittenOnce(w, paths, source, 'goes as the second ends')
  })

  test(`${source}: a prompt Lee typed as the turn ended, slow past the second and then dropped beneath, lets the message go a moment after`, async ($, on) => {
    const typing = slowPrompt(on)
    const w = world($, on)
    const { paths, claim } = await replying[source](w)

    await w.turnStarts('Carry on.')
    await claim()
    await turnEnded(w)

    const typed = $.prompt.submit({ ...PROMPT, text: TYPED })

    await typing.arrived
    await w.clock.advance(SETTLE_MS + 1)
    expectHeld(w, source, "held while Lee's prompt is on its way")

    typing.drop()
    await typed
    await w.clock.advance(AFTER_NOWHERE_MS - 1)
    expectHeld(w, source, 'held for a moment after it is dropped')

    await w.clock.advance(1)
    expectWrittenOnce(w, paths, source, 'goes a moment after it is dropped, not at the next look')
  })

  test(`${source}: a prompt Lee typed whose hooks beneath never settle stops holding the message once QUIET_MS pass, and it goes then`, async ($, on) => {
    const typing = slowPrompt(on)
    const w = world($, on)
    const { paths, claim } = await replying[source](w)

    await w.turnStarts('Carry on.')
    await claim()
    await turnEnded(w)
    lost($.prompt.submit({ ...PROMPT, text: TYPED }))
    await typing.arrived
    await w.clock.advance(QUIET_MS - 1)
    expectHeld(w, source, "held while Lee's prompt is on its way")

    await w.clock.advance(1)
    expectWrittenOnce(w, paths, source, 'goes as the quiet passes')
  })

  test(`${source}: the turn of a prompt Lee typed, starting after its hooks settled and the next prompt arrived, ends its own hold, not the next one's`, async ($, on) => {
    const typing = slowPrompt(on)
    const typingNext = slowPrompt(on, TYPED_NEXT)
    const w = world($, on)
    const { paths, claim } = await replying[source](w)

    await w.turnStarts('Carry on.')
    await claim()
    await turnEnded(w)

    const typed = $.prompt.submit({ ...PROMPT, text: TYPED })

    await typing.arrived
    typing.goOn()
    await typed

    const typedNext = $.prompt.submit({ ...PROMPT, text: TYPED_NEXT })

    await typingNext.arrived
    await w.turnStarts(TYPED)
    await turnSettled(w)
    expectHeldBehindTyped(w, 'held while the next is on its way')

    typingNext.drop()
    await typedNext
    await w.clock.advance(AFTER_NOWHERE_MS)
    expect(w.submitted, 'goes as the next is dropped').toEqual([TYPED, MESSAGE])
    expect(kindsIn(w, paths.log(W1))).toEqual(WRITTEN[source])
  })

  test(`${source}: a task's notification starting a turn while a prompt Lee typed is in its hooks: the prompt's hold ends as they settle, the message waits for that turn, and the prompt's own turn behind it starts within the second`, async ($, on) => {
    const typing = slowPrompt(on)
    const w = world($, on)
    const { paths, claim } = await replying[source](w)

    await w.turnStarts('Carry on.')
    await claim()
    await turnEnded(w)

    const typed = $.prompt.submit({ ...PROMPT, text: TYPED })

    await typing.arrived
    await w.turnStarts('A background task finished.')
    typing.goOn()
    await typed
    await w.clock.advance(QUIET_MS)
    expectHeldBehindTyped(w, "held through the notification's turn")

    await turnEnded(w)
    await w.clock.advance(SETTLE_MS / 2)
    await w.turnStarts(TYPED)
    await w.clock.advance(SETTLE_MS)
    expectHeldBehindTyped(w, "held through the prompt's own turn")

    await turnSettled(w)
    expect(w.submitted, 'goes a second after that turn ends').toEqual([TYPED, MESSAGE])
    expect(kindsIn(w, paths.log(W1))).toEqual(WRITTEN[source])
  })

  test(`${source}: a task's notification's turn starting and ending while a prompt Lee typed is in its hooks ends no hold: the prompt, going on between turns, holds the message for its own turn`, async ($, on) => {
    const typing = slowPrompt(on)
    const w = world($, on)
    const { paths, claim } = await replying[source](w)

    await w.turnStarts('Carry on.')
    await claim()
    await turnEnded(w)

    const typed = $.prompt.submit({ ...PROMPT, text: TYPED })

    await typing.arrived
    await w.turnStarts('A background task finished.')
    await turnSettled(w)
    await w.clock.advance(WATCH_MS)
    expectHeld(w, source, "held while Lee's prompt is in its hooks")

    typing.goOn()
    await typed
    await w.clock.advance(SETTLE_MS + WATCH_MS)
    expectHeldBehindTyped(w, 'held after its hooks settle, until its turn starts')

    await w.turnStarts(TYPED)
    await turnSettled(w)
    expect(w.submitted, 'goes a second after its turn ends').toEqual([TYPED, MESSAGE])
    expect(kindsIn(w, paths.log(W1))).toEqual(WRITTEN[source])
  })

  test(`${source}: a subagent's run starting after Claude's turn ended starts no turn of Claude's: the message claimed then goes in at once, and the run's end changes nothing`, async ($, on) => {
    const w = world($, on)
    const { paths, claim } = await replying[source](w)

    await w.turnStarts('Carry on.')
    await turnSettled(w)
    await w.agentRunStarts(AGENT)
    await claim()
    await w.clock.settle()
    expectWrittenOnce(w, paths, source, 'goes in at once')

    await turnEnded(w, { agentId: AGENT })
    expectWrittenOnce(w, paths, source, "the run's end changes nothing")
  })

  test(`${source}: held mid-turn, the message stays held through a subagent's run starting and ending, and goes a second after Claude's turn ends`, async ($, on) => {
    const w = world($, on)
    const { paths, claim } = await replying[source](w)

    await w.turnStarts('Carry on.')
    await claim()
    await w.agentRunStarts(AGENT)
    await turnEnded(w, { agentId: AGENT })
    expectHeld(w, source, "held through the subagent's run")

    await turnSettled(w)
    expectWrittenOnce(w, paths, source, "goes a second after Claude's turn ends")
  })

  test(`${source}: a turn that starts as the second after the last one ends, before the held message goes, keeps it held to its own end`, async ($, on) => {
    const w = world($, on)
    let isRacing = false

    // As the second's end reads the claim to send it, in the update that
    // ends the hold, Lee's next prompt starts a turn.
    on('state.get', { plugin: 'sitrep', key: ['inFlight'] }, async ($, e, next) => {
      if (isRacing) {
        isRacing = false
        await w.turnStarts('Lee typed this meanwhile.')
      }

      return next(e)
    })

    const { paths, claim } = await replying[source](w)

    await w.turnStarts('Carry on.')
    await claim()
    await turnEnded(w)
    await w.clock.advance(SETTLE_MS - 1)
    isRacing = true
    await w.clock.advance(1)
    expect(isRacing, 'the turn started as the claim was read').toBe(false)
    expectHeld(w, source, 'held to the new turn')

    await turnSettled(w)
    expectWrittenOnce(w, paths, source, 'goes a second after that turn ends')
  })

  test(`${source}: a turn starting with a held message's own text is some other prompt: nothing is written down until the message goes`, async ($, on) => {
    const w = world($, on)
    const { paths, claim } = await replying[source](w)

    await w.turnStarts('Carry on.')
    await claim()
    await w.turnStarts(MESSAGE)
    expectHeld(w, source, 'some other prompt: still held')
    expect(kindsIn(w, paths.log(W1))).toEqual(['ask'])

    await turnSettled(w)
    expectWrittenOnce(w, paths, source, 'goes a second after the turn ends')
  })

  test(`${source}: a subagent's turn ending is not the main conversation's: the message stays held`, async ($, on) => {
    const w = world($, on)
    const { paths, claim } = await replying[source](w)

    await w.turnStarts('Carry on.')
    await claim()
    await turnEnded(w, { agentId: AGENT })
    expectHeld(w, source, 'still held')

    await turnSettled(w)
    expectWrittenOnce(w, paths, source, "goes a second after the main conversation's turn ends")
  })
}

/** That the window holds its message, the turn running on unstopped, as `because` says. */
const expectHeldMidTurn = (w: World, source: Source, because: string) => {
  expect(w.aborted, `${because}: the turn runs on`).toEqual([])
  expectHeld(w, source, because)
}

/** That the window stopped Claude's turn and submitted its message after what `before` lists, as `because` says. */
const expectStoppedAndSent = (w: World, because: string, before: string[] = []) => {
  expect(w.aborted, `${because}: the turn stopped`).toEqual(['turn-1'])
  expect(w.submitted, `${because}: the message submitted`).toEqual([...before, MESSAGE])
}

/** A tool of Claude's own returned, the step after it carrying a prompt queued over the turn into its request, and the moment into the step passing. */
const steppedTakingIn = async (w: World) => {
  await toolRan(w)
  await w.steps()
  await w.attaches()
  await w.clock.advance(STEP_MS)
}

for (const source of ['send', 'inbox'] as const) {
  test(`${source}: held mid-turn, the message goes in at Claude's next step after a tool of its own returned, a moment into the step: the turn stopped there, the message submitted, written down once`, async ($, on) => {
    const w = world($, on)
    const { paths, claim } = await replying[source](w)

    await w.turnStarts('Carry on.')
    await claim()
    await toolRan(w)
    await w.steps()
    await w.clock.advance(STEP_MS - 1)
    expectHeldMidTurn(w, source, 'held until a moment into the step')

    await w.clock.advance(1)
    expectStoppedAndSent(w, 'a moment into the step')

    await w.turnEnds({ isAborted: true })
    await w.turnStarts(MESSAGE)
    await w.clock.settle()
    expectWrittenOnce(w, paths, source, 'its turn started')

    await turnSettled(w)
    await w.clock.advance(QUIET_MS + WATCH_MS)
    expectWrittenOnce(w, paths, source, 'nothing after')
    expect(w.aborted, 'one stop').toEqual(['turn-1'])
  })

  test(`${source}: Claude closing the ask by a tool of its own while the window holds the reply to it leaves the message empty at the step after: it is let go, the turn never stopped`, async ($, on) => {
    const w = world($, on)
    const { id, claim } = await replying[source](w)

    await w.turnStarts('Carry on.')
    await claim()
    await w.call('resolve', { item: id, reason: 'Done in the chat' })
    await w.steps()
    await w.clock.advance(STEP_MS)

    expect(w.aborted, 'the turn runs on').toEqual([])
    expect(w.submitted).toEqual([])
    expect(w.state.inFlight).toBeNull()
  })
}

test("send: a step with no tool of Claude's own returned since the last step stops nothing: the message goes at a step after a tool", async ($, on) => {
  const w = world($, on)
  const { claim } = await replying.send(w)

  await w.turnStarts('Carry on.')
  await w.steps()
  await toolRan(w)
  await w.steps()
  await w.clock.advance(STEP_MS)
  await claim()
  await w.steps()
  await w.clock.advance(STEP_MS)
  expectHeldMidTurn(w, 'send', 'a step after a step')

  await steppedAfterTool(w)
  expectStoppedAndSent(w, 'the step after a tool')
})

test("send: a turn's first step stops nothing, though the last turn ended on a tool of Claude's own with no step after it", async ($, on) => {
  const w = world($, on)
  const { claim } = await replying.send(w)

  await w.turnStarts('Carry on.')
  await toolRan(w)
  await turnSettled(w)
  await w.turnStarts('Carry on.')
  await claim()
  await w.steps()
  await w.clock.advance(STEP_MS)
  expectHeldMidTurn(w, 'send', "the turn's first step")
})

for (const origin of [
  { kind: 'composer' },
  { kind: 'task-notification' },
  { kind: 'peer' },
] as const) {
  test(`send: a prompt raised over the turn (${origin.kind}) waits in Claude Code's queue, holding the message through a step whose request does not take it in; at the step that does, the message goes after it`, async ($, on) => {
    const w = world($, on)
    const { claim } = await replying.send(w)

    await w.turnStarts('Carry on.')
    await claim()
    await w.raises(TYPED, origin)
    await steppedAfterTool(w)
    expect(w.aborted, 'the turn runs on').toEqual([])
    expectHeldBehindTyped(w, 'held while the prompt is queued')

    await steppedTakingIn(w)
    expectStoppedAndSent(w, 'the prompt taken in', [TYPED])
  })
}

test('send: a prompt Lee typed mid-turn, still in its hooks, holds the message at a step; gone on, it holds it until a step takes it in', async ($, on) => {
  const typing = slowPrompt(on)
  const w = world($, on)
  const { claim } = await replying.send(w)

  await w.turnStarts('Carry on.')
  await claim()

  const typed = w.raises()

  await typing.arrived
  await steppedAfterTool(w)
  expectHeldMidTurn(w, 'send', 'held while in its hooks')

  typing.goOn()
  await typed
  await steppedAfterTool(w)
  expect(w.aborted, 'held while queued').toEqual([])

  await steppedTakingIn(w)
  expectStoppedAndSent(w, 'the prompt taken in', [TYPED])
})

test("send: a prompt Lee typed between turns, still in its hooks as a turn of a task's notification starts, holds the message at that turn's step after a tool, though it was raised over no turn", async ($, on) => {
  const typing = slowPrompt(on)
  const w = world($, on)
  const { claim } = await replying.send(w)

  await w.clock.advance(2 * SETTLE_MS)

  const typed = $.prompt.submit({ ...PROMPT, text: TYPED })

  await typing.arrived
  await claim()
  await w.turnStarts('A background task finished.')
  await steppedAfterTool(w)
  expectHeldMidTurn(w, 'send', "held while Lee's prompt is in its hooks")

  typing.goOn()
  await typed
  await steppedTakingIn(w)
  expectStoppedAndSent(w, 'the prompt taken in', [TYPED])
})

test('send: a prompt raised over the turn and dropped on its way in never queues: the message goes at the step after a tool', async ($, on) => {
  const typing = slowPrompt(on)
  const w = world($, on)
  const { claim } = await replying.send(w)

  await w.turnStarts('Carry on.')
  await claim()

  const typed = w.raises()

  await typing.arrived
  typing.drop()
  await typed
  await steppedAfterTool(w)
  expectStoppedAndSent(w, 'nothing queued')
})

test("send: another plugin's prompt submitted mid-turn, which waits for the session to be idle, carries no turn's id, and holds nothing at the step", async ($, on) => {
  const w = world($, on)
  const { claim } = await replying.send(w)
  const other = 'A prompt from another plugin.'

  await w.turnStarts('Carry on.')
  await claim()
  await $.prompt.submit({ text: other, wait: false, origin: { kind: 'plugin', name: 'other' } })
  await steppedAfterTool(w)
  expectStoppedAndSent(w, 'nothing queued over the turn', [other])
})

test("send: a subagent's own task's notification, taken into its request with no prompt raised, takes no prompt out of the main conversation's queue: one raised over the turn still holds the message", async ($, on) => {
  const w = world($, on)
  const { claim } = await replying.send(w)

  await w.turnStarts('Carry on.')
  await claim()
  await w.raises(PEER, { kind: 'peer' })
  await toolRan(w)
  await w.steps()
  await w.attaches({ agentId: AGENT })
  await w.clock.advance(STEP_MS)
  expectHeldBehind(w, PEER, "the subagent's attachment counts nothing")

  await steppedTakingIn(w)
  expectStoppedAndSent(w, 'the peer taken in', [PEER])
})

test("send: a peer's message raised over the turn counts as queued from its hook's entry: a step while it is still on its way through the hooks stops nothing, and the message goes at the step that takes it in", async ($, on) => {
  const arriving = slowPrompt(on, PEER)
  const w = world($, on)
  const { claim } = await replying.send(w)

  await w.turnStarts('Carry on.')
  await claim()

  const raised = w.raises(PEER, { kind: 'peer' })

  await arriving.arrived
  await steppedAfterTool(w)
  expectHeldMidTurn(w, 'send', 'held while it is on its way')

  arriving.goOn()
  await raised
  await steppedTakingIn(w)
  expectStoppedAndSent(w, 'the peer taken in', [PEER])
})

test('send: a queued_command raised again with nothing queued, as on a resume, takes nothing out: a prompt raised over the turn after it still holds the message', async ($, on) => {
  const w = world($, on)
  const { claim } = await replying.send(w)

  await w.turnStarts('Carry on.')
  await claim()
  await w.attaches()
  await w.raises(PEER, { kind: 'peer' })
  await steppedAfterTool(w)
  expectHeldBehind(w, PEER, 'held while the peer is queued')

  await steppedTakingIn(w)
  expectStoppedAndSent(w, 'the peer taken in', [PEER])
})

test("send: /sitrep typed mid-turn runs at once, an immediate command answering the clear its Enter made: the send pressed in the board it opens goes at the next step after a tool", async ($, on) => {
  const w = world($, on)
  const { claim } = await replying.send(w)

  await w.turnStarts('Carry on.')
  await w.typesCommand('sitrep')
  await claim()
  await steppedAfterTool(w)
  expectStoppedAndSent(w, 'the board opened mid-turn')
})

test("send: a command run between turns answers no clear of the next turn: a slash command typed mid-turn there, its clear unanswered, still keeps the message to that turn's end", async ($, on) => {
  const w = world($, on)
  const { claim } = await replying.send(w)

  await w.turnStarts('Carry on.')
  await turnEnded(w)
  await w.typesCommand('sitrep')
  await w.turnStarts('Look at the failing test instead.')
  await claim()
  await w.clears()
  await steppedAfterTool(w)
  expectHeldMidTurn(w, 'send', 'held while the command may wait')
})

test("send: a slash command Lee types mid-turn waits in Claude Code's queue unseen, the prompt box's clear all that is heard, no run answering it: nothing stops the turn, and the message goes a second after it ends", async ($, on) => {
  const w = world($, on)
  const { paths, claim } = await replying.send(w)

  await w.turnStarts('Carry on.')
  await claim()
  await w.clears()
  await steppedAfterTool(w)
  await steppedTakingIn(w)
  expectHeldMidTurn(w, 'send', "held to the turn's end")

  await turnSettled(w)
  expectWrittenOnce(w, paths, 'send', 'goes a second after the turn ends')
})

test('send: the prompt box changed mid-turn by a recalled prompt, an undo or a fill is not cleared, and holds nothing: the message goes at the step after a tool', async ($, on) => {
  const w = world($, on)
  const { claim } = await replying.send(w)

  await w.turnStarts('Carry on.')
  await claim()
  await w.boxChanges({ kind: 'history' }, 'Run the tests again.')
  await w.boxChanges({ kind: 'undo' })
  await w.boxChanges({ kind: 'plugin', name: 'other' }, 'A draft from another plugin.')
  await steppedAfterTool(w)
  expectStoppedAndSent(w, 'nothing queued')
})

test("send: what was queued and cleared over one turn, and never taken into its requests, goes on as turns of its own: it holds nothing at the next turn's step after a tool", async ($, on) => {
  const w = world($, on)
  const { claim } = await replying.send(w)

  await w.turnStarts('Carry on.')
  await w.raises()
  await w.clears()
  await turnEnded(w)
  await w.turnStarts(TYPED)
  await claim()
  await steppedAfterTool(w)
  expect(w.aborted, 'the next turn stopped at its step').toEqual(['turn-2'])
  expect(w.submitted, 'the message after the prompt').toEqual([TYPED, MESSAGE])
})

test("send: a prompt or a command Lee sends from the bridge leaves this window's prompt box alone: neither answers a clear, and a slash command typed beside them still keeps the message to the turn's end", async ($, on) => {
  const w = world($, on)
  const { claim } = await replying.send(w)

  await w.turnStarts('Carry on.')
  await claim()
  await w.clears()
  await w.raises(TYPED, { kind: 'bridge' })
  await $.command.run({
    command: 'sitrep',
    args: '',
    origin: { kind: 'bridge' },
    presentation: { isFullscreen: true, columns: 160 },
  })
  await steppedTakingIn(w)
  expect(w.aborted, 'the turn runs on').toEqual([])
  expectHeldBehindTyped(w, 'held while the command may wait')
})

test("send: what else a request carries, as today's date, takes no prompt out of Claude Code's queue: one raised over the turn still holds the message", async ($, on) => {
  const w = world($, on)
  const { claim } = await replying.send(w)

  await w.turnStarts('Carry on.')
  await claim()
  await w.raises()
  await toolRan(w)
  await w.steps()
  await w.attaches({ type: 'date' })
  await w.clock.advance(STEP_MS)
  expect(w.aborted, 'the turn runs on').toEqual([])
  expectHeldBehindTyped(w, 'held while the prompt is queued')
})

const QUESTION = {
  questions: [
    {
      question: 'Which edge?',
      header: 'Edge',
      options: [
        { label: 'Left', description: 'As drawn' },
        { label: 'Right', description: 'Nearer the menu bar' },
      ],
      multiSelect: false,
    },
  ],
}

for (const [what, tool, args, result] of [
  ['a tool', 'Read', { file_path: '/repo/DESIGN.md' }, 'read'],
  ['a question', 'AskUserQuestion', QUESTION, { answers: { 'Which edge?': 'Left' } }],
] as const) {
  test(`send: ${what} of Claude's own started within the moment after the step holds the message, stopping no tool: it goes at the step after that returns`, async ($, on) => {
    const w = world($, on)
    const { claim } = await replying.send(w)

    await w.turnStarts('Carry on.')
    await claim()
    await toolRan(w)
    await w.steps()

    const running = w.calls(tool, args)

    await w.clock.settle()
    await w.clock.advance(STEP_MS)
    expectHeldMidTurn(w, 'send', `held while ${what} runs`)

    running.finish(result)
    await running.done
    await w.steps()
    await w.clock.advance(STEP_MS)
    expectStoppedAndSent(w, `${what} returned`)
  })
}

test("send: a subagent's steps, and its tools returning, are not the main conversation's: neither stops Claude's turn", async ($, on) => {
  const w = world($, on)
  const { claim } = await replying.send(w)

  await w.turnStarts('Carry on.')
  await claim()

  const theirs = w.calls('Bash', { command: 'bun lint', description: 'Lint' }, { agentId: AGENT })

  theirs.finish()
  await theirs.done
  await w.steps()
  await w.clock.advance(STEP_MS)
  expectHeldMidTurn(w, 'send', "a subagent's tool returned")

  await toolRan(w)
  await w.steps(AGENT)
  await w.clock.advance(STEP_MS)
  expectHeldMidTurn(w, 'send', "a subagent's step")

  await w.steps()
  await w.clock.advance(STEP_MS)
  expectStoppedAndSent(w, "Claude's own step after its tool")
})

test("send: a tool of a stopped turn, its end heard only once the next turn began, as one the window's stop killed, answers none of that turn's steps: its first step stops nothing", async ($, on) => {
  const w = world($, on)
  const { claim } = await replying.send(w)

  await w.turnStarts('Carry on.')

  const killed = w.calls('Read', { file_path: '/repo/DESIGN.md' })

  await w.clock.settle()
  await turnEnded(w, { isAborted: true })
  await w.turnStarts('Look at the failing test instead.')
  await claim()
  killed.finish()
  await killed.done
  await w.steps()
  await w.clock.advance(STEP_MS)
  expectHeldMidTurn(w, 'send', "the next turn's first step")

  await steppedAfterTool(w)
  expect(w.aborted, 'a tool of its own returned').toEqual(['turn-2'])
  expect(w.submitted).toEqual([MESSAGE])
})

test('send: a stop refused, the turn having ended of itself meanwhile, still submits the message, and it is written down once', async ($, on) => {
  const w = world($, on)
  const { paths, claim } = await replying.send(w)

  await w.turnStarts('Carry on.')
  await claim()
  w.refuseAborts('turn-1 is not the running turn')
  await steppedAfterTool(w)
  expect(w.aborted, 'refused').toEqual([])
  expect(w.submitted, 'submitted all the same').toEqual([MESSAGE])
  expect(w.logs).toContain(
    "sitrep: stopping Claude's turn for the message failed: sitrep: $.turn.abort: turn-1 is not the running turn",
  )

  await turnSettled(w)
  await w.turnStarts(MESSAGE)
  await turnSettled(w)
  expectWrittenOnce(w, paths, 'send', 'once')
})

test("send: the stopped turn's end, heard while the message's submit waits on Claude Code, carries nothing on: the message goes in once, as its turn starts", async ($, on) => {
  const w = world($, on)
  const { paths, claim } = await replying.send(w)

  await w.turnStarts('Carry on.')
  await claim()

  const turn = w.holdPrompts()
  const stepped = steppedAfterTool(w)

  await turn.arrived
  await w.turnEnds({ isAborted: true })
  expect(w.submitted, 'submitted once').toEqual([MESSAGE])
  expect(w.state.inFlight, 'on its way').toMatchObject({ isHeld: false, isTaken: false })

  await w.turnStarts(MESSAGE)
  turn.end()
  await stepped
  await turnSettled(w)
  await w.clock.advance(QUIET_MS + WATCH_MS)
  expectWrittenOnce(w, paths, 'send', 'written down once')
})

for (const reason of ['error', 'refusal'] as const) {
  test(`a turn ended by ${reason === 'error' ? 'an API error' : "the model's refusal"} lets the held message go a second after it, as an answered one does`, async ($, on) => {
    const w = world($, on)
    const { paths, claim } = await replying.send(w)

    await w.turnStarts('Carry on.')
    await claim()
    expectHeld(w, 'send', 'held mid-turn')

    await $.turn.complete({
      answer: '',
      durationMs: 1_000,
      isAborted: false,
      turnId: 'turn-1',
      ...(reason === 'refusal'
        ? { reason, refusal: { category: null, explanation: null } }
        : { reason }),
    })
    await w.clock.advance(SETTLE_MS - 1)
    expectHeld(w, 'send', 'held through the second')

    await w.clock.advance(1)
    expectWrittenOnce(w, paths, 'send', 'submitted a second after the turn ends')
  })
}

test('a turn Lee stopped lets the held message go as it ends: no prompt of his is dequeued behind it, so there is no second to wait', async ($, on) => {
  const w = world($, on)
  const { paths, claim } = await replying.send(w)

  await w.turnStarts('Carry on.')
  await claim()
  await turnEnded(w, { isAborted: true })
  expectWrittenOnce(w, paths, 'send', 'submitted as the turn ends')
})

test("Lee's send pressed within the second after he stopped Claude's turn goes at once, inside the press", async ($, on) => {
  const w = world($, on)
  const { paths, ui } = await replying.send(w)

  await w.turnStarts('Carry on.')
  await turnEnded(w, { isAborted: true })
  await w.clock.advance(SETTLE_MS / 4)
  await ui.press({ key: 'send' })
  expectWrittenOnce(w, paths, 'send', 'goes at once')
})

test('a turn stopped on a permission prompt or a question is still mid-turn: the send stays held through the stop and after it, until the turn ends', async ($, on) => {
  const w = world($, on)
  const { paths, claim } = await replying.send(w)

  await w.turnStarts('Carry on.')

  const pr = w.calls(
    'Bash',
    { command: 'gh pr create --fill', description: 'Open the pull request' },
    { verdict: 'ask', isShown: true },
  )
  const asked = w.calls('AskUserQuestion', {
    questions: [
      {
        question: 'Which edge?',
        header: 'Edge',
        options: [
          { label: 'Left', description: 'As drawn' },
          { label: 'Right', description: 'Nearer the menu bar' },
        ],
        multiSelect: false,
      },
    ],
  })

  await w.clock.settle()
  expect(w.state.activity?.stops.map(stop => stop.is).sort(), 'stopped on Lee').toEqual([
    'permission',
    'question',
  ])

  await claim()
  expectHeld(w, 'send', 'held through the stop')

  pr.finish()
  asked.finish({ answers: { 'Which edge?': 'Left' } })
  await Promise.all([pr.done, asked.done])
  expectHeld(w, 'send', 'held after the stop')

  await turnSettled(w)
  expectWrittenOnce(w, paths, 'send', 'goes a second after the turn ends')
})

test("send: while held, Ready to send says it goes in after Claude's current step, with its take-back; taken back, its replies are back as they were, editable and removable, the heartbeat says them no more, and the ask waits on Lee again", async ($, on) => {
  const w = world($, on)
  const { paths, id, ui } = await replying.send(w)
  const key = w.item(id)
  const queued = w.state.queue

  await w.turnStarts('Carry on.')
  await ui.press({ key: 'send' })
  await w.clock.advance(WATCH_MS)

  expectHeld(w, 'send', 'held')
  expect(await ui.find({ type: 'Text', text: HELD }), 'what it waits for').toBeDefined()
  expect(await ui.find({ key: w.takeBack(), text: TAKE_BACK }), 'its take-back').toBeDefined()
  expect(await ui.find({ type: 'Text', text: '· on its way' }), 'its reply, on its way').toBeDefined()
  expect(await ui.find({ key: `unready:${key}` }), 'frozen while it goes').toBeUndefined()
  expect(await ui.find({ key: 'send' })).toBeUndefined()
  expect(sendingIn(w, paths), 'said in the heartbeat').toBeDefined()
  expect(w.state.board?.waiting).toBe(0)
  expect(await asksOnBand(w), 'none on the band').toBe('0 asks')

  await ui.press({ key: w.takeBack() })

  expect(w.state.inFlight).toBeNull()
  expect(w.state.queue).toEqual(queued)
  expect(await ui.find({ type: 'Text', text: HELD })).toBeUndefined()
  expect(await ui.find({ text: TAKE_BACK })).toBeUndefined()
  expect(await ui.find({ type: 'Text', text: '· not sent yet' }), 'its reply, not sent').toBeDefined()
  expect(await ui.find({ key: `unready:${key}` }), 'removable').toBeDefined()
  expect(await ui.find({ key: `undo:${key}` }), 'undone from its ask').toBeDefined()
  expect(await ui.find({ key: `readyrewrite:${key}`, text: '✎ comment' }), 'editable').toBeDefined()
  expect(await ui.find({ key: 'send' }), 'sent again').toBeDefined()
  expect(sendingIn(w, paths), 'said no more').toBeUndefined()
  expect(w.state.board?.waiting, 'at once, not at the next look').toBe(1)
  expect(await asksOnBand(w), 'one on the band').toBe('1 ask')

  await turnSettled(w)
  expect(w.submitted, 'nothing goes after the turn ends').toEqual([])
  expect(kindsIn(w, paths.log(W1))).toEqual(['ask'])
})

test("send: held mid-turn, it is taken back while a subagent's run is under way: nothing goes as that run or Claude's turn ends", async ($, on) => {
  const w = world($, on)
  const { paths, ui, claim } = await replying.send(w)
  const queued = w.state.queue

  await w.turnStarts('Carry on.')
  await claim()
  await w.agentRunStarts(AGENT)
  await ui.press({ key: w.takeBack() })

  expect(w.state.inFlight).toBeNull()
  expect(w.state.queue).toEqual(queued)

  await turnEnded(w, { agentId: AGENT })
  await turnSettled(w)
  expect(w.submitted).toEqual([])
  expect(kindsIn(w, paths.log(W1))).toEqual(['ask'])
})

test('send: taken back, it can be sent again, held again while Claude is mid-turn, and goes a second after the turn ends', async ($, on) => {
  const w = world($, on)
  const { paths, ui } = await replying.send(w)

  await w.turnStarts('Carry on.')
  await ui.press({ key: 'send' })
  await ui.press({ key: w.takeBack() })
  await ui.press({ key: 'send' })
  expectHeld(w, 'send', 'held again')

  await turnSettled(w)
  expectWrittenOnce(w, paths, 'send', 'goes a second after the turn ends')
})

test('send: held on through the turn of a prompt Lee typed, starting within the second after the last turn ended, it can still be taken back, and nothing goes as that turn ends', async ($, on) => {
  const w = world($, on)
  const { paths, ui, claim } = await replying.send(w)
  const queued = w.state.queue

  await w.turnStarts('Carry on.')
  await claim()
  await turnEnded(w)
  await w.clock.advance(SETTLE_MS / 2)
  await w.turnStarts('Lee typed this meanwhile.')
  await w.clock.advance(SETTLE_MS)
  expect(await ui.find({ key: w.takeBack(), text: TAKE_BACK }), 'its take-back').toBeDefined()

  await ui.press({ key: w.takeBack() })
  expect(w.state.inFlight).toBeNull()
  expect(w.state.queue).toEqual(queued)

  await turnSettled(w)
  expect(w.submitted).toEqual([])
  expect(kindsIn(w, paths.log(W1))).toEqual(['ask'])
})

test('send: pressed just after a turn ended, the message waits out what is left of the second, then goes', async ($, on) => {
  const w = world($, on)
  const { paths, claim } = await replying.send(w)

  await w.turnStarts('Carry on.')
  await turnEnded(w)
  await w.clock.advance(SETTLE_MS / 4)
  await claim()
  await w.clock.advance((SETTLE_MS * 3) / 4 - 1)
  expectHeld(w, 'send', 'held for the rest of the second')

  await w.clock.advance(1)
  expectWrittenOnce(w, paths, 'send', 'goes as the second ends')
})

test('send: once submitted it cannot be taken back: the control is gone, and Ready to send says it is sending', async ($, on) => {
  const w = world($, on)
  const { paths, ui, claim } = await replying.send(w)

  await w.turnStarts('Carry on.')
  await claim()
  expect(await ui.find({ key: w.takeBack() })).toBeDefined()

  const turn = w.holdPrompts()
  const ended = turnSettled(w)

  await turn.arrived
  expect(w.state.inFlight).toMatchObject({ isHeld: false, isTaken: false })
  expect(await ui.find({ text: TAKE_BACK })).toBeUndefined()
  expect(await ui.find({ type: 'Text', text: '⧗ Sending.' })).toBeDefined()
  expect(sendingIn(w, paths), 'still on its way').toBeDefined()

  turn.end()
  await ended
  await w.clock.settle()
  expectWrittenOnce(w, paths, 'send', 'written down once')
})

test("the turn's end landing before a take-back it raced: the take-back finds the send submitted and lets it be, and it is written down once", async ($, on) => {
  const w = world($, on)
  const takingBack = writeDoor(on)
  const { paths, ui, claim } = await replying.send(w)

  await w.turnStarts('Carry on.')
  await claim()
  takingBack.hold(flights => flights.length === 0)

  const pressed = ui.press({ key: w.takeBack() })

  await takingBack.arrived

  const turn = w.holdPrompts()
  const ended = turnSettled(w)

  await turn.arrived
  takingBack.open()
  await w.clock.settle()
  expect(w.state.inFlight, 'still on its way').toMatchObject({ isHeld: false, isTaken: false })

  turn.end()
  await Promise.all([pressed, ended])
  await w.clock.settle()
  expectWrittenOnce(w, paths, 'send', 'written down once')
  expect(w.state.queue).toEqual([])
})

test("a take-back landing before the turn's end it raced: the turn's end finds the send gone and submits nothing, its replies back in Ready to send", async ($, on) => {
  const w = world($, on)
  const going = writeDoor(on)
  const { paths, ui, claim } = await replying.send(w)
  const queued = w.state.queue

  await w.turnStarts('Carry on.')
  await claim()
  going.hold(([first]) => first?.isHeld === false)

  const ended = turnSettled(w)

  await going.arrived
  await ui.press({ key: w.takeBack() })
  going.open()
  await ended
  await w.clock.advance(QUIET_MS + WATCH_MS)

  expect(w.submitted).toEqual([])
  expect(w.state.inFlight).toBeNull()
  expect(w.state.queue).toEqual(queued)
  expect(kindsIn(w, paths.log(W1))).toEqual(['ask'])
  expect(w.state.board?.waiting).toBe(1)
})

test('a reload while Claude is mid-turn keeps holding the send, said in the heartbeat, and it goes a second after the turn ends', async ($, on) => {
  const w = world($, on)
  const { paths, claim } = await replying.send(w)

  await w.turnStarts('Carry on.')
  await claim()
  await $.session.start(CONVERSATION)
  await w.clock.advance(WATCH_MS)

  expectHeld(w, 'send', 'still held after the reload')
  expect(sendingIn(w, paths)).toBeDefined()
  expect(w.state.board?.waiting).toBe(0)

  await turnSettled(w)
  expectWrittenOnce(w, paths, 'send', 'goes a second after the turn ends')
})

test("a load that finds the send held between turns, its last load's going cut short as the turn ended, sends it at once", async ($, on) => {
  const w = world($, on)
  let isCut = true

  on('state.set', { plugin: 'sitrep', key: 'inFlight' }, ($, e, next) =>
    isCut && (e.value as SitrepInFlight | null)?.isHeld === false
      ? { deny: 'the load was cut short' }
      : next(e),
  )

  const { paths, ui, claim } = await replying.send(w)

  await w.turnStarts('Carry on.')
  await claim()
  await turnSettled(w)
  expect(w.submitted).toEqual([])
  expect(await ui.find({ key: w.takeBack() }), 'still held').toBeDefined()

  isCut = false
  await $.session.start(CONVERSATION)
  await w.clock.settle()
  expectWrittenOnce(w, paths, 'send', 'sent at once')
})

test("a send left held between turns, its update as the turn ended refused, goes at the window's next look, once", async ($, on) => {
  const w = world($, on)
  let isRefused = true

  on('state.set', { plugin: 'sitrep', key: 'inFlight' }, ($, e, next) =>
    isRefused && (e.value as SitrepInFlight | null)?.isHeld === false
      ? { deny: 'the update failed' }
      : next(e),
  )

  const { paths, ui, claim } = await replying.send(w)

  await w.turnStarts('Carry on.')
  await claim()
  await turnSettled(w)
  expect(w.submitted).toEqual([])
  expect(await ui.find({ key: w.takeBack() }), 'still held').toBeDefined()

  isRefused = false
  await w.clock.advance(WATCH_MS)
  expectWrittenOnce(w, paths, 'send', 'goes at the next look')

  await w.clock.advance(QUIET_MS + WATCH_MS)
  expectWrittenOnce(w, paths, 'send', 'once')
})

test('nothing in flight, a load, a turn and its end, and the looks write no claim; a claim held while a turn runs, the looks leave unwritten', async ($, on) => {
  const w = world($, on)
  const { claim } = await replying.send(w)

  await w.turnStarts('Carry on.')
  await turnEnded(w)
  await w.clock.advance(4 * WATCH_MS)
  expect(w.writes.inFlight).toBeUndefined()

  await w.turnStarts('Carry on.')
  await claim()

  const claimed = w.writes.inFlight

  await w.clock.advance(4 * WATCH_MS)
  expect(claimed).toBe(1)
  expect(w.writes.inFlight).toBe(claimed)
})

/** The conversation ending, for `reason`. */
const ending = (reason: SessionEndReason) => ({ reason, sessionId: W1, resume: { id: W1 } })

test('a send held as a /clear ends the conversation goes into the next, and is written into its session though the window holds none', async ($, on) => {
  const w = world($, on)
  const { paths, claim } = await replying.send(w)

  await w.turnStarts('Carry on.')
  await claim()
  await $.session.end(ending('clear'))
  await w.clock.settle()

  expect(w.state.attachment ?? null).toBeNull()
  expect(w.submitted).toEqual([MESSAGE])
  expect(kindsIn(w, paths.log(W1))).toEqual(WRITTEN.send)
  expect(w.state.inFlight).toBeNull()
})

for (const reason of ['resume', 'prompt_input_exit', 'logout', 'other'] as const) {
  test(`a send held as the conversation ends for ${reason}, no conversation of its own going on, is let go as a take-back lets it go: nothing submitted, its replies in Ready to send as they were`, async ($, on) => {
    const w = world($, on)
    const { paths, claim } = await replying.send(w)
    const queued = w.state.queue

    await w.turnStarts('Carry on.')
    await claim()
    await $.session.end(ending(reason))
    await w.clock.advance(QUIET_MS + WATCH_MS)

    expect(w.state.inFlight).toBeNull()
    expect(w.submitted).toEqual([])
    expect(w.state.queue).toEqual(queued)
    expect(kindsIn(w, paths.log(W1))).toEqual(['ask'])
  })
}

test("inbox: a message held as the conversation ends for a resume is let go, its letters left unmarked in the inbox", async ($, on) => {
  const w = world($, on)
  const { paths, claim } = await replying.inbox(w)

  await w.turnStarts('Carry on.')
  await claim()
  await $.session.end(ending('resume'))
  await w.clock.settle()

  expect(w.state.inFlight).toBeNull()
  expect(w.submitted).toEqual([])
  expect(kindsIn(w, paths.log(W1))).toEqual(['ask'])
  expect(w.files.has(paths.letters(SENDER))).toBe(true)
})

test('a send submitted and not yet taken as the conversation ends for an exit is Claude Code’s: it is left on its way, its claim unwritten', async ($, on) => {
  const w = world($, on)
  const { claim } = await replying.send(w)
  const turn = w.holdPrompts()
  const claiming = claim()

  await turn.arrived

  const claimed = w.writes.inFlight

  await $.session.end(ending('prompt_input_exit'))
  await w.clock.settle()

  expect(w.state.inFlight).toMatchObject({ isHeld: false, isTaken: false })
  expect(w.writes.inFlight).toBe(claimed)

  turn.end()
  await claiming
})

test('inbox: a held message offers no take-back, though the window holds it as it holds a send', async ($, on) => {
  const w = world($, on)
  const { ui, claim } = await replying.inbox(w)

  await w.turnStarts('Carry on.')
  await claim()

  expectHeld(w, 'inbox', 'held as a send is')
  expect(await ui.find({ text: TAKE_BACK })).toBeUndefined()
  expect(await ui.find({ type: 'Text', text: HELD })).toBeUndefined()
})

test('a held send is never let go as never taken: the 30 seconds count from its submit a second after the turn’s end, not its claim', async ($, on) => {
  const w = world($, on)
  const { paths, claim } = await replying.send(w)

  await w.turnStarts('Carry on.')
  await claim()
  await w.clock.advance(2 * QUIET_MS)
  expectHeld(w, 'send', 'held, not let go')

  const turn = w.holdPrompts()

  lost(w.turnEnds())
  await w.clock.advance(SETTLE_MS)
  await turn.arrived
  turn.lose()
  await w.clock.advance(QUIET_MS - 1)
  expect(w.state.inFlight).toMatchObject({ isHeld: false, isTaken: false })

  await w.clock.advance(1)
  expect(w.state.inFlight).toBeNull()
  expect(w.toasts).toContain(
    'Not sent: the message never went in. Your replies are still on the board.',
  )
  expect(w.state.queue).toMatchObject([{ verdict: 'yes' }])
  expect(kindsIn(w, paths.log(W1))).toEqual(['ask'])
})

test('a message submitted between turns that never goes in is let go 30 seconds after its submit, no turn ending, its ask waiting on Lee again at once', async ($, on) => {
  const w = world($, on)
  const { claim } = await replying.send(w)
  const turn = w.holdPrompts()

  // Half a look on, so the message is let go between the watch's looks.
  await w.clock.advance(WATCH_MS / 2)
  lost(claim())
  await turn.arrived
  turn.lose()
  await w.clock.advance(QUIET_MS - 1)
  expect(w.state.inFlight).toMatchObject({ isHeld: false, isTaken: false })
  expect(w.state.board?.waiting).toBe(0)

  await w.clock.advance(1)
  expect(w.state.inFlight).toBeNull()
  expect(w.state.board?.waiting, 'not at the next look').toBe(1)
})

test("a message submitted between turns that never goes in is let go 30 seconds after its submit though a subagent's run starts meanwhile: only a turn of Claude's own is heard", async ($, on) => {
  const w = world($, on)
  const { claim } = await replying.send(w)
  const turn = w.holdPrompts()

  lost(claim())
  await turn.arrived
  turn.lose()
  await w.clock.advance(QUIET_MS / 2)
  await w.agentRunStarts(AGENT)
  await w.clock.advance(QUIET_MS / 2)

  expect(w.state.inFlight).toBeNull()
  expect(w.state.board?.waiting).toBe(1)
})

/** Lee's message carrying a comment on no item alone. */
const COMMENT = 'From the board:\n- Comment, on no ask in particular: “Keep the copy short”'

/** A comment added on no item, alone in Ready to send, as the yes it was added beside is taken out. */
const commentAlone = async (w: World, engine: Engine) => {
  const at = await replying.send(w)

  await adds(w, engine, at.ui, 'Keep the copy short')
  await at.ui.press({ key: `unready:${w.item(at.id)}` })

  return at
}

test('a send of an added comment alone is held for Claude’s turn, frozen, as any send; taken back it is as it was, and sent again it goes a second after the turn ends', async ($, on) => {
  const w = world($, on)
  const { paths, ui } = await commentAlone(w, $)
  const queued = w.state.queue
  const key = addedAs(w, 'Keep the copy short')

  await w.turnStarts('Carry on.')
  await ui.press({ key: 'send' })
  await w.clock.advance(WATCH_MS)
  expectHeld(w, 'send', 'held')
  expect(await readyRows(ui)).toEqual([
    'READY TO SEND1 reply',
    '',
    'on its way to this session',
    'Your comment',
    '└ “Keep the copy short”',
    `${HELD} ${TAKE_BACK}`,
  ])

  await ui.press({ key: w.takeBack() })
  expect(w.state.inFlight).toBeNull()
  expect(w.state.queue).toEqual(queued)
  expect(await ui.find({ key: `unready:${key}` }), 'removable').toBeDefined()
  expect(await ui.find({ key: `readyrewrite:${key}`, text: '✎ edit' }), 'editable').toBeDefined()

  await ui.press({ key: 'send' })
  await turnSettled(w)
  expect(w.submitted).toEqual([COMMENT])
  expect(kindsIn(w, paths.log(W1))).toEqual(['ask'])
  expect(w.state.queue).toEqual([])
  expect(w.state.inFlight).toBeNull()
})

test('a send of an added comment alone, taken back as the turn’s end raced it: the turn’s end landing second submits nothing, the comment back in Ready to send', async ($, on) => {
  const w = world($, on)
  const going = writeDoor(on)
  const { ui } = await commentAlone(w, $)
  const queued = w.state.queue

  await w.turnStarts('Carry on.')
  await ui.press({ key: 'send' })
  going.hold(([first]) => first?.isHeld === false)

  const ended = turnSettled(w)

  await going.arrived
  await ui.press({ key: w.takeBack() })
  going.open()
  await ended
  await w.clock.advance(QUIET_MS + WATCH_MS)

  expect(w.submitted).toEqual([])
  expect(w.state.inFlight).toBeNull()
  expect(w.state.queue).toEqual(queued)
})

test('a comment added while a send waits joins none of it: it is a queue of its own, and sent, a send of its own after the first', async ($, on) => {
  const w = world($, on)
  const drawn = await replying.send(w)

  await drawn.ui.unmount()

  // Tall enough for Ready to send to list both sends whole.
  const ui = await w.pane('terminal', { ...DOCKED, scroll: { offset: 0, bodyRows: 60 } })

  await adds(w, $, ui, 'Keep the copy short')
  await w.turnStarts('Carry on.')
  await ui.press({ key: 'send' })
  // The + is on send's row, which shows only while a reply waits to be sent.
  const other = await asked(w, { wants: 'yes', yes: 'Approve', title: 'Review the footer' })

  await pressYes(ui, w.item(other))
  await adds(w, $, ui, 'Then the footer')
  await ui.press({ key: `unready:${w.item(other)}` })

  expect((await readyRows(ui)).slice(-6)).toEqual([
    '',
    'to this session',
    'Your comment ✕',
    '└ “Then the footer” ✎ edit',
    ...CONTROLS,
  ])

  await ui.press({ key: 'send' })
  expect(w.flights().map(({ replies }) => replies.map(each => each.note))).toEqual([
    [undefined, 'Keep the copy short'],
    ['Then the footer'],
  ])

  await turnSettled(w)
  await w.turnStarts(w.submitted[0] ?? '')
  await turnSettled(w)
  expect(w.submitted).toEqual([
    `${MESSAGE}\n- Comment, on no ask in particular: “Keep the copy short”`,
    'From the board:\n- Comment, on no ask in particular: “Then the footer”',
  ])
})
