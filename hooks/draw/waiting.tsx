/**
 * What waits on Lee, as the lines and rows that count it say it: a view's
 * line under the tabs, and a session's or a project's row, its counts on
 * its right; and the cells each leaves the name before it.
 */
import { briefingsWords, type SessionSummary } from '../../core'
import { C, clip, GLYPH } from '../look'
import { context, LEAD_START, PARTS_APART, type Drawing, type Tinted } from './kit'

/** What waits on Lee somewhere, as its views count it: asks, and, apart from them, briefings. */
export type Waiting = { waiting: number; briefings: number }

/** How much waits on Lee, as a view's line under the tabs says it: its asks, then its briefings, each where it has any, and nothing only where it has neither; `onYou` after what waits, where there is room for it. */
const waitingParts = ({ waiting, briefings }: Waiting, onYou: string) => {
  const parts = [
    ...(waiting > 0 ? [`${waiting} waiting${onYou}`] : []),
    ...(briefings > 0 ? [briefingsWords(briefings)] : []),
  ]

  return parts.length > 0 ? parts : [`nothing waiting${onYou}`]
}

/** The cells an aside takes after its title: its parts, each set off by a `·`, and the cell before the first. */
const asideCells = (parts: readonly string[]) =>
  1 + LEAD_START + parts.join(PARTS_APART).length

/** The line under the header of a view of several sessions, its title and what waits on Lee there: short of room for its counts, in fewer words, then the title cut, so a count is the last thing to go; with nothing to count, cut as any aside is. */
export const waitingContext = (d: Drawing, title: string, waits: Waiting) => {
  const whole = waitingParts(waits, ' on you')
  const isRoomy = title.length + asideCells(whole) <= d.width

  if (isRoomy || waits.waiting + waits.briefings === 0) {
    return context(d, title, { parts: whole })
  }

  const parts = waitingParts(waits, '')

  return context(d, clip(title, d.width - asideCells(parts)), { parts })
}

/** The cells of the home mark after a session's name, and the one before it. */
const HOME_CELLS = 1 + GLYPH.home.length

/** What a session's or a project's row says on its right, one after another. */
export type Right = readonly Tinted[]

/** How much waits on Lee at a row, for its right: its asks in their orange, then its briefings in their colour, each only where there are any. */
export const waitingRight = ({ waiting, briefings }: Waiting): Right => [
  ...(waiting > 0 ? [{ text: `${waiting} waiting`, color: C.ask }] : []),
  ...(briefings > 0 ? [{ text: briefingsWords(briefings), color: C.briefing }] : []),
]

/** The cells a row's right takes, each of its words a cell after what comes before it. */
export const rightCells = (right: Right) =>
  right.reduce((sum, { text }) => sum + 1 + text.length, 0)

/** A session's name on a row `cells` across, cut short to leave what follows it its own: the home mark, on this window's, and the row's right. */
export const nameBeside = (
  d: Drawing,
  { id, name }: Pick<SessionSummary, 'id' | 'name'>,
  right: Right,
  cells = d.width,
) => clip(name, cells - rightCells(right) - (id === d.scene.session.id ? HOME_CELLS : 0))

/** A row's right, its words a cell apart; none where it says nothing. */
export const drawRight = ({ els }: Drawing, right: Right) => {
  const { Box, Text } = els

  return right.length === 0 ? undefined : (
    <Box flexDirection="row" gap={1} flexShrink={0}>
      {right.map(({ text, color }) => (
        <Text color={color}>{text}</Text>
      ))}
    </Box>
  )
}
