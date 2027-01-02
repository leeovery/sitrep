/**
 * The panel's state, and how each event moves it: the board read, the keys,
 * the terminal's size and the clock, with no terminal. The state carries
 * the view's, so it passes straight to `viewOf`; every fit rule is the
 * layout's (`layoutOf`, `topFor`), none copied here.
 *
 * - The band: a first press of a move puts it on the top row in view; then
 *   each moves it across the open sections' rows, never onto a heading.
 *   PgUp and PgDn move it the rows a body shows, Home and End to the first
 *   and the last. The view moves the least that keeps it whole in sight.
 * - On a changing board the band stays on its session, wherever its row
 *   goes, and in sight if it was. A session that leaves passes it to the
 *   row now in its place, else the row above; with no rows left, there's
 *   none.
 * - `s` opens Snoozed, scrolling its last row into view where there's no
 *   band; and folds it, passing the band on as a session leaving does.
 * - `esc` drops the band, and any key a pick's answer, the loop's own among
 *   them. A pick done sets its answer, or none, the band kept whole in
 *   sight above it.
 * - ⏎ looks closer at the band's row: on a row with asks or briefings the
 *   view answers, it opens them under it, at the first, and closes them
 *   again; on any other, it expands the row, and folds it again: one row at
 *   most, the band's, folded as the band moves to another row, kept whole
 *   in sight. `o` opens the band's session; nothing else does.
 * - A tap puts the band on the row under it as drawn, a pick's answer
 *   still showing, and looks closer at the band's own row, as ⏎ does; the
 *   wheel scrolls a row a notch, the band staying on its session, in sight
 *   or not.
 * - With a row's pages open, an ask's or a briefing's each, `←` `→` show the
 *   page before or after, at once, nothing wrapping, and a tap on a page dot
 *   shows its page; ⏎ and `esc` close them; `↑` `↓` move the band and open
 *   the next row's pages at its first, as ⏎ does, closing them on a row with
 *   none, and do nothing at the first or last row; the band's other moves
 *   close them, then move it; a tap anywhere but on the page shown, on the
 *   row's head or off it, only closes them; `o`, the wheel and the loop's own
 *   keys work as ever; `s` does nothing. The pages are the band's row's: they
 *   follow it to another row only by `↑` `↓`, close as anything else moves
 *   it, or as the row has none left; a page that leaves passes them to the
 *   next still on the board, else to the one before.
 * - On an ask, a digit, or a tap on an answer, holds that answer for SEND_MS,
 *   and `x`, or a tap on Ignore, the ask's ignore; a digit only while its
 *   answer is drawn, `x` only while a line of the ask is. While one is held
 *   no other is: digits and `x` do nothing. `u`, or a tap on `undo`, takes it
 *   back, writing nothing; every other key acts as ever, and it still goes,
 *   as the clock reaches its time, or at once on `q`, Ctrl-C or Ctrl-Z: its
 *   write asked for, its ask left out of its row's asks at once, the pages
 *   open on it stepping on as if the board had dropped it. A refusal brings
 *   the ask back, saying why. The asks left out come back once the board no
 *   longer lists them.
 * - On a multi-choice shown, one stop of its walk has the focus: one of its
 *   options, or Send once one is ticked. `↑` `↓` walk them, then on to the
 *   row before or after as they go with the pages open; coming by `↓`, or
 *   opening the pages onto it, the focus starts on its first option, coming
 *   by `↑` on its last stop, each the first or last stop drawn. The walk
 *   passes only the stops drawn. The focus holds its option by the words it
 *   ticks, or Send, from the moment it lands, so an edit leaves it where it
 *   was, or, its option gone, on the nearest stop. Space or ⏎ ticks or
 *   unticks the option with the focus, or presses Send where it has it; a
 *   digit, or a tap on an option, ticks or unticks that option, the focus
 *   taken there; a tap on Send presses it; each only on what is drawn, and ⏎
 *   never closes the pages there. Send holds the options ticked as an answer
 *   is held, and does nothing with none ticked. No tick changes while an
 *   answer is held.
 * - The ticks last for each multi-choice while the pages stay open, paging
 *   and walking to other rows among them, and on the options its board ask
 *   still offers while it waits on Lee wanting multi. The pages closing drops
 *   them, but those of an ask whose reply is held or on its way, which an
 *   undo or a refusal finds as they were; they go once the board no longer
 *   lists it, as once its reply is on its way.
 * - `e`, or a tap on Explain, asks to write the ask shown's explain at once,
 *   with no hold, and to open its session as `o` does: only while a line of
 *   the ask is drawn and no answer is held. The ask stays among its row's
 *   asks, since it still waits on Lee.
 * - A digit, space, `x` or `e`, and ⏎ on a multi-choice, lands only once the
 *   page shown has stood BEAT_MS since the board last changed it, by a page
 *   leaving, an edit, or a send stepping on; the keys' own paging starts no
 *   beat.
 * - A tap on the opened pages, the ask's snooze menu or the row's lands only
 *   on a part that has stood BEAT_MS under it, as the frames drew it, one
 *   gate ahead of every table: the same answer of the same page, as it reads,
 *   the same hint of it, the dot of the same page, or the same choice of the
 *   same menu, drawn on that cell since. A row arriving or leaving above, a
 *   line rewrapping, the page giving way, the page changing, a menu opening
 *   in the foot's place, the sending line going: each starts the beat afresh
 *   where it changes what is under the tap. Paging leaves a dot standing,
 *   which shows the same page whatever page shows; a tap on `undo` never
 *   waits, nor does one on the board alone.
 * - The first frame on a terminal taken back is drawn afresh: nothing drawn
 *   before it stands, and with the pages open the beat of a digit, `x` or `e`
 *   starts from it, so a tap on the pages or a menu, and a digit, `x` or `e`
 *   on the pages, wait a beat on what it first shows; a menu's digits wait on
 *   none, as ever.
 * - A row's briefings follow its asks among its pages, and take the keys
 *   their own way. `1`, or a tap on Brief me, asks to write it at once, with
 *   no hold, and to open its session, as `e` does an explain; the briefing
 *   leaves its row's pages as an ask answered does, since it waits on Lee no
 *   more, and a refusal brings it back. `2`, or a tap on Seen it, and `x` are
 *   held, as an answer and an ignore are. `e` and `z` do nothing: a briefing
 *   takes no Explain and no snooze of its own.
 * - `z` on an ask, or a tap on Snooze, opens the ask shown's snooze menu in
 *   the foot's place, while Snooze offers a time, a line of the ask is drawn,
 *   and the ask isn't the one sending: its times, and no Until it moves. A
 *   choice asks to snooze that ask alone; the menu closes as the ask shown
 *   changes.
 * - `z` on a row that needs Lee, one of briefings alone among them, opens
 *   the snooze menu under it, its choices worked out at that moment
 *   (menu.ts), row and menu kept whole in sight; on a Snoozed row it asks
 *   to wake its session; on any other row it answers why not, and a wake
 *   already asked for, until a board shows it, writes nothing more. The
 *   menu belongs to the band's row, and closes as the band moves to
 *   another, or as the row can no longer be snoozed.
 * - In the menu `↑↓` pick a choice, every one reachable, the menu scrolled
 *   the least that keeps the pick drawn where it has no room for all; ⏎,
 *   a tap on a drawn choice, or the digit of a choice, asks to snooze the
 *   session to it, naming the asks the row showed as the menu opened; a
 *   digit past its choices does nothing; `esc`, `z` or a tap anywhere else
 *   closes it; any other key but the loop's does nothing. A write that
 *   fails sets its answer. With no menu a digit does nothing.
 * - `top` is kept as the layout clamps it, so scrolling past the end piles
 *   nothing up.
 * - The sessions SitRep's file dims move behind those drawn filled, the
 *   band staying on its session, as on a changing board.
 * - Each line new to Needs you is stamped with the time of the board it
 *   came on, and dropped once NEW_MS old.
 * - `q`, Ctrl-C, Ctrl-Z and `u` act in every mode, ahead of the menu's keys,
 *   the pages' and the board's: the first three send the answer held at once,
 *   and change nothing else here, leaving and suspending being the loop's;
 *   `u` takes it back. Each drops an answer, as any key does.
 * - A frame drawn moves the clock to when it was drawn, so the snooze
 *   times, the ages and the ring are worked out as it showed them.
 * - A pick done with nothing to say leaves the answer as it stands, so a
 *   refusal that came while Claude had the terminal still says why.
 */
