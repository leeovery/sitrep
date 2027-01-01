/**
 * What every part of the board draws with, and the pieces they share: the
 * line naming what a view is of, a section's heading, a glyph before a
 * line, an item's title and mark with its tree hanging from the mark, the
 * row every list's entries share, a reply on one row, waiting in Ready to
 * send or on its way, and the ways to write one in the prompt box.
 *
 * Drawing is pure: a surface's element table and plain data in, a tree
 * out; what a button does is the actions' (hooks/actions.ts).
 */
import type { ElementTable, RenderElement, RenderSurface } from 'claude-code'
import {
  ago,
  briefingsWords,
  moreLines,
  replyOnItsWay,
  shownAdded,
  shownAnswerOf,
  wakeWords,
  type Item,
  type ReplyFields,
  type Verdict,
} from '../../core'
import type {
  ProjectKey,
  SessionKey,
  SitrepAdded,
  SitrepAnswering,
  SitrepAnsweringItem,
  SitrepItemRef,
  SitrepPlace,
  SitrepQueued,
  SitrepQueuedReply,
} from '../../types'
import type { Actions } from '../actions'
import { answeringIn } from '../answering'
import { rowWords } from '../atonce'
import { C, clip, counted, GLYPH, wrapped } from '../look'
import { itemKey, projectLabel, projectOf } from '../places'
import { heldBack, isCarried, queuedOn, type HeldBack } from '../queue'
import type { Scene } from '../scene'

export type Els = ElementTable

/** The way back up a level: its words, and where it goes. */
export type Back = { label: string; to: SitrepPlace<ProjectKey> }

/** What a part of the board is drawn with: the surface's elements, what its buttons do, what it shows, and its room. */
export type Drawing = {
  els: Els
  surface: RenderSurface
  act: Actions
  scene: Scene
  /** Cells across, inside the column kept free each side. */
  width: number
  /** Docked beside the transcript, rather than inline above the prompt. */
  isDock: boolean
  /** The way back up, under the tabs; none at home and on All projects. */
  back?: Back
}

/**
 * A piece of the board's list, one under another: a section's heading, an
 * entry of a list, a section with no buttons in it. The docked board
 * measures each, to know how tall the list is and where each piece sits in
 * it (DESIGN.md, "One engine, two front ends").
 */
export type Block = {
  /** Unique across the board, and kept from one drawing to the next. */
  key: string
  element: RenderElement
  /** Whether a blank row comes before it. */
  isSpaced?: boolean
}

/** The blocks of several parts of the board, a blank row before each part but the first; a part with no blocks takes no row. */
export const spaced = (...parts: readonly (readonly Block[])[]): Block[] =>
  parts
    .filter(part => part.length > 0)
    .flatMap((part, i) =>
      part.map((block, j) => (i > 0 && j === 0 ? { ...block, isSpaced: true } : block)),
    )

/** Where Lee writes back from: the surface the answering mode is begun on, and whether the mod can fill its prompt box. */
type Writing = { surface: SitrepAnswering['surface']; canFill: boolean }

/**
 * How Lee writes back to an item from a surface: in the terminal's prompt
 * box, which the mod reads and fills and whose Enter it hears; in Claude's
 * app, whose Enter it hears (the Remote Control bridge) but whose box it
 * cannot reach; or not at all, where how a prompt arrives is unproven
 * (Desktop, VS Code).
 */
const WRITING: Partial<Record<RenderSurface, Writing>> = {
  terminal: { surface: 'terminal', canFill: true },
  mobile: { surface: 'mobile', canFill: false },
}

/** Whether the surface's prompt box can be filled with words already queued, to write them again. */
const canRewrite = (d: Drawing) => WRITING[d.surface]?.canFill === true

/** What opens the aside, before its words. */
const ASIDE_MARK = '·'

/** The fewest cells the aside shows in: its `· ` and something of its words. */
const ASIDE_LEAST = 4

/** A press leading a view line's aside: its words, its key, and where it goes. */
export type Lead = { words: string; key: string; to: SitrepPlace<ProjectKey> }

/** A view line's aside: its parts, each after the first set off by a `·`, a press's words leading them where it has one. */
export type Aside = { lead?: Lead; parts: readonly string[] }

/** What sets off each part of an aside after the first. */
const PARTS_APART = ` ${ASIDE_MARK} `

