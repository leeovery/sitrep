/**
 * What the window hears of the main conversation's running turn between its
 * model requests, which decides whether the first message it holds goes in
 * after Claude's current step (deliver.ts's `heardStep`): a tool of
 * Claude's own returning, and what waits in Claude Code's queue.
 *
 * A prompt raised over the running turn (`prompt.submit` carrying its
 * `turnId`, whatever its origin: Lee typing mid-turn, a peer's message, a
 * task's notification) waits in that queue until a request of the main loop
 * carries it (`prompt.attachment` of type `queued_command`), one for one
 * (live, 30 November 2026). A subagent's own task's notification goes into
 * the subagent's request with no `prompt.submit`, so only the main loop's
 * attachments count; and a prompt dropped on its way in never queues. All
 * is counted from the turn's start as this load heard it: a load begun
 * mid-turn knows nothing queued before it, and lets nothing go mid-turn
 * until the next turn.
 */

/**
 * The running turn: its id, whether a tool of its own loop has returned
 * since its last step, and how many prompts went into Claude Code's queue
 * over it, against how many a request of its took out.
 */
type Running = { turnId: string; isToolBack: boolean; queued: number; attached: number }

let running: Running | undefined

/** The window's turn `turnId` starting: nothing returned or queued over it yet. */
export const turnBegan = (turnId: string) => {
  running = { turnId, isToolBack: false, queued: 0, attached: 0 }
}

/** A call ending, however it ended: one of the window's own loop, no `agentId`, lets the turn's next step send a held message. */
export const toolReturned = (agentId: string | undefined) => {
  if (running !== undefined && agentId === undefined) {
    running.isToolBack = true
  }
}

/** A prompt gone into Claude Code's queue, raised over the turn `turnId`; none raised between turns. */
export const promptQueued = (turnId: string | undefined) => {
  if (running !== undefined && turnId === running.turnId) {
    running.queued += 1
  }
}

/** A queued prompt taken into a request of the loop `agentId`: the main loop's alone, none. */
export const promptAttached = (agentId: string | undefined) => {
  if (running !== undefined && agentId === undefined) {
    running.attached += 1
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

/** Whether nothing waits in Claude Code's queue over the turn `turnId`, as this load heard it from the turn's start: every prompt queued over it taken into a request. */
export const isQueueEmpty = (turnId: string) =>
  running?.turnId === turnId && running.queued === running.attached