import { answerableAsks, answerableBriefings, SNOOZE_DEFAULTS, type BriefingAnswer, type Feed, type SnoozeSettings, type Wants } from '../../core'
import type { Size } from './cells'
import type { Key, Press } from './keys'
import { stopsDrawn } from './asks'
import { layoutOf, topFor } from './layout'
import { snoozeOptions, snoozeTimes, type Menu } from './menu'
import { openedIn, openedLines } from './opened'
import { isAnswerDrawn, isHeadLine, tapOn, tapsOn, type Opened, type PageLine, type PageTap } from './page'
import {
  pageKey,
  NEW_MS,
  rowKey,
  SEND_MS,
  focusOn,
  isBlocked,
  isBriefing,
  pagesOf,
  viewOf,
  type Focus,
  type HeldAnswer,
  type HeldWords,
  type Holding,
  type PanelAsk,
  type PanelBriefing,
  type PanelPage,
  type PanelRow,
  type Ticking,
  type ViewState,
} from './view'

export type PanelState = ViewState & {
  /** The board last read; none before the first. */
  feed?: Feed
  size: Size
  /** The sessions on the board open on no device the panel is looked at from. */
  notHere: ReadonlySet<string>
  /** Snooze's choices as Lee set them in SitRep, as the last look read them. */
  snoozeSettings: SnoozeSettings
  /** The latest time an event brought. */
  now: number
  /** The session `z` last asked to wake, until a board shows whether it woke. */
  waking?: string
  /** When the board last changed the page shown, the pages open: a digit, `x` or `e` lands only BEAT_MS on. */
  changedAt?: number
  /** What a tap lands on in the opened pages' lines, or a menu's, as the frames drew them, and since when. */
  stood?: Standing
}

/** How long the page shown stands, once the board changes it, before a digit, `x` or `e` lands on it; and a part of the pages or a menu, once drawn where a tap finds it, before the tap lands. */
export const BEAT_MS = 300

/** A stretch of a drawn line a tap lands on, from its first column up to `to`, and what it lands on there, as one string. */
type Part = { from: number; to: number; part: string }

/** A part as the frames drew it on a stretch of its line, and since when they have. */
type Stood = Part & { since: number }

/** The opened pages' lines, or a menu's, as last drawn, by terminal row: each stretch a tap lands on. */
type Standing = ReadonlyMap<number, readonly Stood[]>

/** A frame drawn, and when; afresh where the terminal was just taken back. */
type Drawn = { drawn: number; isAfresh?: boolean }

/**
 * A look's board: the lines new to Needs you on it, when it was read, when
 * it was stepped in, where that was later, which the beat counts from, and
 * the sessions open on no device the panel is looked at from as SitRep
 * said them then, where the look read them, stepped with the board so the
 * band follows its row from where it was drawn.
 */
type Board = { board: Feed; news: readonly string[]; now: number; at?: number; notHere?: ReadonlySet<string> }

export type PanelEvent =
  | Board
  /** A look that failed, why, and when, so the menu's times are worked out from now on a stale board too. */
  | { failed: string; now: number }
  /** A key, and when it was pressed, where the loop says; else at the latest time an event brought. */
  | { key: Key; at?: number }
  | { size: Size }
  /** The clock, moved on: the answer held goes once its time has come. */
  | { tick: number }
  /** A frame drawn, and when: the clock moved to then, and each part a tap lands on standing from then where it is new there; drawn afresh, every part, and with the pages open the beat of a digit, `x` or `e` with them. */
  | Drawn
  /** A pick done: what it leaves to say, if anything. */
  | { opened: string | undefined }
  /** A write done: why it failed, if it did, and what it was. */
  | { written: string | undefined; write?: Write }
  /** The sessions open on no device the panel is looked at from, as SitRep last read them. */
  | { notHere: ReadonlySet<string> }
  /** Snooze's choices, as a look read them. */
  | { snoozeSettings: SnoozeSettings }

/**
 * A line to write, as `sitrep snooze`, `sitrep wake` or `sitrep answer`
 * writes it: a session snoozed, naming the asks its row showed, until a
 * time or until it moves; or woken; an ask answered in the words the
 * command takes, its options ticked, ignored or explained, each with what
 * it wanted as shown; one ask snoozed alone, until a time; or a briefing
 * given one of its answers.
 */
export type Write =
  | { command: 'snooze'; session: string; asks: readonly string[]; until?: number }
  | { command: 'wake'; session: string }
  | { command: 'answer'; session: string; ask: string; wants: Wants; answer: string }
  | { command: 'tick'; session: string; ask: string; wants: Wants; ticked: readonly string[] }
  | { command: 'ignore'; session: string; ask: string; wants: Wants }
  | { command: 'explain'; session: string; ask: string; wants: Wants }
  | { command: 'snoozeAsk'; session: string; ask: string; until: number }
  | { command: 'answerBriefing'; session: string; briefing: string; answer: BriefingAnswer }

/** A step's state; the session to open, where `o`, `e` or Brief me asks for one; and the line to write, where the snooze menu, `z`, `e`, Brief me or an answer going asks for one, written before the session opens. */
export type Stepped = { state: PanelState; open?: string; write?: Write }

type Tap = Extract<Key, { kind: 'tap' }>

/** The panel's state before any board: Snoozed folded, no band, the board looked for, Snooze's choices core's defaults. */
export const opening = (size: Size, now: number, notHere: ReadonlySet<string> = new Set()): PanelState => ({
  top: 0,
  isSnoozedOpen: false,
  board: 'looking',
  arrivals: new Map(),
  size,
  notHere,
  snoozeSettings: SNOOZE_DEFAULTS,
  now,
})

const viewIn = (state: PanelState) => viewOf(state.feed, state, state.now, state.notHere)

const layoutIn = (state: PanelState) => layoutOf(viewIn(state), state.size)

/** The rows of the open sections, in order: those the band moves across and `top` counts. */
const openRows = (state: PanelState): PanelRow[] =>
  viewIn(state)
    .sections.filter(section => section.isOpen)
    .flatMap(section => section.rows)

const keysIn = (state: PanelState) => openRows(state).map(rowKey)

/** The open row `key`, if one is. */
const rowIn = (state: PanelState, key: string | undefined) => openRows(state).find(row => rowKey(row) === key)

/** The state with `field` set, or without it, given none. */
const withField = <K extends 'band' | 'expanded' | 'menu' | 'paging' | 'ticks' | 'answer' | 'reason' | 'waking' | 'sending' | 'sent' | 'changedAt' | 'stood'>(
  state: PanelState,
  field: K,
  value: PanelState[K],
): PanelState => {
  const next = { ...state }

  delete next[field]

  return value === undefined ? next : { ...next, [field]: value }
}

/** The band on the row `key`, or on none; where it moves to another, its row folded, and its menu and its pages closed. */
const withBand = (state: PanelState, key: string | undefined): PanelState => {
  const next = withField(state, 'band', key)
  const folded = next.expanded === key ? next : withField(next, 'expanded', undefined)
  const unmenued = folded.menu?.row === key ? folded : withField(folded, 'menu', undefined)

  return unmenued.paging?.row === key ? unmenued : withField(unmenued, 'paging', undefined)
}

