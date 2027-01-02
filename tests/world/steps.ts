/** Steps the tests share, taken in a world: Claude asking, a turn ending, Lee moving about the board; and reads of what the window wrote. */
import type { RenderPropsOf } from 'claude-code'
import { expect, type Engine, type Mounted } from '../kit'
import { parseEntries, parsePresence, type Body, type SessionPaths } from '../../core'
import { SETTLE_MS, STEP_MS } from '../../hooks/deliver'
import { WATCH_MS } from '../../hooks/window'
import { LANDED, PROJECT_KEY, REVIEW, W1 } from '../data'
import { briefing } from '../lines'
import { postedId } from './calls'
import { PROMPT } from './conversation'
import type { World } from './index'
import { DOCKED } from './panes'

/** What a test asks with the ask tool. */
type Ask = { [key: string]: unknown }

/**
 * The session begun, and a briefing landed in it, `b1`, then `bodies`, all a
 * second window's, which this one has read: the session's paths, and that
 * window's writer.
 */
export const landedHere = async (w: World, ...bodies: readonly Body[]) => {
  const { paths } = await w.begin()
  const write = w.writer(paths)

  write(briefing('b1', LANDED), ...bodies)
  await w.clock.advance(WATCH_MS)

  return { paths, write }
}

/** Claude posts an ask, and the board opens it, as it does a new one: its id. */
export const asked = async (w: World, ask: Ask = REVIEW) => postedId(await w.call('ask', ask))

/**
 * The session begun, Claude asking `asks` in order (one review unless told),
 * and the board drawn as `props`, docked unless told: the session's paths,
 * the asks' ids, the first one's on its own, and the board.
 */
export const asking = async (
  w: World,
  {
    asks = [REVIEW],
    props = DOCKED,
  }: { asks?: readonly Ask[]; props?: RenderPropsOf['Pane'] } = {},
) => {
  const { paths } = await w.begin()
  const ids: string[] = []

  for (const ask of asks) {
    ids.push(await asked(w, ask))
  }

  const ui = await w.pane('terminal', props)
  const [id = ''] = ids

  return { paths, id, ids, ui }
}

/** The main conversation's turn ending, and what it set going settled. */
export const turnEnded = async (w: World, how?: Parameters<World['turnEnds']>[0]) => {
  await w.turnEnds(how)
  await w.clock.settle()
}

/** A tool of Claude's own called in the main conversation and returned. */
export const toolRan = async (w: World) => {
  const call = w.calls('Bash', { command: 'bun test', description: 'Run the tests' })

  call.finish()
  await call.done
}

/** Claude's next step after a tool of its own returned, and the moment on (`STEP_MS`) when the window sees whether its held message goes there. */
export const steppedAfterTool = async (w: World) => {
  await toolRan(w)
  await w.steps()
  await w.clock.advance(STEP_MS)
}

/** The main conversation's turn ending, and the second it waits before a held message goes passing, nothing starting meanwhile. */
export const turnSettled = async (w: World, how?: Parameters<World['turnEnds']>[0]) => {
  await turnEnded(w, how)
  await w.clock.advance(SETTLE_MS)
}

/**
 * Lee's prompt (`PROMPT` unless told) going in, its turn starting and
 * ending, and the second after it passing: what it entered as. A prompt
 * that goes on holds the board's messages until its turn starts.
 */
export const promptRan = async (w: World, engine: Engine, prompt = PROMPT) => {
  const entered = await engine.prompt.submit(prompt)

  await w.turnStarts(prompt.text)
  await turnSettled(w)

  return entered
}

/** The band's count of what waits on Lee in this session, as it reads whole. */
export const asksOnBand = async (w: World) =>
  (await (await w.band()).find({ key: 'band:asks' }))?.text

/** The board on a project's view, reached as Lee reaches it from the tabs: All projects, then the project. */
export const toProject = async (ui: Pick<Mounted, 'press'>, key = PROJECT_KEY) => {
  await ui.press({ key: 'tab:all' })
  await ui.press({ key: `proj:${key}` })
}

/** Lee opens an ask the board holds closed, by its address: asserted closed before his pick and open after it, by the item the pane holds open. */
export const openAsk = async (w: World, ui: Pick<Mounted, 'press'>, key: string) => {
  expect(w.state.pane?.selected, `${key} stands closed`).not.toBe(key)
  await ui.press({ key: `pick:${key}` })
  expect(w.state.pane?.selected, `${key} opened`).toBe(key)
}

/** Lee presses an open yes ask's yes, by its address: asserted drawn first, so an ask standing closed, or of another kind, fails the step. */
export const pressYes = async (ui: Pick<Mounted, 'find' | 'press'>, key: string) => {
  expect(await ui.find({ key: `yes:${key}` }), `${key}'s yes drawn`).toBeDefined()
  await ui.press({ key: `yes:${key}` })
}

/**
 * Lets go of what waits on a prompt a held turn then lost: no hook ever
 * answers it, so the kit rejects it as the test ends. The rejection is
 * caught here, so it never surfaces as an unhandled one, reported against
 * another test, whatever the mod beneath makes of it.
 */
export const lost = (waiting: Promise<unknown>) => {
  void waiting.catch(() => {})
}

/** The kinds of line a file holds, in order. */
export const kindsIn = (w: World, path: string) => parseEntries(w.text(path)).map(line => line.type)

/** What the window's heartbeat says it sends its session. */
export const sendingIn = (w: World, paths: SessionPaths) =>
  parsePresence(w.text(paths.heartbeat(W1)), W1)?.sending
