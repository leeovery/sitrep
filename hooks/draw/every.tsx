/**
 * All projects: this project first, then the busiest, each with its open
 * sessions hung from it as a tree. Those with nothing open, waiting or
 * parked fold into one line at the bottom.
 */
import {
  isLiveSession,
  type ProjectKey,
  type ProjectSummary,
  type SessionSummary,
} from '../../core'
import { C, clip, counted, GLYPH } from '../look'
import { everyProject, hereFirst, projectPlace } from '../places'
import {
  context,
  drawRight,
  heading,
  NONE_OPEN,
  rightCells,
  spaced,
  waitingParts,
  waitingRight,
  type Block,
  type Drawing,
} from './kit'

type Summary = ProjectSummary<ProjectKey>

const total = (projects: readonly Summary[], count: (project: Summary) => number) =>
  projects.reduce((sum, project) => sum + count(project), 0)

/** The cells a session's row gives up to the tree it hangs in, its glyph and the one after. */
const TREE_CELLS = 2

const drawSession = (d: Drawing, project: ProjectKey, session: SessionSummary) => {
  const { Box, Text, Button } = d.els
  const isHere = session.id === d.scene.session.id
  const right = waitingRight(session)
  const room = d.width - TREE_CELLS - rightCells(right) - (isHere ? 1 + GLYPH.home.length : 0)

  return (
    <Box key={`allsess:${session.id}`} flexDirection="row" gap={1}>
      <Box flexGrow={1} flexShrink={1} flexDirection="row" gap={1}>
        <Button
          key={`go:${session.id}`}
          plain
          label={clip(session.name, room)}
          onPress={() => d.act.go({ level: 'session', project, session: session.id })}
        />
        {isHere && <Text color={C.now}>{GLYPH.home}</Text>}
      </Box>
      {drawRight(d, right)}
    </Box>
  )
}

/** A project's parked count after its line saying no session is open, its mark in the parked purple. */
const drawParked = (d: Drawing, project: Summary) => {
  const { Text } = d.els

  return (
    <Text>
      {' · '}
      <Text color={C.parked}>{GLYPH.parked}</Text>
      {` ${project.parked} parked`}
    </Text>
  )
}

/** What hangs from a project: its open sessions, or a line saying none is. */
const branchesOf = (d: Drawing, project: Summary) => {
  const { Text } = d.els
  const open = hereFirst(d.scene, project.sessions.filter(isLiveSession))

  return open.length > 0
    ? open.map(session => drawSession(d, project.key, session))
    : [
        <Text key={`allnone:${project.key}`} color={C.soft}>
          {NONE_OPEN}
          {project.parked > 0 && drawParked(d, project)}
        </Text>,
      ]
}

const drawProject = (d: Drawing, project: Summary) => {
  const { Box, Text, Button } = d.els
  const branches = branchesOf(d, project)
  const right = waitingRight(project)

  return (
    <Box key={`allproj:${project.key}`} flexDirection="column">
      <Box flexDirection="row" gap={1}>
        <Box flexGrow={1} flexShrink={1}>
          <Button
            key={`proj:${project.key}`}
            plain
            label={clip(project.name, d.width - rightCells(right))}
            onPress={() => d.act.go(projectPlace(project.key))}
          />
        </Box>
        {drawRight(d, right)}
      </Box>
      {branches.map((branch, i) => (
        <Box key={`alltree:${project.key}:${i}`} flexDirection="row" gap={1}>
          <Text color={C.faint}>{i === branches.length - 1 ? GLYPH.last : GLYPH.branch}</Text>
          <Box flexGrow={1} flexShrink={1}>
            {branch}
          </Box>
        </Box>
      ))}
    </Box>
  )
}

/** The quiet projects in one line. */
const foldedLine = (folded: readonly Summary[]) =>
  `${folded.length} more, with nothing going on: ${folded.map(project => project.name).join(', ')}`

/** PROJECTS' heading, then each project, a blank row between each and the next. */
const drawProjects = (d: Drawing, projects: readonly Summary[]): Block[] => {
  const open = total(projects, project => project.open)

  return [
    {
      key: 'projects',
      element: heading(d, 'PROJECTS', C.parked, `${counted(open, 'session', 'sessions')} open`),
    },
    ...spaced(
      ...projects.map(project => [
        { key: `allproj:${project.key}`, element: drawProject(d, project) },
      ]),
    ),
  ]
}

/** The quiet projects' line; none while every project has something going on. */
const drawFolded = (d: Drawing, folded: readonly Summary[]): Block[] => {
  const { Text } = d.els

  return folded.length === 0
    ? []
    : [
        {
          key: 'folded',
          element: (
            <Text color={C.faint} wrap="wrap">
              {foldedLine(folded)}
            </Text>
          ),
        },
      ]
}

/** The view's sections, a blank row between each and the next. */
export const drawAllView = (d: Drawing): Block[] => {
  const { projects, folded } = everyProject(d.scene)
  const parts = waitingParts({
    waiting: total(projects, project => project.waiting),
    briefings: total(projects, project => project.briefings),
  })

  return spaced(
    [{ key: 'context', element: context(d, 'All projects', { parts }) }],
    drawProjects(d, projects),
    drawFolded(d, folded),
  )
}