/** Where the words of an aside's lead start, after its `· `. */
const LEAD_START = ASIDE_MARK.length + 1

/** An aside cut to fit, whole as `cut`, and its lead, where it has one, with where in `cut` the lead's words end. */
type CutAside = { cut: string; lead?: Lead & { end: number } }

/** A title and its aside cut to `room`: the aside first, in what the title leaves, and none where too little is left. */
const fitTitle = (room: number, title: string, { lead, parts }: Aside) => {
  const name = clip(title, room)
  const left = room - name.length - 1
  const words = lead === undefined ? parts : [lead.words, ...parts]
  const aside: CutAside | undefined =
    left < ASIDE_LEAST
      ? undefined
      : {
          cut: clip(`${ASIDE_MARK} ${words.join(PARTS_APART)}`, left),
          lead: lead && { ...lead, end: LEAD_START + lead.words.length },
        }

  return { name, aside }
}

/**
 * The aside as cut to fit, grey; where a press leads it, that press dim, as
 * the way back is drawn, then the rest, the same cells across. Cut short at
 * or before the end of the press's words, the press takes what is left, its
 * ellipsis with it.
 */
const drawAside = (d: Drawing, { cut, lead }: CutAside) => {
  const { Box, Text, Button } = d.els

  if (lead === undefined) {
    return (
      <Text color={C.grey} wrap="truncate-end">
        {cut}
      </Text>
    )
  }

  const hasRest = cut.length > lead.end + 1
  const label = cut.slice(LEAD_START, hasRest ? lead.end : undefined)

  return (
    <Box flexDirection="row" gap={1}>
      <Text color={C.grey}>{ASIDE_MARK}</Text>
      <Button key={lead.key} plain dimColor label={label} onPress={() => d.act.go(lead.to)} />
      {hasRest && <Text color={C.grey}>{cut.slice(lead.end + 1)}</Text>}
    </Box>
  )
}

/** The line under the header naming what the view is of, with a few words on it, and a summary under it. */
export const context = (d: Drawing, title: string, aside: Aside, summary?: string) => {
  const { Box, Text } = d.els
  const line = fitTitle(d.width, title, aside)

  return (
    <Box flexDirection="column">
      <Box flexDirection="row" gap={1}>
        <Text bold wrap="truncate-end">
          {line.name}
        </Text>
        {line.aside !== undefined && drawAside(d, line.aside)}
      </Box>
      {summary !== undefined && (
        <Text color={C.soft} wrap="wrap">
          {summary}
        </Text>
      )}
    </Box>
  )
}

/** A project none of whose sessions is open, as All projects says it, and its view where it lists none. */
export const NONE_OPEN = 'no sessions open'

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

/** The line under the header of a view of several sessions, its title and what waits on Lee there: short of room, in fewer words, then the title cut, so a count is the last thing to go. */
export const waitingContext = (d: Drawing, title: string, waits: Waiting) => {
  const whole = waitingParts(waits, ' on you')
  const isRoomy = title.length + asideCells(whole) <= d.width
  const parts = isRoomy ? whole : waitingParts(waits, '')

  return context(d, clip(title, d.width - asideCells(parts)), { parts })
}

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

/** What a section's heading counts: how many of its items wait on Lee, or `none` where none does, then, set aside from them, each other count it gives that is not none: `1 waiting · 2 snoozed`, `nothing waiting · 2 left open`. */
export const countsWords = (
  waiting: number,
  none: string,
  ...asides: readonly (readonly [count: number, what: string])[]
) =>
  [
    waiting > 0 ? `${waiting} waiting` : none,
    ...asides.filter(([count]) => count > 0).map(([count, what]) => `${count} ${what}`),
  ].join(' · ')

/** When what Lee snoozed wakes, as its tree says it, worded at the board's now. */
export const asleepWords = (until: number, now: number) => `snoozed until ${wakeWords(until, now)}`

/** The fewest cells of a heading's rule. */
const RULE_LEAST = 2

