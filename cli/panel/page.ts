/**
 * What opens under the chosen row, one page at a time: what an ask's page
 * (asks.ts) and a briefing's (briefings.ts) share. Layout counts the lines,
 * draw.ts draws them, and a tap is read from them.
 *
 * - The head: the name and counts wrapped whole under the names' column,
 *   room kept on its first line for `▿` in the time's place; then the
 *   project alone. Where a window's stop waits on the row, a permission
 *   prompt or a question, with no ask of it left to answer, what it asks
 *   stands there too, as the row expanded says it, since it blocks and the
 *   briefings the pages are don't.
 * - The page: its title wrapped whole; how long since it came, the page dots
 *   at its right, ending at column W−2, where the row has more than one page
 *   and they leave the words whole, else none, the pages still turned by
 *   `←→`; what else it says, where it says more; its answers, a row each;
 *   then the foot, the keys it takes.
 * - An answer: its number in the names' column, the first nine numbered,
 *   as the snooze menu's choices are; its words from column 5.
 * - An answer sending, found among the page's by the words it sends: its
 *   lines held, the check at column W−2 on its first; in the foot's place
 *   the sending line, what it does in words cut to fit, then the ring and
 *   `u undo`.
 * - With the page's snooze menu open, the menu takes the foot's place.
 * - Short of rows: the head gives way first, to one line, which says whose
 *   the page is, what a stop asks kept under it; then what else the page
 *   says; then the title, to its first line cut with `…`; then the line of
 *   its age, the dots with it; then the foot; then the answers, whole ones
 *   from the last, a multi-choice's Send line kept under those left, since
 *   it is how they are sent; then the title; and last what a stop asks, its
 *   last line then saying `…`.
 * - A tap lands on an answer anywhere on its lines, on a page dot, on
 *   `Send 2`, on a foot's hint or on `u undo`; on nothing else of the page,
 *   `Choose any` among it.
 */
import { cut, widthOf, wrap, wrapIn, type Tagged } from './cells'
import { CUT_SHORT, detailsOf, nameLines, sayingLines, type Tag } from './expand'
import { NAME, type Lane } from './line'
import { isBlocked, type PanelPage, type PanelRow, type Sending, type Ticking } from './view'

/** A key and the word for what it does, as the key line and the foot show them. */
export type Hint = [key: string, word: string]

/** What an answer's words are: any answer's, Claude's pick's, or the pick's ` · Recommended`. */
export type AnswerTag = 'answer' | 'pick' | 'tag'

/** What the words of where a briefing's detail is are: `see`, or where. */
export type SeeTag = 'see' | 'where'

/** A page dot: the column it starts at, its glyphs, and whether its page is the one shown. */
export type Dot = { x: number; text: string; isShown: boolean }

/** The sending line: what goes, in words, as `Sending` and the answer's, cut to fit, or `Ignoring` with none, and the ring as it stands. */
export type SendingLine = { part: 'sending'; lead: string; words: string; ring: string }

/** A multi-choice's option, on each of its lines: whether it is ticked, and whether it has the focus. */
export type Option = { isTicked: boolean; isFocus: boolean }

/** A multi-choice's Send line: its stop's place in the walk, after the answers; its words, `Choose any`, or `Send 2` once one is ticked, when it is ready; and whether it has the focus. */
export type SendLine = { part: 'send'; index: number; text: string; isReady: boolean; isFocus: boolean }

/** An answer's line: which answer it is, by its place, whether it is its first, whether it is the one sending, and, a multi-choice's, its box and focus. */
export type AnswerLine = { part: 'answer'; index: number; isFirst: boolean; isHeld: boolean; runs: Tagged<AnswerTag>[]; option?: Option }

