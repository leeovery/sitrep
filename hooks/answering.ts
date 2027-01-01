/**
 * Writing to an item in Lee's own prompt box (DESIGN.md, "Answering an
 * ask"). ✎ on the board puts the window in the mode for an ask or a parked
 * item, and the next Enter at the prompt is taken as the ask's answer, a
 * comment on it, or the note of the parked item's pick-up: queued in Ready
 * to send with everything else, and nothing of it goes to Claude. Ready to
 * send's + puts it in the mode for a comment on no item, queued the same.
 *
 * The mode is one-shot, and is the surface's it began on: only an Enter
 * there is taken, and only there does it show. It stands exactly while the
 * next Enter would be taken: while its item, as the board reads it, in full
 * or in its project's briefs and parked items, can still take the reply.
 * Once it cannot (closed or picked up, answered from elsewhere, an ask's
 * session finished, no reply reaching it, a send carrying its reply) the
 * next Enter goes to Claude as ever, and the mode ends. The held session
 * finished, or a parked item's, ends nothing: a reply there goes in this
 * window's own message, and the item is its project's. An item whose
 * session the board has not read yet leaves it standing, unshown. A comment
 * on no item has none to end it: only a send carrying that comment as Lee
 * writes it again does, or the window letting its session go, to hold
 * another or none, which ends any mode.
 *
 * A prompt carrying an attachment, an image, waits in Ready to send as any
 * does: each attachment is saved as a file of sitrep's while the hook is in
 * flight, and the reply's words name it where its placeholder sat
 * (media.ts). Where any can't be saved, Lee's prompt rides in at once
 * instead, rewritten as the board's own words for that one reply, its
 * attachments with it: a message in flight from the moment it is decided,
 * as a send is from its claim, but submitted by Lee's Enter, and written
 * down once Claude Code takes it. It goes into this window's Claude, so
 * only for a reply that goes to the session the window holds: to an item of
 * its own, a pick-up of an item any session of its project parked, or a
 * comment on no item.
 *
 * What Lee has typed there already is no bar to it: the draft stays in the
 * box, and the next Enter takes it, whatever he attached with it (Lee, 31
 * December 2026). Only words the mode is to put there itself need the box
 * empty. The box the mode reads, fills and clears is the terminal's: a mode
 * begun in Claude's app leaves a draft there as it is.
 *
 * Ended with nothing taken, the mode takes back the words it put in the
 * prompt box, so none of the board's words go to Claude unasked; a draft of
 * Lee's it leaves there.
 */
import type {
  PromptOrigin,
  PromptSubmitAttachment,
  PromptSubmitInput,
  RenderSurface,
} from 'claude-code'
import {
  barredBy,
  boardMessage,
  isAnswer,
  reaches,
  takes,
  type Item,
  type Verdict,
} from '../core'
import type {
  SitrepAdding,
  SitrepAnswering,
  SitrepAnsweringItem,
  SitrepAttachment,
  SitrepInFlight,
  SitrepQueued,
} from '../types'
import { claimRide, letRideGo, rideTaken, type Ridden } from './deliver'
import { logFailure, type Host } from './host'
import { changeQueue, removeMedia, savedWith } from './media'
import { unwrapPastes } from './paste'
import { briefOf, canReach, filedAt, parkedOf } from './places'
import {
  apartFrom,
  carriedBodies,
  goesTo,
  isCarried,
  leftOut,
  leftOutOnceClaimed,
  queuedAs,
  queuedOn,
  queuing,
  type Folded,
  type LeftOut,
} from './queue'
import { sceneOf, type Scene } from './scene'
import { flightNow, readForSend, readHeld, refresh, serially } from './window'

/** The mode as it stands on an item: what it writes, and the item it writes to. */
export type AnsweringItem = { answering: SitrepAnsweringItem; item: Item }

/** The mode as it stands: writing to an item, or a comment on none. */
export type Answering = AnsweringItem | { answering: SitrepAdding; item?: undefined }

/** The mode as the board reads its item: standing, or over once the item can take the reply no longer. */
type Standing = Answering | 'over'

/** What a hook's `next` settles to: entered, or dropped, and why. */
type Entered = { drop?: string }