/** A section's title, a rule to the edge, and its few words at the end, cut short where the row has no room for the whole of them. */
export const heading = (
  { els, width }: Drawing,
  label: string,
  color: string,
  note: string,
  noteColor: string = C.grey,
) => {
  const { Box, Text } = els
  const room = width - label.length - 2
  const words = clip(note, room - RULE_LEAST)
  const fill = Math.max(RULE_LEAST, room - words.length)

  return (
    <Box flexDirection="row" gap={1}>
      <Text color={color} bold>
        {label}
      </Text>
      <Text color={C.rule}>{'─'.repeat(fill)}</Text>
      <Text color={noteColor}>{words}</Text>
    </Box>
  )
}

/** The line a section with nothing in it shows under its heading, soft as a line describing it. */
export const emptyLine = ({ els }: Drawing, words: string) => {
  const { Text } = els

  return <Text color={C.soft}>{words}</Text>
}

/** A glyph and the line it marks, the line wrapping beside it. */
export const marked = (
  { els }: Drawing,
  key: string,
  glyph: string,
  color: string,
  line: RenderElement,
) => {
  const { Box, Text } = els

  return (
    <Box key={key} flexDirection="row" gap={1}>
      <Text color={color}>{glyph}</Text>
      <Box flexGrow={1} flexShrink={1}>
        {line}
      </Box>
    </Box>
  )
}

/** What a title's line gives up to the row around it: the glyph before it and the age after. */
const TITLE_GUTTER = 8

/** What a row says after its title of how its item ended, and by which session, where it says so. */
export type Ending = { how: string; by?: string }

/** The fewest cells of a session's name cut short that still tell it. */
const BY_LEAST = 5

/** An ending in `room` cells: how it ended always whole, and by which session in what that leaves, cut short, or not said where it would tell nothing. */
const endingWords = ({ how, by = '' }: Ending, room: number) => {
  const left = room - `${how} by `.length

  return by === '' || left < Math.min(BY_LEAST, by.length) ? how : `${how} by ${clip(by, left)}`
}

/** A closed row's title and how its item ended, on one line of `width`: the title is cut to keep how it ended whole, and never for a session's name. */
const endedLine = (title: string, ending: Ending, width: number) => {
  const words = `${PARTS_APART}${endingWords(ending, width - title.length - PARTS_APART.length)}`

  return `${clip(title, width - words.length)}${words}`
}

/** An item's title, and how it ended where its row says so, as the lines it is drawn on: cut to one, or opened, the whole of it. */
export const titleLines = (d: Drawing, title: string, isOpen: boolean, ending?: Ending) => {
  const width = d.width - TITLE_GUTTER

  if (isOpen) {
    return wrapped(
      [title, ...(ending === undefined ? [] : [endingWords(ending, Infinity)])].join(PARTS_APART),
      width,
    )
  }

  return [ending === undefined ? clip(title, width) : endedLine(title, ending, width)]
}

/** The most characters the engine takes in a hover group's name. */
const SCOPE_CHARS = 64

/** A short fingerprint of text: FNV-1a over its code points, in base 36. */
const fingerprint = (text: string) =>
  Array.from(text, ch => ch.codePointAt(0) ?? 0)
    .reduce((hash, point) => Math.imul(hash ^ point, 0x01000193) >>> 0, 0x811c9dc5)
    .toString(36)

/** The hover group of the title a press key opens: the key itself where the engine takes it as a name, else its fingerprint. */
export const hoverScope = (key: string) =>
  key.length <= SCOPE_CHARS && !/\p{Cc}/u.test(key) ? key : `#${fingerprint(key)}`

/**
 * An item's title as the press that opens and closes it. A Button's label
 * never wraps, so each line of an opened title is a Button of its own,
 * pressing the same, and all of them one hover group, so the whole title
 * lights whichever line the pointer is on.
 */
export const drawTitle = (
  { els }: Drawing,
  key: string,
  lines: readonly string[],
  onPress: () => void,
  isDim?: boolean,
) => {
  const { Box, Button } = els
  const hover = { scope: hoverScope(key), inverse: true }

  return (
    <Box flexDirection="column">
      {lines.map((line, i) => (
        <Button
          key={i === 0 ? key : `${key}:${i}`}
          plain
          dimColor={isDim}
          label={line}
          hover={hover}
          onPress={onPress}
        />
      ))}
    </Box>
  )
}

/** How an item is marked: its glyph, in its colour. */
export type Mark = { glyph: string; color: string }

