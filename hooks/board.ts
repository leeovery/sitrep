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
  SitrepItem,
  SitrepOther,
  SitrepProject,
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

/** The projects as last read, as `$.state` holds them, their sessions' asks in this build's shapes. */
export const keptProjects = (projects: SitrepProject[]) =>
  projects.some(project => project.sessions.some(session => session.asks.some(isOlder)))
    ? projects.map(project => ({
        ...project,
        sessions: project.sessions.map(session => ({ ...session, asks: session.asks.map(keptAsk) })),
      }))
    : projects

/** The key of the project the held session is filed under, as its board says; with a board of another session, or one from a load before moves, which filed it under its folder, its folder's. */
export const hereOf = (held: SitrepAttachment, board: SitrepBoard | null): ProjectKey =>
  (board?.id === held.session ? board.filedUnder : undefined) ?? projectOfFolder(held.project)