/**
 * Lee's prompt let in as the board's words for the reply, its attachments
 * with it, the reply claimed as a message in flight: `enter` passes the
 * prompt on, rewritten, through `pass`, and settles the claim by what
 * becomes of it.
 */
export type LetIn = { enter: <R extends Entered>(pass: (text: string) => Promise<R>) => Promise<R> }

/** What the mode makes of Lee's prompt: dropped, taken or kept in the box, and why, for the transcript; or let in. */
export type Captured = { drop: string } | LetIn

/** Whether what Lee is writing is a comment on no item. */
const isAdding = (answering: SitrepAnswering): answering is SitrepAdding =>
  answering.as === 'added'

/** What the next Enter queues on an item, by what the mode was entered for. */
const VERDICT: Record<SitrepAnsweringItem['as'], Verdict> = {
  answer: 'answer',
  comment: 'comment',
  pickup: 'pickup',
}

/** Where each of Lee's own prompts comes from: Enter at the terminal's prompt, or in Claude's app, through the Remote Control bridge. */
const SURFACE_OF: Partial<Record<PromptOrigin['kind'], SitrepAnswering['surface']>> = {
  composer: 'terminal',
  bridge: 'mobile',
}

/** Why ✎ edit is refused over a draft: the words to edit need the box. */
export const DRAFT = 'The prompt has a draft in it: send or clear it first, then edit.'

/** Why a press is refused over words the mode put in the prompt and Lee has changed: they are the reply's he is editing, not a draft for another. */
export const EDITING =
  'The prompt holds a reply you are editing: press Enter to keep it, or clear it, then try again.'

/** Why a taken prompt went no further, as the transcript's one line, by what the reply does: an answer closes its ask. */
export const TAKEN: Record<SitrepAnswering['as'], string> = {
  answer: 'Your answer waits in Ready to send.',
  comment: 'Your comment waits in Ready to send.',
  pickup: 'Your pick-up waits in Ready to send.',
  added: 'Your comment waits in Ready to send.',
}

/** Why a prompt the mode could not take went no further: back in the box, for Lee to put right. */
export const NOT_TAKEN = 'Kept in the prompt: the board is waiting for your answer.'

/** Why words the mode put in the prompt are still there once it ended: Lee changed them. */
export const LEFT =
  'The board is no longer waiting for your answer: the words you changed are left in the prompt.'

const EMPTY = 'Write your answer in the prompt first, or cancel it on the band.'

/** Why a prompt carrying an attachment that can't be saved is kept: unsaved, it can go only into this window's Claude. */
export const ELSEWHERE =
  "The attachment couldn't be saved, so it can go only to this window's session: take it out to answer in words, or answer from that session's window."

/** Why a reply can't go in with Lee's prompt, as Ready to send says it leaves one out, its session read afresh. */
export const CANNOT_RIDE: Record<LeftOut, string> = {
  changed: 'Not sent: it has changed since.',
  answered: 'Not sent: already answered.',
  onItsWay: 'Not sent: one is on its way already.',
  resolved: 'Not sent: Claude closed it.',
  dropped: 'Not sent: you dropped it.',
  seen: 'Not sent: you marked it seen.',
  finished: 'Not sent: the session is finished.',
  moved: 'Not sent: its session is in another project.',
  unread: "Not sent: its session can't be read.",
}

/** How long after a taken prompt is dropped the box is cleared: once the engine has put it back. */
export const CLEAR_AFTER_DROP_MS = 100

/** The surfaces whose band a survey holds, as each was last drawn: the mode is hidden there, so takes nothing there. */
const surveyed = new Set<RenderSurface>()

/** Records, as a surface's band is drawn, whether a survey holds it in the band's place. */
export const heardSurvey = (surface: RenderSurface, isHeld: boolean) => {
  if (isHeld) {
    surveyed.add(surface)
  } else {
    surveyed.delete(surface)
  }
}

/** The board has read none of what tells where the mode's item stands. */
const UNREAD = 'unread'

/** An item of `session` as it can take the mode's reply: one a reply can reach (`reaches`). */
const answerable = (scene: Scene, session: string, item: Item | undefined) =>
  item !== undefined && canReach(scene, session, item) ? item : undefined

/**
 * The mode's item as the board reads it, where it can take the reply: in a
 * session it has in full, else among its project's parked items, else in
 * its session's brief, which lists only its open asks; `UNREAD` while it has
 * read none of them.
 */
