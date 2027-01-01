/**
 * Sending Ready to send. The replies to other sessions are written into their
 * inboxes first (letters.ts). The held session's go in as Lee's own message
 * (deliver.ts), and with them every pick-up, whichever session of the
 * project parked its item, while that session is filed under the held
 * one's project as the send reads it, and every comment Lee added on no
 * item, their ids fixed as the send is claimed. Only once Claude Code has
 * taken it is each reply written, a delivered mark with it, into the session
 * whose item it answers; a comment on no item is written nowhere. A send it
 * refuses leaves every reply queued. A send carries a reply only while its
 * item takes it (`sendable`): one to an item closed, or holding another
 * answer of Lee's, or to an ask of another session finished, which no reply
 * reaches, stays in Ready to send, saying why.
 *
 * A message sent while Claude is mid-turn the window holds until that turn
 * ends, which can take minutes, and Lee can take it back until then
 * (deliver.ts); the replies it carries stay frozen in the queue, and taken
 * back are there as they were. Replies queued meanwhile are no part of it:
 * a send carries them as a message of their own, which goes in after it.
 */
import { boardMessage } from '../core'
import type { SitrepQueued } from '../types'
import { deliver, sendHeld, STILL_THERE } from './deliver'
import type { Host } from './host'
import { sendLetters, type Went } from './letters'
import { counted } from './look'
import { changeQueue } from './media'
import {
  carriedBodies,
  isCarried,
  isReply,
  leftOut,
  sendable,
  sendingOnly,
  unqueuing,
  unsentTo,
  type LeftOut,
  type Sending,
} from './queue'
import { attached, readForSend, refresh, serially } from './window'

const BEHIND = `Not sent yet: replies from another session are going in first. ${STILL_THERE}`

/** The held session as it stands, and the window's hold on it. */
const heldNow = (host: Host) =>
  serially(async () => {
    const session = await refresh(host)
    const held = attached()

    return session === undefined || held === undefined ? undefined : { session, held }
  })

/** What a send did with the held session's replies: claimed their message, met the inbox's message or another in flight it is not claimed behind, or carried none, leaving each for why. */
type Here =
  | { is: 'claimed' }
  | { is: 'behindInbox' }
  | { is: 'heldBack' }
  | { is: 'none'; left: readonly LeftOut[] }

/** Why a send leaves a reply whose item takes it no more: answered, or closed by Claude, by Lee's drop or as seen. */
const BARRED: readonly LeftOut[] = ['answered', 'resolved', 'dropped', 'seen']

/** Why a send carried nothing at all, by why it left the replies it held: their items changed, or answered or closed, or holding Lee's explain on its way already, or their sessions finished, no reply reaching them, or filed under another project, or not read, or several of these. */
const nothingSent = (left: readonly LeftOut[]) => {
  const why = [
    left.includes('changed') && 'have changed since',
    left.some(each => BARRED.includes(each)) && 'are answered or closed already',
    left.includes('explaining') && 'have an explain on its way already',
    left.includes('finished') && 'are in finished sessions',
    left.includes('moved') && 'are in another project now',
    left.includes('unread') && "are in sessions that can't be read",
  ].filter(Boolean)

  return `Nothing to send: the items replied to ${why.join(', or ')}. ${STILL_THERE}`
}

/**
 * Sends the replies of `sending` in Ready to send that go to the held
 * session, its own, every pick-up and every added comment, that no send in
 * flight carries and their items take now (`sendable`), a pick-up's only
 * while the session that parked its item is filed under the held session's
 * project, `claimed` running once their message is claimed.
 */
const sendHere = async (
  host: Host,
  claimed: () => Promise<void>,
  sending: Sending,
): Promise<Here> => {
  const here = await heldNow(host)

  if (here === undefined) {
    return { is: 'none', left: [] }
  }

  const { session, held } = here
  const [queue, flights] = await Promise.all([host.state.queue.read(), host.state.inFlight.read()])
  const replies = unsentTo(queue, flights, held, session.id).filter(sending)
  const read = await readForSend(host, session, replies)
  const { folded } = read
  const message = boardMessage(session, sendable(session.id, read, replies), reply =>
    folded.get(reply.session),
  )

  if (message === undefined) {
    return { is: 'none', left: leftOut(session.id, read, replies) }
  }

  const ahead = await deliver(
    host,
    {
      source: 'send',
      project: held.project,
      session: session.id,
      writer: held.writer,
      text: message.text,
      lines: message.lines,
      replies: carriedBodies(session, message.replies, { folded, flights }),
    },
    claimed,
  )

  if (ahead === undefined) {
    return { is: 'claimed' }
  }

  return ahead.source === 'inbox' ? { is: 'behindInbox' } : { is: 'heldBack' }
}

