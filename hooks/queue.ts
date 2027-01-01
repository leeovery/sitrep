/**
 * Ready to send: Lee's replies waiting on the board, one to an item, and the
 * comments he adds on no item, until a send carries them. Each reply names
 * the session it answers, by the folder its files are in, so it waits for
 * that session whichever one the window holds, and a send knows where to
 * write it. A pick-up goes to the held session, whichever session of its
 * project parked the item: its claim names the item by its address, and it
 * is written down in the session that parked it.
 *
 * An added comment (core's `isAdded`) waits, freezes, comes back and leaves
 * as a reply does, by an id of its own that is no item's. It goes to the held
 * session, as a pick-up does, and with no item to close, change or answer,
 * nothing holds it back.
 *
 * The held session's replies a send carries stay in the queue, frozen, until
 * Claude Code has taken the message, or Lee takes the send back while the
 * window holds it, which leaves them as they were, among the rest in the
 * order queued; one its item stands settled for as the send goes leaves the
 * send and the queue together, with no word (deliver.ts). Those no send
 * carries are the queue Lee still sends: one queued while a send waits for
 * Claude's turn goes in a send of its own.
 * Replies a send wrote into another session's inbox have left the queue:
 * sent, not yet delivered. Ready to send shows where they went until Claude
 * has them, and a while after.
 */
import {
  barredBy,
  deliveryOf,
  explainOnItsWay,
  fits,
  isAdded,
  isToItem,
  newAddedId,
  newItemId,
  reaches,
  type Barred,
  type Item,
  type Random,
  type ProjectKey,
  type Reply,
  type ReplyBody,
  type Session,
  type Verdict,
} from '../core'
import type {
  SitrepCarried,
  SitrepInFlight,
  SitrepItemRef,
  SitrepQueued,
  SitrepQueuedReply,
  SitrepSent,
  SitrepSessionRef,
} from '../types'
import { isAtOnce } from './atonce'
import { random } from './host'
import { addressed, canReach, itemKey, projectOf } from './places'
import type { Scene } from './scene'

type Queue = readonly SitrepQueued[]

/** The sessions replies answer items of, by id, as read now. */
export type Folded = ReadonlyMap<string, Session>

/** How long Ready to send shows where replies went once Claude has them all, so `delivered 2m ago` can be read. */
export const SENT_LINGER_MS = 10 * 60_000

const isFor = (reply: Pick<SitrepQueued, 'session' | 'item'>, session: string, item: string) =>
  reply.session === session && reply.item === item

/** Which of Ready to send's replies a send carries, of those their items take. */
export type Sending = (reply: SitrepQueued) => boolean

/** Whether a queued reply is this one: to its item, with its verdict. */
export const isReply = (
  queued: SitrepQueued,
  { session, item, verdict }: Pick<SitrepQueued, 'session' | 'item' | 'verdict'>,
) => isFor(queued, session, item) && queued.verdict === verdict

/** A send of one reply alone, the rest left queued; none where another reply to its item took its place. */
export const sendingOnly =
  (reply: Pick<SitrepQueued, 'session' | 'item' | 'verdict'>): Sending =>
  queued =>
    isReply(queued, reply)

/** The key of the project a session is filed under, by its id, as read; undefined for one not read. */
export type FiledUnder = (session: string) => ProjectKey | undefined

/**
 * The session a queued reply goes to from a window holding `held`: a
 * pick-up to the held session, whichever session parked the item, and so an
 * added comment; any other reply to its item's session. It only routes:
 * whether a pick-up is held back for where its sessions are filed is
 * `pickedElsewhere`'s to judge, as the board (`heldBack`) and a send
 * (`whyLeftIn`) read it.
 */
export const goesTo = (held: SitrepSessionRef, reply: SitrepQueued): SitrepSessionRef =>
  reply.verdict === 'pickup' || isAdded(reply)
    ? held
    : { project: reply.project, session: reply.session }

/** Why a pick-up is held back for where its sessions are filed: the one that parked its item under another project than the held session's, or either not read. */
export type Elsewhere = 'moved' | 'unread'

/**
 * Why a reply from the window holding `held`, a pick-up of what another
 * session parked, is held back for where each is filed, as `filedUnder`
 * read it: that session under another project than the held session's, or
 * either not read. No Claude of another project is given one, so it is held
 * back from every send until its session is filed under the held session's
 * project again.
 */