/** The state with `top` as the layout clamps it. */
const settled = (state: PanelState): PanelState => ({ ...state, top: layoutIn(state).top })

/** Whether the band's row is whole in view, or nothing is in view to scroll it out of; true with no band. */
const isBandInSight = (state: PanelState) => {
  const { rows } = layoutIn(state)

  return state.band === undefined || rows.length === 0 || rows.some(row => row.key === state.band)
}

/** The view moved the least that keeps the band's row whole in sight. */
export const kept = (state: PanelState): PanelState => {
  const top = state.band === undefined ? undefined : topFor(viewIn(state), state.size, state.band)

  return top === undefined ? state : { ...state, top }
}

/** `after`, the band kept in sight where it was in sight `before`. */
const keepingSight = (before: PanelState, after: PanelState) => (isBandInSight(before) ? kept(after) : after)

/** The band on the row `key`, kept whole in sight; the state as it was, given no row. */
const placed = (state: PanelState, key: string | undefined) =>
  key === undefined ? state : settled(kept(withBand(state, key)))

/**
 * Where the band goes as the rows change from `before` to `after`: to its
 * row; else to a row of its session; else to the row now in its place;
 * else to the row above. None with no rows left.
 */
const followed = (before: PanelState, after: PanelState): string | undefined => {
  if (before.band === undefined) {
    return undefined
  }

  const was = openRows(before)
  const rows = openRows(after)
  const at = was.findIndex(row => rowKey(row) === before.band)
  const session = was[at]?.session
  const row =
    rows.find(each => rowKey(each) === before.band) ??
    rows.find(each => each.session === session) ??
    rows[Math.min(Math.max(at, 0), rows.length - 1)]

  return row === undefined ? undefined : rowKey(row)
}

/** The menu closed where its row can no longer be snoozed: its asks gone, or the row now Working or Snoozed. */
const stillSnoozable = (state: PanelState): PanelState => {
  const row = state.menu === undefined ? undefined : rowIn(state, state.menu.row)

  return state.menu === undefined || (row?.asks !== undefined && !row.isSnoozed) ? state : withField(state, 'menu', undefined)
}

/** The pages the view opens under a row, an ask or a briefing each; none with no row. */
const pagesOn = (row: PanelRow | undefined) => (row === undefined ? [] : pagesOf(row))

/** The ids of the asks and the briefings the view answers on the row `key`. */
const pageIdsOn = (state: PanelState, key: string) => pagesOn(rowIn(state, key)).map(page => page.id)

/**
 * The pages open on `after`'s row, as the board changed from `before`: the
 * page shown where it is still on the board, else the next of those it had
 * after it still there, else the nearest before it, else the row's first;
 * closed with none left.
 */
const stillPaging = (before: PanelState, after: PanelState): PanelState => {
  const { paging } = after

  if (paging === undefined) {
    return after
  }

  const now = pageIdsOn(after, paging.row)
  const was = pageIdsOn(before, paging.row)
  const at = Math.max(was.indexOf(paging.page), 0)
  const page = now.includes(paging.page)
    ? paging.page
    : ([...was.slice(at + 1), ...was.slice(0, at).reverse()].find(id => now.includes(id)) ?? now[0])

  return page === undefined ? withField(after, 'paging', undefined) : { ...after, paging: onPage(paging, page) }
}

/** The pages open at the page `page`: as they were where it is the one shown; else on it, the focus on a multi-choice's first option. */
const onPage = (shown: PageShown, page: string): PageShown => (page === shown.page ? shown : { row: shown.row, page })

/** The ask's snooze menu closed where its ask is no longer the one shown. */
const stillOnItsAsk = (state: PanelState): PanelState =>
  state.menu !== undefined && 'ask' in state.menu && state.paging?.page !== state.menu.ask ? withField(state, 'menu', undefined) : state

/** `next`, its rows moved from where they stood in `state`: the band following its row, and kept in sight where it was. */
const reflowed = (state: PanelState, next: PanelState) =>
  settled(keepingSight(state, stillOnItsAsk(stillPaging(state, stillSnoozable(withBand(next, followed(state, next)))))))

/** The page shown, the row's pages open, as the view words it. */
const shownPage = (state: PanelState): PanelPage | undefined => {
  const { paging } = state

  return paging === undefined ? undefined : pagesOn(rowIn(state, paging.row)).find(page => page.id === paging.page)
}

/** What a page reads as, its age aside: another ask or briefing, or the same reworded, reads otherwise. */
const readingOf = ({ age: _, ...reading }: PanelPage) => JSON.stringify(reading)

/** `after`, the beat started at `now` where the page shown reads otherwise than it did `before`; as it was, where either shows none. */
const beaten = (before: PanelState, after: PanelState, now: number): PanelState => {
  const [was, is] = [shownPage(before), shownPage(after)]

  return was === undefined || is === undefined || readingOf(was) === readingOf(is) ? after : { ...after, changedAt: now }
}

/** Whether a key at `at` lands on the page shown: it has stood BEAT_MS since the board last changed it. */
const hasPageStood = (state: PanelState, at: number) => state.changedAt === undefined || at - state.changedAt >= BEAT_MS

/** Each line new on the board stamped `now`, and those first shown NEW_MS ago or more dropped. */
const arrived = (arrivals: ViewState['arrivals'], news: readonly string[], now: number) =>
  new Map([...arrivals, ...news.map(key => [key, now] as const)].filter(([, at]) => now - at < NEW_MS))

/** The asks and the briefings whose answers have gone that the board still lists among those the view answers: the others have left it, and need leaving out no more. */
const stillListed = (sent: ReadonlySet<string> | undefined, board: Feed) => {
  const listed = new Set([
    ...[...answerableAsks(board)].flatMap(([session, asks]) => asks.map(each => pageKey(session, each.ask.id))),
    ...[...answerableBriefings(board)].flatMap(([session, briefings]) => briefings.map(each => pageKey(session, each.id))),
  ])
  const kept = [...(sent ?? [])].filter(key => listed.has(key))

  return kept.length === 0 ? undefined : new Set(kept)
}

/** The options ticked on each multi-choice the board still lists among those the view answers, wanting multi, kept where it still offers them; none where none are left. */
const ticksStanding = (ticks: PanelState['ticks'], board: Feed) => {
  if (ticks === undefined) {
    return undefined
  }

  const offered = new Map(
    [...answerableAsks(board)].flatMap(([session, asks]) =>
      asks.flatMap(({ ask }) => (ask.wants === 'multi' ? [[pageKey(session, ask.id), ask.options ?? []] as const] : [])),
    ),
  )
  const kept = [...ticks].flatMap(([key, options]) => {
    const still = [...options].filter(option => offered.get(key)?.includes(option))

    return still.length === 0 ? [] : [[key, new Set(still)] as const]
  })

  return kept.length === 0 ? undefined : new Map(kept)
}

const boarded = (state: PanelState, { board, news, now, at = now, notHere = state.notHere }: Board): PanelState => {
  const read: PanelState = {
    ...withField(
      withField(withField(withField(state, 'reason', undefined), 'waking', undefined), 'sent', stillListed(state.sent, board)),
      'ticks',
      ticksStanding(state.ticks, board),
    ),
    feed: board,
    board: 'read',
    readAt: now,
    now,
    arrivals: arrived(state.arrivals, news, now),
    notHere,
  }

  return beaten(state, reflowed(state, read), at)
}

/** A failed look at `now`: after a board, the board kept, stale; before any, why it can't be read. */
const failed = (state: PanelState, { failed: reason, now }: { failed: string; now: number }): PanelState =>
  state.feed === undefined ? { ...state, reason, now } : { ...state, board: 'stale', now }

