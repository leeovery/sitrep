/**
 * sitrep — a small window onto where a session stands and what it
 * needs from Lee (DESIGN.md beside this folder).
 *
 * Claude starts or joins a session through the tools, and posts to its
 * board as it goes. The window then holds that session: it writes its own
 * file in the session's folder, keeps a heartbeat there, and watches the
 * folder, so the session's fold stays current in `$.state` for the board to
 * draw.
 *
 * Lee sees it on the board pane and the band above the prompt, answers its
 * asks there, writing words in the prompt box itself, which the board takes
 * as the answer, and sends the replies as Lee's own message, one message
 * submitted at a time, each held while Claude is mid-turn and written down
 * once Claude Code takes it. The board also reads the sessions around the held
 * one: its project's, and every project's, each a view of its own, where
 * Lee answers other sessions' asks too; those replies go into the other
 * session's inbox, and the window there submits them. What changed on the
 * board without Claude (another window, the CLI) rides into Claude's next
 * turn as context Lee does not see. A conversation starts knowing its
 * project's sessions; one resumed, in a new process or by /resume, takes
 * its session up again; one that ends lets go of its session. Its heartbeat
 * says what the window is doing, as hooks that only observe hear it:
 * working, with the tool it runs; stopped on Lee at a permission prompt or
 * a question; or Lee's turn. Words of Claude's that Lee saw only as a
 * summary, or not at all, Claude is told of with its next tool call.
 *
 * Every call on `$` is spelled here, in `hostOf`: the engine reads them off
 * this file's source, and refuses a module that hands `$` to an import.
 * The drawing lives in ./draw, pure functions of a surface's elements and
 * the scene.
 */
import { atom, read, update } from 'claude-code'
import type { EngineInterface, HookFailure, Register } from 'claude-code'
import { SNOOZE_DEFAULTS } from '../core'
import { actionsOf, explainNow, sendReady, wakeByLeesPrompt, wakeByTurnEnd } from './actions'
import { captured, heardSurvey } from './answering'
import { lookAround, lookEvery } from './around'
import { keptHeld, keptOthers, keptProjects } from './board'
import { clipOf, heardRows, revealFocus, scrollList } from './clip'
import {
  carryOn,
  conversationEnded,
  duringCommand,
  duringPrompt,
  heardInput,
  heardStep,
  heardTurn,
  inputArriving,
  isBoardMessage,
  isLeesInput,
  keptFlights,
  liftStop,
  sendHeld,
  storedFlights,
  takeUpDelivery,
  type WentOn,
} from './deliver'
import {
  heardAgentTurnEnd,
  heardCheck,
  heardConversationEnd,
  heardRequest,
  heardStop,
  heardTurnEnd,
  heardTurnStart,
  isTurnStop,
  isWindowTurn,
  throughCall,
} from './doing'
import { BAND_ROWS, bandLast, besideBand, drawBand } from './draw/band'
import { EXPLAIN, explainedAt } from './draw/ask'
import { drawPane } from './draw/board'
import { SEND, SEND_NOW } from './draw/ready'
import { drawToolResult, drawToolRow, toolLine } from './draw/tool-row'
import { logFailure, TOAST_MS, type Host } from './host'
import { loadedNow } from './load'
import { allowingSaved, processFiles, sweepMedia } from './media'
import {
  commandRan,
  promptAttached,
  promptCleared,
  raisedOver,
  toolReturned,
  toolStarting,
  turnBegan,
} from './midturn'
import {
  BAND_KEYS,
  boardClosed,
  heardPlacement,
  openBoard,
  PANE,
  placementOn,
  pressBand,
  syncBoard,
} from './pane'
import { receiveEvery } from './receive'
import { hasScene, heldSession, sceneOf, tickEvery } from './scene'
import { boardChange, markTold } from './seen'
import { rejoin, startListing } from './start'
import { forgetUntold, heardRow, retold } from './summarised'
import { answerCall, nameKept, OWN_TOOLS, SPECS } from './tools'
import { MANIFEST, versionNow } from './version'
import { TTY_WALK, TTY_WALK_MS } from './where'
import { letGo, resume, serially } from './window'

