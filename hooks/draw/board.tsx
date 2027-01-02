/**
 * The board pane: where it is looking and its view there, under a header,
 * with Ready to send at the foot; one line when the window holds no session.
 * The view is a list of blocks. Docked, the header and Ready to send never
 * move, and the list between them is clipped, a `Client` measuring each
 * block (hooks/clip.ts); inline, the header leads the view and Ready to send
 * follows it.
 *
 * The header is the same two tabs everywhere, each a row of `TABS`: this
 * session, by its name, and every project; inline, the board's own close
 * ends their row. Under their rule, off home and All projects, the way back
 * up sits at the left of a row that is otherwise blank.
 */
import type { ElementTable, RenderPropsOf, RenderSurface } from 'claude-code'
import type { ProjectKey, SitrepPlace } from '../../types'
import type { Actions } from '../actions'
import type { Clip } from '../clip'
import { C, clip as clipText, CLOSE, GLYPH } from '../look'
import {
  briefingsEverywhere,
  briefingsHere,
  EVERY_PROJECT,
  everyProject,
  filedAt,
  homeOf,
  isHome,
  projectLabel,
  up,
  waitingHere,
} from '../places'
import type { Scene } from '../scene'
import { drawAllView } from './every'
import type { Back, Block, Drawing, Els } from './kit'
import { drawProjectView } from './project'
import { drawReady, readyOf, readyRows } from './ready'
import { drawSessionView } from './session'
import type { Waiting } from './waiting'

const NO_SESSION =
  'This window holds no session. Ask Claude to start one on the sitrep board, or to join one by its id.'

/** A session the board has not read yet: it reads it as it opens there. */
const READING = 'Reading the board…'

type Tab = {
  key: string
  glyph: string
  /** Its words after the glyph, the press. */
  label: (scene: Scene) => string
  /** Whether its label is cut short to leave the other tabs theirs whole. */
  isFitted?: boolean
  color: string
  /** What waits on Lee there. */
  count: (scene: Scene) => Waiting
  /** Where the tab takes the board. */
  to: (scene: Scene) => SitrepPlace<ProjectKey>
  isLit: (scene: Scene) => boolean
}

const TABS: readonly Tab[] = [
  {
    key: 'tab:session',
    glyph: GLYPH.home,
    label: scene => scene.session.status.name,
    isFitted: true,
    color: C.now,
    count: scene => ({ waiting: waitingHere(scene), briefings: briefingsHere(scene) }),
    to: homeOf,
    isLit: isHome,
  },
  {
    key: 'tab:all',
    glyph: GLYPH.every,
    label: () => 'All projects',
    color: C.parked,
    count: scene => ({
      waiting: everyProject(scene).projects.reduce((sum, project) => sum + project.waiting, 0),
      briefings: briefingsEverywhere(scene),
    }),
    to: () => EVERY_PROJECT,
    isLit: scene => !isHome(scene),
  },
]

/** The rule under a way around the board, `cells` across: heavy, in its colour, under the one that is current. */
const ruleUnder = (d: Drawing, key: string, cells: number, lit?: string) => {
  const { Text } = d.els

  return (
    <Text key={key} color={lit ?? C.rule}>
      {(lit === undefined ? '─' : '━').repeat(cells)}
    </Text>
  )
}

/** A tab's words: its glyph, its label where it has one, and its counts of asks and of briefings, each where any waits. */
const wordsOf = (tab: Tab, label: string | undefined, { waiting, briefings }: Waiting) => [
  tab.glyph,
  ...(label === undefined ? [] : [label]),
  ...[waiting, briefings].filter(count => count > 0).map(String),
]

/** A tab's cells: its padding each side, and its words a cell apart. */
const tabWidth = (words: readonly string[]) => 2 + words.join(' ').length

/** A tab as drawn: its label, cut short where it gives way, none where its glyph stands alone, what waits there, whether it is lit, and its cells. */
type LaidTab = { tab: Tab; label?: string; count: Waiting; isOn: boolean; cells: number }

const layTab = (scene: Scene, tab: Tab, label?: string): LaidTab => {
  const count = tab.count(scene)

  return {
    tab,
    label,
    count,
    isOn: tab.isLit(scene),
    cells: tabWidth(wordsOf(tab, label, count)),
  }
}

