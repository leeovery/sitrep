/**
 * The board in the panel's words at an instant: each section with its
 * counts and whether it is open, and each row's mark, name, count, project,
 * status line and time, cleaned for a terminal. No drawing: draw.ts lays
 * this out at a size.
 *
 * - The status line is the row's first line: its lead, then what it acts
 *   on after a space, or after `: ` on a permission prompt; a wake counts
 *   down to its time, `Wakes in 12m`; a question's `+2` comes apart.
 * - The time: in Snoozed, when the row wakes, as `wakeWords` says it, or
 *   `until it moves`; elsewhere, how long its newest line has stood, in
 *   whole units rounded down, as the notch reads it.
 * - A row is new for two seconds from the first view that showed a line of
 *   it new to Needs you.
 * - A stale board says when it was last read, `12:04`; a board not read
 *   says why.
 * - A pick's answer is cleaned as the board's words are: it can carry a
 *   session's name, or the login shell's.
 * - A Needs you row carries the asks the view answers (core's
 *   `answerableAsks`), each with the answers its digits send or tick: a yes
 *   its yes; a single or multi-choice its options, Claude's picks first; a
 *   words ask none. Each is aged as its line on the row is.
 * - A Needs you row with briefings waiting carries them too, those of an
 *   ask's row after its asks: each where its detail is written down, and its
 *   two answers, Brief me and Seen it. Its count of them stands apart from
 *   its asks': beside an ask's lines always, on a row of them, whose words
 *   are the newest's, where there is more than one.
 * - The band's row's pages, open under it, an ask's or a briefing's each,
 *   say which is shown, and whether Snooze offers a time for it, as the
 *   row's snooze menu decides, never for a briefing. A
 *   multi-choice shown says which of its options are ticked, and which
 *   stop of its walk has the focus: an option, or Send once one is ticked.
 * - An answer sending says its ask and its answer, or the options ticked,
 *   and its ring, which fills a quarter each half second of its two: `◔`
 *   `◑` `◕` `●`.
 * - An ask or a briefing whose answer has gone leaves its row's pages at
 *   once, until the board no longer lists it or the command refuses the
 *   answer.
 */
import {
  ago,
  answerableAsks,
  answerableBriefings,
  clockOf,
  inUnits,
  oneLine,
  panelSections,
  pickFirst,
  SNOOZE_DEFAULTS,
  snoozeChoicesAt,
  wakeWords,
  yesOf,
  type Ask,
  type Briefing,
  type BriefingAnswer,
  type Feed,
  type PanelSection,
  type PutAway,
  type Row,
  type RowAsk,
  type RowLine,
  type SnoozedRow,
  type SnoozeSettings,
  type Wants,
} from '../../core'
import type { Menu } from './menu'

/** A status line: its words joined, and a question's extra count, which the renderer draws apart. */
export type StatusWords = { text: string; more?: number }

/** A board ask the view answers, in its words: what it wants, the answers its digits send or tick, in their order, Claude's picks among them, and how long its line has stood, as the row's time reads. */
export type PanelAsk = {
  id: string
  title: string
  wants: Wants
  /** A yes its yes; a single or multi-choice its options, Claude's picks first; none for a words ask, or a choice with no options. */
  answers: string[]
  /** Each answer as its digit sends or ticks it, in the same order: the board's own words, uncleaned, as `sitrep answer` takes them. */
  sends: string[]
  /** Claude's picks, first among its answers, in their order: a single choice's one, a multi-choice's every one. */
  picks?: string[]
  age: string
}

/** A briefing the view answers, in its words: what landed, where its detail is written down, its two answers, and how long since it landed, as its line on the row reads. */
export type PanelBriefing = {
  id: string
  title: string
  ref: string
  answers: string[]
  /** Each answer as `sitrep answer` takes it, in the same order. */
  sends: BriefingAnswer[]
  age: string
}

