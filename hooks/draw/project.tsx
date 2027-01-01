/**
 * A project's view: its sessions, this one first, each with what it is
 * doing and what waits on Lee there, and under them its old sessions,
 * folded away until Lee opens them; every session's asks, and its
 * briefings, answered from here; and what its sessions put off, and what was
 * taken off that. Each ask, briefing and parked item names its session. A
 * session, old or not, opens its own view.
 */
import {
  ago,
  isLiveSession,
  type EndedSession,
  type Listing,
  type ProjectKey,
  type SessionSummary,
} from '../../core'
import { oldList, projectScope } from '../lists'
import { C, clip, GLYPH } from '../look'
import { askedIn, briefedIn, hereFirst, parkedIn, projectAt, takenOffIn } from '../places'
import { drawAsks } from './ask'
import { drawBriefings } from './briefing'
import {
  drawRight,
  heading,
  NONE_OPEN,
  rightCells,
  spaced,
  waitingContext,
  waitingRight,
  type Block,
  type Drawing,
  type Right,
} from './kit'
import { drawParked } from './parked'
import { drawPast } from './past'

/** What a session is doing, in a line: what is under way, else what is next, else what it is for. */
const doingOf = ({ now, next, summary }: SessionSummary) => {
  if (now.length > 0) {
    return now.join(' · ')
  }

  return next === undefined ? summary : `next: ${next}`
}

/** How a session's row is drawn: its block's key, whether it is closed, and what goes on its right. */
type SessionRow = { key: string; isClosed: boolean; right: Right }

/** The fewest cells a session's name leaves for what follows it on its row: the home mark, and an old session's `finished 1d`. */
const ROW_LEAST = 14

/** The cells of the home mark after a session's name, and the one before it. */
const HOME_CELLS = 2

/** A session's name, cut short to leave the home mark and the row's right their cells. */
const nameOf = (d: Drawing, { name }: SessionSummary, right: Right) =>
  clip(name, d.width - Math.max(ROW_LEAST, rightCells(right) + HOME_CELLS))

/** A session's row, as a block of its own: its name, the press that opens its view, dim once closed; what goes on its right; and what it is doing under it, faint once closed. */
const drawSession = (
  d: Drawing,
  project: ProjectKey,
  session: SessionSummary,
  { key, isClosed, right }: SessionRow,
): Block => {
  const { Box, Text, Button } = d.els
  const isHere = session.id === d.scene.session.id

  return {
    key,
    element: (
      <Box key={key} flexDirection="column">
        <Box flexDirection="row" gap={1}>
          <Box flexGrow={1} flexShrink={1} flexDirection="row" gap={1}>
            <Button
              key={`go:${session.id}`}
              plain
              dimColor={isClosed}
              label={nameOf(d, session, right)}
              onPress={() => d.act.go({ level: 'session', project, session: session.id })}
            />
            {isHere && <Text color={C.now}>{GLYPH.home}</Text>}
          </Box>
          {drawRight(d, right)}
        </Box>
        <Box flexDirection="row" gap={1}>
          <Text color={C.faint}>{GLYPH.last}</Text>
          <Box flexGrow={1} flexShrink={1}>
            <Text color={isClosed ? C.faint : C.soft} wrap="truncate-end">
              {doingOf(session)}
            </Text>
          </Box>
        </Box>
      </Box>
    ),
  }
}

/**
 * What goes on a current session's right: how many asks and briefings wait
 * on Lee there, after `finished ·` where it is finished, though the window
 * holding it keeps it among the current; else, closed, why.
 */
const rightOf = (session: SessionSummary): Right => {
  const waiting = waitingRight(session)

  if (session.isFinished) {
    return [{ text: waiting.length === 0 ? 'finished' : 'finished ·', color: C.faint }, ...waiting]
  }

  return waiting.length > 0 || session.isOpen ? waiting : [{ text: 'closed', color: C.faint }]
}

/** A current session's row: dim once it is not live (`isLiveSession`), and what goes on its right. */
const drawCurrent = (d: Drawing, project: ProjectKey, session: SessionSummary) =>
  drawSession(d, project, session, {
    key: `sess:${session.id}`,
    isClosed: !isLiveSession(session),
    right: rightOf(session),
  })

/** When an old session ended, as its row's right says it: `finished 1d`, else `idle 8d`, since it last changed. */
const endedWords = (now: number, { isFinished, endedAt }: EndedSession) =>
  `${isFinished ? 'finished' : 'idle'} ${ago(now, endedAt)}`

/** An old session's row, closed whatever window still holds it, as it no longer shows among the current: when it ended on its right. */
const drawOld = (d: Drawing, project: ProjectKey, session: EndedSession) =>
  drawSession(d, project, session, {
    key: `ended:${session.id}`,
    isClosed: true,
    right: [{ text: endedWords(d.scene.now, session), color: C.grey }],
  })

/** A project's old sessions: their press, and those it shows once opened; nothing while they are not carried yet, so no count shows short. */
const drawOldSessions = (d: Drawing, key: ProjectKey, old: Listing<EndedSession> | undefined) =>
  old === undefined
    ? []
    : drawPast(d, {
        list: oldList(projectScope(key)),
        listing: old,
        draw: session => drawOld(d, key, session),
        folding: { show: 'show old sessions', hide: 'hide old sessions' },
      })

/** How many of a project's sessions are open, as SESSIONS' heading says it: none open where it lists none, a project holding only what is parked. */
const openWords = (open: number, count: number) =>
  count === 0 ? NONE_OPEN : `${open} of ${count} open`

/** SESSIONS' heading, then each session, then its old sessions, a blank row between each and the next. */
const drawSessions = (
  d: Drawing,
  key: ProjectKey,
  sessions: readonly SessionSummary[],
  open: number,
  old: Listing<EndedSession> | undefined,
) => [
  {
    key: 'sessions',
    element: heading(d, 'SESSIONS', C.sessions, openWords(open, sessions.length)),
  },
  ...spaced(
    ...sessions.map(session => [drawCurrent(d, key, session)]),
    drawOldSessions(d, key, old),
  ),
]

/** The view's sections, a blank row between each and the next. */
export const drawProjectView = (d: Drawing, key: ProjectKey): Block[] => {
  const { summary, old } = projectAt(d.scene, key)

  return spaced(
    [
      {
        key: 'context',
        element: waitingContext(d, summary.name, summary),
      },
    ],
    drawSessions(d, key, hereFirst(d.scene, summary.sessions), summary.open, old),
    drawAsks(d, askedIn(d.scene, key), {
      waiting: summary.waiting,
      briefings: summary.briefings,
      snoozed: summary.snoozed,
      isHome: key === d.scene.here,
      isNamed: true,
    }),
    drawBriefings(d, briefedIn(d.scene, key), true),
    drawParked(d, key, { parked: parkedIn(d.scene, key), taken: takenOffIn(d.scene, key) }),
  )
}
