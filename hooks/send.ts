/**
 * Sending Ready to send. The replies to other sessions are written into their
 * inboxes first (letters.ts). The held session's go in as Lee's own message
 * (deliver.ts), and with them every pick-up, whichever session of the
 * project parked its item, while that session is filed under the held
 * one's project as the send reads it, their reply ids fixed as the send is
 * claimed, and only once Claude Code has taken it are they written, each
 * reply and a delivered mark together, into the session whose item each
 * answers. A send it refuses leaves every reply queued. A send carries a
 * reply only while its item takes it (`sendable`): one to an item closed,
 * or holding another answer of Lee's, or to an ask of another session
 * finished, which no reply reaches, stays in Ready to send, saying why.
 *
 * A message sent while Claude is mid-turn the window holds until that turn
 * ends, which can take minutes, and Lee can take it back until then
 * (deliver.ts); the replies it carries stay frozen in the queue, and taken
 * back are there as they were. Replies queued meanwhile are no part of it:
 * a send carries them as a message of their own, which goes in after it.
 */
import { boardMessage } from '../core'
import { deliver, sendHeld, STILL_THERE } from './deliver'
import type { Host } from './host'
import { sendLetters } from './letters'
import { leftOut, replyBodies, sendable, unsentTo, type LeftOut, type Sending } from './queue'
import { attached, readForSend, refresh, serially } from './window'

const BEHIND = `Not sent yet: replies from another session are going in first. ${STILL_THERE}`

/** The held session as it stands, and the window's hold on it. */
const heldNow = (host: Host) =>
  serially(async () => {
    const session = await refresh(host)
    const held = attached()

    return session === undefined || held === undefined ? undefined : { session, held }
  })

/** What a send did with the held session's replies: claimed their message, met one in flight it is not claimed behind, or carried none, leaving each for why. */
type Here = { is: 'claimed' } | { is: 'heldBack' } | { is: 'none'; left: readonly LeftOut[] }

/** Why a send leaves a reply whose item takes it no more: answered, or closed by Claude or by Lee's drop. */
const BARRED: readonly LeftOut[] = ['answered', 'resolved', 'dropped']

/** Why a send carried nothing at all, by why it left the replies it held: their items changed, or answered or closed, or their sessions finished, no reply reaching them, or filed under another project, or not read, or several of these. */
const nothingSent = (left: readonly LeftOut[]) => {
  const why = [
    left.includes('changed') && 'have changed since',
    left.some(each => BARRED.includes(each)) && 'are answered or closed already',
    left.includes('finished') && 'are in finished sessions',
    left.includes('moved') && 'are in another project now',
    left.includes('unread') && "are in sessions that can't be read",
  ].filter(Boolean)

  return `Nothing to send: the items replied to ${why.join(', or ')}. ${STILL_THERE}`
}

/**
 * Sends the replies of `sending` in Ready to send that go to the held
 * session, its own and every pick-up, that no send in flight carries and
 * their items take now (`sendable`), a pick-up's only while the session
 * that parked its item is filed under the held session's project, `claimed`
 * running once their message is claimed.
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
      replies: replyBodies(session, message.replies, { folded, flights }),
    },
    claimed,
  )

  if (ahead?.source === 'inbox') {
    host.ui.toast(BEHIND)
  }

  return ahead === undefined ? { is: 'claimed' } : { is: 'heldBack' }
}

/**
 * Sends what in Ready to send `sending` picks, everything unless it says,
 * that its item takes now: other sessions' into their inboxes, then the
 * held session's. Whatever it leaves out stays queued. `claimed` runs
 * once, as soon as any of it has gone: the held session's message claimed,
 * else the letters written; never once nothing went. A send that carried
 * nothing at all says why it left what it held. Whatever it claimed, the
 * first message in flight goes as it can: from Lee's press, though he
 * stopped Claude's turn.
 */
export const send = async (
  host: Host,
  claimed: () => Promise<void>,
  sending: Sending = () => true,
) => {
  const letters = await sendLetters(host, sending)
  const here = await sendHere(host, claimed, sending)

  await sendHeld(host)

  if (letters.isLettered && here.is !== 'claimed') {
    await claimed()
  }

  if (!letters.isLettered && here.is === 'none') {
    const left = [...letters.left, ...here.left]

    if (left.length > 0) {
      host.ui.toast(nothingSent(left))
    }
  }
}
