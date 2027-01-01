/**
 * An ask's page, opened under its row, as the notch's asks panel shows an
 * ask (page.ts has what it shares with a briefing's): `Asked 4m ago`, its
 * answers, its foot, and what sends.
 *
 * - An answer: its words wrapped to two lines at most, the second cut with
 *   `…`. Claude's pick's ` · Recommended` follows its words, or stands on a
 *   line of its own within the two where they leave no room, the words cut
 *   before it past two lines, so it always shows; each of a multi-choice's
 *   picks' does.
 * - A multi-choice's option: its box in column 5, `□`, or `■` once ticked,
 *   its words from column 7, wrapped there as an answer's are; the focus,
 *   `›`, in the column before its number, on the stop that has it. Under
 *   the options, the Send line, in the numbers' column: `Choose any` with
 *   nothing ticked, else `Send 2`, the count of ticks, the focus before it
 *   where Send has it (Lee, after the live run of 2 December 2026: Send at
 *   the right, the focus at the left, read as no stop).
 * - The foot: `x Ignore  z Snooze  e Explain  o Open`, `z Snooze` only
 *   while Snooze offers a time. Short of columns whole hints go, `z Snooze`
 *   first, then `e Explain`, then `x Ignore`; `o Open` always stays.
 * - An answer sending, found among the ask's by the words it sends, so an
 *   edit that reorders them leaves the check on it, and none where no
 *   answer has them now: its first line cut where its words would reach the
 *   check, so its lines stay as they were; the sending line says `Sending`
 *   and the answer's words, or `Ignoring`. A multi-choice's options sending
 *   are each held so, its Send line staying as it was.
 */
import { cut, widthOf, wrapIn, type Tagged } from './cells'
import {
  ANSWER,
  cellsIn,
  CHECK,
  hintsWidth,
  IGNORE,
  IGNORING,
  OPEN,
  sendingLine,
  sinceCame,
  type AnswerTag,
  type Hint,
  type Opened,
  type Option,
  type PageLine,
  type PageParts,
  type SendLine,
} from './page'
import type { HeldWords, PanelAsk, Ticking } from './view'

/** Where a multi-choice's option's words start: past its box and a space. */
export const OPTION = ANSWER + 2

/** A multi-choice's option's box: empty, or ticked. */
export const BOX = { empty: '□', ticked: '■' }

/** The focus on a multi-choice, in the column before the stop that has it. */
export const FOCUS = '›'

const CHOOSE_ANY = 'Choose any'

const SEND = 'Send'

const TAG = ' · Recommended'

const SNOOZE: Hint = ['z', 'Snooze']

const EXPLAIN: Hint = ['e', 'Explain']

/** The cells a held answer's first line leaves its check: the check, and a space before it. */
const CHECK_ROOM = 1 + widthOf(CHECK)

/** An answer's words in `cells`: wrapped to two lines, the second cut; a pick's with its tag after them, or alone on the next line within the two. */
const answerRuns = (words: string, isPick: boolean, cells: number): Tagged<AnswerTag>[][] => {
  const [first = '', ...rest] = wrapIn(words, cells, 2)
  const lines = [first, ...rest]

  if (!isPick) {
    return lines.map(text => [{ text, tag: 'answer' }])
  }

  const last = lines.at(-1) ?? ''
  const before = lines.slice(0, -1).map((text): Tagged<AnswerTag>[] => [{ text, tag: 'pick' }])

  if (widthOf(last + TAG) <= cells) {
    return [...before, [{ text: last, tag: 'pick' }, { text: TAG, tag: 'tag' }]]
  }

  if (lines.length < 2) {
    return [[{ text: last, tag: 'pick' }], [{ text: TAG.trimStart(), tag: 'tag' }]]
  }

  return [...before, [{ text: cut(last, cells - widthOf(TAG)), tag: 'pick' }, { text: TAG, tag: 'tag' }]]
}

