/** The conversation beneath the mod: its id and folders, its turns, and the walk up its processes for its terminal. */
import type {
  On,
  ProcessRunInit,
  PromptChangeInput,
  PromptChangeOrigin,
  PromptChangeResult,
  PromptOrigin,
  TurnStartInput,
} from 'claude-code'
import type { Engine } from 'claude-code/testing'
import type { Where } from '../../core'
import { REPO, W1 } from '../data'

export const CONVERSATION = { cwd: REPO, surface: 'terminal' as const, isInteractive: true }

export const PROMPT = { text: 'Carry on.', wait: false, origin: { kind: 'composer' as const } }

/** Lee's prompt typed meanwhile. */
export const TYPED = 'Lee typed this meanwhile.'

/**
 * Lee's prompt (`text`, `TYPED` unless told), slow through the
 * `prompt.submit` hooks beneath sitrep's own: it waits there until `goOn`
 * lets it on, or `drop` drops it, as another plugin's hook may; never, if
 * neither is called. `arrived` once it waits. Set up before the world,
 * whose own hook answers every prompt.
 */
export const slowPrompt = (on: On, text = TYPED) => {
  let arrive = () => {}
  let open = (isDropped: boolean) => {
    void isDropped
  }
  const arrived = new Promise<void>(resolve => {
    arrive = resolve
  })
  const opened = new Promise<boolean>(resolve => {
    open = resolve
  })

  on('prompt.submit', { text }, async ($, e, next) => {
    arrive()

    return (await opened) ? { drop: 'another plugin dropped it' } : next(e)
  })

  return { arrived, goOn: () => open(false), drop: () => open(true) }
}

/** The terminal Claude Code is on, as the walk up its processes prints it. */
export const TTY = 'ttys001'

/** Where the world's window is unless told otherwise: a Ghostty window outside tmux. */
export const WHERE: Where = { device: `/dev/${TTY}`, terminal: 'ghostty' }

/** What the walk up Claude Code's processes for its terminal gives: what it printed and how it exited, or why it could not run. */
export type Walk = { stdout: string; exitCode?: number } | { refused: string }

/** The kit's engine raising `prompt.change`, as it does, though its types leave the call out. */
type PromptChanging = {
  change: (input: PromptChangeInput) => Promise<PromptChangeResult>
}

/** The prompt box changed by something other than an edit, as `origin` says, left holding `text`: emptied by Lee's Enter, a recalled prompt, an undo, a plugin's fill. */
export const boxChanged = (engine: Engine, origin: PromptChangeOrigin, text = '') =>
  (engine.prompt as unknown as PromptChanging).change({ text, cursor: text.length, origin })

/** Lee typing the slash command `command` at the prompt: his Enter empties the box, then it runs, as an immediate command does at once, mid-turn too. */
export const commandTyped = async (engine: Engine, command: string) => {
  await boxChanged(engine, { kind: 'clear' })

  return engine.command.run({
    command,
    args: '',
    origin: { kind: 'composer' },
    presentation: { isFullscreen: true, columns: 160 },
  })
}