/** The cells the board's close takes at the end of the tab row: inline only. */
const closeCells = (d: Drawing) => (d.isDock ? 0 : `[ ${CLOSE.label} ]`.length)

/** The cells the tabs and the close leave of the row. */
const cellsLeft = (d: Drawing, laid: readonly LaidTab[]) =>
  laid.reduce((left, { cells }) => left - cells, d.width - closeCells(d))

/** The fewest cells of a label cut short that still say what it is: below them its glyph alone says as much. */
const LABEL_LEAST = 5

/** Which tabs keep their labels as the row runs out of room, the first that fits: every one; then this session's gone, the view's own line naming it; then All projects', this session's back in its room; then none. */
const LABELLED: readonly ((tab: Tab) => boolean)[] = [
  () => true,
  tab => tab.isFitted !== true,
  tab => tab.isFitted === true,
  () => false,
]

/** The tabs with the labels `isLabelled` keeps, the fitted one's cut short to the room the rest of the row and the close leave it. */
const laidWith = (d: Drawing, isLabelled: (tab: Tab) => boolean): LaidTab[] => {
  const { scene } = d
  const laid = TABS.map(tab =>
    layTab(scene, tab, isLabelled(tab) && !tab.isFitted ? tab.label(scene) : undefined),
  )
  // A cell apart from its glyph.
  const room = cellsLeft(d, laid) - 1

  return laid.map(each =>
    each.tab.isFitted && isLabelled(each.tab)
      ? layTab(scene, each.tab, clipText(each.tab.label(scene), room))
      : each,
  )
}

/** Whether the tabs leave the close its room, and no label is cut too short to say anything. */
const isLegible = (d: Drawing, laid: readonly LaidTab[]) =>
  cellsLeft(d, laid) >= 0 &&
  laid.every(
    ({ tab, label }) =>
      label === undefined || label.length >= Math.min(LABEL_LEAST, tab.label(d.scene).length),
  )

/** The tabs across the board: with a count of briefings to show, as many of their labels kept as the row has room for (`LABELLED`), the counts and the close always; with none, every label. */
const layTabs = (d: Drawing): LaidTab[] => {
  const labelled = laidWith(d, () => true)

  return labelled.some(({ count }) => count.briefings > 0)
    ? (LABELLED.map(isLabelled => laidWith(d, isLabelled)).find(laid => isLegible(d, laid)) ??
        laidWith(d, () => false))
    : labelled
}

/** What waits at a tab: its asks' count, grey where it is not lit, then its briefings', always in their colour, which alone tells it from the asks'. */
const drawTabCounts = (d: Drawing, { count: { waiting, briefings }, isOn }: LaidTab) => {
  const { Text } = d.els

  return [
    ...(waiting > 0 ? [<Text color={isOn ? C.ask : C.grey}>{waiting}</Text>] : []),
    ...(briefings > 0 ? [<Text color={C.briefing}>{briefings}</Text>] : []),
  ]
}

/** A tab: its glyph, its label the press, and what waits there; or, with no label, its glyph the press, the cell each side with it, wide enough to tap. */
const drawTab = (d: Drawing, laid: LaidTab) => {
  const { Box, Text, Button } = d.els
  const { tab, label, isOn, cells } = laid
  const isBare = label === undefined
  const counts = drawTabCounts(d, laid)

  return (
    <Box
      key={`${tab.key}:box`}
      width={cells}
      flexShrink={0}
      paddingX={isBare ? undefined : 1}
      flexDirection="row"
      gap={isBare ? undefined : 1}
      backgroundColor={isOn ? C.tab : undefined}
    >
      {!isBare && <Text color={isOn ? tab.color : C.grey}>{tab.glyph}</Text>}
      <Button
        key={tab.key}
        plain
        dimColor={!isOn}
        label={label ?? ` ${tab.glyph} `}
        onPress={() => d.act.go(tab.to(d.scene))}
      />
      {isBare ? (
        <Box flexDirection="row" gap={1}>
          {counts}
        </Box>
      ) : (
        counts
      )}
    </Box>
  )
}

/** Inline, the board's own close at the right end of the tab row, wide enough to tap: on the phone the band, and its close, is not shown while the board is. */
const drawClose = (d: Drawing) => {
  if (d.isDock) {
    return undefined
  }

  const { Box, Button } = d.els

  return [
    <Box key="tabs:spare" flexGrow={1} />,
    <Button key="tabs:close" {...CLOSE} onPress={() => d.act.close()} />,
  ]
}

