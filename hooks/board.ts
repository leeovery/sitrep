/**
 * A folded session as `$.state` holds it, for drawing. `$.state` holds JSON
 * data, which keeps no Map or Set, so the board carries the session's map of
 * items and set of ids as lists, and drawing rebuilds them.
 */
import { ITEM_TYPES, projectOfFolder, wantsIn, type ProjectKey, type Session } from '../core'
import type {
  SitrepAsk,
  SitrepAttachment,
  SitrepBoard,
  SitrepBrief,
  SitrepEndedSession,
  SitrepItem,
  SitrepListing,
  SitrepOther,
  SitrepProject,
  SitrepSummary,
} from '../types'

/**
 * A folded session as the board `$.state` holds, each window's state and
 * what it sends left out: nothing the mod draws reads them, the replies sent
 * showing on their items, and a window working changes its state up to
 * once a second, which would rewrite the board and redraw every pane that
 * watches the session.
 */
export const boardOf = (session: Session): SitrepBoard => ({
  ...session,
  log: [],
  presence: session.presence.map(({ state, sending, ...presence }) => presence),
  items: [...session.items.values()],
  ids: [...session.ids],
})

/** Whether an item is of a type today's board knows: a board an older load saved can hold notes, gone since (17 November 2026). */
const isKnown = (item: SitrepItem) => (ITEM_TYPES as readonly string[]).includes(item.type)

/** The session a board holds, its map of items and set of ids rebuilt, and its history and its briefings, which a board an older load saved lacks: what drawing reads. */
export const sessionOf = ({ log, filedUnder, ...held }: SitrepBoard): Session => ({
  ...held,
  history: held.history ?? [],
  briefings: held.briefings ?? [],
  items: new Map(held.items.filter(isKnown).map(item => [item.id, item])),
  ids: new Set(held.ids),
})

/**
 * An ask as `$.state` holds it. A load from before multi-choice asks (1
 * December 2026) kept a single choice wanting `choice`, and the option it
 * recommends as text; across a /reload-plugins its boards stay there until
 * the window's first look.
 */
type HeldAsk = Omit<SitrepAsk, 'wants' | 'recommended'> & {
  wants: string
  recommended?: string | string[]
}

/** Whether an item is an ask held in the shapes of a load from before multi-choice asks. */
const isOlder = (item: SitrepItem) => {
  if (item.type !== 'ask') {
    return false
  }

  const { wants, recommended }: HeldAsk = item

  return wantsIn(wants) !== wants || typeof recommended === 'string'
}

/** An ask in this build's shapes, read as a line is: `choice` as single, and a recommended option a list of one. */
const keptAsk = (ask: SitrepAsk): SitrepAsk => {
  const { wants, recommended }: HeldAsk = ask

  return {
    ...ask,
    wants: wantsIn(wants) ?? ask.wants,
    ...(typeof recommended === 'string' ? { recommended: [recommended] } : {}),
  }
}

const keptItem = (item: SitrepItem) => (item.type === 'ask' ? keptAsk(item) : item)

/** Whether a board holds an ask in the shapes of a load from before multi-choice asks. */
const hasOlder = (board: SitrepBoard) => board.asks.some(isOlder) || board.items.some(isOlder)

/** A board as `$.state` holds it, in this build's shapes: itself, unless a load from before multi-choice asks kept it. */
const keptBoard = (board: SitrepBoard): SitrepBoard =>
  hasOlder(board)
    ? { ...board, asks: board.asks.map(keptAsk), items: board.items.map(keptItem) }
    : board

/** The held session's board as `$.state` holds it, in this build's shapes, as every reader of it sees it. */
export const keptHeld = (board: SitrepBoard | null) => (board === null ? null : keptBoard(board))

/** The other sessions the board draws in full, as `$.state` holds them, in this build's shapes. */
export const keptOthers = (others: SitrepOther[]) =>
  others.some(other => hasOlder(other.board))
    ? others.map(other => ({ ...other, board: keptBoard(other.board) }))
    : others

/** A session in brief, its briefings counted. */
type Counted<T extends SitrepSummary> = T & Required<Pick<SitrepSummary, 'briefings' | 'unbriefed'>>

/** A current session of a project's in brief, its briefings counted and listed. */
type KeptBrief = Counted<SitrepBrief> & Required<Pick<SitrepBrief, 'briefingItems'>>

/** A project as every reader of it sees it: its sessions, old ones among them, their briefings counted, and its current ones' listed. */
export type KeptProject = Omit<SitrepProject, 'sessions' | 'old'> & {
  sessions: KeptBrief[]
  old?: SitrepListing<Counted<SitrepEndedSession>>
}

const isCounted = <T extends SitrepSummary>(session: T): session is Counted<T> =>
  session.briefings !== undefined && session.unbriefed !== undefined

/** A session in brief, its briefings counted: none in one a load from before briefings kept, which read none. */
const counted = <T extends SitrepSummary>(session: T): Counted<T> => ({
  ...session,
  briefings: session.briefings ?? 0,
  unbriefed: session.unbriefed ?? 0,
})

const isKeptBrief = (session: SitrepBrief): session is KeptBrief =>
  isCounted(session) && session.briefingItems !== undefined && !session.asks.some(isOlder)

/** Whether a project is held in this build's shapes: no ask of an older load's, and every session's briefings counted, and its current ones' listed. */
const isKept = (project: SitrepProject): project is KeptProject =>
  project.sessions.every(isKeptBrief) &&
  (project.old?.entries ?? []).every(isCounted)

const keptProject = ({ old, ...project }: SitrepProject): KeptProject => ({
  ...project,
  sessions: project.sessions.map(session => ({
    ...counted(session),
    asks: session.asks.map(keptAsk),
    briefingItems: session.briefingItems ?? [],
  })),
  ...(old === undefined ? {} : { old: { ...old, entries: old.entries.map(counted) } }),
})

/** The projects as last read, as `$.state` holds them, in this build's shapes: their sessions' asks, their counts of briefings, and their briefings. */
export const keptProjects = (projects: SitrepProject[]): KeptProject[] =>
  projects.every(isKept) ? projects : projects.map(keptProject)

/** The key of the project the held session is filed under, as its board says; with a board of another session, or one from a load before moves, which filed it under its folder, its folder's. */
export const hereOf = (held: SitrepAttachment, board: SitrepBoard | null): ProjectKey =>
  (board?.id === held.session ? board.filedUnder : undefined) ?? projectOfFolder(held.project)
