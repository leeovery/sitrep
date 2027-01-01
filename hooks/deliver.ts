/**
 * Lee's replies, delivered to Claude as Lee's own message: Lee's sends of
 * the held session's replies (send.ts), or the replies other sessions left
 * in its inbox (receive.ts). Each message is claimed in `$.state` before it
 * is submitted, the window's messages in flight kept in the order claimed. A
 * send is claimed behind the sends ahead of it, never behind the inbox's;
 * the inbox's only with nothing in flight. The claim holds what it takes to
 * write the message down: the session it goes to, the writer that claimed
 * it, its text, and the replies it carries, their ids fixed. A comment Lee
 * added on no item goes in the claim as a reply does, the last of its lines:
 * it holds the claim to its end, though it is written down nowhere.
 *
 * The window holds each message while the main conversation is mid-turn,
 * and submits the first at Claude's next step after a tool of its own
 * returned, stopping the turn there, while nothing waits in Claude Code's
 * queue; else once the conversation has been between turns a second: at
 * once when it has been at the claim, else a second after the turn ends, so
 * a prompt Lee typed mid-turn goes first, or at once after a turn stopped.
 * The next is held until that one has ended and its turn started, and goes
 * as the first did, so each goes in as its own prompt, in the order
 * claimed. Nothing takes a prompt back out of Claude Code's queue, but a
 * send the window holds Lee can take back: one update of the claims
 * decides between the two, so a send is taken back or goes, never both.
 *
 * A message held is judged again, reply by reply, as it goes, and only
 * then: one its item stands settled for, closed, dropped or edited past it
 * (core's `settledBy`), or a pick-up whose item left Parked, leaves it and
 * Ready to send with no word, the message written again as one carrying
 * only the replies left, and one left with nothing is let go, as a
 * take-back lets it go. An added comment, with no item to settle it, goes
 * whatever leaves. A session read in part drops none: the message goes
 * as claimed but for a pick-up whose item such a read shows gone, held back
 * in Ready to send. The same discipline holds: one update decides between a
 * take-back and the submit, the judging with it.
 *
 * Claude Code taking it is heard from the submit resolving with no drop, or
 * from the turn it starts, whose text is the message's; whichever comes
 * first writes it down, into the session it went to, whatever the window
 * holds by then, and a pick-up of an item another session of its project
 * parked into that session; an added comment nowhere, being on no item a
 * reader could fold it onto, so a message of those alone writes nothing.
 * Writing it down again finds its lines there and writes nothing. A message
 * refused is let go at once; one never heard is let go once the window has
 * been quiet a while without it since its submit. Either way, and taken
 * back, its replies are left as they were, for Lee's next send or the
 * inbox's next look. One refused because Lee stopped Claude's turn is held
 * again instead, and the window marked stopped: nothing is submitted until
 * Lee's input is heard, or he presses send or send now, whose submit
 * carries his press.
 *
 * Every change to the claims goes to the heartbeat as well, which says the
 * replies each send carries to its own session from its claim to its end, so
 * every reader has them on their way as soon as Lee sends them.
 */
import type { PromptOrigin, PromptSubmitResult, Timer } from 'claude-code'
import {
  boardMessage,
  deliveredMark,
  isAdded,
  isObject,
  isToItem,
  messageText,
  sentLines,
  settledBy,
  USER,
  type Body,
  type Entry,
  type FolderKey,
  type Session,
} from '../core'
import type {
  SitrepCarried,
  SitrepInFlight,
  SitrepQueued,
  SitrepReplyBody,
  SitrepSource,
  SitrepStoredFlights,
} from '../types'
import { betweenTools, betweenTurns, settling } from './activity'
import { filedNow, lookAround, readAt } from './around'
import { isAtOnce, refusedWords, type AtOnce } from './atonce'
import { folderAmong, folderHolding, folderKeys } from './folders'
import { logFailure, rootFor, type Host } from './host'
import { writeHeld, writeInto, type Into } from './into'
import { freshenMedia } from './media'
import { isQueueEmpty, isStepAfterTool } from './midturn'
import type { FoldedRead } from './reader'
import { isCarriedBy, namedIn, queuing, repliedTo, unqueuing } from './queue'
import { LINGER_MS, tickAfter } from './scene'
import { changedKnown, postKnown, type ChangedThere } from './seen'
import {
  attached,
  flightNow,
  heldProject,
  heldRead,
  isHoldOn,
  refresh,
  sayInFlight,
  serially,
} from './window'

/** The name Claude Code knows the mod by: what a prompt it submitted carries as its origin. */
const PLUGIN = 'sitrep'

/** How long the band flashes the replies that came in. */
export const FLASH_MS = 5_000

/**
 * How long the window stays quiet after a submit, or after a turn, no other
 * turn starting, before a message never heard is let go. A prompt submitted
 * between turns starts its own turn about 13 ms after (live), and one
 * waiting behind a turn about 40 ms after that turn ends, once the prompt's
 * hooks have run, each plugin's held to its budget of seconds; one still
 * unheard this long after was never going in, so letting it go sends
 * nothing twice.
 */
export const QUIET_MS = 30_000

/**
 * How long the main conversation is between turns before a held message
 * goes. A prompt Lee typed mid-turn starts its own turn as that turn ends
 * (live, 27 November 2026: its first request 57 ms after it left Claude
 * Code's queue), and a message submitted as the turn ends lands in the
 * queue behind it, past taking back; one held this long is held on for the
 * typed prompt's turn instead. A turn stopped, by Lee or by the window,
 * dequeues no prompt behind it, and waits none of it (core's `settlesAt`).
 */
export const SETTLE_MS = 1_000

export const STILL_THERE = 'Your replies are still on the board.'

/** Why an answer that went with Lee's prompt is gone from the board: it never went in, and its image went with the prompt. */
export const RIDE_LOST = "Your answer with the image didn't go in: write it again."

const UNWRITTEN = 'Claude has your replies, but the board could not write them down yet.'

const NEVER_WENT_IN = 'the message never went in'

/**
 * Claude Code's refusal of every plugin's prompt once Lee has stopped
 * Claude's turn, until he next sends input in the window: proven live 5
 * November 2026, Claude Code 2.1.318, whose `$.prompt.submit` gives the
 * reason as text alone.
 */
const STOPPED = 'the session was stopped and nobody has sent input since'

const isStoppedRefusal = (refusal: string) => refusal.includes(STOPPED)

/** The messages in flight `$.state` kept, in the order claimed: one alone, as builds before several sends kept it, or a list. */
const listed = (kept: SitrepStoredFlights): unknown[] => {
  if (kept === null) {
    return []
  }

  return Array.isArray(kept) ? kept : [kept]
}

/**
 * Whether a value `$.state` kept reads as a claim. A build before several
 * sends, switched back to, reads a list as one claim spread into an object
 * (`{ 0: …, 1: …, isHeld: false }`), which an update of its writes back: no
 * claim, and never read as one, nor as the claims inside it, whose replies
 * that build let Lee cancel or send again.
 */
const isClaimShaped = (value: unknown): value is SitrepInFlight =>
  isObject(value) &&
  (value.source === 'send' || value.source === 'inbox') &&
  typeof value.project === 'string' &&
  typeof value.session === 'string' &&
  typeof value.writer === 'string' &&
  typeof value.text === 'string' &&
  typeof value.claimedAt === 'number' &&
  Array.isArray(value.replies)

/**
 * The messages in flight as `$.state` kept them, each held only where it
 * says so: a load from before the window held messages (23 October 2026)
 * left its claim without `isHeld`, submitted as it was claimed.
 */
export const keptFlights = (kept: SitrepStoredFlights): SitrepInFlight[] =>
  listed(kept)
    .filter(isClaimShaped)
    .map(each => ({ ...each, isHeld: each.isHeld === true }))

/** The messages in flight as `$.state` keeps them: one alone, and none as null, as builds before several sends kept them, so a build switched back to still reads them. */
export const storedFlights = (flights: SitrepInFlight[]): SitrepStoredFlights => {
  const [only, ...more] = flights

  if (only === undefined) {
    return null
  }

  return more.length === 0 ? only : flights
}