/** The tabs, the current one lit, each with what waits there, then inline the close, over their rule running on to the edge. */
const drawTabs = (d: Drawing) => {
  const { Box } = d.els
  const tabs = layTabs(d)
  const used = tabs.reduce((sum, tab) => sum + tab.cells, 0)

  return (
    <Box flexDirection="column">
      <Box flexDirection="row">
        {tabs.map(laid => drawTab(d, laid))}
        {drawClose(d)}
      </Box>
      <Box flexDirection="row">
        {tabs.map(({ tab, isOn, cells }) =>
          ruleUnder(d, `${tab.key}:rule`, cells, isOn ? tab.color : undefined),
        )}
        {ruleUnder(d, 'tabs:rule', Math.max(0, d.width - used))}
      </Box>
    </Box>
  )
}

const placeName = (scene: Scene, place: SitrepPlace) =>
  place.level === 'project' ? projectLabel(scene, place.project) : 'All projects'

/** The way back, one level up: anywhere but home and All projects, which have none. */
const backOf = (scene: Scene): Back | undefined => {
  if (isHome(scene) || scene.place.level === 'all') {
    return undefined
  }

  const above = up(scene, scene.place)

  return { label: `${GLYPH.up} ${placeName(scene, above)}`, to: above }
}

/** The blank row between parts of the board, and between the view and Ready to send inline. */
const GAP_ROWS = 1

/** The tabs' row and their rule. */
const TAB_ROWS = 2

/** The way back's row under the tab rule, blank where there is none. */
const BACK_ROWS = 1

/** The rows the header takes, the same everywhere: the tabs, their rule, and the way back's row. */
const HEADER_ROWS = TAB_ROWS + BACK_ROWS

/**
 * What tells the band where Claude Code seated the board
 * (hooks/draw/placement.tsx), in a cell of the column the board keeps free
 * beside the tabs, where it takes no room and covers nothing to press; none
 * where the surface draws no `Client`. Named `Client` for the engine to find
 * it, as in `drawBlock`.
 */
const drawPlacement = (d: Drawing, placement: PaneProps['placement']) => {
  if (!('Client' in d.els)) {
    return undefined
  }

  const { Box, Client } = d.els

  return (
    <Box key="placement:box" position="absolute" top={0} left={-1} width={1} height={1}>
      <Client key="placement" module="./placement.tsx" width={1} height={1} props={{ placement }} />
    </Box>
  )
}

/** The way back up, dim, at the left of its row, cut short to the board's width. */
const drawBack = (d: Drawing, back: Back) => {
  const { Button } = d.els
  const label = clipText(back.label, d.width)

  return <Button key="up" plain dimColor label={label} onPress={() => d.act.go(back.to)} />
}

/** The tabs over their rule, and under it the way back up, or a blank row where there is none. */
const drawHeader = (d: Drawing, placement: PaneProps['placement']) => {
  const { Box } = d.els

  return (
    <Box
      key="header"
      flexDirection="column"
      flexShrink={0}
      paddingBottom={d.back === undefined ? BACK_ROWS : undefined}
    >
      {drawTabs(d)}
      {d.back !== undefined && drawBack(d, d.back)}
      {drawPlacement(d, placement)}
    </Box>
  )
}

/** The view of where the board is looking. */
const drawPlace = (d: Drawing): Block[] => {
  const { Text } = d.els
  const { place } = d.scene

  switch (place.level) {
    case 'session': {
      const filed = filedAt(d.scene, place.session)

      return filed === undefined
        ? [{ key: 'reading', element: <Text color={C.grey}>{READING}</Text> }]
        : drawSessionView(d, filed)
    }
    case 'project':
      return drawProjectView(d, place.project)
    case 'all':
      return drawAllView(d)
  }
}

type PaneProps = Pick<RenderPropsOf['Pane'], 'bodyColumns' | 'placement' | 'scroll'>

/** The cells across the board's lines: the body, less the column kept free each side. */
const widthOf = (props: PaneProps) => props.bodyColumns - 2

/** The rows a docked board's tree is short of its window: the engine has nothing to scroll. */
const SPARE_ROWS = 1