/** What opens under a row, one at a time: an ask, or a briefing. */
export type PanelPage = PanelAsk | PanelBriefing

/** A multi-choice shown: its answers ticked, by their places, and the stop of its walk with the focus, its answers' count for Send. */
export type Ticking = { ticked: number[]; focus: number }

/** The stop of a multi-choice's walk with the focus, as the state holds it: Send, or an option by the words it ticks, and the place it stood at, which the focus falls back to where an edit takes the option away. */
export type Focus = 'send' | { option: string; at: number }

export type PanelRow = {
  session: string
  mark: 'ask' | 'briefing' | 'turn' | 'working' | 'onItsWork'
  isAway: boolean
  isSnoozed: boolean
  isNew: boolean
  name: string
  /** How many lines it has beside its briefings, where more than one. */
  count?: number
  /** How many briefings it says it has: any beside an ask's lines, more than one on a row of them. */
  briefings?: number
  project: string
  status: StatusWords
  /** Each of its lines' words, its status line first: what the chosen row shows expanded. */
  lines: StatusWords[]
  /** The words of those of its lines that are a window's stops, a permission prompt or a question each; absent where none is. */
  stops?: StatusWords[]
  time: string
  /** The asks a snooze of it names, those it shows, none on a turn's row or one of briefings; absent where it can't be snoozed: a row of a window's stops alone, a working one, or one in Snoozed, which wakes. */
  asks?: string[]
  /** The asks the view answers, in the row's order, newest first; absent where it has none. */
  answerable?: PanelAsk[]
  /** The briefings the view answers, newest first; absent where it has none. */
  landed?: PanelBriefing[]
}

export type PanelView = {
  sections: {
    kind: PanelSection['kind']
    counts: PanelSection['counts']
    rows: PanelRow[]
    isOpen: boolean
  }[]
  band?: string
  /** The chosen row, expanded. */
  expanded?: string
  /** The snooze menu, open under the chosen row: its choices, the one picked, and the first drawn as the layout last kept it. */
  menu?: Pick<Menu, 'row' | 'options' | 'at' | 'top'>
  /** The chosen row's pages, open under it: the row's key, the one shown by its place among them, whether Snooze offers a time for it, and, on a multi-choice, its ticks. */
  paging?: { row: string; at: number; offersSnooze: boolean; ticking?: Ticking }
  /** The answer sending: its row's key, its page, what it sends, and its ring as it stands. */
  sending?: { row: string; page: string; ring: string } & Sending
  top: number
  answer?: string
  board: 'looking' | 'read' | 'stale'
  asOf?: string
  reason?: string
}

/** An answer held, its words as shown, and as `sitrep answer` takes it: one answer, or the options of a multi-choice ticked, in its answers' order. */
export type HeldWords = { words: string } & ({ sends: string } | { ticks: readonly string[] })

/** What an ask's answer held sends, none for its ignore. */
type Answering = { answer?: HeldWords; putAway?: undefined }

/** What a briefing's answer held does: puts it away, seen or ignored. */
type PuttingAway = { putAway: PutAway; answer?: undefined }

/** What an answer held sends. */
export type Sending = Answering | PuttingAway

/** What a page's answer, taken, holds: what it sends, with what its ask wanted as shown. */
export type Holding = ({ wants: Wants } & Answering) | PuttingAway

/**
 * An answer held for its two seconds before it goes, on the pages of the
 * row `row`: its session, its page, an ask or a briefing by its id, what it
 * holds, and when it was held.
 */
export type HeldAnswer = { row: string; session: string; page: string; at: number } & Holding