/** The band moved `by` rows, within the first and the last; a first press puts it on the top row in view. */
const movedBy = (state: PanelState, by: number): PanelState => {
  const keys = keysIn(state)
  const at = state.band === undefined ? -1 : keys.indexOf(state.band)
  const to = at === -1 ? layoutIn(state).top : Math.min(Math.max(at + by, 0), keys.length - 1)

  return placed(state, keys[to])
}

/** The rows a page moves: as many as the body shows, at least one. */
const pageOf = (state: PanelState) => Math.max(layoutIn(state).rows.length, 1)

/** Snoozed opened, its last row scrolled into view where there's no band; or folded, the band passed on where it was on Snoozed's rows. */
const toggled = (state: PanelState): PanelState => {
  const last = viewIn(state)
    .sections.find(section => section.kind === 'snoozed')
    ?.rows.at(-1)

  if (last === undefined) {
    return state
  }

  const next = { ...state, isSnoozedOpen: !state.isSnoozedOpen }

  if (!next.isSnoozedOpen) {
    return reflowed(state, next)
  }

  if (state.band !== undefined) {
    return settled(keepingSight(state, next))
  }

  return settled({ ...next, top: topFor(viewIn(next), next.size, rowKey(last)) ?? next.top })
}

/** `o`: the band's session to open, if there's a band. */
const opened = (state: PanelState): Stepped => {
  const session = rowIn(state, state.band)?.session

  return session === undefined ? { state } : { state, open: session }
}

/** ⏎: the band's row expanded, or folded again, kept whole in sight; nothing with no band. */
const expanded = (state: PanelState): PanelState => {
  if (state.band === undefined) {
    return state
  }

  return settled(kept(withField(state, 'expanded', state.expanded === state.band ? undefined : state.band)))
}

/** The first of the pages the view opens on the band's row, if any: its first ask, else its first briefing. */
const firstPageOn = (state: PanelState) => pagesOn(rowIn(state, state.band))[0]

/** The ticks of the multi-choice shown, as the view words them; none on any other page, or with the pages closed. */
const tickingIn = (state: PanelState): Ticking | undefined => viewIn(state).paging?.ticking

/** The pages open on the row `row` at `page`: the focus on a multi-choice's first stop drawn, as none given says; with `isLast`, on its last, Send where it is one (`focusLanded`). */
const pagingAt = (row: string, page: PanelPage, isLast: boolean): PageShown =>
  isLast && !isBriefing(page) && page.wants === 'multi' ? { row, page: page.id, focus: 'send' } : { row, page: page.id }

/** ⏎ on the band's row: its pages opened under it at the first, where the view answers an ask or a briefing of it, the row folded, the two kept whole in sight; else the row expanded or folded. With `isLast`, a multi-choice's focus starts on its last stop. */
const lookedCloser = (state: PanelState, isLast = false): PanelState => {
  const first = firstPageOn(state)

  if (state.band === undefined || first === undefined) {
    return expanded(state)
  }

  return settled(kept(withField(withField(state, 'expanded', undefined), 'paging', pagingAt(state.band, first, isLast))))
}

/**
 * A tap on any line of a row, found where the rows stood as `drawn`, with a
 * pick's answer under them: the band put on it, or, on the band's own row,
 * looked closer at.
 */
const tapped = (state: PanelState, { x, y }: Tap, drawn: PanelState): PanelState => {
  const layout = layoutIn(drawn)
  const row = x < layout.width ? layout.rows.find(each => y >= each.y && y < each.y + each.height) : undefined

  if (row === undefined) {
    return state
  }

  return row.key === state.band ? lookedCloser(state) : placed(state, row.key)
}

const only = (state: PanelState): Stepped => ({ state })

/** The state saying `answer`, the band kept whole in sight above it. */
const answered = (state: PanelState, answer: string | undefined) => settled(kept(withField(state, 'answer', answer)))

/** Why `z` snoozes nothing on a row the notch offers no Snooze, in words naming it: a window's prompt is its own, and a working row needs nothing. */
const unsnoozable = (row: PanelRow) =>
  isBlocked(row)
    ? `${row.name} waits on a prompt in its window, and a prompt can't be snoozed.`
    : `${row.name} needs nothing of you: there is nothing to snooze.`

/** `z`: on a Snoozed row, its session to wake; on one that needs Lee, the menu opened under it, the two kept whole in sight; on any other, why not; nothing with no band. */
const snoozing = (state: PanelState): Stepped => {
  const row = rowIn(state, state.band)

  if (row === undefined) {
    return { state }
  }

  if (row.isSnoozed) {
    return state.waking === row.session ? { state } : { state: withField(state, 'waking', row.session), write: { command: 'wake', session: row.session } }
  }

  if (row.asks === undefined) {
    return { state: answered(state, unsnoozable(row)) }
  }

  const options = snoozeOptions(state.now, state.snoozeSettings)
  const menu: Menu = { row: rowKey(row), session: row.session, asks: row.asks, options, at: 0, top: 0 }

  return { state: settled(kept(withField(state, 'menu', menu))) }
}

/** The menu closed. */
const closed = (state: PanelState) => settled(withField(state, 'menu', undefined))

/** The menu's pick moved `by`, within its first choice and its last, the menu scrolled as the layout keeps it drawn. */
const pickedBy = (state: PanelState, menu: Menu, by: number): PanelState => {
  const picked = { ...state, menu: { ...menu, at: Math.min(Math.max(menu.at + by, 0), menu.options.length - 1) } }
  const top = layoutIn(picked).menu?.first

  return top === undefined ? picked : { ...picked, menu: { ...picked.menu, top } }
}

/** The choice drawn on the menu's line `line`, counted from its first, as `drawn` lays the menu out; -1 where none is drawn there. */
const drawnChoice = (drawn: PanelState, line: number) => {
  const menu = layoutIn(drawn).menu

  return menu === undefined || line < 0 || line >= menu.lines ? -1 : menu.first + line
}

/** What a choice of the menu writes: the session snoozed to its time, naming the asks its row showed; or the ask alone, to a time. */
const snoozeWrite = (menu: Menu, until: number | undefined): Write | undefined => {
  if (!('ask' in menu)) {
    return { command: 'snooze', session: menu.session, asks: menu.asks, ...(until === undefined ? {} : { until }) }
  }

  return until === undefined ? undefined : { command: 'snoozeAsk', session: menu.session, ask: menu.ask, until }
}

/** The choice at `at` made: the menu closed, and what it snoozes to its time. */
const chosen = (state: PanelState, menu: Menu, at: number): Stepped => {
  const option = menu.options[at]
  const write = option === undefined ? undefined : snoozeWrite(menu, option.until)

  return write === undefined ? { state: closed(state) } : { state: closed(state), write }
}

/** A tap with the menu open, found where it stood as `drawn`: on a drawn choice, that choice made; anywhere else, the menu closed. */
const tappedMenu = (state: PanelState, menu: Menu, { x, y }: Tap, drawn: PanelState): Stepped => {
  const layout = layoutIn(drawn)
  const at = layout.menu === undefined || x >= layout.width ? -1 : drawnChoice(drawn, y - layout.menu.y)

  return at === -1 ? { state: closed(state) } : chosen(state, menu, at)
}

/** Whether the menu, as `drawn` lays it out, draws a line. */
const isMenuDrawn = (drawn: PanelState) => (layoutIn(drawn).menu?.lines ?? 0) > 0

/** ⏎ with the menu open: the pick made, which the layout always draws while the menu has a line; with none, nothing. */
const enteredMenu = (state: PanelState, menu: Menu, drawn: PanelState): Stepped =>
  isMenuDrawn(drawn) ? chosen(state, menu, menu.at) : only(state)