export const pickedElsewhere = (
  held: string,
  reply: SitrepQueued,
  filedUnder: FiledUnder,
): Elsewhere | undefined => {
  if (reply.verdict !== 'pickup' || reply.session === held) {
    return undefined
  }

  const here = filedUnder(held)
  const there = filedUnder(reply.session)

  if (here === undefined || there === undefined) {
    return 'unread'
  }

  return there === here ? undefined : 'moved'
}

/** The item a reply names in a message to the session `to`: by its own id where it is that session's, else by its address. */
export const namedIn = (to: string, { session, item }: Pick<SitrepItemRef, 'session' | 'item'>) =>
  session === to ? item : itemKey(session, item)

/** The session and the item a reply a message in flight carries answers, as its claim names it: by its address, another session's of its project, by that session's id alone; by its own id, the message's own session's. */
export const repliedTo = (
  flight: Pick<SitrepSessionRef, 'session'>,
  item: string,
): Pick<SitrepItemRef, 'session' | 'item'> => addressed(item) ?? { session: flight.session, item }

/** The queue with `reply` in place of any reply its item had, else at its end. */
export const queuing = (queue: Queue, reply: SitrepQueued) =>
  queue.some(each => isFor(each, reply.session, reply.item))
    ? queue.map(each => (isFor(each, reply.session, reply.item) ? reply : each))
    : [...queue, reply]

/** An id for a comment Lee is adding, unlike any in the queue, and any item's. */
export const addedId = (queue: Queue, draw: Random = random) =>
  newAddedId(draw, new Set(queue.map(each => each.item)))

/** The queue less the reply to one item. */
export const unqueuing = (queue: Queue, session: string, item: string) =>
  queue.filter(each => !isFor(each, session, item))

/** The options of `offered` among those ticked, in the order offered. */
const tickedOf = (offered: readonly string[], ticked: readonly string[] = []) =>
  offered.filter(option => ticked.includes(option))

/**
 * The queue with an option of a multi-choice ask ticked or unticked, its
 * ask offering `offered`, in the tick queued on it, in place, its options
 * kept in the order offered, ticks on options gone left out: the first
 * tick queues one, and unticking the last takes it out, its note with it,
 * as `↺ undo` does. Any other press keeps the note of what was queued on
 * the ask, a tick's or a comment's, so no comment is dropped unsaid.
 */
export const ticking = (
  queue: Queue,
  { project, session, item }: SitrepItemRef,
  option: string,
  offered: readonly string[],
) => {
  const queued = queuedOn(queue, session, item)
  const was = queued?.verdict === 'tick' ? tickedOf(offered, queued.ticked) : []
  const isTicked = (each: string) => (each === option ? !was.includes(each) : was.includes(each))
  const ticked = offered.filter(isTicked)

  if (ticked.length === 0) {
    return unqueuing(queue, session, item)
  }

  const note = queued?.note === undefined ? {} : { note: queued.note }

  return queuing(queue, { project, session, item, verdict: 'tick', ticked, ...note })
}

/** The options a queued tick keeps on its ask as it stands: those a multi-choice ask still offers, in its order; undefined for any other reply, or an ask no longer multi, which it fits no more. */
const keptTicks = (item: Item | undefined, reply: SitrepQueuedReply) =>
  reply.verdict === 'tick' && item?.type === 'ask' && item.wants === 'multi'
    ? tickedOf(item.options ?? [], reply.ticked)
    : undefined

/**
 * The queue with each tick no send carries kept to the options its ask,
 * as `itemOf` reads it, offers now, an edit to its options keeping those
 * still there, in their order (DESIGN.md, "A multi-choice ask"); one left
 * with none is taken out, as unticking the last, unless it carries a
 * comment, which is never dropped unsaid. A tick on an ask not read, or no
 * longer multi, or left with none but its comment, stays as it is: a send
 * leaves it, as any reply an edit left unfitting.
 */