/** A line of the opened row, as draw.ts draws it; the first line, `head` or `folded`, carries `▿`. */
export type PageLine =
  | { part: 'head'; words: Tagged<Tag>[] }
  | { part: 'folded' }
  | { part: 'details'; words: Tagged<Tag>[] }
  | { part: 'title'; text: string }
  | { part: 'age'; text: string; dots: Dot[] }
  | { part: 'see'; words: Tagged<SeeTag>[] }
  | AnswerLine
  | SendLine
  | { part: 'foot'; hints: Hint[] }
  | SendingLine

/** The answer sending on the page shown, as it is drawn: what it sends, and its ring. */
export type ShownSending = { ring: string } & Sending

/** The pages open under a row: the row, its pages, the one shown and its place among them, whether Snooze offers a time for it, whether its snooze menu is open, the answer sending, where it is the page shown's, and a multi-choice's ticks. */
export type Opened<P extends PanelPage = PanelPage> = {
  row: PanelRow
  pages: readonly PanelPage[]
  page: P
  at: number
  offersSnooze: boolean
  hasMenu: boolean
  sending?: ShownSending
  ticking?: Ticking
}

/** What a page says of its own, at a width: how long since it came; what else it says, a line each; its answers' lines; a multi-choice's Send line; what stands in the foot's place while no menu does. */
export type PageParts = { age: string; more: PageLine[]; answers: PageLine[][]; send: PageLine[]; foot: PageLine }

/** What a tap on a line of the page lands on: an answer, by its place; a page dot's page, by its place; a multi-choice's Send; or a hint, by its key. */
export type PageTap = { answer: number } | { dot: number } | { send: true } | { key: string }

/** A stretch of a line of the page a tap lands on, from its first column up to `to`, and what it lands on there. */
export type TapSpan = { from: number; to: number; tap: PageTap }

/** Where an answer's words start: past its number and a space; a multi-choice's box stands there. */
export const ANSWER = NAME + 2

const SHOWN_DOT = '━━'

const OTHER_DOT = '━'

const FOLDED: PageLine = { part: 'folded' }

export const IGNORE: Hint = ['x', 'Ignore']

export const OPEN: Hint = ['o', 'Open']

export const UNDO: Hint = ['u', 'undo']

/** What the sending line says of an ignore. */
export const IGNORING = 'Ignoring'

/** The check at a held answer's first line's right. */
export const CHECK = '✓'

/** The spaces either side of the sending line's ring. */
const RING_GAP = 2

/** The cells the page's lines have at the layout's width, from the names' column. */
export const cellsIn = (width: number) => width - 1 - NAME

/** The cells a hint takes: its key, a space, and its word. */
const hintWidth = ([key, word]: Hint) => widthOf(key) + 1 + widthOf(word)

/** The cells hints take, two between each two. */
export const hintsWidth = (hints: readonly Hint[]) => hints.reduce((sum, hint, at) => sum + (at === 0 ? 0 : 2) + hintWidth(hint), 0)

/** Each hint with the column it starts at, from `x`, two spaces between each two. */
export const hintColumns = (hints: readonly Hint[], x: number): { hint: Hint; x: number }[] =>
  hints.reduce<{ hint: Hint; x: number }[]>((placed, hint) => {
    const last = placed.at(-1)

    return [...placed, { hint, x: last === undefined ? x : last.x + hintWidth(last.hint) + 2 }]
  }, [])

/** Each hint's cells, the hints laid from `from`, a tap there acting as its key; none between them. */
const hintSpans = (hints: readonly Hint[], from: number): TapSpan[] =>
  hintColumns(hints, from).map(({ hint, x }) => ({ from: x, to: x + hintWidth(hint), tap: { key: hint[0] } }))

/** How long since a page came, `Asked 4m ago`, as its line on the row ages it; `Asked just now` within its first minute, as the notch's asks panel says it. */
export const sinceCame = (came: string, age: string) => (age === 'now' ? `${came} just now` : `${came} ${age} ago`)