/** What the view reads of the panel's state. */
export type ViewState = {
  /** The chosen row, by its key (`rowKey`). */
  band?: string
  /** The chosen row's key, while it is expanded: never another row's. */
  expanded?: string
  /** The snooze menu, open under the chosen row: never another row's. */
  menu?: Menu
  /** The chosen row's pages, open under it, by its key, at the one shown, an ask or a briefing by its id, as `sitrep answer` takes either: never another row's. On a multi-choice, the stop of its walk with the focus, the first option where none is given. */
  paging?: { row: string; page: string; focus?: Focus }
  /** The options ticked on each multi-choice, by `pageKey`, in the board's own words, while the pages stay open. */
  ticks?: ReadonlyMap<string, ReadonlySet<string>>
  /** The answer held, sending. */
  sending?: HeldAnswer
  /** The asks and the briefings whose answers have gone, by `pageKey`, left out of their rows' pages. */
  sent?: ReadonlySet<string>
  /** Snooze's choices as Lee set them in SitRep; core's defaults where none were read. */
  snoozeSettings?: SnoozeSettings
  /** The first row in view: its index over the rows of the open sections, in order, one a row, not a screen line. */
  top: number
  isSnoozedOpen: boolean
  /** A pick's answer. */
  answer?: string
  board: PanelView['board']
  /** When each line new to Needs you was first shown, by its key. */
  arrivals: ReadonlyMap<string, number>
  /** When the board was last read. */
  readAt?: number
  /** Why the board can't be read. */
  reason?: string
}

/** A row's key, apart from its session's row in another section: a session can have one in Snoozed too, as the app's `markID` says. */
export const rowKey = (row: PanelRow): string =>
  row.isSnoozed ? `snoozed:${row.session}` : row.session

/** Whether a page is a briefing's, not an ask's. */
export const isBriefing = (page: PanelPage): page is PanelBriefing => 'ref' in page

/** What opens under the row: its asks the view answers, then its briefings. */
export const pagesOf = ({ answerable = [], landed = [] }: PanelRow): PanelPage[] => [...answerable, ...landed]

/** Whether a window's stop, a permission prompt or a question, waits on the row with no ask of it left to answer, so nothing but the window takes what it waits for. */
export const isBlocked = ({ stops, answerable }: PanelRow) => stops !== undefined && answerable === undefined

/** How long a line new to Needs you stays new from its first showing. */
export const NEW_MS = 2_000

/** How long an answer is held before it goes. */
export const SEND_MS = 2_000

/** The ring an answer sending shows, a quarter more of it filled each part of its hold. */
const RING = ['◔', '◑', '◕', '●'] as const

/** How long each of the ring's quarters stands. */
export const RING_MS = SEND_MS / RING.length

/** A page's key among every session's, an ask's or a briefing's: its session, then its id. */
export const pageKey = (session: string, page: string) => `${session}/${page}`

const MIN = 60_000

/** Text from the board made harmless: its control characters dropped, then on one line. */
export const cleaned = (text: string) => oneLine(text.replace(/(?!\s)\p{Cc}/gu, ''))

/** A wake's countdown, as the app's `untilText` words it: up to the whole minute, `in 12m`; `now` once due. */
export const countdown = (until: number, now: number) =>
  until <= now ? 'now' : `in ${inUnits(Math.ceil((until - now) / MIN))}`

/** A question's `+2`, as core words it, as its number. */
const moreOf = (more: string | undefined) => (more === undefined ? undefined : Number(more))

const statusOf = (line: RowLine, isPermission: boolean, now: number): StatusWords => {
  const after = [line.mono, line.until === undefined ? line.subject : countdown(line.until, now)]
    .filter(part => part !== undefined)
    .map(cleaned)
    .filter(part => part !== '')
    .join(' ')
  const lead = cleaned(line.lead)
  const text = after === '' ? lead : `${lead}${isPermission ? ': ' : ' '}${after}`
  const more = moreOf(line.more)

  return more === undefined ? { text } : { text, more }
}

const isSnoozedRow = (row: Row | SnoozedRow): row is SnoozedRow => !('section' in row)