export const settlingTicks = (
  queue: Queue,
  flights: Flights,
  itemOf: (reply: SitrepQueued) => Item | undefined,
) =>
  queue.flatMap(reply => {
    const isKept = isAdded(reply) || isCarried(flights, reply)
    const kept = isKept ? undefined : keptTicks(itemOf(reply), reply)

    if (kept === undefined || (kept.length === 0 && reply.note !== undefined)) {
      return [reply]
    }

    return kept.length === 0 ? [] : [{ ...reply, ticked: kept }]
  })

/** The messages in flight, in the order claimed. */
type Flights = readonly SitrepInFlight[]

/** Whether a reply to an item is one this message in flight carries, as a send of Lee's: frozen in the queue until Claude Code takes it. */
export const isCarriedBy = (
  flight: SitrepInFlight,
  reply: Pick<SitrepQueued, 'session' | 'item'>,
) =>
  flight.source === 'send' &&
  flight.replies.some(each => isFor(repliedTo(flight, each.item), reply.session, reply.item))

/** Whether a queued reply is one a send of Lee's in flight carries. */
export const isCarried = (flights: Flights, reply: Pick<SitrepQueued, 'session' | 'item'>) =>
  flights.some(flight => isCarriedBy(flight, reply))

/** The queue less the replies sends in flight carry: those a send can still carry, and Lee still change. */
export const unsent = (queue: Queue, flights: Flights) =>
  queue.filter(each => !isCarried(flights, each))

/** What bars a reply from its item: its item closed, or holding another answer of Lee's (`barredBy`); or, for one that goes at once, another such on its way there already, since no item takes a second. */
export type Barring = Barred | 'onItsWay'

/** Lee's explain on its way to an ask, or his Brief me to a briefing: what bars a second of it. */
export const atOnceOnItsWay = (item: Item) => {
  switch (item.type) {
    case 'ask':
      return explainOnItsWay(item)
    case 'briefing':
      return item.answerOnItsWay
    case 'park':
      return undefined
  }
}

/** What bars a reply from its item (`Barring`), as the item stands. */
const barring = (item: Item, verdict: Verdict): Barring | undefined => {
  const isSecond = isAtOnce({ verdict }) && atOnceOnItsWay(item) !== undefined

  return item.closedBy === undefined && isSecond ? 'onItsWay' : barredBy(item, verdict)
}

/** What holds a queued reply back from a send: a pick-up's, its item's session filed under another project than the held session's, or not read (`pickedElsewhere`); its item's session finished, no reply reaching it (`reaches`); else what bars it from its item (`Barring`). */
export type HeldBack = Elsewhere | 'finished' | Barring

/** What holds a queued reply back from a send, as the board reads it (`pickedElsewhere`, `reaches`, `barring`); nothing for one a send in flight carries. */
export const heldBack = (
  scene: Scene,
  item: Item,
  reply: SitrepQueuedReply,
): HeldBack | undefined => {
  if (isCarried(scene.inFlight, reply)) {
    return undefined
  }

  const elsewhere = pickedElsewhere(scene.session.id, reply, session => projectOf(scene, session))

  if (elsewhere !== undefined) {
    return elsewhere
  }

  return canReach(scene, reply.session, item) ? barring(item, reply.verdict) : 'finished'
}

/** The queue less every reply but those sends in flight carry. */
export const clearing = (queue: Queue, flights: Flights) =>
  queue.filter(each => isCarried(flights, each))

/** The queue less the replies a send carried. */
export const afterSend = (queue: Queue, replies: Queue) =>
  queue.filter(each => !replies.some(reply => isFor(each, reply.session, reply.item)))

/** The queue with replies taken from it put back, each whose item has had no other queued since. */
export const restoring = (queue: Queue, replies: Queue) => [
  ...queue,
  ...replies.filter(reply => queuedAs(queue, reply.session, reply.item) === undefined),
]

/** The replies waiting for a session, in the order queued, as each goes from a window holding `held`. */
export const queuedFor = (queue: Queue, held: SitrepSessionRef, session: string) =>
  queue.filter(each => goesTo(held, each).session === session)

/** What waits under an id, an item's or an added comment's, if anything does. */
export const queuedAs = (queue: Queue, session: string, item: string) =>
  queue.find(each => isFor(each, session, item))

/** The reply waiting on an item, if one is. */
export const queuedOn = (queue: Queue, session: string, item: string) =>
  queue.filter(isToItem).find(each => isFor(each, session, item))