/** What a send did: what went to each other session, what it did with the held session's replies, and why it left each reply where none went. */
type Sent = { went: readonly Went[]; here: Here; left: readonly LeftOut[] }

/** Whether any of a send went: the held session's message claimed, or letters written. */
const isSent = ({ went, here }: Sent) => went.length > 0 || here.is === 'claimed'

/**
 * Sends what in Ready to send `sending` picks that its item takes now:
 * other sessions' into their inboxes, then the held session's. Whatever it
 * leaves out stays queued. `claimed` runs once, as soon as any of it has
 * gone: the held session's message claimed, else the letters written;
 * never once nothing went. Where Lee's press is for the held session, the
 * first message in flight goes as it can, whatever it claimed: from his
 * press, though he stopped Claude's turn.
 */
const sendPicked = async (
  host: Host,
  claimed: () => Promise<void>,
  sending: Sending,
  isForHeld: boolean,
): Promise<Sent> => {
  const letters = await sendLetters(host, sending)
  const here = await sendHere(host, claimed, sending)

  if (isForHeld) {
    await sendHeld(host)
  }

  if (letters.went.length > 0 && here.is !== 'claimed') {
    await claimed()
  }

  return { ...letters, here, left: [...letters.left, ...(here.is === 'none' ? here.left : [])] }
}

const sentWords = (went: readonly Went[]) =>
  `Sent ${went.map(({ name, count }) => `${counted(count, 'reply', 'replies')} to ${name}`).join(' and ')}.`

/**
 * Sends everything in Ready to send that its item takes now (`sendPicked`),
 * saying where it went, or that the held session's replies wait behind the
 * inbox's; one that carried nothing at all says why it left what it held.
 */
export const send = async (host: Host, claimed: () => Promise<void>) => {
  const sent = await sendPicked(host, claimed, () => true, true)

  if (sent.went.length > 0) {
    host.ui.toast(sentWords(sent.went))
  }

  if (sent.here.is === 'behindInbox') {
    host.ui.toast(BEHIND)
  }

  if (!isSent(sent) && sent.here.is === 'none' && sent.left.length > 0) {
    host.ui.toast(nothingSent(sent.left))
  }
}

/** Why an explain went nowhere, after "Not explained: ": the held session's message behind the inbox's, or why the send left it. */
const UNEXPLAINED: Record<LeftOut | 'behind', string> = {
  behind: 'replies from another session are going in first. Press explain again once they are in.',
  changed: 'that ask is no longer on the board.',
  answered: 'that ask is answered already.',
  resolved: 'Claude closed that ask.',
  dropped: 'that ask is closed.',
  seen: 'that ask is closed.',
  explaining: 'an explain is on its way to it already.',
  finished: 'its session is finished.',
  moved: 'its session is in another project now.',
  unread: "its session can't be read.",
}

/** Why a send of an explain alone sent nothing (`UNEXPLAINED`); a session that could not be read, as an ask no longer there. */
const unexplained = ({ here, left }: Sent) =>
  here.is === 'behindInbox' ? 'behind' : (left[0] ?? 'changed')

/**
 * Takes an explain a send left out of the queue, and says whether it was
 * there to take: not where a send in flight carries it, a press racing this
 * one sent it already, or another reply to its ask took its place.
 */
const unqueueLeft = async (host: Host, explain: SitrepQueued) => {
  const flights = await host.state.inFlight.read()
  let isLeft = false

  await changeQueue(host, replies => {
    isLeft =
      replies.some(queued => isReply(queued, explain)) && !isCarried(flights, explain)

    return isLeft ? unqueuing(replies, explain.session, explain.item) : replies
  })

  return isLeft
}

/**
 * Sends Lee's explain, queued, at once and on its own, the rest of Ready to
 * send left queued; one into another session's inbox pushes nothing this
 * window holds. One that went nowhere leaves the queue too, a toast
 * saying why: an explain is pressed again, never left to wait in Ready to
 * send. Behind the inbox's message it claims nothing, as any send.
 */
export const sendExplain = async (
  host: Host,
  claimed: () => Promise<void>,
  explain: SitrepQueued,
) => {
  const sent = await sendPicked(
    host,
    claimed,
    sendingOnly(explain),
    explain.session === attached()?.session,
  )
  const [went] = sent.went

  if (went !== undefined) {
    host.ui.toast(`Explain sent to ${went.name}: Claude explains it in that session's window.`)
  }

  if (isSent(sent)) {
    return
  }

  if (await unqueueLeft(host, explain)) {
    host.ui.toast(`Not explained: ${UNEXPLAINED[unexplained(sent)]}`)
  }
}