/** The block of the conversation's first message that lists the project's sessions. */
const LISTING = 'sitrep'

const attachment = atom({ plugin: 'sitrep', key: 'attachment' } as const, null)
const board = atom({ plugin: 'sitrep', key: 'board' } as const, null)
const seen = atom({ plugin: 'sitrep', key: 'seen' } as const, null)
const projects = atom({ plugin: 'sitrep', key: 'projects' } as const, [])
const others = atom({ plugin: 'sitrep', key: 'others' } as const, [])
const queue = atom({ plugin: 'sitrep', key: 'queue' } as const, [])
const sent = atom({ plugin: 'sitrep', key: 'sent' } as const, [])
const inFlight = atom({ plugin: 'sitrep', key: 'inFlight' } as const, null)
const stopped = atom({ plugin: 'sitrep', key: 'stopped' } as const, false)
const pane = atom({ plugin: 'sitrep', key: 'pane' } as const, {
  isOpen: false,
  place: null,
  selected: null,
  shown: {},
  heldShown: null,
  placement: {},
})
const scroll = atom({ plugin: 'sitrep', key: 'scroll' } as const, null)
const answering = atom({ plugin: 'sitrep', key: 'answering' } as const, null)
const pulse = atom({ plugin: 'sitrep', key: 'pulse' } as const, { asks: [], frames: 0 })
const flash = atom({ plugin: 'sitrep', key: 'flash' } as const, 0)
const tick = atom({ plugin: 'sitrep', key: 'tick' } as const, 0)
const named = atom({ plugin: 'sitrep', key: 'named' } as const, [])
const snooze = atom({ plugin: 'sitrep', key: 'snooze' } as const, SNOOZE_DEFAULTS)

