/**
 * The board as a tree, with this session as home: a session sits in its
 * project, and every project under All projects. Home and All projects are
 * the tabs; anywhere else is also a step back up. Also what each place
 * shows: its sessions, its old sessions, its asks, its briefings, what is
 * parked in its project, and what was taken off its project's Parked.
 */
import {
  allProjects,
  brief,
  compareText,
  newestOpened,
  NOTHING_PARKED,
  parkedBy,
  pickedUpTo,
  projectParked,
  projectTakenOff,
  reaches,
  snoozedUntilIn,
  summariseProject,
  takenOffBy,
  waitingBriefings,
  waitsOnLee,
  type Ask,
  type Briefing,
  type Filed,
  type Item,
  type Listing,
  type Parked,
  type Parking,
  type ProjectKey,
  type ProjectParked,
  type Session,
  type SessionBrief,
} from '../core'
import type { SessionKey, SitrepPlace, SitrepSessionRef } from '../types'
import type { KeptProject } from './board'
import { shownAsks, type Scene } from './scene'

/** A session as a view draws it: by the project it shows it in, which a press keeps by its folder (actions.ts). */
type DrawnRef = SitrepSessionRef<ProjectKey>

/** A place a view draws a way to: a session as it shows it, a project, or every project. */
type DrawnPlace = SitrepPlace<ProjectKey>

/** A project's view, whichever key a session place has. */
type ProjectLevel = Extract<SitrepPlace, { level: 'project' }>

/** Every project's view, All projects. */
type EveryLevel = Extract<SitrepPlace, { level: 'all' }>

export const EVERY_PROJECT: EveryLevel = { level: 'all' }

/**
 * An ask a view lists: the session it is on, that session's name and
 * whether it is finished, where nothing waits on Lee, and when the ask
 * wakes while Lee has it snoozed.
 */
export type AskedAt = {
  at: DrawnRef
  name: string
  isFinished: boolean
  ask: Ask
  snoozedUntil?: number
}

/**
 * A briefing a view lists, none in a finished session, where none waits: the
 * session it is on, that session's name, and when it wakes while Lee's
 * snooze of that session holds.
 */
export type BriefingAt = { at: DrawnRef; name: string; briefing: Briefing; snoozedUntil?: number }

/** What a view lists that may be snoozed: an ask or a briefing, each where it is. */
type Listed = AskedAt | BriefingAt

const isAsleep = <T extends Listed>(listed: T): listed is T & { snoozedUntil: number } =>
  listed.snoozedUntil !== undefined

/** The time a view orders what it lists by: an ask's posting, and a briefing's last opening, as `newestOpened` has it. */
const listedFrom = (listed: Listed) =>
  'ask' in listed ? listed.ask.at : listed.briefing.openedAt

/** Asks or briefings as a view lists them: those not snoozed in the order given, then those snoozed, the soonest to wake first, then the newest, then by session. */
const snoozedLast = <T extends Listed>(listed: readonly T[]): T[] => [
  ...listed.filter(each => !isAsleep(each)),
  ...listed
    .filter(isAsleep)
    .sort(
      (a, b) =>
        a.snoozedUntil - b.snoozedUntil ||
        listedFrom(b) - listedFrom(a) ||
        compareText(a.at.session, b.at.session),
    ),
]

/** Something a view lists as parked, the session that parked it, and that session's name. */
export type ParkedAt = { at: DrawnRef; name: string; parked: Parked }

/** Something a view lists as taken off Parked, as it lists what is parked, and the name of the session a pick-up of it went to, where that is known. */
export type TakenAt = ParkedAt & { pickedUpBy?: string }

/**
 * An item's address on the board, wherever it shows: its session's id, then
 * its own, since a project's view and Ready to send list several sessions'
 * items, and two sessions' items may share an id. What opens it, and its
 * buttons' keys (`pick:<session>:<item>`), are made from it.
 */
export const itemKey = (session: string, item: string) => `${session}:${item}`

/** An item's address read back into its session's id and its own; undefined for an item named by its own id alone. */
export const addressed = (key: string) => {
  const at = key.indexOf(':')

  return at === -1 ? undefined : { session: key.slice(0, at), item: key.slice(at + 1) }
}

/** This session: the held session, the board's home. */
export const homeOf = ({ here, session }: Pick<Scene, 'here' | 'session'>): DrawnPlace => ({
  level: 'session',
  project: here,
  session: session.id,
})

