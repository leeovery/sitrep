/**
 * What sitrep asks of the host: its file system, clock, conversation and
 * environment, the terminal it runs in, its display and prompt, and the
 * mod's values in `$.state`.
 * Each is a call on a hook's `$`, bound in register.tsx: the engine reads a
 * hooks module's calls off its source and never follows `$` across an
 * import, so the other modules are handed this in its place.
 *
 * Also what follows from the host: where sitrep's folder is, the folder the
 * window started in, which writer this window is, and random bytes.
 */
import type {
  FsEntry,
  PaneOpenArgs,
  ProcessRunResult,
  PromptMedia,
  PromptMediaArgs,
  PromptSubmitResult,
  Timer,
  ToastOptions,
  UiOpenResult,
  UiPane,
} from 'claude-code'
import { rootOf, type Random, type WhereEnv } from '../core'
import type {
  SitrepActivity,
  SitrepAnswering,
  SitrepAttachment,
  SitrepBoard,
  SitrepInFlight,
  SitrepNamed,
  SitrepOther,
  SitrepPane,
  SitrepPulse,
  SitrepQueued,
  SitrepScroll,
  SitrepSent,
  SitrepSnooze,
} from '../types'
import type { KeptProject } from './board'

/** One of the mod's values in `$.state`. */
export type Slot<T> = {
  read: () => Promise<T>
  write: (value: T) => Promise<unknown>
  /** Writes what `change` makes of the value as it stands, again should another write land first. */
  update: (change: (value: T) => T) => Promise<unknown>
}

/** One of the mod's values in `$.state`, read with the version it stands at, and written only while it stands at the version given. */
export type Versioned<T> = {
  /** The value, undefined never written, and its version, 0 then. */
  get: () => Promise<{ value: T | undefined; version: number }>
  /** Writes `value` while the value stands at `version`: whether it did, and the version it stands at. */
  set: (value: T, version: number) => Promise<{ isSet: boolean; version: number }>
}

/** How long a toast stays unless it says otherwise: long enough to read it through. */
export const TOAST_MS = 10_000