/** The blank row closing a docked board's list, so its last line never meets Ready to send. */
const END_ROWS = 1

/** The most rows of a docked board's window Ready to send takes: under half, so the list keeps the most of it. */
const readyCap = (bodyRows: number) => Math.floor((bodyRows - 1) / 2)

type ClientTag = ElementTable<'terminal'>['Client']

/**
 * A block of the list, a blank row before it where it says, and what
 * measures it where the list is clipped. The tag is named `Client`: the
 * engine finds the module it draws by that tag in this file's source, and
 * misses it under any other name (checked with `claude plugin validate`).
 */
const drawBlock = (d: Drawing, { key, element, isSpaced }: Block, Client?: ClientTag) => {
  const { Box } = d.els

  return (
    <Box
      key={`block:${key}`}
      flexDirection="column"
      flexShrink={0}
      paddingTop={isSpaced ? GAP_ROWS : undefined}
    >
      {element}
      {Client !== undefined && (
        // In the column the board keeps free beside its lines, where it covers nothing to press.
        <Box position="absolute" top={0} bottom={0} left={-1} width={1}>
          <Client
            key={`measure:${key}`}
            module="./measure.tsx"
            width={1}
            height="100%"
            props={{ id: key }}
          />
        </Box>
      )}
    </Box>
  )
}

/**
 * A docked board: a tree a row shorter than the window, so the engine has
 * nothing to scroll and never moves it; the header, still; the list in the
 * rows between it and Ready to send, clipped, and shifted up by how far
 * down it stands; Ready to send under it, still. Its last row runs past the
 * tree, and still shows.
 */
const drawClipped = (
  d: Drawing,
  Client: ClientTag,
  blocks: readonly Block[],
  props: PaneProps,
  clip: Clip,
) => {
  const { Box } = d.els
  const { bodyRows } = props.scroll
  const ready = readyOf(d.scene, d.width, readyCap(bodyRows))
  const footRows = ready === undefined ? SPARE_ROWS : readyRows(ready)
  const listRows = bodyRows - HEADER_ROWS - footRows
  const list = [...blocks, { key: 'end', element: <Box height={END_ROWS} /> }]
  const top = clip({ place: d.scene.place, listRows, blocks: list })

  return (
    <Box flexDirection="column" height={bodyRows - SPARE_ROWS}>
      <Box flexShrink={0} paddingX={1}>
        {drawHeader(d, props.placement)}
      </Box>
      <Box flexDirection="column" flexShrink={0} height={listRows} overflow="hidden">
        <Box flexDirection="column" flexShrink={0} marginTop={-top} paddingX={1}>
          {list.map(block => drawBlock(d, block, Client))}
        </Box>
      </Box>
      {ready !== undefined && (
        <Box flexShrink={0} paddingX={1}>
          {drawReady(d, ready)}
        </Box>
      )}
    </Box>
  )
}

/** A board inline, or docked where nothing can measure it: the header and the view, then Ready to send, at the foot of a docked window the view leaves short. */
const drawFlowing = (d: Drawing, blocks: readonly Block[], props: PaneProps) => {
  const { Box } = d.els
  const ready = readyOf(d.scene, d.width)

  return (
    <Box
      flexDirection="column"
      paddingX={1}
      minHeight={d.isDock ? props.scroll.bodyRows : undefined}
    >
      {drawHeader(d, props.placement)}
      {blocks.map(block => drawBlock(d, block))}
      <Box flexGrow={1} minHeight={GAP_ROWS} />
      {ready !== undefined && drawReady(d, ready)}
    </Box>
  )
}

export const drawPane = (
  els: Els,
  surface: RenderSurface,
  act: Actions,
  props: PaneProps,
  scene: Scene | undefined,
  clip: Clip,
) => {
  const { Box, Text } = els

  if (scene === undefined) {
    return (
      <Box paddingX={1}>
        <Text color={C.soft} wrap="wrap">
          {NO_SESSION}
        </Text>
      </Box>
    )
  }

  const d: Drawing = {
    els,
    surface,
    act,
    scene,
    width: widthOf(props),
    isDock: props.placement === 'dock',
    back: backOf(scene),
  }
  const blocks = drawPlace(d)

  return d.isDock && 'Client' in els
    ? drawClipped(d, els.Client, blocks, props, clip)
    : drawFlowing(d, blocks, props)
}