export const projectPlace = (project: ProjectKey): ProjectLevel => ({ level: 'project', project })

const keyOf = (place: SitrepPlace<SessionKey>) => {
  switch (place.level) {
    case 'session':
      return place.session
    case 'project':
      return place.project
    case 'all':
      return ''
  }
}

export const samePlace = (a: SitrepPlace<SessionKey>, b: SitrepPlace<SessionKey>) =>
  a.level === b.level && keyOf(a) === keyOf(b)

/** The key of the project a session is filed under, as the board read it: the held session's, or another's it read in full or in brief; undefined for one it has not read. */
export const projectOf = (scene: Scene, session: string) =>
  filedAt(scene, session)?.project ??
  scene.projects.find(project => project.sessions.some(each => each.id === session))?.key

/** One step up the tree: a session's project, the one it is filed under, then every project; from a session the board has not read, every project. */
export const up = (scene: Scene, place: SitrepPlace): ProjectLevel | EveryLevel => {
  const project = place.level === 'session' ? projectOf(scene, place.session) : undefined

  return project === undefined ? EVERY_PROJECT : projectPlace(project)
}

/** Whether the board is home, on this session. */
export const isHome = (scene: Scene) => samePlace(scene.place, homeOf(scene))

/** A session the board can draw in full: the held one, or another it read. */
export const filedAt = (scene: Scene, session: string): Filed | undefined =>
  session === scene.session.id
    ? { project: scene.here, session: scene.session }
    : scene.others.get(session)

/** Another session as its project's views read it, in brief: its open asks among what it holds. */
export const briefOf = (scene: Scene, session: string): SessionBrief | undefined =>
  scene.projects.flatMap(project => project.sessions).find(brief => brief.id === session)

/** Whether the board read a session as finished, in full or in brief; one it has not read, as not. */
const isFinishedAt = (scene: Scene, session: string) => {
  const filed = filedAt(scene, session)

  return filed === undefined
    ? briefOf(scene, session)?.isFinished === true
    : filed.session.finished !== undefined
}

/** Whether a reply can reach an item of `session` from this window, the session as the board reads it: core's rule (`reaches`), bound to the scene. */
export const canReach = (scene: Scene, session: string, item: Item) =>
  reaches(scene.session.id, { id: session, isFinished: isFinishedAt(scene, session) }, item)

/**
 * How many of a session's asks wait on Lee in this window's views: as the
 * session counts them; finished, those a reply still reaches, which are the
 * held session's open asks, each waiting on Lee as its buttons say, no
 * snooze holding in a finished session.
 */
export const waitingAt = (scene: Scene, session: Session) =>
  session.finished === undefined
    ? session.waiting
    : session.asks.filter(ask => waitsOnLee(ask) && canReach(scene, session.id, ask)).length

/** How many of this session's asks wait on Lee, as every count of this window's says (`waitingAt`): its band, its tabs and its views. */
export const waitingHere = (scene: Scene) => waitingAt(scene, scene.session)

/** How many of this session's briefings wait on Lee. */
export const briefingsHere = (scene: Scene) => waitingBriefings(scene.session).length

/** Sessions in the order given, but the held one first. */
export const hereFirst = <T extends { id: string }>(scene: Scene, sessions: readonly T[]) => [
  ...sessions.filter(session => session.id === scene.session.id),
  ...sessions.filter(session => session.id !== scene.session.id),
]

/** The projects read: the held session's first. */
const keysRead = (scene: Scene) => [
  ...new Set([scene.here, ...scene.projects.map(project => project.key)]),
]

/** A project as the look around last read it. */
const projectRead = (scene: Scene, key: ProjectKey) =>
  scene.projects.find(project => project.key === key)

/** A project's current sessions in brief, the held one among them where it is filed, its asks waiting as this window's views count them. */
const briefsIn = (scene: Scene, key: ProjectKey): SessionBrief[] => [
  ...(key === scene.here
    ? [{ ...brief(scene.session), waiting: waitingAt(scene, scene.session) }]
    : []),
  ...(projectRead(scene, key)?.sessions ?? []),
]

/** A parked item of a session the board does not have in full, as the look read it in its project's Parked, whichever project that is; undefined where it read it in none. */
export const parkedOf = (scene: Scene, session: string, item: string) =>
  scene.projects
    .flatMap(project => project.parked ?? [])
    .find(each => each.session === session && each.id === item)