/** Whether a row lists briefings: every line of it is one, or none is. */
const isOfBriefings = ([line]: Row['lines'] | SnoozedRow['lines']) => line?.is === 'briefing'

/** What a Snoozed row is of: its asks, its turn beside them or not; or its briefings alone; or its turn alone. */
const asleepMark = ({ lines }: SnoozedRow): PanelRow['mark'] => {
  if (lines.some(line => line.is === 'ask')) {
    return 'ask'
  }

  return isOfBriefings(lines) ? 'briefing' : 'turn'
}

const markOf = (row: Row | SnoozedRow): PanelRow['mark'] => {
  if (isSnoozedRow(row)) {
    return asleepMark(row)
  }

  switch (row.section) {
    case 'needsYou':
      return 'ask'
    case 'briefing':
      return 'briefing'
    case 'yourTurn':
      return 'turn'
    case 'working':
      return row.lines[0]?.is === 'onItsWork' ? 'onItsWork' : 'working'
  }
}

const timeOf = (row: Row | SnoozedRow, now: number) => {
  if (!isSnoozedRow(row)) {
    return ago(now, row.since)
  }

  return row.wakesAt === undefined ? 'until it moves' : wakeWords(row.wakesAt, now)
}

/** Whether a row holds a line new to Needs you, first shown under NEW_MS ago; a Snoozed row, though it shares an ask's key, never does. */
const isNewAt = (row: Row | SnoozedRow, arrivals: ViewState['arrivals'], now: number) =>
  !isSnoozedRow(row) &&
  row.lines.some(line => {
    const shownAt = arrivals.get(line.key)

    return shownAt !== undefined && now - shownAt < NEW_MS
  })

/** The asks a snooze of the row names, those it shows, none on a turn's row or one of briefings; none at all where the notch offers no Snooze: a row of a window's stops alone, a working one, or one in Snoozed, which wakes. */
const asksOf = (row: Row | SnoozedRow) => {
  if (isSnoozedRow(row) || row.section === 'working') {
    return {}
  }

  const asks = row.lines.flatMap(line => (line.ask === undefined ? [] : [line.ask]))

  return row.section !== 'needsYou' || asks.length > 0 ? { asks } : {}
}

/** The row's counts: its lines, where more than one, as briefings where they are; and the briefings beside an ask's lines, however few. */
const countsOf = (row: Row | SnoozedRow): Pick<PanelRow, 'count' | 'briefings'> => {
  const count = row.lines.length

  if (isOfBriefings(row.lines)) {
    return count > 1 ? { briefings: count } : {}
  }

  const beside = isSnoozedRow(row) ? 0 : row.briefings

  return { ...(count > 1 ? { count } : {}), ...(beside > 0 ? { briefings: beside } : {}) }
}

/** What an ask's digits send or tick: a yes its yes; a single or multi-choice its options, Claude's picks first; none for words. */
const sendsOf = (ask: Ask): string[] => {
  switch (ask.wants) {
    case 'yes':
      return [yesOf(ask)]
    case 'single':
    case 'multi':
      return pickFirst(ask.options ?? [], ask.recommended)
    case 'words':
      return []
  }
}

/** Claude's picks among an ask's options, in the order `pickFirst` puts them first: a single choice's one, a multi-choice's every one. */
const picksOf = ({ wants, options = [], recommended = [] }: Ask): string[] => {
  const picks = options.filter(option => recommended.includes(option))

  return wants === 'single' ? picks.slice(0, 1) : picks
}

/** An ask's answers as it sends them and as they read, and Claude's picks first among them. */
const answersOf = (ask: Ask): Pick<PanelAsk, 'answers' | 'sends' | 'picks'> => {
  const sends = sendsOf(ask)
  const picks = picksOf(ask)

  return { answers: sends.map(cleaned), sends, ...(picks.length === 0 ? {} : { picks: picks.map(cleaned) }) }
}