/** A message as its source hands it over, to be claimed. */
export type Outgoing = Omit<SitrepInFlight, 'claimedAt' | 'isHeld' | 'isTaken'>

/**
 * What follows a message, by its source: `written`, as each write puts it
 * down, before its claim ends, so nothing in between shows it otherwise;
 * `ended`, once, as its claim ends; `notTaken`, once it went nowhere.
 */
type After = {
  written: (host: Host, delivery: SitrepInFlight) => Promise<void>
  ended: (host: Host, delivery: SitrepInFlight) => Promise<void>
  notTaken: (host: Host, why: string) => void
}

let flashing: Timer | undefined

let quiet: Timer | undefined

/** The wait for the conversation to have been between turns `SETTLE_MS`, should one be under way. */
let settle: Timer | undefined

/** How many turns have started since this load began: a quiet that saw one start never lets go. */
let turns = 0

/** How often Lee's input has been heard since this load began: a refusal of a submit made before the latest is stale. */
let inputs = 0

/** How many slash commands Lee typed are running: nothing is submitted meanwhile. */
let commands = 0

/**
 * A prompt of Lee's on its way in: whether it went on, its `next` resolving
 * with no drop, and the quiet that ends its hold should nothing else.
 */
type Arriving = { isGoneOn: boolean; quiet: Timer }

/**
 * The prompts of Lee's on their way in: in their `prompt.submit` hooks, or
 * gone on between turns, the turn they start not yet heard. Nothing is
 * submitted meanwhile but from a press Claude Code takes inside it, since a
 * submit would queue behind such a prompt's turn.
 */
const arriving: Arriving[] = []

/**
 * How long after a prompt of Lee's went nowhere the first held goes, should
 * its hold have been the last: the `prompt.submit` dispatch that dropped it
 * may still be finishing, and a submit made inside it hangs on the prompt
 * it hears (in the test kit).
 */
export const AFTER_NOWHERE_MS = 50

/**
 * The message this load last submitted, or the answer it last let in with
 * Lee's prompt, by its text, while its turn is yet to be heard starting, and
 * the quiet that stops the wait should that start never be heard. Its submit
 * can resolve, and write it down, a few milliseconds before its turn's start
 * is heard, so the window would seem between turns meanwhile: no message
 * goes after it until its own turn starts, another's never counting, it is
 * let go, or the quiet passes. The quiet counts only from a moment between
 * turns: Lee's prompt typed while a turn runs waits in Claude Code's queue
 * until that turn ends, or is folded into it and starts no turn of its own.
 */
let awaiting: { text: string; quiet?: Timer } | undefined

/** Counts the wait's quiet from now, unless it counts one already. */
const quietAwaiting = (host: Host) => {
  const waiting = awaiting

  if (waiting === undefined || waiting.quiet !== undefined) {
    return
  }

  waiting.quiet = host.clock.after(QUIET_MS, () => {
    if (awaiting === waiting) {
      awaiting = undefined
    }
  })
}

const awaitTurn = (host: Host, text: string, isBetween: boolean) => {
  awaiting?.quiet?.cancel()
  awaiting = { text }

  if (isBetween) {
    quietAwaiting(host)
  }
}

const stopAwaiting = () => {
  awaiting?.quiet?.cancel()
  awaiting = undefined
}

/** An answer's claim as `hooked` keeps it: by its moment and its text, neither ever written again, since the window never holds it. */
const claimKey = ({ claimedAt, text }: SitrepInFlight) => `${claimedAt}\n${text}`

/**
 * The answers this load claimed as they went in with Lee's own prompt
 * (`claimRide`), while the hook that let each in waits on Claude Code: no
 * quiet lets one go meanwhile, since Claude Code, not the window, delivers
 * it. One a load or the conversation's end leaves behind waits as any
 * message submitted and not yet heard.
 */
const hooked = new Set<string>()

const isHooked = (current: SitrepInFlight) => hooked.has(claimKey(current))

/** Whether a prompt is the board's own message: Lee's replies, from Ready to send or another session's inbox. */
export const isBoardMessage = (origin: PromptOrigin) =>
  origin.kind === 'plugin' && origin.name === PLUGIN

/**
 * Whether a prompt or a slash command is Lee's own input: typed at the
 * terminal, or sent from the Remote Control bridge. Claude Code 2.1.318
 * gives both of its human origin these names, and only that origin lifts
 * its refusal after a stop.
 */
export const isLeesInput = (origin: PromptOrigin) =>
  origin.kind === 'composer' || origin.kind === 'bridge'

const flash = async (host: Host, count: number) => {
  flashing?.cancel()
  await host.state.flash.write(count)
  flashing = host.clock.after(
    FLASH_MS,
    () => void host.state.flash.write(0).catch(logFailure(host, 'the flash')),
  )
}

/** How many replies a message shows Claude: one for each line it holds, two explains to one ask going as one; each reply where an older load claimed it with no lines. */
const shownCount = ({ lines, replies }: SitrepInFlight) =>
  lines === undefined ? replies.length : lines.filter(line => line !== '').length

const AFTER: Record<SitrepSource, After> = {
  send: {
    // Out of the queue before the claim ends, or between the two the reply
    // Claude has shows in Ready to send as not sent, its ask answered by it.
    written: async (host, delivery) => {
      await host.state.queue.update(queue => queue.filter(each => !isCarriedBy(delivery, each)))
      await freshenMedia(host, delivery.replies)
    },
    ended: async host => {
      tickAfter(host, LINGER_MS)
    },
    notTaken: (host, why) => host.ui.toast(`Not sent: ${why}. ${STILL_THERE}`),
  },
  inbox: {
    written: async () => {},
    ended: (host, delivery) => flash(host, shownCount(delivery)),
    notTaken: (host, why) =>
      host.log(`sitrep: the inbox's replies were not taken (${why}); trying again`),
  },
}

/** Whether two replies claims carry are one: by id, and by the item named, since two claims' pick-ups of one session's items can draw one id (the rare clash `replyBodies` leaves). */
const isSameReply = (a: SitrepCarried, b: SitrepCarried) => a.id === b.id && a.item === b.item

/**
 * Whether `current` is the claim `delivery` names: claimed at its moment,
 * with a reply of its. A claim judged again on its way loses replies, its
 * text written again without them (`judged`), and is the same claim still,
 * so a take-back drawn before stays its own.
 */
const isClaim = (current: SitrepInFlight, delivery: SitrepInFlight) =>
  current.claimedAt === delivery.claimedAt &&
  current.replies.some(reply => delivery.replies.some(other => isSameReply(reply, other)))

/** Whether `current` is the claim of a message submitted and not yet heard taken. */
const isUnheard = (current: SitrepInFlight, delivery: SitrepInFlight) =>
  isClaim(current, delivery) && !current.isHeld && !current.isTaken

/** Has the heartbeat say what the messages in flight carry now; never waited on. */
const say = (host: Host, flights: SitrepInFlight[]) =>
  void sayInFlight(host, flights).catch(logFailure(host, 'saying the messages in flight'))

/** Changes the messages in flight as `change` makes them of what stands, and has the heartbeat say them. */
const changeFlight = async (
  host: Host,
  change: (flights: SitrepInFlight[]) => SitrepInFlight[],
) => {
  let after: SitrepInFlight[] = []

  await host.state.inFlight.update(flights => (after = change(flights)))
  say(host, after)
}

/** Ends each message in flight `isEnding` picks; whether it ended any. */
const endIf = async (host: Host, isEnding: (current: SitrepInFlight) => boolean) => {
  let isEnded = false

  await changeFlight(host, flights => {
    const left = flights.filter(each => !isEnding(each))

    isEnded = left.length < flights.length

    return isEnded ? left : flights
  })

  return isEnded
}

/**
 * What follows a claim ending unwritten, or replies leaving one. The held
 * session is folded again once the heartbeat says them no more: the rewrite
 * waits ahead of this on the window's queue. So a send's replies wait on Lee
 * again at once, not on their way, its own answer barring them, until the
 * watch's next look.
 */