const seenIn = (
  scene: Scene,
  { session, item }: SitrepAnsweringItem,
): Item | undefined | typeof UNREAD => {
  const filed = filedAt(scene, session)

  if (filed !== undefined) {
    return answerable(scene, session, filed.session.items.get(item))
  }

  const parked = parkedOf(scene, session, item)

  if (parked !== undefined) {
    return parked
  }

  const brief = briefOf(scene, session)

  return brief === undefined
    ? UNREAD
    : answerable(
        scene,
        session,
        brief.asks.find(each => each.id === item),
      )
}

/** Whether an item is open to the mode's reply (`barredBy`), and of a shape that takes it. */
const isOpenTo = (item: Item, as: SitrepAnsweringItem['as']) =>
  barredBy(item, VERDICT[as]) === undefined && takes(item, VERDICT[as])

/** Whether the item can take the reply: open to it, and not carried by a send. */
const canTake = (scene: Scene, { session, as }: SitrepAnsweringItem, item: Item) => {
  const queued = queuedOn(scene.queue, session, item.id)

  return isOpenTo(item, as) && (queued === undefined || !isCarried(scene.inFlight, queued))
}

/** Where the mode stands: over once its item can take the reply no longer, or a send carries the comment on none it writes again; undefined while the window is not answering, or the board has not read the item's session yet. */
const standingIn = (scene: Scene): Standing | undefined => {
  const { answering } = scene

  if (answering === null) {
    return undefined
  }

  if (isAdding(answering)) {
    return isCarried(scene.inFlight, answering) ? 'over' : { answering }
  }

  const seen = seenIn(scene, answering)

  if (seen === UNREAD) {
    return undefined
  }

  return seen !== undefined && canTake(scene, answering, seen) ? { answering, item: seen } : 'over'
}

/** The mode, while it stands, as the surface it began on shows it; undefined anywhere else, and while it does not stand. */
export const answeringIn = (scene: Scene, surface: RenderSurface): Answering | undefined => {
  const standing = standingIn(scene)

  return standing !== undefined && standing !== 'over' && standing.answering.surface === surface
    ? standing
    : undefined
}

/** The verdicts a comment goes with, as their note, queued on its ask: a yes, a choice or a tick. */
const CARRIERS: readonly Verdict[] = ['yes', 'choose', 'tick']

/** A yes, a choice or a tick queued on the ask, which a comment goes with, as its note. */
const carrierOf = ({ session, item, as }: SitrepAnswering, queue: readonly SitrepQueued[]) => {
  const queued = queuedOn(queue, session, item)

  return as === 'comment' && queued !== undefined && CARRIERS.includes(queued.verdict)
    ? queued
    : undefined
}

/** What a reply of the mode's queues as: an answer; a comment, as the note of a yes, a choice or a tick queued on the ask, else on its own; a pick-up, its note the words; a comment on no item, as itself. */
const replyOf = (
  answering: SitrepAnswering,
  queue: readonly SitrepQueued[],
  note: string,
): SitrepQueued => {
  const { project, session, item } = answering

  if (isAdding(answering)) {
    return { project, session, item, verdict: 'added', note }
  }

  const carrier = carrierOf(answering, queue)

  return carrier === undefined
    ? { project, session, item, verdict: VERDICT[answering.as], note }
    : { ...carrier, note }
}

/**
 * What the mode has Lee write, as the board words it, by what the reply
 * does: an answer where it closes the ask, as a comment on an ask read from
 * its kind as a decide does; else what it was entered for: a comment where
 * the ask stays open, or the words go with a yes, a choice or a tick; a
 * pick-up.
 */
export const writtenAs = (
  { answering, item }: AnsweringItem,
  queue: readonly SitrepQueued[],
): SitrepAnsweringItem['as'] =>
  item.type === 'ask' &&
  carrierOf(answering, queue) === undefined &&
  isAnswer(item, VERDICT[answering.as])
    ? 'answer'
    : answering.as

/** Lets the mode go, whatever it put in the prompt left there. */
const forget = (host: Host) => host.state.answering.write(null)