const askOf = ({ ask, since }: RowAsk, now: number): PanelAsk => ({
  id: ask.id,
  title: cleaned(ask.title),
  wants: ask.wants,
  ...answersOf(ask),
  age: ago(now, since),
})

/** A briefing's answers under its digits, as the pane's buttons name them, each as `sitrep answer` takes it. */
const BRIEFING_ANSWERS: readonly { words: string; sends: BriefingAnswer }[] = [
  { words: 'Brief me', sends: 'brief' },
  { words: 'Seen it', sends: 'seen' },
]

const briefingOf = ({ id, title, ref, openedAt }: Briefing, now: number): PanelBriefing => ({
  id,
  title: cleaned(title),
  ref: cleaned(ref),
  answers: BRIEFING_ANSWERS.map(each => each.words),
  sends: BRIEFING_ANSWERS.map(each => each.sends),
  age: ago(now, openedAt),
})

/** What the view adds to the board's rows: the asks and the briefings it answers, by their sessions. */
type Answerable = { asks: ReadonlyMap<string, RowAsk[]>; briefings: ReadonlyMap<string, Briefing[]> }

/** The asks and the briefings the view answers on the row, those whose answers have gone left out; none of either where none is left. */
const answerableOf = (row: Row | SnoozedRow, answerable: Answerable, sent: ReadonlySet<string>, now: number): Pick<PanelRow, 'answerable' | 'landed'> => {
  if (isSnoozedRow(row)) {
    return {}
  }

  const isLeft = ({ id }: Ask | Briefing) => !sent.has(pageKey(row.session, id))
  const asks = (answerable.asks.get(row.session) ?? []).filter(each => isLeft(each.ask))
  const briefings = (answerable.briefings.get(row.session) ?? []).filter(isLeft)

  return {
    ...(asks.length === 0 ? {} : { answerable: asks.map(each => askOf(each, now)) }),
    ...(briefings.length === 0 ? {} : { landed: briefings.map(each => briefingOf(each, now)) }),
  }
}

const rowOf = (row: Row | SnoozedRow, { arrivals, sent = new Set() }: ViewState, answerable: Answerable, now: number): PanelRow => {
  const worded = row.lines.map(line => ({ is: line.is, words: statusOf(line.first, line.is === 'permission', now) }))
  const lines = worded.map(line => line.words)
  const stops = worded.filter(({ is }) => is === 'permission' || is === 'question').map(line => line.words)

  return {
    session: row.session,
    mark: markOf(row),
    isAway: row.isAway,
    isSnoozed: isSnoozedRow(row),
    isNew: isNewAt(row, arrivals, now),
    name: cleaned(row.name),
    ...countsOf(row),
    project: cleaned(row.projectName),
    status: lines[0] ?? { text: '' },
    lines,
    ...(stops.length === 0 ? {} : { stops }),
    time: timeOf(row, now),
    ...asksOf(row),
    ...answerableOf(row, answerable, sent, now),
  }
}

const sectionsOf = (
  feed: Feed | undefined,
  state: ViewState,
  now: number,
  notHere: ReadonlySet<string>,
): PanelView['sections'] => {
  if (feed === undefined) {
    return []
  }

  const answerable = { asks: answerableAsks(feed), briefings: answerableBriefings(feed) }

  return panelSections(feed, notHere).map(({ kind, counts, rows }) => ({
    kind,
    counts,
    rows: rows.map(row => rowOf(row, state, answerable, now)),
    isOpen: kind !== 'snoozed' || state.isSnoozedOpen,
  }))
}

/** The stops of a multi-choice's walk, its answers ticked counted: each of its answers, then Send once one is ticked. */
const stopsOf = (ask: PanelAsk, ticked: number) => ask.answers.length + (ticked > 0 ? 1 : 0)

/** The focus on the stop at `stop`: Send past the answers, else the option there, by its words. */
export const focusOn = (page: Pick<PanelPage, 'sends'>, stop: number): Focus => {
  const option = page.sends[stop]

  return option === undefined ? 'send' : { option, at: stop }
}