/** Parked items as the pane lists them, the newest first: the reverse of the order Claude's board text gives. */
const newestParked = (key: ProjectKey, parked: readonly ProjectParked[]): ParkedAt[] =>
  projectParked(parked)
    .reverse()
    .map(({ session, name, ...each }) => ({ at: { project: key, session }, name, parked: each }))

/** Everything parked in a project, the newest first, from every session filed under it, finished and idle ones included, each naming its session by name. */
export const parkedIn = (scene: Scene, key: ProjectKey): ParkedAt[] => {
  const held = key === scene.here ? parkedBy(scene.session) : []
  const around = (projectRead(scene, key)?.parked ?? []).filter(
    each => each.session !== scene.session.id,
  )

  return newestParked(key, [...held, ...around])
}

/** The name of the session a pick-up in a project's list went to, by its id, wherever it is filed: the held session's as it stands, another's as the look read it, among the project's own sessions or the pickers filed elsewhere; none where the look carried no name for it. */
const nameIn = (scene: Scene, key: ProjectKey, id: string) => {
  const read = projectRead(scene, key)

  return id === scene.session.id
    ? scene.session.status.name
    : (read?.names?.[id] ?? read?.pickers?.[id])
}

/** Items taken off a project's Parked as a view lists them, each pick-up naming the session it went to, where its line says which. */
const takenOffAt = (scene: Scene, key: ProjectKey, taken: readonly ProjectParked[]): TakenAt[] =>
  taken.map(({ session, name, ...parked }) => {
    const to = pickedUpTo(parked)

    return {
      at: { project: key, session },
      name,
      parked,
      pickedUpBy: to === undefined ? undefined : nameIn(scene, key, to),
    }
  })

/** Whether the look filed a session under a project as one around: its `names` are the project's own sessions, the held one aside. */
const isFiledAround = (read: KeptProject | undefined, id: string) =>
  read?.names?.[id] !== undefined

/**
 * What the look carried of a project's past for its views; none where it
 * filed the held session under the project as one around: a look from
 * before the window took that session up, whose lists, carried only in
 * part, would count it twice, or list it among the old.
 */
const pastRead = (scene: Scene, key: ProjectKey) => {
  const read = projectRead(scene, key)

  return isFiledAround(read, scene.session.id) ? undefined : read
}

/**
 * A project's list of the board's past as its views draw it: the held
 * session's whole, where it is the project's, among what the look carried of
 * the others', `order`ed, and counting both; none until the look carries it.
 */
const withHeld = <T>(
  held: readonly T[],
  around: Listing<T> | undefined,
  order: (all: readonly T[]) => T[],
): Listing<T> | undefined =>
  around === undefined
    ? undefined
    : { entries: order([...held, ...around.entries]), count: held.length + around.count }

/** What was taken off a project's Parked, the newest taken off first, from every session filed under it, finished and idle ones included; none until the look carries it. */
export const takenOffIn = (scene: Scene, key: ProjectKey): Listing<TakenAt> | undefined => {
  const held = key === scene.here ? takenOffBy(scene.session) : []
  const taken = withHeld(held, pastRead(scene, key)?.takenOff, projectTakenOff)

  return taken && { ...taken, entries: takenOffAt(scene, key, taken.entries) }
}

/** What is parked in a project as the board has it: the look carries the items, not the times of the sessions holding them. */
const parkingIn = (scene: Scene, key: ProjectKey): Parking => ({
  ...NOTHING_PARKED,
  parked: parkedIn(scene, key).length,
})

/**
 * A project in brief: its current sessions, what is parked in it, and its
 * name, as its sessions read now name it; with none current, as the look
 * read it.
 */
const summaryIn = (scene: Scene, key: ProjectKey) => {
  const sessions = briefsIn(scene, key)
  const summary = summariseProject(key, sessions, parkingIn(scene, key))

  return sessions.length > 0 ? summary : { ...summary, name: projectRead(scene, key)?.name ?? key }
}

/** A project as its view draws it: its sessions in brief, counting what is parked in it, and its old sessions as the look carries them for its view, none until it does. */
export const projectAt = (scene: Scene, key: ProjectKey) => ({
  summary: summaryIn(scene, key),
  old: pastRead(scene, key)?.old,
})

/** The name the board gives a project, as its sessions read now name it. */
export const projectLabel = (scene: Scene, key: ProjectKey) => summaryIn(scene, key).name