const endedUnwritten = (host: Host) => serially(() => refresh(host))

/**
 * What follows replies leaving a claim the window holds (`judged`): a
 * send's gone are gone from Ready to send too, with no word, the inbox's
 * left void in the inbox; those held back stay in Ready to send, carried no
 * more; and the held session is folded again. Nothing where none left.
 */
const forgetLeft = async (host: Host, judging: Judged | undefined) => {
  const gone = judging?.gone

  if (gone === undefined && judging?.heldBack === undefined) {
    return
  }

  if (gone?.source === 'send') {
    await host.state.queue.update(queue => queue.filter(each => !isCarriedBy(gone, each)))
  }

  await endedUnwritten(host)
}

/** The messages in flight less the one at `at` and every one held behind it. */
const lessFrom = (flights: SitrepInFlight[], at: number) =>
  flights.filter((each, i) => i < at || (i > at && !each.isHeld))

/**
 * Lets go of a message Claude Code has not taken, refused or never heard,
 * and every send held behind it in the same update, one toast saying so:
 * none goes in ahead of the replies it would have followed, and none is
 * spent on a refusal sure to come again. Their replies are left as they
 * were, in the order Lee made them, but those that go at once, which leave
 * Ready to send (`dropAtOnce`).
 */
const release = async (host: Host, delivery: SitrepInFlight, why: string) => {
  let gone: SitrepInFlight[] = []

  await changeFlight(host, flights => {
    const at = flights.findIndex(each => isUnheard(each, delivery))
    const left = at === -1 ? flights : lessFrom(flights, at)

    gone = flights.filter(each => !left.includes(each))

    return left
  })

  if (gone.length > 0) {
    stopAwaiting()
    sayNotTaken(host, delivery, why, gone)
    await dropAtOnce(host, gone, why)
    await putBack(host, delivery)
    await endedUnwritten(host)
  }
}

/**
 * Takes the replies sends let go carried that go at once (`isAtOnce`) out of
 * Ready to send, a toast for each kind saying why: their press never leaves
 * one waiting there.
 */
const dropAtOnce = async (host: Host, gone: readonly SitrepInFlight[], why: string) => {
  let dropped: AtOnce[] = []

  await host.state.queue.update(queue => {
    const leaving = queue
      .filter(isAtOnce)
      .filter(each => gone.some(flight => isCarriedBy(flight, each)))

    dropped = leaving.map(each => each.verdict)

    return leaving.length === 0 ? queue : queue.filter(each => !leaving.some(left => left === each))
  })

  for (const verdict of new Set(dropped)) {
    host.ui.toast(`${refusedWords(verdict)}: ${why}.`)
  }
}

/** Whether sends let go leave Lee replies in Ready to send: any of theirs but those that go at once (`dropAtOnce`). */
const leavesReplies = (gone: readonly SitrepInFlight[]) =>
  gone.some(flight => flight.source === 'send' && flight.replies.some(reply => !isAtOnce(reply)))

/**
 * Ready to send as it was before an answer went in with Lee's prompt, once
 * it is let go without going in: the reply it displaced back on its item,
 * else none there. Nothing for any other message.
 */
const putBack = async (host: Host, delivery: SitrepInFlight) => {
  const { ride } = delivery

  if (ride === undefined) {
    return
  }

  const { session, item } = repliedTo(delivery, ride.item)

  await host.state.queue.update(queue =>
    ride.was === undefined ? unqueuing(queue, session, item) : queuing(queue, ride.was),
  )
}

/**
 * Says a message went nowhere, `gone` with every send let go behind it, one
 * way for each source: an answer that went with Lee's prompt has to be
 * written again, its image with it, and what was let go behind it says so
 * as its source does, sends' replies still on the board and the inbox's
 * tried again. Sends that carried only what goes at once say nothing here:
 * those leave the board (`dropAtOnce`).
 */
const sayNotTaken = (
  host: Host,
  delivery: SitrepInFlight,
  why: string,
  gone: readonly SitrepInFlight[],
) => {
  const [, ...behind] = gone
  const said = delivery.ride === undefined ? gone : behind
  const says = (source: SitrepSource) => source !== 'send' || leavesReplies(said)

  if (delivery.ride === undefined) {
    if (says(delivery.source)) {
      AFTER[delivery.source].notTaken(host, why)
    }

    return
  }

  host.ui.toast(RIDE_LOST)

  for (const source of new Set(behind.map(each => each.source))) {
    if (says(source)) {
      AFTER[source].notTaken(host, why)
    }
  }
}

/** The window no longer stopped, Claude Code taking its prompts again; nothing written where it was not. */
export const liftStop = async (host: Host) => {
  if (await host.state.stopped.read()) {
    await host.state.stopped.write(false)
  }
}

/**
 * Holds again a message Claude Code refused because Lee stopped Claude's
 * turn, the window marked stopped first, so no look submits it meanwhile:
 * neither it nor any send behind it is let go. One gone by then marks
 * nothing. Lee's input heard since the
 * submit (`at`) leaves the window unmarked, the refusal predating it, and
 * so does input heard while the mark was being written. What its submit set
 * up is undone: no quiet lets it go as never taken, and no wait on its turn
 * keeps the window from carrying on.
 */
const holdForInput = async (host: Host, delivery: SitrepInFlight, at: number) => {
  const isThere = (await flightNow(host)).some(each => isUnheard(each, delivery))
  const isStopped = isThere && inputs === at
  let isHeldAgain = false

  if (isStopped) {
    await host.state.stopped.write(true)
  }

  await changeFlight(host, flights => {
    const found = flights.findIndex(each => isUnheard(each, delivery))

    isHeldAgain = found !== -1

    return isHeldAgain
      ? flights.map((each, i) => (i === found ? { ...each, isHeld: true } : each))
      : flights
  })

  if (isHeldAgain) {
    stopAwaiting()
    quiet?.cancel()
    quiet = undefined
  }

  if (isStopped && inputs !== at) {
    await liftStop(host)
  }

  host.log(
    inputs === at
      ? `sitrep: Claude was interrupted; nothing goes in until ${USER.possessive} input`
      : `sitrep: refused as Claude was interrupted, before ${USER.possessive} input; it goes as it can`,
  )
}

/**
 * Lee's input arriving in the window, which lifts Claude Code's refusal
 * after a stop before any hook hears it: a refusal coming back after it is
 * stale. Whether the window is stopped no longer is for what follows to say:
 * the turn it starts, or its going no further.
 */
export const inputArriving = () => {
  inputs += 1
}

/**
 * Lee's input heard in the window: a slash command of his, or a turn of the
 * window's own starting. The window is stopped no longer; refused again, it
 * is marked again.
 */
export const heardInput = async (host: Host) => {
  inputArriving()
  await liftStop(host)
}

/** Runs a slash command of Lee's through to its end, nothing submitted meanwhile: a prompt would wait on it, its quiet passing, or land in a conversation it replaces. */
export const duringCommand = async <T>(task: () => Promise<T>) => {
  commands += 1

  try {
    return await task()
  } finally {
    commands -= 1
  }
}

/**
 * Ends a prompt's hold, once, by whatever ends it first: one ended already
 * ends nothing. Once none is left arriving, the first held goes as it can
 * (`settled`), `ms` on.
 */
const endArriving = (host: Host, hold: Arriving, ms = 0) => {
  const at = arriving.indexOf(hold)

  if (at === -1) {
    return
  }

  arriving.splice(at, 1)
  hold.quiet.cancel()

  if (arriving.length === 0) {
    settleIn(host, ms)
  }
}

/**
 * A turn of the window's starting, whatever its text, which may not be the
 * prompt's (a command's rendered body, a rewrite beneath): it ends every
 * hold that went on. One still in its hooks ends as they settle, should
 * this turn still run then.
 */
const heardStart = (host: Host) => {
  for (const hold of arriving.filter(each => each.isGoneOn)) {
    endArriving(host, hold)
  }
}

/** Ends every prompt's hold, as the conversation ends. */
const endAllArriving = (host: Host) => {
  for (const hold of [...arriving]) {
    endArriving(host, hold)
  }
}