/** The stop the focus stands on, among a multi-choice's `stops`: the first option with none given; Send where it is a stop, else the last option; an option where its words are offered, else the nearest stop to where it stood. */
const stopAt = (ask: PanelAsk, stops: number, focus: Focus | undefined) => {
  const within = (stop: number) => Math.max(Math.min(stop, stops - 1), 0)

  if (focus === undefined) {
    return 0
  }

  if (focus === 'send') {
    return within(stops - 1)
  }

  const found = ask.sends.indexOf(focus.option)

  return within(found === -1 ? focus.at : found)
}

/** A multi-choice's ticks as shown on the row of `session`: its answers ticked, and the stop `focus` holds; none for any other page. */
const tickingOf = (page: PanelPage, session: string, ticks: ViewState['ticks'], focus: Focus | undefined): { ticking?: Ticking } => {
  if (isBriefing(page) || page.wants !== 'multi') {
    return {}
  }

  const on = ticks?.get(pageKey(session, page.id)) ?? new Set()
  const ticked = page.sends.flatMap((sends, index) => (on.has(sends) ? [index] : []))

  return { ticking: { ticked, focus: stopAt(page, stopsOf(page, ticked.length), focus) } }
}

/** The pages open under the chosen row, the one shown by its place; none where the state's is not among the row's. */
const pagingOf = (sections: PanelView['sections'], { paging, ticks, snoozeSettings = SNOOZE_DEFAULTS }: ViewState, now: number) => {
  const row = sections.flatMap(section => section.rows).find(each => rowKey(each) === paging?.row)
  const pages = row === undefined ? [] : pagesOf(row)
  const at = pages.findIndex(page => page.id === paging?.page)
  const page = pages[at]

  return paging === undefined || row === undefined || page === undefined
    ? {}
    : {
        paging: {
          row: paging.row,
          at,
          offersSnooze: !isBriefing(page) && snoozeChoicesAt(now, snoozeSettings).length > 0,
          ...tickingOf(page, row.session, ticks, paging.focus),
        },
      }
}

/** What an answer held sends, as its page draws it. */
export const sendingIn = ({ answer, putAway }: Sending): Sending => {
  if (putAway !== undefined) {
    return { putAway }
  }

  return answer === undefined ? {} : { answer }
}

/** The answer sending, its ring as it stands at `now`: a quarter more filled each `RING_MS`, full for the last. */
const sendingOf = ({ sending }: ViewState, now: number) => {
  if (sending === undefined) {
    return {}
  }

  const { row, page, at } = sending
  const ring = RING.reduce((shown, next, quarter) => (now - at >= quarter * RING_MS ? next : shown))

  return { sending: { row, page, ...sendingIn(sending), ring } }
}

/**
 * The board in the panel's words at `now`, the sessions in `notHere` drawn
 * away; no sections before any board is read. A stale one says when it was
 * last read.
 */
export const viewOf = (
  feed: Feed | undefined,
  state: ViewState,
  now: number,
  notHere: ReadonlySet<string>,
): PanelView => {
  const { band, expanded, menu, top, answer, board, readAt, reason } = state
  const sections = sectionsOf(feed, state, now, notHere)

  return {
    sections,
    ...(band === undefined ? {} : { band }),
    ...(expanded === undefined ? {} : { expanded }),
    ...(menu === undefined ? {} : { menu: { row: menu.row, options: menu.options, at: menu.at, top: menu.top } }),
    ...pagingOf(sections, state, now),
    ...sendingOf(state, now),
    top,
    ...(answer === undefined ? {} : { answer: cleaned(answer) }),
    board,
    ...(board === 'stale' && readAt !== undefined ? { asOf: clockOf(new Date(readAt)) } : {}),
    ...(reason === undefined ? {} : { reason }),
  }
}
