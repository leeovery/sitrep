/**
 * What the window hears of the main conversation's running turn between its
 * model requests, which decides whether the first message it holds goes in
 * after Claude's current step (deliver.ts's `heardStep`): a tool of
 * Claude's own returning, and what waits in Claude Code's queue.
 *
 * A prompt raised over the running turn (`prompt.submit` carrying its
 * `turnId`, whatever its origin: Lee typing mid-turn, a peer's message, a
 * task's notification) waits in that queue until a request of the main loop
 * takes it in (`prompt.attachment` of type `queued_command`), one for one
 * (live, 30 November 2026). It counts from its hook's entry, so it counts
 * before any request can take it in, and is taken off should it drop on its
 * way. A subagent's own task's notification goes into the subagent's
 * request with no `prompt.submit`, so only the main loop's attachments
 * count; and none beyond the prompts counted, as a resume raises old ones
 * again, so none can stand in for a prompt raised after it (one raised
 * again while a counted prompt is still in its hooks can: accepted).
 *
 * A slash command Lee types mid-turn waits in the queue too, raising nothing
 * but the prompt box's clear until the turn ends (live, 30 November 2026).
 * Every prompt he types clears the box in the same moment as its
 * `prompt.submit`, so a clear with no such prompt of his raised over the
 * turn may be a command waiting unseen: the queue is not taken to be empty
 * for the rest of the turn. An immediate command, as /sitrep is, runs at
 * once instead, its `command.run` in the same moment as its clear (live, 30
 * November 2026), so it answers its own clear as a prompt does. A draft he
 * clears by hand, or a stash, reads the same as a command waiting, and only
 * keeps the message to the turn's end. Between turns a clear and its
 * answer land on the turn that ended, which no step of its own reads again.
 *
 * All is counted from the turn's start as this load heard it: a load begun
 * mid-turn knows nothing queued before it, and lets nothing go mid-turn
 * until the next turn.
 */
import type { PromptOrigin, PromptSubmitResult } from 'claude-code'

/**
 * The running turn: its id; whether a tool started in it has returned since
 * its last step; how many prompts went into Claude Code's queue over it,
 * against how many a request of its took out; and how often the prompt box
 * was cleared over it, against how many prompts and commands Lee typed over
 * it.
 */
type Running = {
  turnId: string
  isToolBack: boolean
  queued: number
  attached: number
  cleared: number
  typed: number
}

let running: Running | undefined

/** The window's turn `turnId` starting: nothing returned, queued or cleared over it yet. */
export const turnBegan = (turnId: string) => {
  running = { turnId, isToolBack: false, queued: 0, attached: 0, cleared: 0, typed: 0 }
}

/** A call starting: the turn it starts in, whose next step its return answers; none for a subagent's, `agentId` set, or before any turn. */
export const toolStarting = (agentId: string | undefined) =>
  agentId === undefined ? running?.turnId : undefined

/**
 * A call ending, however it ended, that started in the turn `turnId`: it
 * lets that turn's next step send a held message, while that turn is the
 * latest begun. One the window's stop killed, ending after the next turn
 * began, answers none of that turn's steps.
 */
export const toolReturned = (turnId: string | undefined) => {
  if (running !== undefined && turnId === running.turnId) {
    running.isToolBack = true
  }
}

/** How many clears of the prompt box a prompt or a command of `origin` answers: one typed there, Lee's at the terminal; none from the bridge or anywhere else. */
const typedIn = (origin: PromptOrigin) => (origin.kind === 'composer' ? 1 : 0)

/**
 * Runs a prompt through its `prompt.submit` hook (`enter`), counted as
 * queued over the running turn from now should it be raised over it
 * (`turnId`), and taken off should it drop; and, typed by Lee, as the
 * prompt whose submit cleared the box, dropped or not.
 */
export const raisedOver = async <R extends PromptSubmitResult>(
  { turnId, origin }: { turnId?: string; origin: PromptOrigin },
  enter: () => Promise<R>,
): Promise<R> => {
  const over = running !== undefined && turnId === running.turnId ? running : undefined

  if (over !== undefined) {
    over.queued += 1
    over.typed += typedIn(origin)
  }

  const entered = await enter()

  if (over !== undefined && entered.drop !== undefined) {
    over.queued -= 1
  }

  return entered
}

/** A queued prompt taken into a request of the loop `agentId`: the main loop's alone, and only while a prompt counted waits for it. */
export const promptAttached = (agentId: string | undefined) => {
  if (running !== undefined && agentId === undefined && running.attached < running.queued) {
    running.attached += 1
  }
}

/** A slash command running (`command.run`): one typed in the prompt box answers the clear its Enter made. */
export const commandRan = (origin: PromptOrigin) => {
  if (running !== undefined) {
    running.typed += typedIn(origin)
  }
}

/** The prompt box emptied, not by an edit (`prompt.change` of origin `clear`): a submit took the draft, or Lee cleared it. */
export const promptCleared = () => {
  if (running !== undefined) {
    running.cleared += 1
  }
}

/** A step of the main loop's turn `turnId` starting: whether a tool of its own returned since its last step, which this step answers. */
export const isStepAfterTool = (turnId: string) => {
  if (running?.turnId !== turnId) {
    return false
  }

  const isAfter = running.isToolBack

  running.isToolBack = false

  return isAfter
}

/**
 * Whether nothing waits in Claude Code's queue over the turn `turnId`, as
 * this load heard it from the turn's start: every prompt queued over it
 * taken into a request, and no clear of the box without a prompt or a
 * command of Lee's to show for it.
 */
export const isQueueEmpty = (turnId: string) =>
  running?.turnId === turnId &&
  running.queued === running.attached &&
  running.cleared <= running.typed