/** The foot's hints in `cells`: whole ones given way to fit, `z Snooze` first, then `e Explain`, then `x Ignore`; `o Open` always stays. */
const footOf = (offersSnooze: boolean, cells: number): Hint[] =>
  [[IGNORE, ...(offersSnooze ? [SNOOZE] : []), EXPLAIN, OPEN], [IGNORE, EXPLAIN, OPEN], [IGNORE, OPEN]].find(hints => hintsWidth(hints) <= cells) ?? [OPEN]

/** Runs cut to `cells`, the one that runs past them cut with `…`, those after it dropped. */
const cutRuns = (runs: readonly Tagged<AnswerTag>[], cells: number): Tagged<AnswerTag>[] =>
  runs.reduce<{ kept: Tagged<AnswerTag>[]; room: number }>(
    ({ kept, room }, run) => (room <= 0 ? { kept, room } : { kept: [...kept, { ...run, text: cut(run.text, room) }], room: room - widthOf(run.text) }),
    { kept: [], room: cells },
  ).kept

/** The lines of the answer at `index`, a multi-choice's option saying so on each; held, its first cut where it would reach the check, so it keeps the lines it had. */
const answerLines = (words: string, isPick: boolean, index: number, cells: number, isHeld: boolean, option?: Option): PageLine[] =>
  answerRuns(words, isPick, cells).map((runs, line) => ({
    part: 'answer',
    index,
    isFirst: line === 0,
    isHeld,
    runs: isHeld && line === 0 ? cutRuns(runs, cells - CHECK_ROOM) : runs,
    ...(option === undefined ? {} : { option }),
  }))

/** The answers held, found among the ask's by the words they send: a multi-choice's every option ticked, any other's one; none for an ignore. */
const heldOf = ({ sends }: PanelAsk, answer: HeldWords | undefined): number[] => {
  if (answer === undefined) {
    return []
  }

  return 'ticks' in answer ? sends.flatMap((each, index) => (answer.ticks.includes(each) ? [index] : [])) : [sends.indexOf(answer.sends)]
}

/** The answer at `index` as a multi-choice's option: ticked or not, and with the focus or not; none on any other ask. */
const optionOf = (ticking: Ticking | undefined, index: number): Option | undefined =>
  ticking === undefined ? undefined : { isTicked: ticking.ticked.includes(index), isFocus: ticking.focus === index }

/** A multi-choice's Send line: `Choose any` with nothing ticked, else `Send 2`, the count of ticks; the focus on it as the stop after its `answers`. */
const sendLineOf = ({ ticked, focus }: Ticking, answers: number): SendLine => {
  const count = ticked.length

  return { part: 'send', index: answers, text: count === 0 ? CHOOSE_ANY : `${SEND} ${count}`, isReady: count > 0, isFocus: focus === answers }
}

/** What stands in the foot's place: the sending line while the ask shown sends, else the foot. */
const footLine = ({ sending, offersSnooze }: Opened<PanelAsk>, width: number): PageLine => {
  if (sending === undefined) {
    return { part: 'foot', hints: footOf(offersSnooze, cellsIn(width)) }
  }

  const { answer, ring } = sending

  return answer === undefined ? sendingLine(IGNORING, '', ring, width) : sendingLine('Sending', answer.words, ring, width)
}

/** An ask's page's own parts at the layout's width. */
export const askParts = (opened: Opened<PanelAsk>, width: number): PageParts => {
  const { page, sending, ticking } = opened
  const held = heldOf(page, sending?.answer)
  const picks = page.picks?.length ?? 0
  const words = width - 1 - (ticking === undefined ? ANSWER : OPTION)

  return {
    age: sinceCame('Asked', page.age),
    more: [],
    answers: page.answers.map((text, index) => answerLines(text, index < picks, index, words, held.includes(index), optionOf(ticking, index))),
    send: ticking === undefined ? [] : [sendLineOf(ticking, page.answers.length)],
    foot: footLine(opened, width),
  }
}

/** The stops of a multi-choice's walk the lines draw, in order: each option whose first line is among them, then Send, where it is ready. */
export const stopsDrawn = (lines: readonly PageLine[]): number[] =>
  lines.flatMap(line => {
    if (line.part === 'answer') {
      return line.option !== undefined && line.isFirst ? [line.index] : []
    }

    return line.part === 'send' && line.isReady ? [line.index] : []
  })