/** Each session these replies go to, once, in the order first queued. */
export const destinations = (replies: readonly SitrepSessionRef[]): SitrepSessionRef[] => [
  ...new Map(replies.map(({ project, session }) => [session, { project, session }])).values(),
]

/** The ask or parked item a reply answers, as the session has it, while the reply fits it. */
export const answered = (session: Session, reply: SitrepQueuedReply): Item | undefined => {
  const item = session.items.get(reply.item)

  return item !== undefined && fits(item, reply) ? item : undefined
}

/** Why a send leaves a queued reply in Ready to send: its item changed past it, or is gone; or, as Ready to send says it (`HeldBack`), a pick-up's session filed under another project, its session finished, no reply reaching it, or the item holding another answer of Lee's, or closed. */
export type LeftOut = 'changed' | HeldBack

/** A reply a send left in Ready to send: what it says, and why it was left. */
export type Left = { verdict: SitrepQueued['verdict']; why: LeftOut }

/** Whether Lee's answer on its way to an item is one `own`, a message claimed with a reply to it, carries: its writer's, by its id. */
const isOwnAnswer = (item: Item, own: SitrepInFlight) => {
  const ahead = item.answerOnItsWay

  return ahead?.by === own.writer && own.replies.some(each => each.id === ahead.id)
}

/** An item as it stands but for Lee's answer on its way there where `own`, a message claimed with a reply to it, carries that answer. */
export const apartFrom = (item: Item, own: SitrepInFlight | undefined): Item =>
  own !== undefined && isOwnAnswer(item, own) ? { ...item, answerOnItsWay: undefined } : item

/**
 * Why a send from the window holding `held` leaves a queued reply no send
 * in flight carries, its item read in `session`; undefined for one it
 * carries: one that fits its item, which a reply can reach (`reaches`) and
 * which takes it now. The answer on its way that `own`, the message claimed
 * with the reply, carries bars nothing.
 */
const whyLeft = (
  held: string,
  session: Session,
  reply: SitrepQueuedReply,
  own?: SitrepInFlight,
): LeftOut | undefined => {
  const item = answered(session, reply)

  if (item === undefined) {
    return 'changed'
  }

  return reaches(held, { id: session.id, isFinished: session.finished !== undefined }, item)
    ? barring(apartFrom(item, own), reply.verdict)
    : 'finished'
}

/** The sessions a send's replies answer items of, as the send reads them: each folded, and where each is filed, the held one among them. */
export type AsRead = { folded: Folded; filedUnder: FiledUnder }

/**
 * Why a send from the window holding `held` leaves a queued reply, its item
 * read in its own session as `folded` has it, and each session filed as
 * `filedUnder` read it: one whose session is gone has changed. An added
 * comment, with no item to read, is never left.
 */
const whyLeftIn = (
  held: string,
  { folded, filedUnder }: AsRead,
  reply: SitrepQueued,
  own?: SitrepInFlight,
) => {
  if (isAdded(reply)) {
    return undefined
  }

  const session = folded.get(reply.session)

  if (session === undefined) {
    return 'changed'
  }

  return pickedElsewhere(held, reply, filedUnder) ?? whyLeft(held, session, reply, own)
}

/** The replies a send to a session would carry from a window holding `held`: those no send in flight carries, which go in their own message already. */
export const unsentTo = (queue: Queue, flights: Flights, held: SitrepSessionRef, to: string) =>
  queuedFor(unsent(queue, flights), held, to)

/**
 * Of a send's replies from the window holding `held`, those it carries,
 * each item read in its own session, and each session filed, as `read` has
 * it. A pick-up of what a session of another project parked, or one whose
 * item changed under it, or closed, or holds another answer of Lee's on its
 * way, or whose session finished, no reply reaching it, stays in Ready to
 * send, unsent: Claude has one answer to an item, the first to reach it.
 */
export const sendable = <Q extends SitrepQueued>(
  held: string,
  read: AsRead,
  replies: readonly Q[],
) =>
  replies.filter(reply => whyLeftIn(held, read, reply) === undefined)