/** The host, as a hook's `$` reaches it. */
const hostOf = ($: EngineInterface): Host => ({
  fs: {
    read: path => $.fs.read(path),
    write: (path, text) => $.fs.write(path, text),
    list: dir => $.fs.list(dir),
    exists: path => $.fs.exists(path),
    real: path =>
      $.fs.stat(path, { resolve: true }).then(
        stat => stat.realPath,
        () => undefined,
      ),
    ...processFiles((argv, init) => $.process.run(argv, init)),
  },
  clock: {
    now: () => $.clock.now(),
    sleep: (ms, signal) => $.clock.sleep(ms, { signal }),
    after: (ms, task) => $.clock.after(ms, task),
    every: (ms, task) => $.clock.every(ms, task),
  },
  conversation: {
    id: () => $.session.id(),
    cwd: () => $.session.cwd(),
    root: () => $.session.root(),
  },
  env: async () => ({
    XDG_STATE_HOME: await $.env.get('XDG_STATE_HOME'),
    HOME: await $.env.get('HOME'),
  }),
  terminal: {
    env: async () => {
      const [TMUX, TMUX_PANE, TERM_PROGRAM, ZMX_SESSION] = await Promise.all([
        $.env.get('TMUX'),
        $.env.get('TMUX_PANE'),
        $.env.get('TERM_PROGRAM'),
        $.env.get('ZMX_SESSION'),
      ])

      return { TMUX, TMUX_PANE, TERM_PROGRAM, ZMX_SESSION }
    },
    tty: () => $.process.run(['/bin/sh', '-c', TTY_WALK], { timeoutMs: TTY_WALK_MS }),
  },
  plugin: {
    manifest: () => $.fs.read(`${$.plugin.root}/${MANIFEST}`),
  },
  log: text => $.ui.log(text, { to: 'debug' }),
  ui: {
    toast: (text, options) => $.ui.toast(text, { timeoutMs: TOAST_MS, ...options }),
    open: args => $.ui.open(args),
    close: id => $.ui.close({ id }),
    panes: () => $.ui.panes(),
    redraw: () => $.ui.invalidate('ui.render'),
    toTop: () => $.ui.scroll({ in: PANE, to: 'start' }),
  },
  turn: {
    abort: turnId => $.turn.abort({ turnId }),
  },
  prompt: {
    submit: text => $.prompt.submit({ text, asUser: true }),
    read: async () => (await $.prompt.read()).text,
    fill: text => $.prompt.fill({ text, mode: 'replace' }),
    clear: () => $.prompt.fill({ text: '', mode: 'replace' }),
    media: args => $.prompt.media(args),
  },
  // Each slot spelled out: validate reads every atom's reads and writes off this
  // file, and refused them passed through a shared helper.
  state: {
    attachment: {
      read: () => read($, attachment),
      write: value => update($, attachment, () => value),
      update: change => update($, attachment, change),
    },
    board: {
      read: async () => keptHeld(await read($, board)),
      write: value => update($, board, () => value),
      update: change => update($, board, value => change(keptHeld(value))),
    },
    seen: {
      read: () => read($, seen),
      write: value => update($, seen, () => value),
      update: change => update($, seen, change),
    },
    projects: {
      read: async () => keptProjects(await read($, projects)),
      write: value => update($, projects, () => value),
      update: change => update($, projects, value => change(keptProjects(value))),
    },
    others: {
      read: async () => keptOthers(await read($, others)),
      write: value => update($, others, () => value),
      update: change => update($, others, value => change(keptOthers(value))),
    },
    queue: {
      read: () => read($, queue),
      write: value => update($, queue, () => value),
      update: change => update($, queue, change),
    },
    sent: {
      read: () => read($, sent),
      write: value => update($, sent, () => value),
      update: change => update($, sent, change),
    },
    inFlight: {
      read: async () => keptFlights(await read($, inFlight)),
      write: value => update($, inFlight, () => storedFlights(value)),
      update: change =>
        update($, inFlight, value => storedFlights(change(keptFlights(value)))),
    },
    stopped: {
      read: () => read($, stopped),
      write: value => update($, stopped, () => value),
      update: change => update($, stopped, change),
    },
    pane: {
      read: () => read($, pane),
      write: value => update($, pane, () => value),
      update: change => update($, pane, change),
    },
    scroll: {
      read: () => read($, scroll),
      write: value => update($, scroll, () => value),
      update: change => update($, scroll, change),
    },
    answering: {
      read: () => read($, answering),
      write: value => update($, answering, () => value),
      update: change => update($, answering, change),
    },
    pulse: {
      read: () => read($, pulse),
      write: value => update($, pulse, () => value),
      update: change => update($, pulse, change),
    },
    flash: {
      read: () => read($, flash),
      write: value => update($, flash, () => value),
      update: change => update($, flash, change),
    },
    tick: {
      read: () => read($, tick),
      write: value => update($, tick, () => value),
      update: change => update($, tick, change),
    },
    named: {
      read: () => read($, named),
      write: value => update($, named, () => value),
      update: change => update($, named, change),
    },
    snooze: {
      read: () => read($, snooze),
      write: value => update($, snooze, () => value),
      update: change => update($, snooze, change),
    },
    activity: {
      get: () => $.state.get({ plugin: 'sitrep', key: 'activity' }),
      set: (value, version) =>
        $.state.set({ plugin: 'sitrep', key: 'activity' }, value, { ifVersion: version }),
    },
  },
})

/**
 * A press its hook failed ends there, logged: passed on, it reaches the
 * button's own handler, which does nothing, and after a /reload-plugins the
 * engine holds none, so the press fails a second time.
 */
const pressFailed = ($: EngineInterface, e: { element: string }, next: { error: HookFailure }) => {
  logFailure(hostOf($), `pressing ${e.element}`)(failureText(next.error))

  return { element: e.element }
}

/**
 * A hook's failure as the log says it: its kind, and its message when it
 * has one. The engine's message leads with the error's name and the
 * plugin's ("HooksError: sitrep: "), which the log line says already.
 */
const failureText = ({ kind, message }: HookFailure) =>
  message === undefined ? kind : `${kind}: ${message.replace(/^\w*Error: (sitrep: )?/, '')}`

/** The host inside Lee's press, whose calls carry it, and whether the board pressed on is docked there. */
const pressedOn = async ($: EngineInterface, surface: string) => {
  const host: Host = { ...hostOf($), isPress: true }
  const isDock = placementOn(await host.state.pane.read(), surface) !== 'inline'

  return { host, isDock }
}