/** A digit with the menu open: the choice of its number made, as ⏎ on it; past the choices, or with no line drawn, nothing. */
const numberedMenu = (state: PanelState, menu: Menu, n: number, drawn: PanelState): Stepped =>
  n <= menu.options.length && isMenuDrawn(drawn) ? chosen(state, menu, n - 1) : only(state)

/** What each key does with the menu open, its answer already dropped; any other does nothing, the loop's own aside. */
const MENU_KEY: { [K in Key['kind']]?: (state: PanelState, menu: Menu, key: Extract<Key, { kind: K }>, drawn: PanelState) => Stepped } = {
  up: (state, menu) => only(pickedBy(state, menu, -1)),
  down: (state, menu) => only(pickedBy(state, menu, 1)),
  enter: (state, menu, _, drawn) => enteredMenu(state, menu, drawn),
  digit: (state, menu, { n }, drawn) => numberedMenu(state, menu, n, drawn),
  tap: tappedMenu,
  esc: state => only(closed(state)),
  snooze: state => only(closed(state)),
}

/** The answer sending taken back: nothing is written. */
const undone = (state: PanelState) => withField(state, 'sending', undefined)

/** The keys that act in every mode, ahead of the menu's, the pages' and the board's own. */
type Everywhere = 'quit' | 'suspend' | 'undo'

/** A key each mode takes in its own way. */
type ModeKey = Exclude<Key, { kind: Everywhere }>

/** What each key does to the state, its answer already dropped, and the state as it was drawn: every key but those that act in every mode. */
const ON_KEY: { [K in ModeKey['kind']]: (state: PanelState, key: Extract<Key, { kind: K }>, drawn: PanelState) => Stepped } = {
  up: state => only(movedBy(state, -1)),
  down: state => only(movedBy(state, 1)),
  pageUp: state => only(movedBy(state, -pageOf(state))),
  pageDown: state => only(movedBy(state, pageOf(state))),
  home: state => only(placed(state, keysIn(state)[0])),
  end: state => only(placed(state, keysIn(state).at(-1))),
  snoozed: state => only(toggled(state)),
  esc: state => only(settled(withBand(state, undefined))),
  enter: state => only(lookedCloser(state)),
  open: opened,
  snooze: snoozing,
  tap: (state, key, drawn) => only(tapped(state, key, drawn)),
  wheel: (state, { by }) => only(settled({ ...state, top: layoutIn(state).top + by })),
  left: only,
  right: only,
  digit: only,
  ignore: only,
  explain: only,
  space: only,
}

/** The pages open, as the state holds them: the row's key and the page shown, by its id. */
type PageShown = NonNullable<PanelState['paging']>

/** The answer sending, as `sitrep answer` writes it: its words, its options ticked, or its ignore, with what its ask wanted as shown; or a briefing's Seen it or Ignore, the two of its answers that are held. */
const answerWrite = (held: HeldAnswer): Write => {
  const { session, page } = held

  if (held.putAway !== undefined) {
    return { command: 'answerBriefing', session, briefing: page, answer: held.putAway }
  }

  const { wants, answer } = held

  if (answer === undefined) {
    return { command: 'ignore', session, ask: page, wants }
  }

  return 'ticks' in answer ? { command: 'tick', session, ask: page, wants, ticked: answer.ticks } : { command: 'answer', session, ask: page, wants, answer: answer.sends }
}

/**
 * The ask or briefing `key`, its answer gone at `now`, left out of its
 * row's pages at once, the pages open on it stepping on as they would were
 * the board to drop it, and the beat started where the page shown changed.
 */
const leftOut = (state: PanelState, key: string, now: number) =>
  beaten(state, reflowed(state, { ...state, sent: new Set([...(state.sent ?? []), key]) }), now)

/** The answer sending gone at `now`: its write, and its ask or briefing left out. */
const goes = (state: PanelState, now: number): Stepped => {
  const { sending } = state

  return sending === undefined
    ? only(state)
    : { state: leftOut(undone(state), pageKey(sending.session, sending.page), now), write: answerWrite(sending) }
}

/** What the keys that act in every mode do, as pressed at `at`: `q`, Ctrl-C and Ctrl-Z send the answer held at once, the loop leaving or suspending once it is written; `u` takes it back. */
const EVERYWHERE: { [K in Everywhere]: (state: PanelState, at: number) => Stepped } = {
  quit: goes,
  suspend: goes,
  undo: state => only(undone(state)),
}

const isEverywhere = (key: Key): key is Extract<Key, { kind: Everywhere }> => key.kind in EVERYWHERE

/** The clock at `now`: the washes past their time dropped, and the answer sending gone once its time has come. */
const ticked = (state: PanelState, now: number): Stepped => {
  const moved = { ...state, now, arrivals: arrived(state.arrivals, [], now) }

  return state.sending !== undefined && now - state.sending.at >= SEND_MS ? goes(moved, now) : only(moved)
}

/** The ask an answer, its ticks or an ignore names, or the briefing one of its answers does, by `pageKey`: each left out as its write is asked for. None for any other write. */
const answeredBy = (write: Write | undefined) => {
  switch (write?.command) {
    case 'answer':
    case 'tick':
    case 'ignore':
      return pageKey(write.session, write.ask)
    case 'answerBriefing':
      return pageKey(write.session, write.briefing)
    default:
      return undefined
  }
}

/** The ticks with those of the ask `key` dropped; none where none are left. */
const ticksWithout = (ticks: PanelState['ticks'], key: string) => {
  const kept = [...(ticks ?? [])].filter(([each]) => each !== key)

  return kept.length === 0 ? undefined : new Map(kept)
}

/** A write done: where it failed, why, said, and an answer's ask or briefing back in its row's pages, where it was left out as the answer went. */
const writeDone = (state: PanelState, { written: why, write }: { written: string | undefined; write?: Write }): PanelState => {
  const back = why === undefined ? undefined : answeredBy(write)
  const sent = [...(state.sent ?? [])].filter(each => each !== back)

  return answered(withField(state, 'sent', sent.length === 0 ? undefined : new Set(sent)), why)
}

/** Whether the page shown is the one sending, whose foot is the sending line. */
const isSendingShown = ({ sending }: PanelState, shown: PageShown) => sending?.row === shown.row && sending.page === shown.page

/** What an answer to a page holds, worked out from it as shown; none where there is nothing to send. */
type Holds = (page: PanelPage) => Holding | undefined

/** The page's answer at `index`, its words as shown and as it sends them; none past its answers. */
const wordsAt = (ask: PanelAsk, index: number) => {
  const [words, sends] = [ask.answers[index], ask.sends[index]]

  return words === undefined || sends === undefined ? undefined : { words, sends }
}

/** The ask answered in the words given; none with none. */
const answering = ({ wants }: PanelAsk, answer: HeldWords | undefined): Holding | undefined => (answer === undefined ? undefined : { wants, answer })

/** The briefing put away as its answer at `index` does; none by Brief me, which is never held, nor past the answers. */
const puttingAway = ({ sends }: PanelBriefing, index: number): Holding | undefined => {
  const answer = sends[index]

  return answer === undefined || answer === 'brief' ? undefined : { putAway: answer }
}

/** The page's ignore. */
const ignoring: Holds = page => (isBriefing(page) ? { putAway: 'ignore' } : { wants: page.wants })

/** The answer at `index`; none past the answers. */
const answerAt =
  (index: number): Holds =>
  page =>
    isBriefing(page) ? puttingAway(page, index) : answering(page, wordsAt(page, index))

/** The options of a multi-choice at the places `ticked`, joined by `, ` as shown, and each as it ticks; none with none ticked. */
const ticksAt =
  (ticked: readonly number[]): Holds =>
  page => {
    if (isBriefing(page)) {
      return undefined
    }

    const options = ticked.flatMap(index => wordsAt(page, index) ?? [])
    const words = options.map(each => each.words).join(', ')

    return answering(page, options.length === 0 ? undefined : { words, ticks: options.map(each => each.sends) })
  }