/** An item's mark beside a title of `rows` lines; over a tree, a stem beside each further line joins the two. */
export const drawMark = (
  { els }: Drawing,
  { glyph, color }: Mark,
  rows: number,
  isHung: boolean,
) => {
  const { Box, Text } = els
  const stems = isHung ? rows - 1 : 0

  return (
    <Box flexDirection="column">
      <Text color={color}>{glyph}</Text>
      {Array.from({ length: stems }, (_, i) => (
        <Text key={`stem:${i}`} color={C.faint}>
          {GLYPH.stem}
        </Text>
      ))}
    </Box>
  )
}

/** Words in a colour of their own: a line on a tree, rather than soft, or a part of a row's right. */
export type Tinted = { text: string; color: string }

/** A line on a tree opening with a label in a colour of its own, the text after it soft. */
export type Labelled = { label: string; text: string; color: string }

/** A branch of an item's tree: soft text, a line in a colour of its own, a labelled line, or a node drawn as it is. */
export type Branch = string | Tinted | Labelled | RenderElement

/** Where an item's own record is, as an opened item's tree points to it, labelled in the item's colour. */
export const seeRef = (ref: string | undefined, color: string): Labelled | false =>
  ref !== undefined && { label: 'see', text: ref, color }

/** The branches a tree is shown with: those given, less any not shown in their place. */
export const shown = (...each: readonly (Branch | false | undefined)[]) =>
  each.filter((branch): branch is Branch => Boolean(branch))

const isNode = (branch: Branch): branch is RenderElement =>
  typeof branch !== 'string' && 'type' in branch

const isLabelled = (branch: Branch): branch is Labelled =>
  typeof branch !== 'string' && 'label' in branch

const tinted = (branch: string | Tinted): Tinted =>
  typeof branch === 'string' ? { text: branch, color: C.soft } : branch

/** Text broken into the rows it takes `width` across, a line it was given keeping to rows of its own. */
const textRows = (text: string, width: number) =>
  text.split('\n').flatMap(line => wrapped(line, width))

/** The tree's glyph beside a branch's row: the branch's own on its first, then the stem running on, or none under the last. */
const glyphOf = (isLast: boolean, row: number) => {
  const [first, after] = isLast ? [GLYPH.last, ' '] : [GLYPH.branch, GLYPH.stem]

  return row === 0 ? first : after
}

/** A labelled line's rows: the label in its colour on the first, the text soft after it and on as many rows as it takes. */
const labelledRows = ({ els }: Drawing, { label, text, color }: Labelled, width: number) => {
  const { Text } = els
  const [first = label, ...rest] = textRows(`${label} ${text}`, width)

  return [
    <Text color={C.soft}>
      <Text color={color}>{label}</Text>
      {first.slice(label.length)}
    </Text>,
    ...rest.map(line => <Text color={C.soft}>{line}</Text>),
  ]
}

/** A branch's rows: a node on one, or its text on as many as it takes. */
const rowsOfBranch = (d: Drawing, branch: Branch, width: number): RenderElement[] => {
  const { Text } = d.els

  if (isNode(branch)) {
    return [branch]
  }

  if (isLabelled(branch)) {
    return labelledRows(d, branch, width)
  }

  const { text, color } = tinted(branch)

  return textRows(text, width).map(line => <Text color={color}>{line}</Text>)
}

/**
 * What hangs from an item's mark, `column` cells in: `├` on each branch but
 * the last, `└` on the last. A branch's text is broken into rows here, not
 * by the surface, so the stem runs on beside every row of it.
 */
export const tree = (d: Drawing, key: string, branches: readonly Branch[], column = 0) => {
  const { Box, Text } = d.els
  const width = d.width - column - 2

  return (
    <Box flexDirection="column" paddingLeft={column}>
      {branches.flatMap((branch, i) =>
        rowsOfBranch(d, branch, width).map((row, j) => (
          <Box key={`${key}:${i}:${j}`} flexDirection="row" gap={1}>
            <Text color={C.faint}>{glyphOf(i === branches.length - 1, j)}</Text>
            <Box flexGrow={1} flexShrink={1}>
              {row}
            </Box>
          </Box>
        )),
      )}
    </Box>
  )
}