/** Marks a prompt's hold gone on should `entered`, what its `next` resolved to, carry no drop; gives `entered` back. */
export type WentOn = <R extends PromptSubmitResult>(entered: R) => R

/**
 * Whether a prompt that went on, its hooks settled, still holds: only
 * between turns, its own turn to come. A turn running, its own if it
 * started first, holds the board's messages itself: a prompt queued behind
 * it is dequeued within milliseconds of its end, inside `SETTLE_MS`, and
 * one folded into it starts no turn of its own. A turn that started and
 * ended while its hooks ran, as a task's notification's, is not its own.
 */
const isStillComing = async (host: Host) => (await betweenTurns(host))()

/**
 * Runs a prompt of Lee's through its `prompt.submit` hooks, nothing
 * submitted meanwhile; `task` marks it gone on as its `next` resolves
 * (`WentOn`), so a throw after that leaves it gone on. Its hold ends as its
 * hooks settle should it have gone nowhere, carrying on a moment later
 * (`AFTER_NOWHERE_MS`), or have gone on with a turn running
 * (`isStillComing`). Else it holds until the window's next turn starts
 * (`heardStart`), the conversation ends, or `QUIET_MS` pass from its start.
 */
export const duringPrompt = async <T>(host: Host, task: (wentOn: WentOn) => Promise<T>) => {
  const hold: Arriving = {
    isGoneOn: false,
    quiet: host.clock.after(QUIET_MS, () => endArriving(host, hold)),
  }
  const wentOn: WentOn = entered => {
    hold.isGoneOn ||= entered.drop === undefined

    return entered
  }

  arriving.push(hold)

  try {
    return await task(wentOn)
  } finally {
    if (!hold.isGoneOn) {
      endArriving(host, hold, AFTER_NOWHERE_MS)
    } else if (!(await isStillComing(host))) {
      endArriving(host, hold)
    }
  }
}

/** Replies of a taken message, and the writer's file in the session they are written down in. */
type Writing = Into & { replies: SitrepReplyBody[] }

/**
 * Where a taken message is written down: in the session it went to, and a
 * pick-up of an item another session of its project parked in that
 * session, each reply naming its item by its own id. The claim names that
 * session by its id alone, so its folder is found by it, the message's own
 * tried first; one no folder holds is written in none, logged as gone. An
 * added comment is written in none.
 */
const writingsOf = async (host: Host, delivery: SitrepInFlight): Promise<Writing[]> => {
  const bySession = new Map<string, SitrepReplyBody[]>()

  for (const reply of delivery.replies.filter(isToItem)) {
    const { session, item } = repliedTo(delivery, reply.item)

    bySession.set(session, [...(bySession.get(session) ?? []), { ...reply, item }])
  }

  const root = await rootFor(host)
  const folderFor = (session: string) =>
    session === delivery.session
      ? delivery.project
      : folderHolding(host, root, session, delivery.project)
  const writings = await Promise.all(
    [...bySession].map(async ([session, replies]) => {
      const project = await folderFor(session)

      goneUnless(host, project !== undefined, { session })

      return project === undefined ? [] : [{ project, session, writer: delivery.writer, replies }]
    }),
  )

  return writings.flat()
}

/** The lines a taken message's replies are written down as, in their session as it stands: none once they are there. */
const linesOf = (
  session: Session,
  source: SitrepSource,
  replies: readonly SitrepReplyBody[],
): Body[] =>
  source === 'send'
    ? sentLines(session, replies)
    : deliveredMark(
        session,
        replies.map(reply => reply.id),
      )

/**
 * Whether this window's reply to the item, by the id its claim drew, is
 * among its own lines in the session, a file only it writes. Not the fold:
 * it keeps one reply to an id, so a second claim's by the same id, written,
 * would never show there.
 */
const isWritten = (own: readonly Entry[], { id, item }: SitrepReplyBody) =>
  own.some(line => line.type === 'reply' && line.id === id && line.item === item)

/**
 * The lines a taken message's pick-ups of items another session parked are
 * written down as, in this window's own file in that session, as it stands,
 * by the ids the claim drew: each reply not there yet, and the mark naming
 * them; none once every one is.
 */
const pickUpLines = (own: readonly Entry[], replies: readonly SitrepReplyBody[]): Body[] => {
  const unwritten = replies.filter(reply => !isWritten(own, reply))

  return unwritten.length === 0
    ? []
    : [...unwritten, { type: 'delivered', replies: unwritten.map(reply => reply.id) }]
}

/** The lines a taken message is written down as in the session of `writing`. */
const linesFor =
  (delivery: SitrepInFlight, writing: Writing) =>
  (session: Session, own: readonly Entry[]): Body[] =>
    writing.session === delivery.session
      ? linesOf(session, delivery.source, writing.replies)
      : pickUpLines(own, writing.replies)

/** Logs a session a taken message went to whose session.json is gone. */
const goneUnless = (host: Host, isThere: boolean, { session }: Pick<Writing, 'session'>) => {
  if (!isThere) {
    host.log(`sitrep: Claude has replies to ${session}, whose session.json is gone`)
  }
}

/** Writes a taken message's lines into the held session, through the hold, as lines Claude knows of: the replies it has just been sent. */
const writeHere = async (host: Host, delivery: SitrepInFlight, writing: Writing) => {
  const isThere = await writeHeld(host, linesFor(delivery, writing), (session, posted) =>
    postKnown(host, session, posted),
  )

  goneUnless(host, isThere, writing)
}

/**
 * Writes a taken message's lines into a session the window does not hold,
 * in this window's own file there: Claude's own change to it, as the
 * session stood before, where it is filed under the project the held
 * session is filed under now.
 */
const writeThere = async (
  host: Host,
  delivery: SitrepInFlight,
  writing: Writing,
): Promise<ChangedThere[]> => {
  const lines = linesFor(delivery, writing)
  let before = undefined as Session | undefined
  const isThere = await writeInto(host, writing, (session, own) => {
    before = session

    return lines(session, own)
  })

  goneUnless(host, isThere, writing)

  if (before === undefined) {
    return []
  }

  const filed = await filedNow(host, await rootFor(host), writing, await host.clock.now())

  return filed !== undefined && filed.project === heldProject()
    ? [{ before, items: writing.replies.map(reply => reply.item) }]
    : []
}

/**
 * Writes a taken message down in one turn of the window's queue, each
 * choice made there, from the hold and the files as they are then: the
 * session it went to, and the session that parked each item it picks up,
 * each through the hold where the window holds it now, else into this
 * window's own file there, and only the lines not there yet. The held
 * session's lines go first. The sessions written around the hold are read
 * again after, a pick-up's item having left Parked, and, Claude's own
 * message having carried them, the board counts as seen after them where
 * Claude had seen it as it stood before; a failure to keep it fails no
 * write.
 */
const writeTurn = async (host: Host, delivery: SitrepInFlight) => {
  const writings = await writingsOf(host, delivery)
  const held = attached()
  const around = writings.filter(each => !isHoldOn(held, each))
  const changes: ChangedThere[] = []

  for (const writing of writings.filter(each => isHoldOn(held, each))) {
    await writeHere(host, delivery, writing)
  }

  for (const writing of around) {
    changes.push(...(await writeThere(host, delivery, writing)))
  }

  if (around.length > 0) {
    await lookAround(
      host,
      around.map(({ session }) => session),
    )
    await changedKnown(host, changes).catch(logFailure(host, 'keeping the board as seen'))
  }
}

/**
 * Writes a taken message down, then ends it; what follows its claim's end
 * follows once, by whichever write ended it. One message may be written
 * down twice: by two loads, as a file-watch reload can cut short a write
 * the last load began once the submit resolved (settled live), or by one
 * load hearing it as its receive timer takes it up. Each write finds what
 * the other wrote, the lines judged in its own turn of the window's queue.
 */
const writeDown = async (host: Host, delivery: SitrepInFlight) => {
  await serially(() => writeTurn(host, delivery))
  await AFTER[delivery.source].written(host, delivery)

  if (await endIf(host, current => isClaim(current, delivery))) {
    await AFTER[delivery.source].ended(host, delivery)
  }
}