/** The page shown, and its row's session, while both are on the board. */
const pageOn = (state: PanelState, shown: PageShown): { session: string; page: PanelPage } | undefined => {
  const row = rowIn(state, shown.row)
  const page = pagesOn(row).find(each => each.id === shown.page)

  return row === undefined || page === undefined ? undefined : { session: row.session, page }
}

/** The ask shown, and its row's session, while both are on the board; none with a briefing shown. */
const askOn = (state: PanelState, shown: PageShown): { session: string; ask: PanelAsk } | undefined => {
  const on = pageOn(state, shown)

  return on === undefined || isBriefing(on.page) ? undefined : { session: on.session, ask: on.page }
}

/** What `holds` works out of the page shown held from `at`: nothing where it finds nothing, nor while another is sending. */
const holding = (state: PanelState, shown: PageShown, at: number, holds: Holds): PanelState => {
  const on = state.sending === undefined ? pageOn(state, shown) : undefined
  const held = on === undefined ? undefined : holds(on.page)

  return on === undefined || held === undefined
    ? state
    : { ...state, sending: { row: shown.row, session: on.session, page: on.page.id, at, ...held } }
}

/** The option at `index` of the multi-choice shown ticked, or unticked, the focus taken there; nothing while an answer is held. */
const tickToggled = (state: PanelState, shown: PageShown, index: number): PanelState => {
  const on = askOn(state, shown)
  const option = on?.ask.sends[index]

  if (state.sending !== undefined || on === undefined || option === undefined) {
    return state
  }

  const key = pageKey(on.session, on.ask.id)
  const was = [...(state.ticks?.get(key) ?? [])]
  const now = was.includes(option) ? was.filter(each => each !== option) : [...was, option]
  const others = ticksWithout(state.ticks, key)
  const ticks = now.length === 0 ? others : new Map([...(others ?? []), [key, new Set(now)]])

  return withField({ ...state, paging: { ...shown, focus: focusOn(on.ask, index) } }, 'ticks', ticks)
}

/** Send pressed on the multi-choice shown: its options ticked held from `at`, as an answer is; nothing with none ticked. */
const sendingTicks = (state: PanelState, shown: PageShown, at: number): PanelState => holding(state, shown, at, ticksAt(tickingIn(state)?.ticked ?? []))

/** Space or ⏎ on the multi-choice shown: the option with the focus ticked or unticked, or Send pressed, where `drawn` draws it. */
const focusPressed = (state: PanelState, shown: PageShown, { focus }: Ticking, drawn: PanelState, at: number): PanelState => {
  const page = drawnPage(drawn, shown.row)

  if (page === undefined || !stopsDrawn(page.lines).includes(focus)) {
    return state
  }

  return focus < page.opened.page.answers.length ? tickToggled(state, shown, focus) : sendingTicks(state, shown, at)
}

/** Space or ⏎ on the pages: on a multi-choice, the stop with the focus pressed; on any other page, as `otherwise` says. */
const pressingFocus =
  <K extends 'enter' | 'space'>(otherwise: (state: PanelState) => PanelState): OnPages<K> =>
  (state, shown, _, drawn, at) => {
    const ticking = tickingIn(drawn)

    return only(ticking === undefined ? otherwise(state) : focusPressed(state, shown, ticking, drawn, at))
  }

/** `z` on the pages: the ask shown's snooze menu in the foot's place, its times worked out on the clock the frame showed the foot by, the two kept whole in sight; nothing where Snooze offers no time, on a briefing, which takes none of its own, nor on the ask sending. */
const snoozingAsk = (state: PanelState, shown: PageShown): Stepped => {
  const on = askOn(state, shown)
  const options = snoozeTimes(state.now, state.snoozeSettings)

  if (on === undefined || options.length === 0 || isSendingShown(state, shown)) {
    return only(state)
  }

  const menu: Menu = { row: shown.row, session: on.session, ask: shown.page, options, at: 0, top: 0 }

  return only(settled(kept(withField(state, 'menu', menu))))
}

/** The pages closed. */
const closedPages = (state: PanelState) => settled(withField(state, 'paging', undefined))

/** The page at `index` among the row's shown, within its first and its last, the pages kept whole in sight. */
const shownAt = (state: PanelState, shown: PageShown, index: number): PanelState => {
  const pages = pageIdsOn(state, shown.row)
  const page = pages[Math.min(Math.max(index, 0), pages.length - 1)]

  return page === undefined ? state : settled(kept({ ...state, paging: onPage(shown, page) }))
}

/** The page before or after the one shown, `by` -1 or 1. */
const pagedBy = (state: PanelState, shown: PageShown, by: number) =>
  shownAt(state, shown, pageIdsOn(state, shown.row).indexOf(shown.page) + by)

/** The opened row as a frame lays it out: its page shown, its lines, the terminal row of its first, and the layout's width. */
type DrawnPage = { opened: Opened; y: number; lines: PageLine[]; width: number }

/** The opened row as `drawn` lays it out; none where it isn't in view. */
const drawnPage = (drawn: PanelState, row: string): DrawnPage | undefined => {
  const layout = layoutIn(drawn)
  const placed = layout.placed.find(each => each.kind === 'row' && each.key === row)

  if (placed?.kind !== 'row') {
    return undefined
  }

  const opened = openedIn(viewIn(drawn), placed.row)

  return opened === undefined
    ? undefined
    : { opened, y: placed.y, lines: openedLines(opened, layout.width, placed.lane, placed.height), width: layout.width }
}

/** Whether `drawn` draws a line of the page shown in view, past the row's head. */
const isPageInView = (drawn: PanelState, shown: PageShown) => drawnPage(drawn, shown.row)?.lines.some(line => !isHeadLine(line)) ?? false

/** `e` on the pages: the ask shown's explain to write, and its session to open; nothing while an answer is held, or with no line of the ask drawn. */
const explaining = (state: PanelState, shown: PageShown, drawn: PanelState): Stepped => {
  const on = state.sending === undefined && isPageInView(drawn, shown) ? askOn(state, shown) : undefined

  return on === undefined
    ? only(state)
    : { state, open: on.session, write: { command: 'explain', session: on.session, ask: on.ask.id, wants: on.ask.wants } }
}

/** Brief me on the briefing shown, pressed at `at`: its write, its session to open, as `e`'s explain opens it, and the briefing left out, since it waits on Lee no more; nothing while an answer is held. */
const briefed = (state: PanelState, shown: PageShown, at: number): Stepped => {
  const on = state.sending === undefined ? pageOn(state, shown) : undefined

  return on === undefined
    ? only(state)
    : {
        state: leftOut(state, pageKey(on.session, on.page.id), at),
        open: on.session,
        write: { command: 'answerBriefing', session: on.session, briefing: on.page.id, answer: 'brief' },
      }
}

/** Whether the answer at `index` of the page shown is a briefing's Brief me, which goes at once. */
const isBriefMe = (state: PanelState, shown: PageShown, index: number) => {
  const page = pageOn(state, shown)?.page

  return page !== undefined && isBriefing(page) && page.sends[index] === 'brief'
}

/** The answer at `index`, as a digit or a tap takes it: a briefing's Brief me gone at once; a multi-choice's ticked or unticked, as `drawn` shows it; any other's held from `at`. */
const answeredAt = (state: PanelState, shown: PageShown, index: number, drawn: PanelState, at: number): Stepped => {
  if (isBriefMe(state, shown, index)) {
    return briefed(state, shown, at)
  }

  return only(tickingIn(drawn) === undefined ? holding(state, shown, at, answerAt(index)) : tickToggled(state, shown, index))
}