/** An entry of a list (a status change, a parked item, an ask), as its row draws it. */
export type Row = {
  /** The row's own key; its tree's are made from it. */
  key: string
  mark: Mark
  title: string
  /** How its item ended, where the row says so after its title. */
  ending?: Ending
  /** When it happened, as the age on the right says. */
  at: number
  isOpen: boolean
  /** The title's press: its key, what it does, and whether it is quieted. None for a row closed for good, its title faint. */
  press?: { key: string; onPress: () => void; isDim?: boolean }
  branches: readonly Branch[]
  /** What comes after the tree, under the title. */
  after?: RenderElement | false
}

/** A row's title: the press that opens it, or, with none, faint text. */
const drawRowTitle = (d: Drawing, lines: readonly string[], press: Row['press']) => {
  const { Text } = d.els

  return press === undefined ? (
    <Text color={C.faint} wrap="truncate-end">
      {lines.join(' ')}
    </Text>
  ) : (
    drawTitle(d, press.key, lines, press.onPress, press.isDim)
  )
}

/**
 * The row every list draws its entries with: the mark, the title as the
 * press that opens it, clipped to a line until it is opened, and the age on
 * the right; the tree hanging from the mark, a stem beside the title's
 * further lines.
 */
export const drawRow = (
  d: Drawing,
  { key, mark, title, ending, at, isOpen, press, branches, after }: Row,
) => {
  const { Box, Text } = d.els
  const lines = titleLines(d, title, isOpen, ending)

  return (
    <Box key={key} flexDirection="column">
      <Box flexDirection="row" gap={1}>
        {drawMark(d, mark, lines.length, branches.length > 0)}
        <Box flexGrow={1} flexShrink={1}>
          {drawRowTitle(d, lines, press)}
        </Box>
        <Text color={C.grey}>{ago(d.scene.now, at)}</Text>
      </Box>
      {tree(d, `tree:${key}`, branches)}
      {after}
    </Box>
  )
}

/** What goes after a reply's words on its row, if anything does. */
type After = RenderElement | false | undefined

/**
 * What Lee said, on one row: `words` cut short at the edge, how many lines
 * `said` runs to past the first, and what goes after them, kept whole.
 */
const drawSaid = (
  { els }: Drawing,
  words: string,
  said: Pick<ReplyFields, 'note'>,
  after: After,
) => {
  const { Box, Text } = els
  const more = moreLines(said)

  return (
    <Box flexGrow={1} flexShrink={1} flexDirection="row" columnGap={1}>
      <Box flexShrink={1}>
        <Text color={C.soft} wrap="truncate-end">
          {words}
        </Text>
      </Box>
      {more > 0 && (
        <Box flexShrink={0}>
          <Text color={C.grey} wrap="truncate-end">
            {`+${counted(more, 'line', 'lines')}`}
          </Text>
        </Box>
      )}
      {after !== undefined && after !== false && <Box flexShrink={0}>{after}</Box>}
    </Box>
  )
}

/** A reply on one row, as the board shows it under its item and in Ready to send. */
export const drawReplyRow = (
  d: Drawing,
  item: Item,
  reply: ReplyFields,
  after?: After,
) => drawSaid(d, shownAnswerOf(item, reply), reply, after)

/** An added comment on one row, as Ready to send shows it. */
export const drawAddedRow = (d: Drawing, added: SitrepAdded, after?: After) =>
  drawSaid(d, shownAdded(added), added, after)

/** A reply sent but not delivered yet, as a branch under what it answers. */
export const drawOnItsWay = (d: Drawing, item: Item, reply: ReplyFields) => {
  const { Text } = d.els

  return drawReplyRow(d, item, reply, <Text color={C.grey}>· on its way</Text>)
}

/**
 * The keys that press an opened item's buttons while the pane holds the
 * focus (DESIGN.md, "Keys"): `x` its ✕, `z` its snooze, and its answers by
 * number. Of two buttons on one key the later wins, so only the item the
 * pane holds open may carry them: it alone is drawn with buttons.
 */
export const HOTKEY = { cross: 'x', snooze: 'z' } as const

/** The key of the answer drawn `i`th, counted from 0: `1` to `9`, none past nine. */
export const numbered = (i: number) => (i < 9 ? `${i + 1}` : undefined)

/** An answer to a question a press asks in place: its button. */
export type Answer = { key: string; label: string; variant?: 'primary'; onPress: () => void }