/** The page dots, ending at column `end`, exclusive, a space between each two: none for a row of one page. */
const dotsOf = ({ pages, at }: Opened, end: number): Dot[] => {
  if (pages.length < 2) {
    return []
  }

  const texts = pages.map((_, index) => (index === at ? SHOWN_DOT : OTHER_DOT))
  const start = end - texts.reduce((sum, text) => sum + widthOf(text), texts.length - 1)

  return texts.reduce<Dot[]>((dots, text, index) => {
    const last = dots.at(-1)
    const x = last === undefined ? start : last.x + widthOf(last.text) + 1

    return [...dots, { x, text, isShown: index === at }]
  }, [])
}

/** The line of the page's age, its dots with it where they leave its words whole. */
const ageLine = (opened: Opened, text: string, width: number): PageLine => {
  const dots = dotsOf(opened, width - 1)
  const isRoomForDots = (dots[0]?.x ?? width) - 1 - NAME >= widthOf(text)

  return { part: 'age', text, dots: isRoomForDots ? dots : [] }
}

/** Where the sending line's parts start: the answer's words, the ring, and `u undo`. */
export const sendingColumns = ({ lead, words, ring }: SendingLine) => {
  const after = NAME + widthOf(lead) + (words === '' ? 0 : 1 + widthOf(words))

  return { words: NAME + widthOf(lead) + 1, ring: after + RING_GAP, undo: after + RING_GAP + widthOf(ring) + RING_GAP }
}

/** The sending line at the layout's width: its lead, then the answer's words, where it has any, cut to leave the ring and `u undo` whole. */
export const sendingLine = (lead: string, words: string, ring: string, width: number): SendingLine => {
  const room = cellsIn(width) - widthOf(lead) - 1 - (RING_GAP + widthOf(ring) + RING_GAP + hintWidth(UNDO))

  return { part: 'sending', lead, words: cut(words, room), ring }
}

/** What of the opened row shows: its head whole or as one line, what else the page says, its title whole or its first line, and whether the line of its age and its foot stand. */
type Stage = { isHeadWhole: boolean; hasMore: boolean; isTitleWhole: boolean; hasAge: boolean; hasFoot: boolean }

/** The stages short of rows, whole first, each giving up one more part. */
const STAGES: readonly Stage[] = [
  { isHeadWhole: true, hasMore: true, isTitleWhole: true, hasAge: true, hasFoot: true },
  { isHeadWhole: false, hasMore: true, isTitleWhole: true, hasAge: true, hasFoot: true },
  { isHeadWhole: false, hasMore: false, isTitleWhole: true, hasAge: true, hasFoot: true },
  { isHeadWhole: false, hasMore: false, isTitleWhole: false, hasAge: true, hasFoot: true },
  { isHeadWhole: false, hasMore: false, isTitleWhole: false, hasAge: false, hasFoot: true },
  { isHeadWhole: false, hasMore: false, isTitleWhole: false, hasAge: false, hasFoot: false },
]

const LEAST = STAGES.at(-1) as Stage

const detailLines = (lines: Tagged<Tag>[][]) => lines.map((words): PageLine => ({ part: 'details', words }))

/** Every line the opened row can show, in its parts, at the layout's width, in its section's lane. */
const rowParts = (opened: Opened, { age, more, answers, send, foot }: PageParts, width: number, lane: Lane) => {
  const { row, page } = opened
  const cells = cellsIn(width)
  const stops = isBlocked(row) ? (row.stops ?? []) : []

  return {
    head: [
      ...nameLines(row, cells - Math.max(lane.cells, 1) - 2, cells).map((words): PageLine => ({ part: 'head', words })),
      ...detailLines(detailsOf(row.project, stops, cells)),
    ],
    folded: [FOLDED, ...detailLines(sayingLines(stops, cells))],
    title: wrap(page.title, cells).map((text): PageLine => ({ part: 'title', text })),
    titleFirst: { part: 'title', text: wrapIn(page.title, cells, 1)[0] ?? '' } satisfies PageLine,
    age: ageLine(opened, age, width),
    more,
    answers,
    send,
    foot: opened.hasMenu ? [] : [foot],
  }
}