/** Empties the prompt box where it still holds just the words the mode put there; changed since, it is left as Lee has it, and a toast says so. */
const takeBack = async (host: Host, ended: SitrepAnswering | null) => {
  if (ended?.filled === undefined) {
    return
  }

  const box = await host.prompt.read()

  if (box === ended.filled) {
    await host.prompt.clear()
  } else if (box.trim() !== '') {
    host.ui.toast(LEFT)
  }
}

/** Ends the mode with nothing taken, taking back the words it put in the prompt box. */
export const endAnswering = async (host: Host) => {
  const ended = await host.state.answering.read()

  await forget(host)
  await takeBack(host, ended).catch(logFailure(host, 'taking the words back out of the prompt'))
}

/**
 * Why the mode is not entered over what the prompt box holds, `was` the
 * mode standing: words that mode put there, changed since, are the reply's
 * Lee is editing; a draft of his gives no way to `text`, words to fill the
 * box with. Undefined where it is entered: over an empty box, over words
 * the mode put there, unchanged, or, with none to fill it with, over a
 * draft, which the next Enter there takes. The box is the terminal's, so a
 * press in Claude's app, which never fills it, is refused only over a reply
 * being edited at the terminal.
 */
const refusedOver = (box: string, was: SitrepAnswering | null, text: string | undefined) => {
  if (box.trim() === '' || box === was?.filled) {
    return undefined
  }

  if (was?.filled !== undefined) {
    return EDITING
  }

  return text === undefined ? undefined : DRAFT
}

/**
 * Puts the window in the mode, filling the prompt box with `text` to edit
 * what is queued already, unless what the box holds refuses it
 * (`refusedOver`). A draft it is entered over stays there; words the mode
 * itself put there give way to the new mode's.
 */
export const beginAnswering = async (host: Host, answering: SitrepAnswering, text?: string) => {
  const [box, was] = await Promise.all([host.prompt.read(), host.state.answering.read()])
  const refused = refusedOver(box, was, text)

  if (refused !== undefined) {
    host.ui.toast(refused)

    return
  }

  if (text !== undefined) {
    await host.prompt.fill(text)
  } else if (box === was?.filled) {
    await host.prompt.clear()
  }

  await host.state.answering.write(text === undefined ? answering : { ...answering, filled: text })
}

/** Ends the mode once the board reads that its item can take the reply no longer, so its item, opened again later, does not take it back up. */
export const settleAnswering = async (host: Host) => {
  if ((await host.state.answering.read()) === null) {
    return
  }

  const scene = await sceneOf(host)

  if (scene === undefined || standingIn(scene) === 'over') {
    await endAnswering(host)
  }
}

/** What Lee wrote, as a reply's words: blank lines at either end dropped, the indent of the first line kept. */
const wordsOf = (text: string) =>
  unwrapPastes(text)
    .replace(/^\s*\n/, '')
    .trimEnd()

/**
 * Clears the terminal's prompt box, the only one a mod can reach, of a
 * prompt taken from `surface` and dropped. The engine puts a prompt dropped
 * at the terminal back in the box, over a clear made while the hook runs
 * (live), so the clear waits until the drop has settled. The engine's types
 * don't say whether it does the same with one from Claude's app (as of 31
 * December 2026, not tried live). So for the app the box is cleared only
 * where it holds the very `text` submitted: anything else is Lee's draft at
 * the terminal.
 */
const clearOnceDropped = (host: Host, surface: SitrepAnswering['surface'], text: string) => {
  const clear = async () => {
    if (surface === 'terminal' || (await host.prompt.read()) === text) {
      await host.prompt.clear()
    }
  }

  host.clock.after(
    CLEAR_AFTER_DROP_MS,
    () => void clear().catch(logFailure(host, 'clearing the prompt')),
  )
}

/** Lee's prompt as he submitted it, and the reply's words made of it. */
type Written = { text: string; words: string }

/** Lee's words queued in Ready to send as the reply, nothing of them going to Claude; the prompt dropped, saying where they wait. */
const queued = async (
  host: Host,
  standing: Answering,
  { text, words }: Written,
): Promise<Captured> => {
  const queue = await host.state.queue.read()
  const as = standing.item === undefined ? standing.answering.as : writtenAs(standing, queue)

  await changeQueue(host, waiting => queuing(waiting, replyOf(standing.answering, waiting, words)))
  await forget(host)
  clearOnceDropped(host, standing.answering.surface, text)

  return { drop: TAKEN[as] }
}

