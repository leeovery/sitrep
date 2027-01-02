/**
 * A briefing's page, opened under its row as an ask's is (page.ts has what
 * the two share): what landed and how long ago, where its detail is written
 * down, `see` before it as the pane points to it, and its two answers,
 * `1 Brief me` and `2 Seen it`, over `x Ignore  o Open`.
 *
 * - Brief me goes at once, so it is never held; Seen it and Ignore are, the
 *   sending line saying what each does: nothing of either is sent to Claude.
 * - It takes no Explain, comment or snooze of its own, so its foot names
 *   none; its session is snoozed from the row.
 */
import type { PutAway } from '../../core'
import { wordsOf, wrapTagged } from './cells'
import {
  cellsIn,
  IGNORE,
  IGNORING,
  OPEN,
  sendingLine,
  sinceCame,
  type Opened,
  type PageLine,
  type PageParts,
  type ShownSending,
} from './page'
import type { PanelBriefing } from './view'

/** Where the briefing's detail is written down, wrapped whole after `see`. */
const seeLines = ({ ref }: PanelBriefing, cells: number) =>
  wrapTagged([{ text: 'see', tag: 'see' as const }, ...wordsOf(ref, 'where' as const)], cells, cells).map((words): PageLine => ({ part: 'see', words }))

const answerLine = ({ answers, sends }: PanelBriefing, index: number, held: PutAway | undefined): PageLine => ({
  part: 'answer',
  index,
  isFirst: true,
  isHeld: held !== undefined && held === sends[index],
  runs: [{ text: answers[index] ?? '', tag: 'answer' }],
})

/** What the sending line says each way of putting a briefing away does: its lead, then its words. */
const PUTTING: Record<PutAway, [lead: string, words: string]> = { seen: ['Marking', 'seen'], ignore: [IGNORING, ''] }

/** What stands in the foot's place: what Seen it or Ignore does while either is held, else the foot. */
const footLine = (sending: ShownSending | undefined, width: number): PageLine => {
  if (sending?.putAway === undefined) {
    return { part: 'foot', hints: [IGNORE, OPEN] }
  }

  return sendingLine(...PUTTING[sending.putAway], sending.ring, width)
}

/** A briefing's page's own parts at the layout's width. */
export const briefingParts = ({ page, sending }: Opened<PanelBriefing>, width: number): PageParts => ({
  age: sinceCame('Landed', page.age),
  more: seeLines(page, cellsIn(width)),
  answers: page.answers.map((_, index) => [answerLine(page, index, sending?.putAway)]),
  send: [],
  foot: footLine(sending, width),
})