/** The window's turn ending wakes a snooze of Lee's until it moves, before the turn's end is heard, so the session comes back at its turn as any turn ends. */
const wakeOnTurnEnd = (host: Host) =>
  wakeByTurnEnd(host).catch(logFailure(host, 'waking the session as its turn ended'))

export const register: Register = on => {
  // Also the first hook a reload of this code runs, `$.state` still naming
  // the session the window held, and the board as Lee left it.
  on('session.start', async ($, e, next) => {
    const host = hostOf($)

    await loadedNow(host)
    await versionNow(host)

    for (const spec of SPECS) {
      await $.tool.register(spec)
    }

    await serially(() => resume(host)).catch(
      logFailure(host, 'taking the attached session up again'),
    )
    await serially(async () => rejoin(host, await host.conversation.id())).catch(
      logFailure(host, 'rejoining the last session'),
    )
    // The last load's timers are gone: what it had pulsing or flashing comes to rest.
    await host.state.pulse.write({ asks: [], frames: 0 })
    await host.state.flash.write(0)
    await takeUpDelivery(host).catch(logFailure(host, 'taking up the message in flight'))
    await $.command.register({
      name: 'sitrep',
      description: 'Open the sitrep board: where this session stands, and what waits on you.',
      immediate: true,
    })
    await syncBoard(host)
    await sweepMedia(host).catch(logFailure(host, 'sweeping old attachments'))
    tickEvery(host)
    lookEvery(host)
    receiveEvery(host)
    await lookAround(host)

    return next(e)
  })

  // Once per conversation: its first message says how to keep the board and
  // lists the project's sessions. A new process computes it before its
  // session.start runs (live), so a resumed conversation's rejoin comes first
  // here, for the listing to name it.
  on('prompt.context', async ($, e, next) => {
    const host = hostOf($)
    const listing = await serially(async () => {
      await rejoin(host, await host.conversation.id()).catch(
        logFailure(host, 'rejoining the last session'),
      )

      return startListing(host)
    })

    return next({ ...e, blocks: [...e.blocks, { name: LISTING, text: listing }] })
  }).catch(($, e, next) => next(e))

  // The main conversation's turn starting. A subagent's run raises one too,
  // which starts no turn of the window's and carries no message of its own.
  on('turn.start', async ($, e, next) => {
    if (isWindowTurn(e)) {
      const host = hostOf($)

      forgetUntold()
      turnBegan(e.turnId)

      await heardTurnStart(host, e.turnId)
      await heardTurn(host, e.text)
    }

    return next(e)
  }).catch(($, e, next) => next(e))

  // The main conversation's turn ending, however it ended, sends the message
  // the window held for it a second later, or at once for a turn stopped. One
  // heard after the next turn began, its hook held behind the window's own
  // work, ends nothing and carries nothing on; its wake stands, the turn
  // having ended. A subagent's turn is not the window's: it ends only what
  // that subagent left.
  on('turn.complete', async ($, e, next) => {
    const host = hostOf($)

    if (e.agentId === undefined) {
      await wakeOnTurnEnd(host)

      if (await heardTurnEnd(host, e.turnId, e.reason === 'aborted')) {
        await carryOn(host)
      }
    } else {
      await heardAgentTurnEnd(host, e.agentId)
    }

    return next(e)
  }).catch(($, e, next) => next(e))

  // The main conversation's next model request: after a tool of Claude's own
  // returned, the first message the window holds goes in a moment on, the
  // turn stopped there. A subagent's step is not the main conversation's.
  on('turn.step', async function* ($, e, next) {
    if (e.agentId === undefined) {
      heardStep(hostOf($), e.turnId)
    }

    return yield* next(e)
  }).catch(async function* ($, e, next) {
    return yield* next(e)
  })

  // A narration of the main conversation's, stored as it streams, waits
  // untold until a call carries it (summarised.ts).
  on('session.append', { door: 'response' }, async ($, e, next) => {
    heardRow(e)

    return next(e)
  }).catch(($, e, next) => next(e))

  // Every call, the window's own and its subagents', sitrep's among them,
  // heard as it starts and ends, and passed on as it came, but for the line
  // added where the main conversation's words reached Lee only as a summary.
  // Outer to sitrep's own tools, whose calls end most turns.
  on('tool.call', async ($, e, next) => {
    const turnId = toolStarting(e.agentId)

    try {
      return retold(
        { agentId: e.agentId, origin: next.origin },
        await throughCall(
          hostOf($),
          { id: e.tool_use_id, tool: e.tool, input: e, agentId: e.agentId },
          () => next(e),
        ),
      )
    } finally {
      toolReturned(turnId)
    }
  }).catch(($, e, next) => next(e))

  on('tool.check', async ($, e, next) => {
    const host = hostOf($)
    const verdict = await allowingSaved(host, e, await next(e))

    await heardCheck(host, e, verdict.decision)

    return verdict
  }).catch(($, e, next) => next(e))

  // Claude Code about to show Lee a permission dialog, unless the settings
  // hooks beneath answer it: in auto mode, only for a call the classifier
  // hands to Lee.
  on('classic.PermissionRequest', async ($, e, next) => {
    const answer = await next(e)

    await heardRequest(hostOf($), e, answer)

    return answer
  }).catch(($, e, next) => next(e))

  // The turn's end, as the classic Stop says it, with what it leaves pending
  // to wake the window; unless the settings hooks beneath block it, which
  // goes on with the turn. It and turn.complete come in either order.
  on('classic.Stop', async ($, e, next) => {
    const answer = await next(e)
    const host = hostOf($)

    if (isTurnStop(e, answer)) {
      await wakeOnTurnEnd(host)
    }

    await heardStop(host, e, answer)

    return answer
  }).catch(($, e, next) => next(e))

  // Answered within the hook's budget, read afresh at each look, since each
  // read of `next.budget` is a copy: past it Claude Code skips the hook, its
  // .catch unasked (deadline.ts).
  on('tool.call', { tool: OWN_TOOLS }, ($, e, next) =>
    answerCall(hostOf($), e, { left: () => next.budget.remainingMs, signal: next.signal }),
  ).catch(($, e, next) =>
    next.called
      ? next(e)
      : { deny: `The sitrep board could not take that: ${next.error.message ?? next.error.kind}.` },
  )

  on('prompt.submit', async ($, e, next) => {
    // The board's own message carries no board context: its replies are the
    // change, written once it is taken; the rest rides in with the next prompt.
    if (isBoardMessage(e.origin)) {
      return next(e)
    }

    const host = hostOf($)
    const isLees = isLeesInput(e.origin)
    const enter = async (wentOn: WentOn) => {
      // Lee's input lifts Claude Code's refusal after a stop before any hook
      // hears it. The window stays marked stopped while it may yet start a
      // turn, whose start lifts the mark, so no look puts the board's message
      // in ahead of it; it lifts here only should the prompt go no further.
      // A prompt of his that goes no further lets the first held go a moment
      // after this hook's dispatch (`duringPrompt`), not inside it: a submit
      // made inside this hook hangs on the prompt it hears (in the test kit).
      const wentNowhere = async () => {
        if (isLees) {
          await liftStop(host).catch(logFailure(host, 'ending the wait on your input'))
        }
      }

      if (isLees) {
        inputArriving()
      }

      // A prompt the answering mode takes goes no further, so it takes no board context either.
      const taken = await captured(host, e, next.signal)

      if (taken !== undefined && 'drop' in taken) {
        await wentNowhere()

        return taken
      }

      // Rewritten as the board's own message, which takes no board context,
      // its attachments passing through as Lee attached them.
      if (taken !== undefined) {
        const entered = await taken.enter(text => next({ ...e, text }).then(wentOn))

        if (entered.drop !== undefined) {
          await wentNowhere()
        }

        return entered
      }

      // Lee's own prompt wakes the session he snoozed, before the board's change is read, so it rides in with it.
      if (isLees) {
        await wakeByLeesPrompt(host).catch(logFailure(host, 'waking the session on your prompt'))
      }

      const change = await serially(() => boardChange(host))
      const entered = await next(
        change === undefined ? e : { ...e, context: [...(e.context ?? []), change.context] },
      ).then(wentOn)

      if (entered.drop !== undefined) {
        await wentNowhere()
      } else if (change !== undefined) {
        await markTold(host, change)
      }

      return entered
    }

    // A prompt raised over the main conversation's running turn, whatever its
    // origin, waits in Claude Code's queue until a request of the turn takes
    // it in: counted from here, before it can be, and taken off should the
    // answering mode take it or a hook beneath drop it. Nothing goes from the
    // board while Lee's prompt is on its way to its turn, its hooks and the
    // start of the turn it goes on to: it would queue behind that turn, past
    // taking back.
    return raisedOver(e, () => (isLees ? duringPrompt(host, enter) : enter(entered => entered)))
  }).catch(($, e, next) => next(e))

  // A queued prompt taken into a request, out of Claude Code's queue: the
  // main conversation's counts against those raised over its turn.
  on('prompt.attachment', { type: 'queued_command' }, ($, e, next) => {
    promptAttached(e.agentId)

    return next(e)
  }).catch(($, e, next) => next(e))

  // The prompt box emptied by a submit or by Lee: a slash command he typed
  // mid-turn raises nothing else until the turn ends.
  on('prompt.change', { origin: { kind: 'clear' } }, ($, e, next) => {
    promptCleared()

    return next(e)
  }).catch(($, e, next) => next(e))

  on('session.end', async ($, e, next) => {
    const host = hostOf($)

    // Claude Code refuses the window's prompts after a stop only in the
    // conversation stopped; lifted first, so no look meanwhile lets the
    // inbox's message go, as one held for a stop gone stale.
    await liftStop(host).catch(logFailure(host, 'ending the wait on your input'))
    // A /clear or an in-process /resume ends the conversation, its Claude
    // living on into the next: the window is the ended one's no longer.
    await serially(() => letGo(host, e.reason === 'clear' || e.reason === 'resume')).catch(
      logFailure(host, 'letting go of the attached session'),
    )
    await heardConversationEnd(host)
    await conversationEnded(host, e.reason === 'clear')

    return next(e)
  }).catch(($, e, next) => next(e))

  // An in-process /resume ends one conversation (session.end lets go of its
  // session) and resumes another, for which no session.start fires. Here
  // `$.session.id()` still names the conversation that ended (live): the
  // resumed one is the event's.
  on('classic.SessionStart', async ($, e, next) => {
    if (e.source === 'resume') {
      const host = hostOf($)

      await serially(() => rejoin(host, e.session_id)).catch(
        logFailure(host, "rejoining the resumed conversation's session"),
      )
    }

    return next(e)
  }).catch(($, e, next) => next(e))

  // A slash command Lee types lifts Claude Code's refusal after a stop, as a
  // prompt does, lifted here before it runs, as a /reload-plugins ends this
  // load. Nothing is submitted while it runs: a prompt would wait on it, as
  // on a /compact, its quiet passing, or land in a conversation a /resume
  // replaces. The next look carries on, a submit from this hook being
  // refused. Typed in the prompt box, it answers the clear its Enter made:
  // an immediate command, /sitrep among them, runs at once, mid-turn too.
  on('command.run', async ($, e, next) => {
    commandRan(e.origin)

    if (!isLeesInput(e.origin)) {
      return next(e)
    }

    await heardInput(hostOf($))

    return duringCommand(() => next(e))
  }).catch(($, e, next) => next(e))

  on('command.run', { command: 'sitrep' }, async $ => {
    await openBoard(hostOf($))

    return {}
  }).catch(() => ({ text: 'The sitrep board could not open.' }))

  // Inside Lee's press, whose submit Claude Code takes though Lee stopped
  // Claude's turn: the hook's own $ carries the press, which the board's
  // own buttons, bound to the $ it was drawn with, do not.
  on('ui.press', { plugin: 'sitrep', element: [SEND, SEND_NOW] }, async ($, e) => {
    const { host, isDock } = await pressedOn($, e.surface)
    const pressed = e.element === SEND ? sendReady(host, isDock) : sendHeld(host)

    await pressed.catch(logFailure(host, 'sending'))

    return { element: e.element }
  }).catch(pressFailed)

  on('ui.press', { plugin: 'sitrep', element: new RegExp(`^${EXPLAIN}`) }, async ($, e) => {
    const { host, isDock } = await pressedOn($, e.surface)
    const at = explainedAt(e.element)

    if (at !== undefined) {
      await explainNow(host, isDock, at).catch(logFailure(host, 'explaining an ask'))
    }

    return { element: e.element }
  }).catch(pressFailed)

  on('ui.press', { plugin: 'sitrep', element: BAND_KEYS }, async ($, e) => {
    await pressBand(hostOf($), e.element)

    return { element: e.element }
  }).catch(pressFailed)

  on('ui.close', { id: PANE }, async ($, e, next) => {
    const closed = await next(e)

    await boardClosed(hostOf($))

    return closed
  }).catch(($, e, next) => next(e))

  on('ui.render', { component: 'AbovePrompt' }, async ($, e, next) => {
    heardSurvey(e.surface, e.props.hasSurvey)

    const scene = e.props.hasSurvey ? undefined : await sceneOf(hostOf($))

    if (scene === undefined) {
      return next(e)
    }

    const beneath = await next({
      ...e,
      props: { ...e.props, maxRows: e.props.maxRows - BAND_ROWS },
    })

    return drawBand($.ui.resolve(e), e.surface, e.props.bodyColumns, scene, beneath)
  })

  // From Claude Code 2.1.323 each plugin's row above the prompt is asked of it
  // alone, the band's too, and a matcher on `plugin` matches nothing before
  // that. A plugin whose hooks sit beneath sitrep's is given the rows the band
  // leaves it, as the band's own chain gave them before.
  on('ui.render', { component: 'AbovePrompt', plugin: '*' }, async ($, e, next) =>
    next({ ...e, props: besideBand(e.plugin, e.props, await hasScene(hostOf($))) }),
  )

  on('ui.render', { component: 'AbovePromptList' }, ($, e, next) =>
    next({ ...e, props: { ...e.props, rows: bandLast(e.props.rows) } }),
  )

  on('ui.render', { component: 'Pane', requestId: PANE }, async ($, e) => {
    const host = hostOf($)
    const scene = await sceneOf(host)

    return drawPane(
      $.ui.resolve(e),
      e.surface,
      actionsOf(host),
      e.props,
      scene,
      clipOf(scene?.scroll ?? null),
    )
  })

  // Docked, the board moves its own list, clipped above Ready to send, and
  // holds the engine's window at the top, where there is nothing to scroll.
  on('ui.scroll', { requestId: PANE }, async ($, e, next) =>
    (await scrollList(hostOf($), e)) ? next({ ...e, offset: 0 }) : next(e),
  ).catch(($, e, next) => next(e))

  on('ui.focus', { requestId: PANE }, async ($, e, next) => {
    await revealFocus(hostOf($), e)

    return next(e)
  }).catch(($, e, next) => next(e))

  // The board's Clients post: each block of a docked board's list the rows it takes, and the
  // header where Claude Code seated the board.
  on('ui.message', { requestId: PANE }, async ($, e, next) => {
    const host = hostOf($)

    heardRows(host, e.data)
    await heardPlacement(host, e.surface, e.data)

    return next(e)
  }).catch(($, e, next) => next(e))

  // A refused or interrupted call keeps the engine's own row, so what went wrong shows.
  on('ui.render', { component: 'ToolUse', props: { tool: OWN_TOOLS } }, async ($, e, next) => {
    const host = hostOf($)
    const line =
      e.props.isErrored || e.props.isInterrupted
        ? undefined
        : await toolLine(e.props.tool, e.props.input, {
            kept: () => nameKept(host, e.props.tool_use_id),
            held: () => heldSession(host),
          })

    return line === undefined ? next(e) : drawToolRow($.ui.resolve(e), line)
  })

  on('ui.render', { component: 'ToolResult', props: { tool: OWN_TOOLS } }, ($, e, next) =>
    e.props.isErrored ? next(e) : drawToolResult($.ui.resolve(e)),
  )
}