/**
 * Marks the message in flight `isIt` names taken, and writes it down;
 * nothing when it was heard already, or is held, never submitted, and no
 * write where the window knows of no such message, as at a turn starting
 * with another prompt.
 */
const heard = async (host: Host, isIt: (current: SitrepInFlight) => boolean) => {
  const isHeard = (current: SitrepInFlight) => !current.isHeld && !current.isTaken && isIt(current)
  let taken: SitrepInFlight | undefined

  if (!(await flightNow(host)).some(isHeard)) {
    return
  }

  await changeFlight(host, flights => {
    taken = undefined

    return flights.map(each => {
      if (taken !== undefined || !isHeard(each)) {
        return each
      }

      taken = { ...each, isTaken: true }

      return taken
    })
  })

  if (taken === undefined) {
    return
  }

  const delivery = taken

  await writeDown(host, delivery).catch(error => {
    logFailure(host, 'writing down the replies Claude has')(error)

    if (delivery.source === 'send') {
      host.ui.toast(UNWRITTEN)
    }
  })
}

/** Submits the message: undefined once Claude Code takes it, else why it did not. */
const refusalOf = async (host: Host, text: string) => {
  try {
    return (await host.prompt.submit(text)).drop
  } catch {
    return 'Claude Code refused it'
  }
}

/**
 * Submits a message the window no longer holds: written down once Claude
 * Code takes it, held again for Lee's input if refused as he stopped
 * Claude's turn, else let go.
 */
const submit = async (host: Host, delivery: SitrepInFlight) => {
  const at = inputs
  const refusal = await refusalOf(host, delivery.text)

  if (refusal === undefined) {
    await heard(host, current => isClaim(current, delivery))
  } else if (isStoppedRefusal(refusal)) {
    await holdForInput(host, delivery, at)
  } else {
    await release(host, delivery, refusal)
  }
}

/** Lets a message submitted go once `QUIET_MS` pass with no turn starting, unless it was taken by then; a quiet counted before is done with. */
const quietFor = (host: Host, waiting: SitrepInFlight) => {
  const at = turns

  quiet?.cancel()
  quiet = host.clock.after(QUIET_MS, () => {
    if (turns === at) {
      void release(host, waiting, NEVER_WENT_IN).catch(logFailure(host, 'letting a message go'))
    }
  })
}

/** A claim with each reply's line in its text, so it can be written again without some; not one an older load claimed. */
const isLined = (flight: SitrepInFlight): flight is SitrepInFlight & { lines: string[] } =>
  Array.isArray(flight.lines) &&
  flight.lines.length === flight.replies.length &&
  flight.lines.every(line => typeof line === 'string')

/** Each session by its id, as it stands now, and whether its files read whole; one not read, none. */
type ReadNow = ReadonlyMap<string, FoldedRead | undefined>

/** The session a whole read folded; none for one read in part, on which no reply is dropped. */
const whole = (read: FoldedRead | undefined) => (read?.isWhole === true ? read.session : undefined)

/** A session whose item a held send picks up, by its id: the send's own, in the folder its claim names, or another, found by its id, the claim's folder tried first. */
type PickedFrom = { session: string; folder?: FolderKey; near: FolderKey }

/** The sessions a held send's pick-ups name; none for the inbox's message, whose replies are its session's own lines. */
const pickedFrom = (flight: SitrepInFlight): PickedFrom[] =>
  flight.source === 'send'
    ? flight.replies
        .filter(reply => reply.verdict === 'pickup')
        .map(reply => {
          const { session } = repliedTo(flight, reply.item)

          return {
            session,
            folder: session === flight.session ? flight.project : undefined,
            near: flight.project,
          }
        })
    : []

/** Each of these sessions as it stands now, and whether it read whole, the project folders listed once for them all, and only where one must be found by its id. */
const foldEach = async (host: Host, judging: readonly PickedFrom[]) => {
  const [root, now] = await Promise.all([rootFor(host), host.clock.now()])
  const keys = judging.every(each => each.folder !== undefined) ? [] : await folderKeys(host, root)

  return Promise.all(
    judging.map(async ({ session, folder, near }) => {
      const found = folder ?? (await folderAmong(host, root, keys, session, near))

      return found === undefined
        ? undefined
        : await readAt(host, root, { project: found, session }, now)
    }),
  )
}

/**
 * The sessions a held claim is judged in, by id, each once: the held
 * session as `held` has it, and every other one its pick-ups name as it
 * stands now. No other is read: a send's other replies go to the held
 * session, and the inbox's message to the session the window delivers for.
 */
const readNow = async (
  host: Host,
  flight: SitrepInFlight,
  held: FoldedRead | undefined,
): Promise<ReadNow> => {
  const judging = new Map<string, PickedFrom>()

  for (const each of pickedFrom(flight)) {
    if (!judging.has(each.session) && each.session !== held?.session.id) {
      judging.set(each.session, each)
    }
  }

  const others = [...judging.values()]
  const read = others.length === 0 ? [] : await foldEach(host, others)

  return new Map([
    ...(held === undefined ? [] : [[held.session.id, held] as const]),
    ...others.map(({ session }, i) => [session, read[i]] as const),
  ])
}

/**
 * Whether a pick-up goes as `from`, the session that parked its item, has
 * it: while the item is parked still, or picked up by this pick-up itself,
 * written down by a write cut short. No heartbeat says a pick-up of another
 * session's item, so none bars another once claimed.
 */
const isStillParked = (from: Session | undefined, item: string, reply: SitrepReplyBody) => {
  const parked = from?.items.get(item)

  return parked?.type !== 'park' || parked.state === 'parked' || parked.answer?.id === reply.id
}

/**
 * What judging a reply a held claim carries again comes to: it goes; it is
 * gone, its session read whole having it settled; or, a pick-up whose item
 * a read in part has left Parked, it is in doubt, as such a read can show
 * an item gone that is not.
 */
type Verdict = 'goes' | 'gone' | 'doubted'

/**
 * Judges a reply a held claim carries again as its sessions stand (`read`;
 * `Verdict`): every one of the inbox's is gone in a session finished; a
 * pick-up, where its item has left Parked (`isStillParked`); any other,
 * where its item stands settled (core's `settledBy`). An added comment
 * always goes: it has no item. A session not read,
 * as one the window holds no more, or an item it does not hold, is no word,
 * and the reply goes as claimed; so does one judged in a session read in
 * part, but for a pick-up, which is in doubt.
 */
const goesNow = (flight: SitrepInFlight, read: ReadNow) => {
  const held = whole(read.get(flight.session))

  return (reply: SitrepCarried): Verdict => {
    if (isAdded(reply)) {
      return 'goes'
    }

    if (flight.source === 'inbox' && held?.finished !== undefined) {
      return 'gone'
    }

    if (reply.verdict === 'pickup') {
      const { session, item } = repliedTo(flight, reply.item)
      const from = read.get(session)

      if (isStillParked(from?.session, item, reply)) {
        return 'goes'
      }

      return from?.isWhole === true ? 'gone' : 'doubted'
    }

    const item = held?.items.get(reply.item)

    return item !== undefined && settledBy(item, reply) !== undefined ? 'gone' : 'goes'
  }
}

/** The replies a held claim carries that go no more (`goesNow`): those gone, and the pick-ups in doubt, held back in Ready to send; and the sessions they were judged in, which the claim is written again from. */
type Judgement = { read: ReadNow; gone: SitrepCarried[]; doubted: SitrepCarried[] }

/**
 * Judges again the replies a held claim carries, in `held`, the held
 * session folded, and in every other session it names as that stands now
 * (`Judgement`). None from a claim an older load made, which kept no lines,
 * and goes as claimed.
 */
