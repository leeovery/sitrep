/**
 * What Lee's snoozes hold, as the fold reads them line by line (see
 * "Snooze" in DESIGN.md): his snooze of the session, which holds the asks
 * waiting on him as it was written, and his turn there, as a row on the
 * card writes it; his snooze of one ask, each its own time, as the pane
 * writes it, the turn standing as the last was written sleeping with those
 * while they hold every ask waiting on Lee; and an old line's snooze of a
 * turn, read as it always was. A briefing takes no snooze of its own: it
 * sleeps while the session does, whenever it was posted, and Lee's Brief me
 * on it wakes the session, since he is there.
 */
import { waitsOnLee } from './replies'
import type { Ask, Briefing, Item, SessionSnooze, TurnSnooze, TurnWithAsks } from './types'

export type Asleep = {
  /** Lee's latest snooze of the session, until a line wakes it. */
  session?: SessionSnooze
  /** When Lee's latest snooze of each ask, its own, wakes, by ask, until a line ends it. */
  asks: Map<string, number>
  /** When Lee wrote the snooze of an ask that left his snoozes of asks holding every ask waiting on him, so the turn standing then sleeps with them, until one of them ends. */
  turnWithAsksAt?: number
  /** From an old line: Lee's latest snooze of the turn, until a line wakes it. */
  turn?: TurnSnooze
}

export const nothingAsleep = (): Asleep => ({ asks: new Map() })

const isAsk = (item: Item): item is Ask => item.type === 'ask'

/** Lee's snooze of the session at `at`, holding `asks`, in place of whatever he snoozed of it before. */
export const snoozeSession = (
  asleep: Asleep,
  until: number,
  asks: readonly string[],
  at: number,
) => {
  wakeSession(asleep)
  asleep.session = { until, at, asks }
}

/** Lee's waking of the session: whatever he snoozed of it needs him again. */
export const wakeSession = (asleep: Asleep) => {
  asleep.session = undefined
  asleep.asks.clear()
  asleep.turnWithAsksAt = undefined
  asleep.turn = undefined
}

/** Ends the session's snooze at `at` while it holds then: one run out stays as it ran out, its asks carrying when they woke. */
const wakeEarly = (asleep: Asleep, at: number) => {
  if (asleep.session !== undefined && at < asleep.session.until) {
    asleep.session = undefined
  }
}

/** An ask posted or reopened at `at`: something new needing Lee wakes the session, and ends the turn's sleep with the asks and an old line's snooze of it. */
export const newNeed = (asleep: Asleep, at: number) => {
  wakeEarly(asleep, at)
  asleep.turnWithAsksAt = undefined
  asleep.turn = undefined
}

/** Lee's reply at `at` to an item: one to an ask the session's snooze holds wakes it, as does one to a briefing, which sleeps with the session unnamed; any ends an old line's snooze of the turn. */
export const replied = (asleep: Asleep, item: Item, at: number) => {
  if (item.type === 'briefing' || asleep.session?.asks.includes(item.id) === true) {
    wakeEarly(asleep, at)
  }

  asleep.turn = undefined
}

/** Whether an ask's own snooze, running out at `until`, woke its ask by `at` and after Lee's old snooze of the turn: it needed Lee since. */
const wokeSinceTurn = (asleep: Asleep, until: number | undefined, at: number) =>
  until !== undefined && asleep.turn !== undefined && asleep.turn.at < until && until <= at

/** Lee's snooze of an ask ended by a line at `at`, its ask settled, resolved, reopened or woken; the turn sleeps with the asks no more. */
export const endAskSnooze = (asleep: Asleep, id: string, at: number) => {
  if (!asleep.asks.has(id)) {
    return
  }

  if (wokeSinceTurn(asleep, asleep.asks.get(id), at)) {
    asleep.turn = undefined
  }

  asleep.asks.delete(id)
  asleep.turnWithAsksAt = undefined
}

/** Lee's snooze at `at` of one ask waiting as posted, its own; the turn standing then sleeps with the asks once their snoozes hold every one waiting on him. */
export const snoozeAsk = (
  asleep: Asleep,
  ask: Ask,
  until: number,
  items: Iterable<Item>,
  at: number,
) => {
  if (ask.state !== 'waiting') {
    return
  }

  asleep.asks.set(ask.id, until)

  const isEvery = [...items]
    .filter(isAsk)
    .filter(waitsOnLee)
    .every(each => asleep.asks.has(each.id))

  asleep.turnWithAsksAt = isEvery ? at : undefined
}