/**
 * The question a press asks in place of what it was pressed among, as the
 * finish, Snooze and the drop ask theirs: its words, then its answers,
 * numbered, and a dim `cancel` after them, on its `hotkey` where it has one.
 */
export const drawQuestion = (
  d: Drawing,
  question: string,
  answers: readonly Answer[],
  cancel: Pick<Answer, 'key' | 'onPress'> & { hotkey?: string },
) => {
  const { Box, Text, Button } = d.els

  return (
    <Box flexDirection="column">
      <Text wrap="wrap">{question}</Text>
      <Box flexDirection="row" columnGap={1} flexWrap="wrap">
        {answers.map(({ key, label, variant, onPress }, i) => (
          <Button
            key={key}
            variant={variant}
            label={label}
            hotkey={numbered(i)}
            onPress={onPress}
          />
        ))}
        <Button
          key={cancel.key}
          dimColor
          label="cancel"
          hotkey={cancel.hotkey}
          onPress={cancel.onPress}
        />
      </Box>
    </Box>
  )
}

/** Writing to an item in the prompt box, from the surface drawn on: an ask's answer or a comment on it, or a pick-up's note; none where Lee cannot write back. */
export const answeringOf = <K extends SessionKey>(
  d: Drawing,
  at: SitrepItemRef<K>,
  item: Pick<Item, 'title'>,
  as: SitrepAnsweringItem['as'],
): SitrepAnsweringItem<K> | undefined => {
  const writing = WRITING[d.surface]

  return writing === undefined
    ? undefined
    : {
        project: at.project,
        session: at.session,
        item: at.item,
        as,
        title: item.title,
        surface: writing.surface,
      }
}

/** What an item Lee is writing to in the prompt box hangs, in place of its buttons. */
export const ANSWERING = 'answering in the prompt…'

/** Whether Lee is answering the item in the prompt box, as the surface drawn on shows the mode. */
export const isBeingAnswered = (d: Drawing, at: Pick<SitrepItemRef, 'session' | 'item'>) => {
  const answering = answeringIn(d.scene, d.surface)?.answering

  return answering?.session === at.session && answering.item === at.item
}

/** The button that has the next Enter in the prompt write to an item; none on a surface Lee cannot write back from. */
export const drawWrite = (
  d: Drawing,
  key: string,
  label: string,
  answering: SitrepAnsweringItem<SessionKey> | undefined,
  { variant, hotkey }: { variant?: 'primary'; hotkey?: string } = {},
) => {
  const { Button } = d.els

  return answering === undefined
    ? []
    : [
        <Button
          key={key}
          variant={variant}
          label={label}
          hotkey={hotkey}
          onPress={() => d.act.answer(answering)}
        />,
      ]
}

/** What a queued reply's words are written again as: an answer, a pick-up's note, else a comment, alone or with a yes, a choice or a tick; nothing for an ignore, an explain or a Brief me. */
const REWRITTEN_AS: Record<Verdict, SitrepAnsweringItem['as'] | undefined> = {
  yes: 'comment',
  choose: 'comment',
  tick: 'comment',
  answer: 'answer',
  comment: 'comment',
  ignore: undefined,
  pickup: 'pickup',
  explain: undefined,
  brief: undefined,
}

/** The words of the button writing again what waits in Ready to send. */
const EDIT = '✎ edit'

/**
 * The way to write a queued reply's words in the prompt box, under `key`: a
 * bare yes's, choice's or pick-up's comment; or, where the box can be
 * filled with them, the words of an answer, a comment, a yes's or choice's
 * comment, or a pick-up's note, written again. None for an ignore.
 */
export const drawRewrite = (
  d: Drawing,
  key: string,
  item: Item,
  queued: SitrepQueuedReply,
) => {
  const { Button } = d.els
  const words = queued.note
  const as = REWRITTEN_AS[queued.verdict]
  const answering = as === undefined ? undefined : answeringOf(d, queued, item, as)
  const isOffered = words === undefined || canRewrite(d)

  if (answering === undefined || !isOffered) {
    return undefined
  }

  return (
    <Button
      key={key}
      plain
      dimColor
      label={words === undefined ? '✎ comment' : EDIT}
      onPress={() => d.act.answer(answering, words)}
    />
  )
}