/** Each of its replies a send from the window holding `held` does not carry, and why. */
export const leftOut = (held: string, read: AsRead, replies: Queue): Left[] =>
  replies.flatMap(reply => {
    const why = whyLeftIn(held, read, reply)

    return why === undefined ? [] : [{ verdict: reply.verdict, why }]
  })

/**
 * Why a message claimed with a reply leaves it out, its item read again in
 * its own session, and that session filed, as `read` has it, as a send
 * would: the message's own answer on its way, which its window's heartbeat
 * says from the claim, bars nothing.
 */
export const leftOutOnceClaimed = (read: AsRead, reply: SitrepQueued, claimed: SitrepInFlight) =>
  whyLeftIn(claimed.session, read, reply, claimed)

/** Where a message's reply ids are drawn apart from: the sessions its items are in, and the messages in flight. */
export type Around = { folded?: Folded; flights?: Flights }

/**
 * Each reply of a message to the session `to` as `body` makes it, given an
 * id unlike any `to` uses, nor any of the sessions `folded` holds, among
 * them each item's own, nor any the messages `flights` carry, not written
 * down yet.
 */
const withIds = <Q, B>(
  to: Session,
  replies: readonly Q[],
  { folded = new Map(), flights = [] }: Around,
  draw: Random,
  body: (reply: Q, id: string) => B,
) => {
  const taken = new Set([
    ...[to, ...folded.values()].flatMap(session => [...session.ids]),
    ...flights.flatMap(flight => flight.replies.map(each => each.id)),
  ])

  return replies.map(reply => {
    const id = newItemId(draw, taken)

    taken.add(id)

    return body(reply, id)
  })
}

/** A reply as a line of a message to the session `to`, naming its item as the message does (`namedIn`); a pick-up naming `to` as the session it goes to, which Parked's picked up names it by. */
const replyBody =
  (to: Session) =>
  (reply: SitrepQueuedReply, id: string): ReplyBody => {
    const { verdict, option, ticked, note } = reply
    const item = namedIn(to.id, reply)
    const goes = verdict === 'pickup' ? { to: to.id } : {}

    return { type: 'reply', id, item, verdict, option, ticked, note, ...goes }
  }

/** The replies to items as lines of a message to the session `to`, or of a letter to it, each with an id of its own (`withIds`). */
export const replyBodies = (
  to: Session,
  replies: readonly SitrepQueuedReply[],
  around: Around = {},
  draw: Random = random,
) => withIds(to, replies, around, draw, replyBody(to))

/** What a send to the held session `to` carries, as its claim keeps it: each reply as its line (`replyBody`), and each added comment, a line of no file. */
export const carriedBodies = (
  to: Session,
  queued: Queue,
  around: Around = {},
  draw: Random = random,
) =>
  withIds(to, queued, around, draw, (each, id): SitrepCarried =>
    isAdded(each)
      ? { id, item: namedIn(to.id, each), verdict: each.verdict, note: each.note }
      : replyBody(to)(each, id),
  )

/** Where replies went, with more sent to one of those sessions added to its entry. */
export const withSent = (list: readonly SitrepSent[], to: SitrepSessionRef, replies: string[]) => {
  const earlier = list.find(each => each.session === to.session)?.replies ?? []

  return [
    ...list.filter(each => each.session !== to.session),
    { project: to.project, session: to.session, replies: [...earlier, ...replies] },
  ]
}

/** The replies sent to a session, as its fold has them: one it has not read yet is left out. */
export const sentIn = (session: Session, sent: SitrepSent): Reply[] =>
  sent.replies.flatMap(id => session.replies.find(reply => reply.id === id) ?? [])

/** Whether these replies have all gone where they go: to Claude, or void. */
const isSettled = (session: Session, sent: SitrepSent) => {
  const delivery = deliveryOf(session, sent.replies)

  return delivery === 'delivered' || delivery === 'void'
}

/** Whether Ready to send still shows where these replies went: until each is delivered or void, and `SENT_LINGER_MS` after. */
export const isShowing = (session: Session, sent: SitrepSent, now: number) => {
  if (!isSettled(session, sent)) {
    return true
  }

  const last = Math.max(
    ...sentIn(session, sent).map(reply => reply.deliveredAt ?? reply.voidedAt ?? 0),
  )

  return now - last < SENT_LINGER_MS
}