const judgedNow = async (
  host: Host,
  flight: SitrepInFlight,
  held: FoldedRead | undefined,
): Promise<Judgement> => {
  if (!isLined(flight)) {
    return { read: new Map(), gone: [], doubted: [] }
  }

  const read = await readNow(host, flight, held)
  const goes = goesNow(flight, read)
  const verdicts = flight.replies.map(reply => ({ reply, verdict: goes(reply) }))
  const judgedAs = (verdict: Verdict) =>
    verdicts.flatMap(each => (each.verdict === verdict ? [each.reply] : []))

  return { read, gone: judgedAs('gone'), doubted: judgedAs('doubted') }
}

/** A held claim as what leaves it leaves it: what it keeps, none once nothing is left; and the parts gone and held back, each a claim of its own, none where nothing did. */
type Judged = { kept?: SitrepInFlight; gone?: SitrepInFlight; heldBack?: SitrepInFlight }

/** A reply a claim keeps, and its line in the claim. */
type Kept = { reply: SitrepCarried; line: string }

/**
 * A held claim written again carrying only `kept`, as a claim of those
 * replies alone is written (core's `boardMessage`): every line, and where
 * it leaves each ask, from their items as the sessions a whole read has
 * (`read`) hold them. Where those do not hold every kept reply's item as the
 * reply fits it, from the lines kept, as the claim wrote them.
 */
const rewritten = (
  flight: SitrepInFlight,
  kept: readonly Kept[],
  read: ReadNow,
): SitrepInFlight => {
  const replies = kept.map(each => each.reply)
  const to = whole(read.get(flight.session))
  const named = replies.map(reply => ({ ...reply, ...repliedTo(flight, reply.item) }))
  const message =
    to === undefined ? undefined : boardMessage(to, named, reply => whole(read.get(reply.session)))

  if (message?.replies.length === replies.length) {
    return { ...flight, replies, lines: message.lines, text: message.text }
  }

  const lines = kept.map(each => each.line)

  return { ...flight, replies, lines, text: messageText(lines, replies.map(each => each.note)) }
}

/** Whether a reply is one of `replies`, by its id and the item it names. */
const isAmong = (replies: readonly SitrepCarried[]) => (reply: SitrepCarried) =>
  replies.some(each => isSameReply(each, reply))

/**
 * A held claim less the replies its judgement takes out of it, those gone
 * and those in doubt, held back (`Judgement`), written again from those
 * left (`rewritten`), so Claude is never given them (`Judged`). One an
 * older load claimed, which kept no lines, stays as it is.
 */
const judged = (flight: SitrepInFlight, { read, gone, doubted }: Judgement): Judged => {
  const isGone = isAmong(gone)
  const isHeldBack = isAmong(doubted)
  const isLeaving = (reply: SitrepCarried) => isGone(reply) || isHeldBack(reply)

  if (!isLined(flight) || !flight.replies.some(isLeaving)) {
    return { kept: flight }
  }

  const part = (isIt: (reply: SitrepCarried) => boolean) => {
    const replies = flight.replies.filter(isIt)

    return replies.length === 0 ? undefined : { ...flight, replies }
  }
  const kept = flight.replies.flatMap((reply, i) =>
    isLeaving(reply) ? [] : [{ reply, line: flight.lines[i] ?? '' }],
  )

  return {
    kept: kept.length === 0 ? undefined : rewritten(flight, kept, read),
    gone: part(isGone),
    heldBack: part(isHeldBack),
  }
}

/** Whether the first message in flight goes now, read in the update that takes it. */
type IsGoing = (flights: readonly SitrepInFlight[]) => boolean

/**
 * When the first held goes (`isGoing`), and the running turn to stop
 * first (`stopping`), where it goes mid-turn; read afresh for each try.
 */
type Opening = { isGoing: IsGoing; stopping?: string }

/**
 * Whether the first message in flight goes now, the window holding it, at
 * a moment `isNow` says is one: not while a message submitted waits for its
 * turn (`awaiting`), a slash command of Lee's runs, or a prompt of his is
 * on its way in (`duringPrompt`). Nor while the window is stopped, Claude
 * Code refusing it until Lee's input, unless `host` is a press of his
 * (`isPress`), whose submit Claude Code takes, and only inside the press:
 * one made while the window is stopped is vouched for (`isVouched`), and
 * no prompt on its way holds it.
 */
const goingWhen = (
  host: Host,
  isStopped: boolean,
  isNow: (isVouched: boolean) => boolean,
): IsGoing => {
  const isPress = host.isPress === true
  const isVouched = isPress && isStopped

  return flights =>
    awaiting === undefined &&
    commands === 0 &&
    (isVouched || arriving.length === 0) &&
    (isPress || !isStopped) &&
    flights[0]?.isHeld === true &&
    isNow(isVouched)
}

/**
 * Between turns: once the main conversation has been so for `SETTLE_MS` as
 * the window has heard it, so a prompt Lee typed mid-turn starts its turn
 * first; a vouched press waits out no second.
 */
const settledOpening = async (host: Host): Promise<Opening> => {
  const [settles, now, isStopped] = await Promise.all([
    settling(host, SETTLE_MS),
    host.clock.now(),
    host.state.stopped.read(),
  ])

  return {
    isGoing: goingWhen(host, isStopped, isVouched => {
      const at = settles()

      return at !== undefined && (isVouched || at <= now)
    }),
  }
}

/**
 * At a step of the running turn `turnId`, after a tool of Claude's own
 * returned: while that turn runs with no tool of its own loop running
 * (`betweenTools`), and nothing waits in Claude Code's queue over it
 * (`isQueueEmpty`), the turn stopped first.
 */
const stepOpening =
  (turnId: string) =>
  async (host: Host): Promise<Opening> => {
    const [isBetween, isStopped] = await Promise.all([
      betweenTools(host, turnId),
      host.state.stopped.read(),
    ])

    return {
      isGoing: goingWhen(host, isStopped, () => isBetween() && isQueueEmpty(turnId)),
      stopping: turnId,
    }
  }

/**
 * Stops the running turn `turnId` for the message taken to go in after
 * Claude's current step. Claude Code takes the window's submit after it, no
 * mark of an interruption left, and starts the message's turn about 10 ms
 * on (live, 27 and 30 November 2026). One refused, the turn having ended
 * meanwhile, is logged, and the message goes all the same.
 */
const stopTurn = (host: Host, turnId: string) =>
  host.turn.abort(turnId).catch(logFailure(host, "stopping Claude's turn for the message"))

/**
 * Submits the first message in flight while the window holds it, at the
 * moment `opening` says. A press of Lee's while the window is stopped
 * (`goingWhen`) has the message taken first, so no look submits it
 * unvouched as the mark is lifted, then the mark, then the submit, all
 * before the press's hook returns. One behind a message submitted and not
 * yet ended stays held: it goes once that one has, and its turn has been
 * heard starting (`awaiting`). A single update ends the hold, so a
 * take-back racing it lands first or finds it gone, and its quiet counts
 * from the submit; mid-turn the turn is stopped after that update, so a
 * message left with nothing stops nothing. With nothing held first, as the
 * window knows its claims, it writes nothing. The submit is not waited on:
 * a hook waiting on its own submit never ends, and one made as a turn ends
 * starts a turn of its own about 13 ms later (a live probe).
 *
 * It is judged again as it goes, and only then, its held session read
 * afresh: a close or an edit Claude undoes within the turn leaves its reply
 * on its way. It goes without each reply gone (`judgedNow`), gone from
 * Ready to send with no word, and without each pick-up in doubt, held back
 * there; one left with nothing is let go, as a take-back lets it go, the
 * next held going in its place, as it goes where a take-back lands first.
 * Whether it submitted one.
 */
const sendFirst = async (
  host: Host,
  opening: (host: Host) => Promise<Opening>,
): Promise<boolean> => {
  const { isGoing, stopping } = await opening(host)
  const [claimed] = await flightNow(host)

  if (claimed === undefined || !isGoing([claimed])) {
    return false
  }

  const judgement = await judgedNow(host, claimed, await serially(() => heldRead(host)))
  const { going, judging, isAgain } = await takeFirst(host, claimed, judgement, isGoing)

  if (going === undefined) {
    await forgetLeft(host, judging)

    return isAgain ? sendFirst(host, opening) : false
  }

  if (host.isPress === true) {
    // A refusal marks the window again, so the submit goes whether or not this lands.
    await liftStop(host).catch(logFailure(host, 'ending the wait on your input'))
  }

  awaitTurn(host, going.text, true)
  quietFor(host, going)

  if (stopping !== undefined) {
    await stopTurn(host, stopping)
  }

  void submit(host, going).catch(logFailure(host, 'submitting the message'))
  await forgetLeft(host, judging)

  return true
}