/** The button that has the next Enter in the prompt add a comment on no item, under `key`; none on a surface Lee cannot write back from. */
export const drawAdd = (d: Drawing, key: string, label: string) => {
  const { Button } = d.els
  const writing = WRITING[d.surface]

  return writing === undefined ? undefined : (
    <Button
      key={key}
      plain
      dimColor
      label={label}
      onPress={() => d.act.addComment(writing.surface)}
    />
  )
}

/** The way to write an added comment again in the prompt box, under `key`, where the box can be filled with its words. */
export const drawRewriteAdded = (d: Drawing, key: string, added: SitrepAdded) => {
  const { Button } = d.els
  const writing = WRITING[d.surface]

  return writing?.canFill !== true ? undefined : (
    <Button
      key={key}
      plain
      dimColor
      label={EDIT}
      onPress={() => d.act.addComment(writing.surface, added)}
    />
  )
}

/** A press answered by the `ui.press` hook, inside the press itself, where its calls carry Lee's press; the button's own closure does nothing. */
export const answeredByTheHook = () => undefined

/** Why a reply in Ready to send stays as a send goes: its item took another answer of Lee's first, or Claude closed it, or Lee dropped it or marked it seen, or, for one that goes at once, holds another such on its way already; or its session finished, no reply reaching it; or, for a pick-up, its session or the held one not read. */
const NOT_SENT: Record<Exclude<HeldBack, 'moved'>, string> = {
  answered: 'already answered',
  onItsWay: 'one is on its way',
  resolved: 'Claude closed it',
  dropped: 'you dropped it',
  seen: 'you marked it seen',
  finished: 'session finished',
  unread: "its session can't be read",
}

/** Why a reply in Ready to send stays as a send goes (`NOT_SENT`); a pick-up's, also that the session that parked its item is filed under another project than this session's, which it names. */
export const notSent = (
  scene: Scene,
  barred: HeldBack,
  { session, verdict }: Pick<SitrepQueued, 'session' | 'verdict'>,
) => {
  const key = projectOf(scene, session)
  const why =
    barred === 'moved' && key !== undefined
      ? `its session is in ${projectLabel(scene, key)}`
      : (rowWords({ verdict }, barred) ?? NOT_SENT[barred === 'moved' ? 'unread' : barred])

  return `· not sent: ${why}`
}

/** Where a reply in Ready to send stands, as the branch under what it answers says it. */
const queuedWords = (
  scene: Scene,
  queued: SitrepQueuedReply,
  isOnItsWay: boolean,
  barred: HeldBack | undefined,
) => {
  if (isOnItsWay) {
    return '· on its way'
  }

  return barred === undefined ? '· not sent yet' : notSent(scene, barred, queued)
}

/**
 * A reply in Ready to send, as a branch under what it answers: undone from
 * there until a send carries it, its words written again from there while
 * its item takes it and a reply reaches it.
 */
export const drawQueued = (d: Drawing, item: Item, queued: SitrepQueuedReply) => {
  const { Box, Text, Button } = d.els
  const isOnItsWay = isCarried(d.scene.inFlight, queued)
  const barred = heldBack(d.scene, item, queued)
  const key = itemKey(queued.session, queued.item)

  return drawReplyRow(
    d,
    item,
    queued,
    <Box flexDirection="row" columnGap={1}>
      <Text color={C.grey}>{queuedWords(d.scene, queued, isOnItsWay, barred)}</Text>
      {!isOnItsWay && (
        <Button
          key={`undo:${key}`}
          plain
          dimColor
          label="↺ undo"
          onPress={() => d.act.unqueue(queued.session, queued.item)}
        />
      )}
      {!isOnItsWay && barred === undefined && drawRewrite(d, `rewrite:${key}`, item, queued)}
    </Box>,
  )
}

/** Lee's reply to an item, as the branch its row keeps, opened or not: waiting in Ready to send, or on its way to Claude; undefined where neither is. */
export const drawStandingReply = (
  d: Drawing,
  at: Pick<SitrepItemRef, 'session' | 'item'>,
  item: Item,
) => {
  const queued = queuedOn(d.scene.queue, at.session, at.item)
  const sent = replyOnItsWay(item)

  if (queued !== undefined) {
    return drawQueued(d, item, queued)
  }

  return sent === undefined ? undefined : drawOnItsWay(d, item, sent)
}