/** A digit on the pages: the answer of its number taken, where `drawn` draws it. */
const numbered = (state: PanelState, shown: PageShown, n: number, drawn: PanelState, at: number): Stepped => {
  const page = drawnPage(drawn, shown.row)

  return page !== undefined && isAnswerDrawn(page.lines, n - 1) ? answeredAt(state, shown, n - 1, drawn, at) : only(state)
}

/** The key each of the foot's hints, and the sending line's `undo`, stands for: a tap on one acts as its key. */
const HINTED: Readonly<Record<string, Press>> = { x: 'ignore', z: 'snooze', e: 'explain', o: 'open', u: 'undo' }

/** What a key does on the pages, with the one shown, the state as it was drawn, and when it was pressed. */
type OnPages<K extends Key['kind']> = (state: PanelState, shown: PageShown, key: Extract<Key, { kind: K }>, drawn: PanelState, at: number) => Stepped

/** A key on the pages, as PAGES_KEY takes it; any it holds none for does nothing. */
const onPages = (state: PanelState, shown: PageShown, key: ModeKey, drawn: PanelState, at: number): Stepped => {
  const act = PAGES_KEY[key.kind] as OnPages<ModeKey['kind']> | undefined

  return act === undefined ? only(state) : act(state, shown, key, drawn, at)
}

/** A tap landed on the page shown: a page dot shows its page; an answer is taken as its digit; Send is pressed; a hint acts as its key. */
const landed = (state: PanelState, shown: PageShown, tap: PageTap, drawn: PanelState, at: number): Stepped => {
  if ('dot' in tap) {
    return only(shownAt(state, shown, tap.dot))
  }

  if ('answer' in tap) {
    return answeredAt(state, shown, tap.answer, drawn, at)
  }

  if ('send' in tap) {
    return only(sendingTicks(state, shown, at))
  }

  const kind = HINTED[tap.key]

  return kind === undefined ? only(state) : keyed(state, { kind } as Key, drawn, at)
}

/** A tap with a row's pages open, found where they stood as `drawn`: on the page shown, where it lands (`landed`), on its other lines nothing; anywhere else, the pages closed and nothing more. */
const tappedPages = (state: PanelState, shown: PageShown, { x, y }: Tap, drawn: PanelState, at: number): Stepped => {
  const page = drawnPage(drawn, shown.row)
  const line = page === undefined || x >= page.width ? undefined : page.lines[y - page.y]

  if (line === undefined || isHeadLine(line)) {
    return only(closedPages(state))
  }

  const tap = tapOn(line, x)

  return tap === undefined ? only(state) : landed(state, shown, tap, drawn, at)
}

/** The band moved as `onKey` moves it, the pages closed first. */
const closing =
  <K extends Key['kind']>(onKey: (state: PanelState, key: Extract<Key, { kind: K }>, drawn: PanelState) => Stepped): OnPages<K> =>
  (state, _, key, drawn) =>
    onKey(closedPages(state), key, drawn)

/** ↑ ↓ with the pages open: the band moved `by` a row, the pages opened on its new row at the first, as ⏎ opens them, a multi-choice's focus on its last stop coming by ↑, else closed; where the band stays, at the first or last row, the pages as they were, brought back into sight with it. */
const steppedBy = (state: PanelState, by: number): PanelState => {
  const moved = movedBy(state, by)

  if (moved.band === state.band) {
    return settled(kept(state))
  }

  return firstPageOn(moved) === undefined ? moved : lookedCloser(moved, by < 0)
}

/** ↑ ↓ with the pages open: on a multi-choice, the focus moved to the next stop `drawn` draws, before or after, `by` -1 or 1; past the last drawn either way, and on any other page, the band moved as `steppedBy` moves it. */
const walked = (state: PanelState, shown: PageShown, by: number, drawn: PanelState): PanelState => {
  const page = drawnPage(drawn, shown.row)
  const focus = page?.opened.ticking?.focus

  if (page === undefined || focus === undefined) {
    return steppedBy(state, by)
  }

  const stops = stopsDrawn(page.lines)
  const to = by > 0 ? stops.find(stop => stop > focus) : stops.findLast(stop => stop < focus)

  return to === undefined ? steppedBy(state, by) : settled(kept({ ...state, paging: { ...shown, focus: focusOn(page.opened.page, to) } }))
}

/** What each key does with a row's pages open, its answer already dropped; any other does nothing, those that act in every mode aside. */
const PAGES_KEY: { [K in ModeKey['kind']]?: OnPages<K> } = {
  up: (state, shown, _, drawn) => only(walked(state, shown, -1, drawn)),
  down: (state, shown, _, drawn) => only(walked(state, shown, 1, drawn)),
  pageUp: closing(ON_KEY.pageUp),
  pageDown: closing(ON_KEY.pageDown),
  home: closing(ON_KEY.home),
  end: closing(ON_KEY.end),
  enter: pressingFocus(closedPages),
  space: pressingFocus(state => state),
  esc: state => only(closedPages(state)),
  left: (state, shown) => only(pagedBy(state, shown, -1)),
  right: (state, shown) => only(pagedBy(state, shown, 1)),
  digit: (state, shown, { n }, drawn, at) => numbered(state, shown, n, drawn, at),
  ignore: (state, shown, _, drawn, at) => only(isPageInView(drawn, shown) ? holding(state, shown, at, ignoring) : state),
  snooze: (state, shown, _, drawn) => (isPageInView(drawn, shown) ? snoozingAsk(state, shown) : only(state)),
  explain: (state, shown, _, drawn) => explaining(state, shown, drawn),
  tap: tappedPages,
  open: opened,
  wheel: (state, _, key, drawn) => ON_KEY.wheel(state, key, drawn),
}

/** A key acted on at `at`: those that act in every mode first; then the menu's, while it is open, the pages', while they are, or the board's. */
const keyed = (state: PanelState, key: Key, drawn: PanelState, at: number): Stepped => {
  if (isEverywhere(key)) {
    return EVERYWHERE[key.kind](state, at)
  }

  if (drawn.menu !== undefined) {
    const onMenu = MENU_KEY[key.kind] as ((state: PanelState, menu: Menu, key: Key, drawn: PanelState) => Stepped) | undefined

    return onMenu === undefined ? only(state) : onMenu(state, drawn.menu, key, drawn)
  }

  if (drawn.paging !== undefined) {
    return onPages(state, drawn.paging, key, drawn, at)
  }

  const onKey = ON_KEY[key.kind] as (state: PanelState, key: Key, drawn: PanelState) => Stepped

  return onKey(state, key, drawn)
}

/** Whether a tap lands on the sending line's `undo`, which waits on no beat, so an undo is never lost. */
const isUndo = (tap: PageTap) => 'key' in tap && HINTED[tap.key] === 'undo'

/**
 * The parts of the opened pages' lines a tap lands on, by terminal row, all
 * but `undo`: a dot by the page it shows, so paging leaves it standing; any
 * other part by the page it is of, as that reads, worked out once.
 */
const pageParts = ({ opened, y, lines, width }: DrawnPage): [number, Part[]][] => {
  const row = rowKey(opened.row)
  const reading = readingOf(opened.page)
  const partOf = (tap: PageTap) => JSON.stringify('dot' in tap ? [row, opened.pages[tap.dot]?.id] : [row, reading, tap])
  const partsOn = (line: PageLine) =>
    tapsOn(line)
      .filter(span => !isUndo(span.tap))
      .map((span): Part => ({ from: span.from, to: Math.min(span.to, width), part: partOf(span.tap) }))

  return lines.map((line, at) => [y + at, partsOn(line)])
}