/**
 * Submits the first message in flight while the window holds it, should the
 * main conversation have been between turns for `SETTLE_MS` (`sendFirst`);
 * not while a turn runs, stopped on Lee or not. Run at the claim, as the
 * wait on the second ends (`settled`), and at each look, for a message held
 * between turns: its wait was cut short by a reload, no load ran it, or the
 * message ahead of it ended since. Whether it submitted one.
 */
export const sendHeld = (host: Host) => sendFirst(host, settledOpening)

/**
 * How long after a step of the main loop starts the window looks whether
 * the first held goes: past the `queued_command` attachments its request
 * carries, raised as the request is built, a millisecond on; and well
 * before a tool of its response can start, 0.7 seconds on at the soonest
 * (live, 30 November 2026), though its tools are checked all the same.
 */
export const STEP_MS = 100

/**
 * A step of the main conversation's turn `turnId` starting, Claude's next
 * model request: after a tool of Claude's own returned, the first held goes
 * `STEP_MS` on, as it can then (`stepOpening`), the turn stopped and the
 * message submitted as at a turn's end. A step after none, as a turn's
 * first, sends nothing.
 */
export const heardStep = (host: Host, turnId: string) => {
  if (!isStepAfterTool(turnId)) {
    return
  }

  host.clock.after(STEP_MS, () => {
    void sendFirst(host, stepOpening(turnId)).catch(logFailure(host, 'submitting the message'))
  })
}

/** What the update taking the first held to submit came to: the claim going, as judged; what judging it came to, none where it found another first or none going; and whether to try again, another claim first by then, or this one let go with nothing left. */
type Taking = { going?: SitrepInFlight; judging?: Judged; isAgain: boolean }

/**
 * Takes the first message in flight to submit, in one update, while it is
 * still `claimed` and `isGoing` holds: less the replies `judgement` takes
 * out of it (`judged`), or let go where none is left, as a take-back lets
 * it go. A take-back landing first leaves nothing to take.
 */
const takeFirst = async (
  host: Host,
  claimed: SitrepInFlight,
  judgement: Judgement,
  isGoing: (flights: readonly SitrepInFlight[]) => boolean,
): Promise<Taking> => {
  let taking: Taking = { isAgain: false }

  await changeFlight(host, flights => {
    const [first, ...behind] = flights

    if (first === undefined || !isGoing(flights)) {
      taking = { isAgain: false }

      return flights
    }

    if (!isClaim(first, claimed)) {
      taking = { isAgain: true }

      return flights
    }

    const judging = judged(first, judgement)
    const going = judging.kept === undefined ? undefined : { ...judging.kept, isHeld: false }

    taking = { going, judging, isAgain: going === undefined }

    return going === undefined ? behind : [going, ...behind]
  })

  return taking
}

/** What is left of `SETTLE_MS` between turns: none while a turn runs, and 0 once it has passed. */
const leftOfSecond = async (host: Host) => {
  const [settles, now] = await Promise.all([settling(host, SETTLE_MS), host.clock.now()])
  const at = settles()

  return at === undefined ? undefined : Math.max(0, at - now)
}

/** Waits `ms`, the wait before cancelled, then carries the first held on (`settled`). */
const settleIn = (host: Host, ms: number) => {
  settle?.cancel()
  settle = host.clock.after(ms, () => {
    void settled(host).catch(logFailure(host, 'submitting the message'))
  })
}

/**
 * Submits the first held, as `sendHeld` can, once the second is over; a
 * wait that ended before it, as a timer may fire a little early against the
 * clock, waits again for what is left. Not the whole carry-on, which would
 * count a quiet already counting afresh.
 */
const settled = async (host: Host) => {
  const left = await leftOfSecond(host)

  if (left !== undefined && left > 0) {
    settleIn(host, left)

    return
  }

  await sendHeld(host)
}

/**
 * Waits out what is left of `SETTLE_MS` between turns, then carries the
 * first held on (`settled`): the wait before cancelled, and none while a
 * turn runs, or once the second has passed. A turn starting meanwhile holds
 * it on: that turn's end waits again.
 */
const settleLater = async (host: Host) => {
  const left = await leftOfSecond(host)

  if (left !== undefined && left > 0) {
    settleIn(host, left)
  } else {
    settle?.cancel()
    settle = undefined
  }
}

/**
 * Carries the messages in flight on as the main conversation comes to be
 * between turns: a turn of it ending however it ends (answered, stopped by
 * Lee, failed, refused), a `/clear`, or a load starting. The first goes
 * while the window holds it (`sendHeld`), once the conversation has been
 * between turns `SETTLE_MS`, none after a turn stopped, at once or as the
 * wait on it ends (`settleLater`). A turn the window stopped for its
 * message carries nothing on: that message, submitted, is awaited
 * (`awaiting`). Submitted before and not taken,
 * it is let go once `QUIET_MS` pass with no turn starting, unless it is the
 * answer whose hook still waits on Claude Code (`hooked`). The wait on a
 * message's turn counts its quiet from here, should it count none yet.
 * Nothing while a turn runs.
 */
export const carryOn = async (host: Host) => {
  const isBetween = await betweenTurns(host)

  if (isBetween()) {
    quietAwaiting(host)
  }

  if (await sendHeld(host)) {
    return
  }

  await settleLater(host)

  const [first] = await flightNow(host)

  if (first !== undefined && !first.isHeld && !first.isTaken && !isHooked(first) && isBetween()) {
    quietFor(host, first)
  }
}

/** Whether a message in flight carries a reply to an item the outgoing one replies to. */
const carriesAny = (flight: SitrepInFlight, outgoing: Outgoing) =>
  outgoing.replies.some(({ item }) => isCarriedBy(flight, repliedTo(outgoing, item)))

/**
 * The message in flight a message is not claimed behind: for the inbox's,
 * any, since a look takes in nothing more while one is in flight; for a
 * send, the inbox's, or a send carrying a reply of its already, as a second
 * press of send meets the first's.
 */
const aheadOf = (flights: readonly SitrepInFlight[], outgoing: Outgoing) =>
  outgoing.source === 'inbox'
    ? flights[0]
    : flights.find(each => each.source === 'inbox' || carriesAny(each, outgoing))

/**
 * Claims a message, held behind any in flight, and sends it at once while it
 * is the first and the main conversation has been between turns a second
 * (`SETTLE_MS`), else as its turn comes. `claimed` runs once it is claimed,
 * before it is submitted, so it never waits on Claude's turn or on Claude
 * Code taking it. Gives back the
 * message in flight it is not claimed behind (`aheadOf`), when there is one,
 * and then claims nothing.
 */
export const deliver = async (
  host: Host,
  outgoing: Outgoing,
  claimed: () => Promise<void> = async () => {},
) => {
  const delivery: SitrepInFlight = {
    ...outgoing,
    claimedAt: await host.clock.now(),
    isHeld: true,
    isTaken: false,
  }
  let ahead: SitrepInFlight | undefined

  await changeFlight(host, flights => {
    ahead = aheadOf(flights, outgoing)

    return ahead === undefined ? [...flights, delivery] : flights
  })

  if (ahead !== undefined) {
    return ahead
  }

  await claimed().catch(logFailure(host, 'what follows a claimed send'))
  await sendHeld(host)

  return undefined
}

/**
 * Ends the claim of an answer that went with Lee's prompt but not in: its
 * hook waits no more, nor does anything on its turn. Whether it ended it.
 */
const unclaimRide = async (host: Host, ride: SitrepInFlight) => {
  hooked.delete(claimKey(ride))

  if (awaiting?.text === ride.text) {
    stopAwaiting()
  }

  return endIf(host, current => isClaim(current, ride))
}