/** Lee's waking of one ask from its own snooze: it ends an old line's snooze of the turn too, as it always did. */
export const wakeAsk = (asleep: Asleep, id: string) => {
  if (asleep.asks.delete(id)) {
    asleep.turn = undefined
    asleep.turnWithAsksAt = undefined
  }
}

/** Whether Lee's snooze of an ask, its own, holds it at `now`, its time still to come. */
const isHeldOnItsOwn = (asleep: Asleep, ask: Ask, now: number) => {
  const until = asleep.asks.get(ask.id)

  return until !== undefined && now < until
}

/** Until when what Lee snoozed holds an ask waiting as posted, its time to come or run out: the later where both his snooze of the session and his own of the ask hold it. */
const untilOf = (asleep: Asleep, session: SessionSnooze | undefined, ask: Ask) => {
  const untils = [
    session?.asks.includes(ask.id) === true ? session.until : undefined,
    asleep.asks.get(ask.id),
  ]
  const held = untils.filter(until => until !== undefined)

  return ask.state !== 'waiting' || held.length === 0 ? undefined : Math.max(...held)
}

/**
 * The session's snooze as it stands once every line is read: none while an
 * ask it does not hold, nor its own snooze holds, waits on Lee, as one whose
 * answer on its way then has since gone void or been taken back.
 */
const sessionAt = (asleep: Asleep, asks: readonly Ask[], now: number) => {
  const { session } = asleep

  if (session === undefined || now >= session.until) {
    return session
  }

  const isUnheld = (ask: Ask) =>
    waitsOnLee(ask) && !session.asks.includes(ask.id) && !isHeldOnItsOwn(asleep, ask, now)

  return asks.some(isUnheld) ? undefined : session
}

/** Lee's old snooze of the turn at `now`: none once an ask he snoozed on its own has woken since it was written. */
const turnAt = (asleep: Asleep, now: number) =>
  [...asleep.asks.values()].some(until => wokeSinceTurn(asleep, until, now))
    ? undefined
    : asleep.turn

/**
 * The turn sleeping with Lee's snoozes of asks at `now`, while they hold
 * every ask waiting on him: when it wakes, as the first of them does, and
 * when the snooze that put it off was written, the turn standing then.
 */
const turnWithAsksOf = (
  asleep: Asleep,
  asks: readonly Ask[],
  now: number,
): TurnWithAsks | undefined => {
  const at = asleep.turnWithAsksAt
  const waiting = asks.filter(waitsOnLee).map(ask => asleep.asks.get(ask.id))
  const holding = waiting.filter((until): until is number => until !== undefined && now < until)

  return at !== undefined && holding.length > 0 && holding.length === waiting.length
    ? { until: Math.min(...holding), at }
    : undefined
}

/** Each briefing waiting asleep while his snooze of the session holds at `now`, one posted since it was written among them. */
const sleepWith = (
  session: SessionSnooze | undefined,
  briefings: readonly Briefing[],
  now: number,
) => {
  if (session === undefined || now >= session.until) {
    return
  }

  for (const briefing of briefings.filter(each => each.state === 'waiting')) {
    briefing.snoozedUntil = session.until
  }
}

/**
 * What Lee's snoozes hold at `now`, once every line is read: each ask they
 * hold is snoozed while its time is to come, `snoozedUntil`, and woken at
 * it once it has, `wokeAt`, and each briefing waiting snoozed with the
 * session; with what the session carries of them, and when his snooze of
 * the session set aside meanwhile runs out. The wall clock's instant, not a
 * heartbeat's age: no pause holds it back.
 */
export const standAsleep = (
  asleep: Asleep,
  { asks, briefings }: { asks: readonly Ask[]; briefings: readonly Briefing[] },
  now: number,
) => {
  const session = sessionAt(asleep, asks, now)

  sleepWith(session, briefings, now)

  for (const ask of asks) {
    const until = untilOf(asleep, session, ask)

    if (until === undefined) {
      continue
    }

    if (now < until) {
      ask.snoozedUntil = until
    } else {
      ask.wokeAt = until
    }
  }

  return {
    snooze: session,
    asideUntil: session === undefined ? asleep.session?.until : undefined,
    turnSnooze: turnAt(asleep, now),
    turnWithAsks: turnWithAsksOf(asleep, asks, now),
  }
}