/** The conversation, started in `cwd`. */
export function conversation(engine: Engine, on: On, cwd: string) {
  let id = W1
  /** The folder the window's Claude runs in, which a shell's `cd` never moves; none, as one that does not read. */
  let root: string | undefined = cwd
  let turns = 0
  /** The steps taken since the latest turn started, each step's index. */
  let steps = 0
  /** The turns the mod stopped, by id, in order. */
  const aborted: string[] = []
  /** Why the engine refuses the mod's stop of a turn, as one ended meanwhile; none, it stops it. */
  let abortRefused: string | undefined
  const boxChanges = (origin: PromptChangeOrigin, text = '') => boxChanged(engine, origin, text)
  const clears = () => boxChanges({ kind: 'clear' })

  // A step answers at once beneath the mod, as a response asking for a tool.
  on('turn.step', async function* ($, e) {
    return {
      turnId: e.turnId,
      index: e.index,
      answer: '',
      toolUses: [],
      stopReason: 'tool_use' as const,
      usage: null,
    }
  })
  on('turn.abort', ($, e) => {
    if (abortRefused !== undefined) {
      return { deny: abortRefused }
    }

    aborted.push(e.turnId)

    return { value: undefined }
  })
  on('prompt.attachment', ($, e) => ({ text: e.text }))
  on('prompt.change', ($, e) => ({ text: e.text }))
  on('session.start', ($, e) => ({ cwd: e.cwd }))
  on('session.end', ($, e) => ({ sessionId: e.sessionId }))
  on('turn.start', ($, e) => ({ turnId: e.turnId }))
  on('turn.complete', ($, e) => ({ text: e.answer }))
  on('classic.SessionStart', () => ({}))
  on('prompt.context', ($, e) => ({ blocks: e.blocks }))
  on('session.id', () => ({ value: id }))
  on('session.cwd', () => ({ value: cwd }))
  on('session.root', () => (root === undefined ? { deny: 'no folder' } : { value: root }))

  return {
    /** The conversation from here on: another id, as after a /clear; another folder, as a shell's `cd` takes it to; or another folder its Claude runs in, as entering a worktree moves it, null for one that does not read. */
    become: (next: { conversation?: string; cwd?: string; root?: string | null }) => {
      id = next.conversation ?? id
      cwd = next.cwd ?? cwd
      root = next.root === null ? undefined : (next.root ?? root)
    },

    /** A turn of the main conversation starting with `text`, as the engine starts one. */
    turnStarts: async (text: string) => {
      turns += 1
      steps = 0
      await engine.turn.start({ text, turnId: `turn-${turns}` })
    },

    /** The latest turn's next step, Claude's next model request, read through to its answer; or a subagent's run's, given its id. */
    steps: async (agentId?: string) => {
      steps += 1

      const step = engine.turn.step({
        turnId: agentId === undefined ? `turn-${turns}` : `${agentId}-run`,
        index: steps,
        model: 'claude-opus-5-5',
        messageCount: 2 * steps,
        ...(agentId === undefined ? {} : { agentId }),
      })

      for await (const chunk of step) {
        void chunk
      }

      return step.result
    },

    aborted,

    /** The engine refuses the mod's stop of a turn from here on, for that reason, as once the turn ended of itself; or, given none, stops it again. */
    refuseAborts: (why?: string) => {
      abortRefused = why
    },

    /** A prompt raised over the latest turn while it runs, typed by Lee unless told: it carries that turn's id, and waits in Claude Code's queue. One Lee typed empties the prompt box first, as his Enter does. */
    raises: async (text = TYPED, origin: PromptOrigin = { kind: 'composer' }) => {
      if (origin.kind === 'composer') {
        await clears()
      }

      return engine.prompt.submit({ text, wait: false, origin, turnId: `turn-${turns}` })
    },

    /** The prompt box emptied by something other than an edit: Lee's Enter on a slash command typed mid-turn, which raises nothing else until the turn ends, or his clearing his draft. */
    clears,

    /** Lee typing the slash command `command`, which runs at once: the box emptied, then the command run. */
    typesCommand: (command: string) => commandTyped(engine, command),

    /** The prompt box changed by something other than an edit, as `origin` says, left holding `text`: a recalled prompt, an undo, a plugin's fill. */
    boxChanges,

    /** Claude Code takes a queued prompt into a request of the main conversation, or of a subagent's run, given its id; or attaches what else a request carries, given its `type`. */
    attaches: ({ agentId, type = 'queued_command' }: { agentId?: string; type?: string } = {}) =>
      engine.prompt.attachment({
        type,
        text: 'The user sent a new message while you were working.',
        origin: { kind: 'engine' },
        ...(agentId === undefined ? {} : { agentId }),
      }),

    /** A run of a subagent's loop starting, as Claude Code 2.1.318 raises one: a turn's start carrying the subagent's id. */
    agentRunStarts: async (agentId: string) => {
      const start: TurnStartInput & { agentId: string } = {
        text: 'Review the change on this branch.',
        turnId: `${agentId}-run`,
        agentId,
      }

      await engine.turn.start(start)
    },

    /** The main conversation's turn ending, its answer given; or stopped by Lee; or a subagent's turn, given its id. The turn ending is the latest started, unless told which (`turn`, counted from 1). */
    turnEnds: (how: { isAborted?: boolean; agentId?: string; turn?: number } = {}) =>
      engine.turn.complete({
        answer: 'Done.',
        durationMs: 1_000,
        isAborted: how.isAborted ?? false,
        turnId: `turn-${how.turn ?? turns}`,
        reason: how.isAborted === true ? 'aborted' : 'answer',
        ...(how.agentId === undefined ? {} : { agentId: how.agentId }),
      }),
  }
}

/** How a process the mod runs ended, as the engine gives it. */
export const exited = (exitCode: number, stdout = '', stderr = '') => ({
  value: { exitCode, stdout, stderr, isStdoutTruncated: false, isStderrTruncated: false },
})

/** Answers a process the mod runs that is not the walk, given its argument vector; undefined for the walk. */
export type Runs = (argv: readonly string[]) => ReturnType<typeof exited> | undefined

/** The walk up Claude Code's processes for its terminal, as the mod runs it: printing TTY unless told otherwise; any other process the mod runs, as `others` answers it. */
export function walking(on: On, others: Runs = () => undefined) {
  /** The commands the mod ran, each as its argument vector. */
  const runs: (readonly string[])[] = []
  /** How the mod ran each, in the same order: where, and what it gave it. */
  const inits: (ProcessRunInit | undefined)[] = []
  let walk: Walk = { stdout: `${TTY}\n` }

  on('process.run', ($, e) => {
    runs.push(e.argv)
    inits.push(e.init)

    const other = others(e.argv)

    if (other !== undefined) {
      return other
    }

    return 'refused' in walk
      ? { deny: walk.refused }
      : exited(walk.exitCode ?? 0, walk.stdout)
  })

  return {
    runs,
    inits,
    /** The walk for the terminal gives `next` from here on. */
    walkGives: (next: Walk) => {
      walk = next
    },
  }
}