/** The parts of an open menu's lines a tap lands on, by terminal row: each choice drawn, across the layout's width, by its menu and what it says. */
const menuParts = (state: PanelState, menu: Menu): [number, Part[]][] => {
  const layout = layoutIn(state)
  const drawn = layout.menu
  const whose = 'ask' in menu ? menu.ask : menu.asks

  if (drawn === undefined) {
    return []
  }

  return Array.from({ length: drawn.lines }, (_, line) => [
    drawn.y + line,
    [{ from: 0, to: layout.width, part: JSON.stringify([menu.row, whose, menu.options[drawn.first + line]]) }],
  ])
}

/** What a tap lands on as `state` is drawn, by terminal row: a menu's choices while one is open, else the opened pages' parts; nothing that waits on a beat with neither. */
const partsDrawn = (state: PanelState): ReadonlyMap<number, readonly Part[]> => {
  if (state.menu !== undefined) {
    return new Map(menuParts(state, state.menu))
  }

  const page = state.paging === undefined ? undefined : drawnPage(state, state.paging.row)

  return new Map(page === undefined ? [] : pageParts(page))
}

/** A part drawn at `at`, in runs: each stretch of it the frame before drew the same part on keeps the time it stood from, `was` holding its line's runs in order; the rest stands from `at`. */
const standing = (part: Part, was: readonly Stood[], at: number): Stood[] => {
  const kept = was
    .filter(run => run.part === part.part && run.from < part.to && run.to > part.from)
    .map(run => ({ ...part, from: Math.max(run.from, part.from), to: Math.min(run.to, part.to), since: run.since }))
  const fresh = (from: number, to: number): Stood[] => (from < to ? [{ ...part, from, to, since: at }] : [])
  const gaps = [part.from, ...kept.map(run => run.to)]

  return [...kept.flatMap((run, index) => [...fresh(gaps[index] ?? part.from, run.from), run]), ...fresh(gaps.at(-1) ?? part.from, part.to)]
}

/**
 * A frame drawn at `at`: the clock moved to it, and what a tap lands on
 * standing as it is drawn now. Drawn afresh, on a terminal taken back,
 * nothing drawn before stands, and with the pages open the beat of a digit,
 * `x` or `e` on them starts from it; a menu's digits wait on no beat.
 */
const drawnAt = (state: PanelState, { drawn: at, isAfresh = false }: Drawn): PanelState => {
  const moved = { ...state, now: at, ...(isAfresh && state.paging !== undefined ? { changedAt: at } : {}) }
  const was = isAfresh ? undefined : state.stood
  const stood = new Map([...partsDrawn(moved)].map(([y, parts]) => [y, parts.flatMap(part => standing(part, was?.get(y) ?? [], at))]))

  return withField(moved, 'stood', stood.size === 0 ? undefined : stood)
}

/** Whether a tap at `at` lands, as `drawn` draws what is under it: on a part of the opened pages or of a menu only once the frames have drawn it there BEAT_MS; anywhere else, beat or none. */
const hasTapStood = (drawn: PanelState, { x, y }: Tap, at: number) => {
  const part = partsDrawn(drawn).get(y)?.find(each => x >= each.from && x < each.to)
  const stood = drawn.stood?.get(y)?.find(run => x >= run.from && x < run.to)

  return part === undefined || (stood?.part === part.part && at - stood.since >= BEAT_MS)
}

/** The keys on the pages that wait out the board changing the page shown. */
const BEATEN_KEYS: ReadonlySet<Key['kind']> = new Set(['digit', 'space', 'ignore', 'explain'])

/** Whether a key on the pages waits out the board changing the page shown: a digit, space, `x` or `e`; ⏎ too on a multi-choice, where it ticks or sends. */
const waitsOnPage = (drawn: PanelState, key: Key) => BEATEN_KEYS.has(key.kind) || (key.kind === 'enter' && tickingIn(drawn) !== undefined)

/** Whether the beat holds a key pressed at `at`: a tap on a part not yet stood under it; a key that waits on the page within BEAT_MS of the board changing the page shown. */
const isBeaten = (drawn: PanelState, key: Key, at: number) => {
  if (key.kind === 'tap') {
    return !hasTapStood(drawn, key, at)
  }

  return drawn.paging !== undefined && drawn.menu === undefined && waitsOnPage(drawn, key) && !hasPageStood(drawn, at)
}

/** A key pressed at `at`, its answer dropped first; nothing more where the beat holds it. */
const pressed = (drawn: PanelState, key: Key, at: number): Stepped => {
  const state = withField(drawn, 'answer', undefined)

  return isBeaten(drawn, key, at) ? only(state) : keyed(state, key, drawn, at)
}

/** Whether the reply to the ask `key` is held, or on its way: its write asked for and not refused. */
const isReplying = ({ sending, sent }: PanelState, key: string) =>
  sent?.has(key) === true || (sending !== undefined && pageKey(sending.session, sending.page) === key)

/** The ticks as the pages close, open `before` and not after: only those of an ask whose reply is held or on its way stay, for an undo or a refusal to find. */
const ticksClosing = (before: PanelState, stepped: Stepped): Stepped => {
  const { state } = stepped

  if (before.paging === undefined || state.paging !== undefined || state.ticks === undefined) {
    return stepped
  }

  const kept = [...state.ticks].filter(([key]) => isReplying(state, key))

  return { ...stepped, state: withField(state, 'ticks', kept.length === 0 ? undefined : new Map(kept)) }
}

/** Whether the focus has yet to land on a stop of its own: none given, or Send with none ticked, as `↑` arriving gives it. */
const isLanding = (focus: Focus | undefined, { ticked }: Ticking) => focus === undefined || (focus === 'send' && ticked.length === 0)

/**
 * The focus on a multi-choice shown landed where it holds no stop of its
 * own, as the pages open on it, page or step onto it, or come to it by an
 * arrow: on its first stop drawn, or, sent to Send with none ticked, its
 * last; held by that option's words from then on. Left as it is with no
 * stop drawn.
 */
const focusLanded = (stepped: Stepped): Stepped => {
  const { state } = stepped
  const { paging } = state

  if (paging === undefined || (paging.focus !== undefined && paging.focus !== 'send')) {
    return stepped
  }

  const page = drawnPage(state, paging.row)
  const ticking = page?.opened.ticking

  if (page === undefined || ticking === undefined || !isLanding(paging.focus, ticking)) {
    return stepped
  }

  const stops = stopsDrawn(page.lines)
  const stop = paging.focus === undefined ? stops[0] : stops.at(-1)

  return stop === undefined ? stepped : { ...stepped, state: { ...state, paging: { ...paging, focus: focusOn(page.opened.page, stop) } } }
}

/** The panel's state after the event, and the session it asks to open or the line it asks to write, if any. */
export const step = (state: PanelState, event: PanelEvent): Stepped => focusLanded(ticksClosing(state, stepOf(state, event)))

/** The panel's state after the event, its ticks as the event left them. */
const stepOf = (state: PanelState, event: PanelEvent): Stepped => {
  if ('board' in event) {
    return only(boarded(state, event))
  }

  if ('failed' in event) {
    return only(failed(state, event))
  }

  if ('key' in event) {
    return pressed(state, event.key, event.at ?? state.now)
  }

  if ('size' in event) {
    return only(settled(keepingSight(state, { ...state, size: event.size })))
  }

  if ('opened' in event) {
    return only(answered(state, event.opened ?? state.answer))
  }

  if ('written' in event) {
    return only(writeDone(state, event))
  }

  if ('notHere' in event) {
    return only(reflowed(state, { ...state, notHere: event.notHere }))
  }

  if ('snoozeSettings' in event) {
    return only({ ...state, snoozeSettings: event.snoozeSettings })
  }

  if ('drawn' in event) {
    return only(drawnAt(state, event))
  }

  return ticked(state, event.tick)
}