type RowParts = ReturnType<typeof rowParts>

/** The lines at a stage, with the first `answers` answers. */
const linesAt = (parts: RowParts, stage: Stage, answers = parts.answers.length): PageLine[] => [
  ...(stage.isHeadWhole ? parts.head : parts.folded),
  ...(stage.isTitleWhole ? parts.title : [parts.titleFirst]),
  ...(stage.hasAge ? [parts.age] : []),
  ...(stage.hasMore ? parts.more : []),
  ...parts.answers.slice(0, answers).flat(),
  ...parts.send,
  ...(stage.hasFoot ? parts.foot : []),
]

/** The first `room` lines, the last of them `…` where what a stop asks runs on past it. */
const cutTo = (lines: readonly PageLine[], room: number): PageLine[] => {
  const isCutShort = room > 0 && lines[room - 1]?.part === 'details' && lines[room]?.part === 'details'

  return isCutShort ? [...lines.slice(0, room - 1), ...detailLines([CUT_SHORT])] : lines.slice(0, room)
}

/**
 * The opened row's lines at the layout's width, in its section's lane, in
 * `room` rows at most, the page's own parts given: the first stage that
 * fits, then the answers given way from the last; in fewer rows than the
 * head and the title's first line take, as many of those as fit.
 */
export const pageLinesOf = (opened: Opened, page: PageParts, width: number, lane: Lane, room: number): PageLine[] => {
  const parts = rowParts(opened, page, width, lane)
  const staged = STAGES.find(stage => linesAt(parts, stage).length <= room)

  if (staged !== undefined) {
    return linesAt(parts, staged)
  }

  const answers = parts.answers.findLastIndex((_, at) => linesAt(parts, LEAST, at).length <= room)

  return cutTo(linesAt(parts, LEAST, Math.max(answers, 0)), room)
}

/** Whether a line is the opened row's head, not its page: a tap there closes the pages. */
export const isHeadLine = (line: PageLine) => line.part === 'head' || line.part === 'folded' || line.part === 'details'

/**
 * Where a tap on a line of the page lands: on an answer anywhere on its
 * lines; on a page dot's page on the dot's cells and the space before it; on
 * Send on its words once one is ticked; on a hint, as its key, on its key
 * and its word, `u undo` on the sending line among them; nowhere else.
 */
export const tapsOn = (line: PageLine): TapSpan[] => {
  switch (line.part) {
    case 'answer':
      return [{ from: 0, to: Number.POSITIVE_INFINITY, tap: { answer: line.index } }]
    case 'age':
      return line.dots.map((dot, at) => ({ from: dot.x - (at === 0 ? 0 : 1), to: dot.x + widthOf(dot.text), tap: { dot: at } }))
    case 'send':
      return line.isReady ? [{ from: NAME, to: NAME + widthOf(line.text), tap: { send: true } }] : []
    case 'foot':
      return hintSpans(line.hints, NAME)
    case 'sending':
      return hintSpans([UNDO], sendingColumns(line).undo)
    default:
      return []
  }
}

/** What a tap at column `x` on a line of the page lands on, if anything. */
export const tapOn = (line: PageLine, x: number): PageTap | undefined => tapsOn(line).find(span => x >= span.from && x < span.to)?.tap

/** How many of the page's answers the lines draw, each by its first line. */
export const answersDrawn = (lines: readonly PageLine[]) => lines.filter(line => line.part === 'answer' && line.isFirst).length

/** Whether the lines draw the answer at `index`: its first line among them, its number with it. */
export const isAnswerDrawn = (lines: readonly PageLine[], index: number) =>
  lines.some(line => line.part === 'answer' && line.index === index && line.isFirst)