export type Host = {
  /** Set where the host is a press hook's `$`: its calls carry Lee's press, whose submit Claude Code takes though Lee stopped Claude's turn. */
  isPress?: true
  fs: {
    read: (path: string) => Promise<string>
    /** Writes the whole file, making its folders as needed. */
    write: (path: string, text: string) => Promise<void>
    list: (dir: string) => Promise<FsEntry[]>
    exists: (path: string) => Promise<boolean>
    /** Writes the bytes `base64` holds to a file only Lee can read, making its folder as needed. */
    save: (path: string, base64: string) => Promise<void>
    /** Removes files, those already gone among them. */
    remove: (paths: readonly string[]) => Promise<void>
    /** Marks files changed now, making none that is gone. */
    touch: (paths: readonly string[]) => Promise<void>
    /** Where a path lands, every link and `..` followed; undefined where it leads nowhere. */
    real: (path: string) => Promise<string | undefined>
  }
  clock: {
    now: () => Promise<number>
    /** Resolves after `ms`, rejecting at once once `signal` aborts: the hook's own time, its budget running on through it. */
    sleep: (ms: number, signal?: AbortSignal) => Promise<void>
    after: (ms: number, task: () => void) => Timer
    every: (ms: number, task: () => void) => Timer
  }
  conversation: {
    id: () => Promise<string>
    cwd: () => Promise<string>
    /** The folder its Claude runs in: where it started, or where entering a worktree took it; never where a shell's `cd` went. */
    root: () => Promise<string>
  }
  env: () => Promise<{ XDG_STATE_HOME?: string; HOME?: string }>
  /** What tells where this window is: read only as it attaches. */
  terminal: {
    env: () => Promise<WhereEnv>
    /** Walks up from a shell Claude Code starts to the first process with a terminal: the tty name it printed (`ttys043`), if any, and how it exited. */
    tty: () => Promise<Pick<ProcessRunResult, 'exitCode' | 'stdout' | 'stderr'>>
  }
  /** The plugin as the engine loaded it. */
  plugin: {
    /** Its manifest's text, as it stands on disk. */
    manifest: () => Promise<string>
  }
  /** Writes a line to the debug log. */
  log: (text: string) => void
  ui: {
    toast: (text: string, options?: ToastOptions) => void
    open: (pane: PaneOpenArgs) => Promise<UiOpenResult>
    close: (id: string) => Promise<void>
    /** The mod's own open panes, as the engine records them. */
    panes: () => Promise<readonly UiPane[]>
    /** Draws the mod's panes and band again, from what has changed outside `$.state`. */
    redraw: () => void
    /** Puts the engine's window over the board at the board's top. */
    toTop: () => Promise<unknown>
  }
  turn: {
    /** Stops the main conversation's running turn, `turnId` its id, its running tools with it, leaving no mark of an interruption; refused should that turn not be running. */
    abort: (turnId: string) => Promise<void>
  }
  prompt: {
    /** Submits text as Lee's own message: the prompt that entered, or why it did not. */
    submit: (text: string) => Promise<PromptSubmitResult>
    /** What Lee's prompt box holds, as typed: a long paste in it is its placeholder (`[Pasted text #1 +4 lines]`, live), its text only in the prompt submitted (hooks/paste.ts). */
    read: () => Promise<string>
    /** Puts text in Lee's prompt box, over what it held. */
    fill: (text: string) => Promise<unknown>
    /** Empties Lee's prompt box. */
    clear: () => Promise<unknown>
    /** An image or document attached to the prompt being submitted, by its `id`: a slice of its bytes, or why there are none. Only inside a `prompt.submit` hook. */
    media: (args: PromptMediaArgs) => Promise<PromptMedia>
  }
  state: {
    attachment: Slot<SitrepAttachment | null>
    board: Slot<SitrepBoard | null>
    seen: Slot<string | null>
    projects: Slot<KeptProject[]>
    others: Slot<SitrepOther[]>
    queue: Slot<SitrepQueued[]>
    sent: Slot<SitrepSent[]>
    /** The messages in flight, in the order claimed, however `$.state` keeps them. */
    inFlight: Slot<SitrepInFlight[]>
    /** Whether Lee stopped Claude's turn and Claude Code refuses the window's prompts until his input, as its last refusal said. */
    stopped: Slot<boolean>
    pane: Slot<SitrepPane>
    scroll: Slot<SitrepScroll | null>
    answering: Slot<SitrepAnswering | null>
    pulse: Slot<SitrepPulse>
    flash: Slot<number>
    tick: Slot<number>
    named: Slot<SitrepNamed[]>
    /** Snooze's choices as the app set them, which a look reads from `snooze.json` as it changes. */
    snooze: Slot<SitrepSnooze>
    activity: Versioned<SitrepActivity>
  }
}

/** Where a window stands as it starts or joins a session. */
export type Bearings = {
  root: string
  /** The window's working directory: where a session it starts was started, and which projects it lists first. */
  cwd: string
  /** Claude Code's session id: the window's own file and heartbeat in a session. */
  writer: string
}

export const random: Random = count => crypto.getRandomValues(new Uint8Array(count))

export const rootFor = async (host: Host) => rootOf(await host.env())

export const bearingsOf = async (host: Host): Promise<Bearings> => ({
  root: await rootFor(host),
  cwd: await host.conversation.cwd(),
  writer: await host.conversation.id(),
})

/** Writes to the debug log what failed where nothing waits on it, as a timer's work. */
export const logFailure = (host: Host, what: string) => (error: unknown) =>
  host.log(`sitrep: ${what} failed: ${error instanceof Error ? error.message : String(error)}`)

/**
 * A timer's tick that skips while its last run is still under way, queued
 * or running, so a busy Mac slows the timer rather than stacking its runs
 * up for every tool call to wait behind. `run` logs its own failure.
 */
export const oneAtATime = (run: () => Promise<unknown>) => {
  let isUnderWay = false

  return () => {
    if (isUnderWay) {
      return
    }

    isUnderWay = true
    void run().finally(() => {
      isUnderWay = false
    })
  }
}