/**
 * Lets go of an answer that went with Lee's prompt but not in, silently:
 * Ready to send as it was before (`putBack`), and its ask waiting on Lee
 * again at once. Whether it let it go.
 */
export const letRideGo = async (host: Host, ride: SitrepInFlight) => {
  const isLet = await unclaimRide(host, ride)

  if (isLet) {
    await putBack(host, ride)
    await endedUnwritten(host)
  }

  return isLet
}

/**
 * Lets go of an answer's claim before its reply is frozen in Ready to send,
 * which holds nothing of it to put back: its ask waiting on Lee again at
 * once.
 */
const letClaimGo = async (host: Host, ride: SitrepInFlight) => {
  if (await unclaimRide(host, ride)) {
    await endedUnwritten(host)
  }
}

/** What claiming an answer going in with Lee's prompt came to: claimed; met a send in flight carrying its item's reply; or left out, its item read again once claimed, and why. */
export type Ridden<Why> =
  { is: 'claimed'; ride: SitrepInFlight } | { is: 'carried' } | { is: 'left'; why: Why }

/** Lets an answer that went with Lee's prompt go as its claiming fails, by `letGo`, then passes the failure on, whether or not that let it go. */
const failedRide =
  (
    host: Host,
    ride: SitrepInFlight,
    letGo: (host: Host, ride: SitrepInFlight) => Promise<unknown>,
  ) =>
  async (error: unknown): Promise<never> => {
    await letGo(host, ride).catch(logFailure(host, 'letting your answer with the image go'))
    throw error
  }

/**
 * Claims an answer going in with Lee's own prompt, rewritten as the board's
 * words for it (answering.ts), and freezes `reply` in Ready to send in place
 * of what was queued on its item (`was`), kept on the claim to be put back.
 * Submitted by his Enter, it is never held, nor ever submitted by the
 * window. It goes ahead of every message the window holds, which wait for it
 * to end, and for its turn to start, as behind any message submitted first.
 * While its hook waits on Claude Code no quiet lets it go (`hooked`).
 *
 * The claim takes nothing where a send in flight carries a reply to its item
 * already. Landed, it has `judge` read the item again before the freeze: a
 * send taken and written down since the caller read it has no claim left to
 * meet, but its lines are down, since a message is written down before its
 * claim ends. Left out there, the claim is let go, and `judge`'s why given
 * back. So is a claim whose judging or freezing fails, the failure passed
 * on.
 */
export const claimRide = async <Why>(
  host: Host,
  outgoing: Outgoing,
  reply: SitrepQueued,
  was: SitrepQueued | undefined,
  judge: (ride: SitrepInFlight) => Promise<Why | undefined>,
): Promise<Ridden<Why>> => {
  const ride: SitrepInFlight = {
    ...outgoing,
    claimedAt: await host.clock.now(),
    isHeld: false,
    isTaken: false,
    ride: {
      item: namedIn(outgoing.session, reply),
      ...(was === undefined ? {} : { was }),
    },
  }
  const isBetween = await betweenTurns(host)
  let isClaimed = false

  await changeFlight(host, flights => {
    const held = flights.findIndex(each => each.isHeld)
    const at = held === -1 ? flights.length : held

    isClaimed = !flights.some(each => carriesAny(each, outgoing))

    if (!isClaimed) {
      hooked.delete(claimKey(ride))

      return flights
    }

    hooked.add(claimKey(ride))

    return [...flights.slice(0, at), ride, ...flights.slice(at)]
  })

  if (!isClaimed) {
    return { is: 'carried' }
  }

  const why = await judge(ride).catch(failedRide(host, ride, letClaimGo))

  if (why !== undefined) {
    await letClaimGo(host, ride)

    return { is: 'left', why }
  }

  awaitTurn(host, ride.text, isBetween())

  await host.state.queue
    .update(queue => queuing(queue, reply))
    .catch(failedRide(host, ride, letRideGo))

  return { is: 'claimed', ride }
}

/** Claude Code took Lee's prompt carrying the answer: written down as any message taken, unless its turn, starting first, did that. */
export const rideTaken = async (host: Host, ride: SitrepInFlight) => {
  hooked.delete(claimKey(ride))
  await heard(host, current => isClaim(current, ride))
}

/**
 * Lets go of each message the window holds, unsubmitted, that `isIt` picks:
 * its replies left as they were, a send's in Ready to send and the inbox's
 * in the inbox, and its asks waiting on Lee again. One update decides it
 * against the message going, so one submitted already stays; where the
 * window knows of none held, nothing is written. Whether it let one go.
 */
const letGoHeld = async (host: Host, isIt: (current: SitrepInFlight) => boolean) => {
  const isPicked = (current: SitrepInFlight) => current.isHeld && isIt(current)

  if (!(await flightNow(host)).some(isPicked)) {
    return false
  }

  const isLet = await endIf(host, isPicked)

  if (isLet) {
    await endedUnwritten(host)
  }

  return isLet
}

/** Takes back one send of Lee's while the window still holds it, any behind it held still; never the inbox's message, which Lee sent from elsewhere. Whether it was taken back. */
export const takeBack = (host: Host, send: SitrepInFlight) =>
  letGoHeld(host, current => current.source === 'send' && isClaim(current, send))

/** Lets go of a message the window holds, as a take-back does: the inbox's, held while the window is stopped, once this window no longer delivers it. Whether it let it go. */
export const letGoHeldOne = (host: Host, delivery: SitrepInFlight) =>
  letGoHeld(host, current => isClaim(current, delivery))

/**
 * The conversation ending, which ends any turn of it. After a `/clear` the
 * process goes on with the next conversation, so the messages the window
 * holds go into it, as a prompt queued across a `/clear` goes in after.
 * Any other end leaves no conversation for them: a resume puts another in
 * this one's place, which their replies are not for, and an exit or a
 * logout ends the process. So there each is let go, as a take-back lets it
 * go, and nothing is submitted. One submitted already is Claude Code's, its
 * quiet counted as at a turn's end, an answer that went in with Lee's
 * prompt among them, whatever its hook still waits on. No prompt of Lee's
 * holds them any longer.
 */
export const conversationEnded = async (host: Host, isCleared: boolean) => {
  hooked.clear()
  endAllArriving(host)

  if (!isCleared) {
    await letGoHeld(host, () => true)
  }

  await carryOn(host)
}

/**
 * The window's turn starts: it is no longer quiet, a message submitted
 * whose text it carries has gone in, as has every prompt of Lee's gone on
 * (`heardStart`), and none waits on Lee's input, so as it ends the first
 * held goes. Mostly the turn is his input; one that leaves
 * the refusal standing, as a task's notification's, has the window marked
 * stopped again. After a `/reload-plugins` typed mid-turn the last load's
 * submit never resolves (settled live), and this is all that hears it.
 */
export const heardTurn = async (host: Host, text: string) => {
  turns += 1

  heardStart(host)

  if (awaiting?.text === text) {
    stopAwaiting()
  }

  quiet?.cancel()
  await heard(host, current => current.text === text)
  await heardInput(host)
}

/** Writes down the message in flight Claude Code has taken: a write that failed, or one a reload cut short. */
export const writeTaken = async (host: Host) => {
  const delivery = (await host.state.inFlight.read()).find(each => each.isTaken)

  if (delivery !== undefined) {
    await writeDown(host, delivery)
  }
}

/**
 * A load starting: no quiet of an earlier one runs on, a message it left
 * taken is written down, and those it left otherwise are carried on, still
 * held while a turn runs, or while the window is stopped, as a reload no
 * one typed leaves Claude Code's refusal standing. It knows nothing of a
 * submit before it, so goes by the turn the window's state says, nor of a
 * hook an earlier load let an answer in from, which died with that load. The
 * heartbeat learns the messages in flight from the window's first need of
 * them (window.ts), never from `writeTaken`'s read, which is as old as the
 * load's first hook and may predate a send claimed since.
 */
export const takeUpDelivery = async (host: Host) => {
  quiet?.cancel()
  quiet = undefined
  stopAwaiting()
  hooked.clear()
  await writeTaken(host)
  await carryOn(host)
}