/**
 * Passes Lee's prompt on, rewritten as the ride's text, and settles the
 * answer it carries by what becomes of it: taken, written down; dropped
 * beneath, let go, the mode standing again unless Lee began another
 * meanwhile; failed beneath, let go, the failure passed on.
 */
const enterWith =
  (host: Host, ride: SitrepInFlight, answering: SitrepAnswering) =>
  async <R extends Entered>(pass: (text: string) => Promise<R>) => {
    const entered = await pass(ride.text).catch(async (error: unknown) => {
      await letRideGo(host, ride)
      throw error
    })

    if (entered.drop === undefined) {
      await rideTaken(host, ride)
    } else {
      await letRideGo(host, ride)
      await host.state.answering.update(now => now ?? answering)
    }

    return entered
  }

/** Whether what the mode queues goes to the session the window holds, whose Claude takes Lee's prompt: a reply to its own item, a pick-up, or a comment on no item. */
const goesHere = (held: SitrepAttachment, answering: SitrepAnswering) =>
  goesTo(held, replyOf(answering, [], '')).session === held.session

/** The held session read afresh, in turn with whatever reads or changes the hold; as the scene has it where none is held now. */
const heldAfresh = async (host: Host, scene: Scene) =>
  (await serially(() => refresh(host))) ?? scene.session

/** Lee's prompt kept, the reply going nowhere, a toast saying why in Ready to send's words. */
const kept = (host: Host, why: LeftOut): Captured => {
  host.ui.toast(CANNOT_RIDE[why])

  return { drop: NOT_TAKEN }
}

/** Why the ride goes no more, read once it is claimed, and whether the mode, put back, would stand on its item as read then. */
type LeftOnceClaimed = { reason: LeftOut; isStanding: boolean }

/** Whether the mode's item, as `folded` has it but for the ride's own answer on its way, takes the mode's reply: from the window holding the ride's session, which a reply there reaches (`reaches`). */
const takesIn = (
  folded: Folded,
  { session, item, as }: SitrepAnsweringItem,
  ride: SitrepInFlight,
) => {
  const read = folded.get(session)
  const taking = read?.items.get(item)

  return (
    taking !== undefined &&
    reaches(ride.session, { id: session, isFinished: read?.finished !== undefined }, taking) &&
    isOpenTo(apartFrom(taking, ride), as)
  )
}

/**
 * Why the ride's reply goes no more, its item read afresh again once the
 * ride is claimed, as a send would read it, the ride's own answer on its
 * way barring nothing; and whether the mode, put back, would stand. Read
 * apart from the board's drawing, whose failure is no failure to read. A
 * session that no longer reads has changed, and holds no mode. A comment on
 * no item always goes: it has none to read.
 */
const leftOnceClaimed = async (
  host: Host,
  answering: SitrepAnswering,
  reply: SitrepQueued,
  ride: SitrepInFlight,
): Promise<LeftOnceClaimed | undefined> => {
  if (isAdding(answering)) {
    return undefined
  }

  const session = await serially(() => readHeld(host))

  if (session === undefined) {
    return { reason: 'changed', isStanding: false }
  }

  const read = await readForSend(host, session, [reply])
  const reason = leftOutOnceClaimed(read, reply, ride)

  return reason === undefined
    ? undefined
    : { reason, isStanding: takesIn(read.folded, answering, ride) }
}

/**
 * What the ride's claim makes of Lee's prompt: let in, claimed; kept, a
 * toast saying why, where its item, read again once claimed, takes the
 * reply no more, the mode standing again where its item still takes the
 * mode's reply, unless Lee began another meanwhile; on as any prompt where
 * a send in flight carries the item's reply already.
 */
const afterClaim = async (
  host: Host,
  answering: SitrepAnswering,
  ridden: Ridden<LeftOnceClaimed>,
): Promise<Captured | undefined> => {
  switch (ridden.is) {
    case 'claimed':
      return { enter: enterWith(host, ridden.ride, answering) }
    case 'left':
      if (ridden.why.isStanding) {
        await host.state.answering.update(now => now ?? answering)
      }

      return kept(host, ridden.why.reason)
    case 'carried':
      return undefined
  }
}