/** Every project read, ordered and folded as All projects shows them. */
export const everyProject = (scene: Scene) =>
  allProjects(
    keysRead(scene).map(key => summaryIn(scene, key)),
    scene.here,
  )

/** How many asks wait on Lee in every other session, in every project. */
export const waitingElsewhere = (scene: Scene) =>
  scene.projects
    .flatMap(project => project.sessions)
    .reduce((sum, session) => sum + session.waiting, 0)

/** How many briefings wait on Lee in every session, this one among them, in every project. */
export const briefingsEverywhere = (scene: Scene) =>
  scene.projects
    .flatMap(project => project.sessions)
    .reduce((sum, session) => sum + session.briefings, briefingsHere(scene))

const refOf = ({ project, session }: Filed): DrawnRef => ({ project, session: session.id })

/** An ask as a view lists it, with when it wakes where it is snoozed in its session. */
const askedAt = (
  at: DrawnRef,
  session: { name: string; isFinished: boolean },
  ask: Ask,
): AskedAt => {
  const snoozedUntil = snoozedUntilIn(session, ask)

  return {
    at,
    name: session.name,
    isFinished: session.isFinished,
    ask,
    ...(snoozedUntil === undefined ? {} : { snoozedUntil }),
  }
}

/** A session's Asks: its open asks, and those Lee's send just closed, the newest first; then those snoozed. */
export const askedOf = (scene: Scene, filed: Filed): AskedAt[] => {
  const session = {
    name: filed.session.status.name,
    isFinished: filed.session.finished !== undefined,
  }

  return snoozedLast(
    shownAsks(filed.session, scene.now).map(ask => askedAt(refOf(filed), session, ask)),
  )
}

/** A session's asks as its project's Asks lists them: as its own view does where the board has it in full, else its open asks. */
const briefAsked = (scene: Scene, key: ProjectKey, session: SessionBrief): AskedAt[] => {
  const filed = filedAt(scene, session.id)

  return filed === undefined
    ? [...session.asks]
        .reverse()
        .map(ask => askedAt({ project: key, session: session.id }, session, ask))
    : askedOf(scene, filed)
}

/** Asks or briefings the newest first; of the same moment, this session's first, then the rest by session. */
const newestFirst = (scene: Scene) => {
  const isHere = (listed: Listed) => Number(listed.at.session === scene.session.id)

  return (a: Listed, b: Listed) =>
    listedFrom(b) - listedFrom(a) || isHere(b) - isHere(a) || compareText(a.at.session, b.at.session)
}

/** A project's Asks: every current session's asks, the newest first; then those snoozed. */
export const askedIn = (scene: Scene, key: ProjectKey): AskedAt[] =>
  snoozedLast(
    briefsIn(scene, key)
      .flatMap(session => briefAsked(scene, key, session))
      .sort(newestFirst(scene)),
  )

/** A session's briefings still open, the newest opened first, as its row's lines are: one his Brief me is on its way to among them; none once it is finished. */
const briefingsListed = (project: ProjectKey, session: SessionBrief): BriefingAt[] =>
  session.isFinished
    ? []
    : [...session.briefingItems].sort(newestOpened).map(briefing => ({
        at: { project, session: session.id },
        name: session.name,
        briefing,
        snoozedUntil: snoozedUntilIn(session, briefing),
      }))

/** A session's Briefings: its briefings still open, the newest first; then those snoozed with it. */
export const briefingsOf = ({ project, session }: Filed): BriefingAt[] =>
  snoozedLast(briefingsListed(project, brief(session)))

/** A project's Briefings: every current session's, the newest first; then those snoozed. */
export const briefingsIn = (scene: Scene, key: ProjectKey): BriefingAt[] =>
  snoozedLast(
    briefsIn(scene, key)
      .flatMap(session => briefingsListed(key, session))
      .sort(newestFirst(scene)),
  )

/** A session's Parked: what it parked, the newest first, then what the project's other sessions parked, as the project's view lists it. */
export const parkedAt = (scene: Scene, filed: Filed): ParkedAt[] => [
  ...newestParked(filed.project, parkedBy(filed.session)),
  ...parkedIn(scene, filed.project).filter(({ at }) => at.session !== filed.session.id),
]

/** A session's name, with its project's where the board's own project is another. */
export const sessionLabel = (scene: Scene, filed: Filed) =>
  filed.project === scene.here
    ? filed.session.status.name
    : `${filed.session.status.name} · ${filed.session.project}`
