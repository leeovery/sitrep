/**
 * What the board and the band are drawn from, as plain data: the held
 * session, the sessions around it as last read, the window's own state, and
 * the time. Read inside a render hook, each read subscribes the drawing, so
 * a write draws it again.
 */
import type { Timer } from 'claude-code'
import {
  closingReply,
  heldSnooze,
  isOpen,
  resolvedItems,
  type Ask,
  type Filed,
  type FolderKey,
  type ProjectKey,
  type Session,
} from '../core'
import type {
  SitrepAnswering,
  SitrepInFlight,
  SitrepPane,
  SitrepPlace,
  SitrepPulse,
  SitrepQueued,
  SitrepScroll,
  SitrepSent,
  SitrepSnooze,
} from '../types'
import { hereOf, sessionOf, type KeptProject } from './board'
import { logFailure, type Host } from './host'
import { C, pulseOf } from './look'

/** How long an ask Lee's send closed stays in its place, ticked, before it folds into the count. */
export const LINGER_MS = 8_000

/** How often the board is drawn again for the time alone, so its ages move on. */
export const TICK_MS = 30_000

export type Scene = {
  /** The held session. */
  session: Session
  /** The project the held session is filed under. */
  here: ProjectKey
  /** The folder the held session's files are in, which every ref the window keeps names. */
  folder: FolderKey
  /** Where the board is looking: this session, unless Lee went elsewhere. */
  place: SitrepPlace
  /** The projects around the held session, as last read. */
  projects: readonly KeptProject[]
  /** The other sessions the board draws in full, by id. */
  others: ReadonlyMap<string, Filed>
  /** Ready to send: every session's replies, and the comments on no item, in the order queued. */
  queue: readonly SitrepQueued[]
  /** The messages on their way to Claude, in the order claimed: sends of Lee's, their replies frozen in the queue, or the inbox's. */
  inFlight: readonly SitrepInFlight[]
  /** Whether Lee stopped Claude's turn and Claude Code refuses the window's prompts until his input. */
  isStopped: boolean
  sent: readonly SitrepSent[]
  pane: SitrepPane
  /** How far down the docked board's list stands, at the place it was moved at. */
  scroll: SitrepScroll | null
  /** What Lee is writing in the prompt box, to an item or on none, as `$.state` holds it: whether it still stands is `answeringIn`'s to say. */
  answering: SitrepAnswering | null
  pulse: SitrepPulse
  flash: number
  /** Snooze's choices as the app set them. */
  snooze: SitrepSnooze
  now: number
}

let ticking: Timer | undefined

/** The scene as it stands; undefined while no session is held. */
export const sceneOf = async (host: Host): Promise<Scene | undefined> => {
  const [
    board,
    held,
    projects,
    others,
    queue,
    inFlight,
    isStopped,
    sent,
    pane,
    scroll,
    answering,
    pulse,
    flash,
    snooze,
    now,
  ] = await Promise.all([
    host.state.board.read(),
    host.state.attachment.read(),
    host.state.projects.read(),
    host.state.others.read(),
    host.state.queue.read(),
    host.state.inFlight.read(),
    host.state.stopped.read(),
    host.state.sent.read(),
    host.state.pane.read(),
    host.state.scroll.read(),
    host.state.answering.read(),
    host.state.pulse.read(),
    host.state.flash.read(),
    host.state.snooze.read(),
    host.clock.now(),
    // Read only so the drawing is subscribed to it: a tick draws the scene again.
    host.state.tick.read(),
  ])

  if (board === null || held === null) {
    return undefined
  }

  return {
    session: sessionOf(board),
    here: hereOf(held, board),
    folder: held.project,
    place: pane.place ?? { level: 'session', project: held.project, session: held.session },
    projects,
    others: new Map(
      others.map(({ project, board: other }) => [other.id, { project, session: sessionOf(other) }]),
    ),
    queue,
    inFlight,
    isStopped,
    sent,
    pane,
    scroll,
    answering,
    pulse,
    flash,
    snooze: heldSnooze(snooze),
    now,
  }
}

/** Whether the scene stands, read without the rest of it, so a drawing that needs no more is not drawn again at every tick. */
export const hasScene = async (host: Host) => {
  const [board, held] = await Promise.all([
    host.state.board.read(),
    host.state.attachment.read(),
  ])

  return board !== null && held !== null
}

/** The held session, as the board in `$.state` has it. */
export const heldSession = async (host: Host) => {
  const board = await host.state.board.read()

  return board === null ? undefined : sessionOf(board)
}

const tick = (host: Host) => () =>
  void host.state.tick.update(count => count + 1).catch(logFailure(host, 'the tick'))

/** Draws the scene again every so often, so its ages move on; a window started again keeps one tick. */
export const tickEvery = (host: Host) => {
  ticking?.cancel()
  ticking = host.clock.every(TICK_MS, tick(host))
}

/** Draws the scene again once `ms` have passed. */
export const tickAfter = (host: Host, ms: number) => host.clock.after(ms, tick(host))

/** An ask a reply of Lee's just closed. One Claude resolved after Lee commented was closed by Claude, and does not linger. */
const isLingering = (ask: Ask, now: number) =>
  closingReply(ask) !== undefined && ask.closedAt !== undefined && now - ask.closedAt < LINGER_MS

/** Asks: the open asks, and those Lee's send just closed, the newest first. */
export const shownAsks = (session: Session, now: number) =>
  session.asks.filter(ask => isOpen(ask) || isLingering(ask, now)).reverse()

/** What Resolved lists: the asks closed earlier than that, ignored ones aside, and the briefings closed, however each was, the newest closed first. */
export const resolvedEarlier = (session: Session, now: number) =>
  resolvedItems(session).filter(item => item.type !== 'ask' || !isLingering(item, now))

/** Whether an ask is one of those pulsing as new; with no ask, whether any is. Only the held session's asks pulse. */
export const isPulsing = ({ pulse, session }: Scene, ask?: Ask) =>
  pulse.frames > 0 &&
  (ask === undefined || (pulse.asks.includes(ask.id) && session.asks.includes(ask)))

/** An ask's ● as it stands in the pulse; with no ask, the ● any new ask pulses. */
export const askMark = (scene: Scene, ask?: Ask) =>
  pulseOf(isPulsing(scene, ask) ? scene.pulse.frames : 0)

/** The ● beside the count of asks `waiting`: grey while none waits or pulses. */
export const countMark = (scene: Scene, waiting: number) => {
  const mark = askMark(scene)

  return waiting > 0 || isPulsing(scene) ? mark : { ...mark, color: C.grey }
}