/**
 * Lee's prompt, carrying an attachment that can't be saved, let in as the
 * board's words for the reply, so the attachment goes with it: only for a
 * reply that goes to the session the window holds, whose Claude it goes
 * into, and only while the item, read afresh in its own session, takes the
 * reply as a send would carry it; else it is kept, a toast saying why. The
 * mode is over, and the reply claimed as a message in flight before it
 * goes, its item read afresh again once the claim has landed, then frozen
 * in Ready to send in place of what was queued on its item, so no send
 * carries that too. Where a send carries the item's reply already, the
 * prompt goes on as any prompt does.
 */
const letIn = async (
  host: Host,
  scene: Scene,
  { answering }: Answering,
  words: string,
): Promise<Captured | undefined> => {
  const held = await host.state.attachment.read()

  if (held === null || !goesHere(held, answering)) {
    host.ui.toast(ELSEWHERE)

    return { drop: NOT_TAKEN }
  }

  const [session, queue] = await Promise.all([heldAfresh(host, scene), host.state.queue.read()])
  const reply = replyOf(answering, queue, words)
  const read = await readForSend(host, session, [reply])
  const { folded } = read
  const [left] = leftOut(session.id, read, [reply])
  const message =
    left === undefined
      ? boardMessage(session, [reply], each => folded.get(each.session))
      : undefined

  if (message === undefined) {
    return kept(host, left?.why ?? 'changed')
  }

  await forget(host)

  const ridden = await claimRide(
    host,
    {
      source: 'send',
      project: held.project,
      session: session.id,
      writer: held.writer,
      text: message.text,
      replies: carriedBodies(session, message.replies, { folded, flights: await flightNow(host) }),
    },
    reply,
    queuedAs(queue, answering.session, answering.item),
    ride => leftOnceClaimed(host, answering, reply, ride),
  )

  return afterClaim(host, answering, ridden)
}

/**
 * Lee's words queued with his attachments saved and named in them; let in
 * with them where any can't be saved. A submission given up while they were
 * saved (`signal`) queues nothing, and leaves nothing saved.
 */
const withAttachments = async (
  host: Host,
  scene: Scene,
  standing: Answering,
  { text, words }: Written,
  attachments: readonly PromptSubmitAttachment[],
  signal: AbortSignal | undefined,
): Promise<Captured | undefined> => {
  const saved = await savedWith(host, attachments, words)

  if (saved === undefined) {
    return letIn(host, scene, standing, words)
  }

  if (signal?.aborted === true) {
    await removeMedia(host, saved.paths)

    return { drop: NOT_TAKEN }
  }

  return queued(host, standing, { text, words: saved.words })
}

/**
 * What the mode makes of Lee's prompt; undefined where it goes to Claude as
 * ever: a prompt not of Lee's own, one from a surface the mode is not shown
 * on, or one while a survey holds the band there. Its words are queued, each
 * attachment saved and named in them, the prompt dropped; words with an
 * attachment that can't be saved ride in with it. One with nothing in it is
 * kept, and the mode stands.
 */
export const captured = async (
  host: Host,
  { text, attachments = [], origin }: Pick<PromptSubmitInput, 'text' | 'attachments' | 'origin'>,
  signal?: AbortSignal,
): Promise<Captured | undefined> => {
  const surface = SURFACE_OF[origin.kind]

  if (surface === undefined) {
    return undefined
  }

  const answering = await host.state.answering.read()

  if (answering === null) {
    return undefined
  }

  const scene = await sceneOf(host)
  const standing = scene === undefined ? 'over' : standingIn(scene)

  if (scene === undefined || standing === 'over') {
    // Submitted where the mode began, the prompt in the box is the one going
    // to Claude now: nothing to take back.
    await (answering.surface === surface ? forget(host) : endAnswering(host))

    return undefined
  }

  if (standing?.answering.surface !== surface || surveyed.has(surface)) {
    return undefined
  }

  const words = wordsOf(text)

  if (words.trim() === '') {
    host.ui.toast(EMPTY)

    return { drop: NOT_TAKEN }
  }

  return attachments.length === 0
    ? queued(host, standing, { text, words })
    : withAttachments(host, scene, standing, { text, words }, attachments, signal)
}
