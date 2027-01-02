/**
 * The replies a press of Lee's sends at once and on its own, the rest of
 * Ready to send left for his next send: his explain of an ask (DESIGN.md,
 * "Explaining an ask"), and his Brief me to a briefing
 * (`.ledger/specs/built/briefings.md`). Each asks Claude for something in the
 * chat, so none is left to wait: one that goes nowhere leaves Ready to
 * send, a toast saying why, for Lee to press again. Only one he takes back
 * rests there. This file says which go so, how their presses are keyed, and
 * the words of each; what each does to its item is core's to say.
 */
import { BRIEFING_TAKES_NONE, briefMeComes, type Verdict } from '../core'
import type { SitrepItemRef, SitrepQueuedReply } from '../types'
import type { Went } from './letters'
import { addressed } from './places'
import type { Left, LeftOut } from './queue'

export type AtOnce = Extract<Verdict, 'explain' | 'brief'>

/** A reply that goes at once, as its press queues it. */
export type AtOnceReply = SitrepQueuedReply & { verdict: AtOnce }

/** Why one went nowhere: what left it out of its send, or this window's message behind the inbox's. */
type Nowhere = LeftOut | 'behind'

/** The words the window says of one. */
type Words = {
  /** What it is, in the middle of a sentence. */
  named: string
  /** What opens the toast saying one went nowhere. */
  refused: string
  /** Why it did, after that. */
  why: Record<Nowhere, string>
  /** The toast once it is in another session's inbox, by that session as the send read it. */
  sent: (to: Went) => string
  /** Why one in Ready to send will not go, or never went in, as its row there says it, where that is not what any other reply's says. */
  row: Partial<Record<LeftOut, string>>
}

const ITS_SESSION = {
  finished: 'its session is finished.',
  moved: 'its session is in another project now.',
  unread: "its session can't be read.",
} as const

const WORDS: Record<AtOnce, Words> = {
  explain: {
    named: 'an explain',
    refused: 'Not explained',
    why: {
      ...ITS_SESSION,
      behind:
        'replies from another session are going in first. Press explain again once they are in.',
      changed: 'that ask is no longer on the board.',
      answered: 'that ask is answered already.',
      resolved: 'Claude closed that ask.',
      dropped: 'that ask is closed.',
      seen: 'that ask is closed.',
      onItsWay: 'an explain is on its way to it already.',
    },
    sent: ({ name }) => `Explain sent to ${name}: Claude explains it in that session's window.`,
    row: { onItsWay: 'an explain is on its way' },
  },
  brief: {
    named: 'a Brief me',
    refused: 'Not briefed',
    why: {
      ...ITS_SESSION,
      behind:
        'replies from another session are going in first. Press Brief me again once they are in.',
      changed: 'that briefing is no longer on the board.',
      answered: BRIEFING_TAKES_NONE.briefed.after,
      resolved: BRIEFING_TAKES_NONE.closed.after,
      dropped: BRIEFING_TAKES_NONE.ignored.after,
      seen: BRIEFING_TAKES_NONE.seen.after,
      onItsWay: BRIEFING_TAKES_NONE.onItsWay.after,
    },
    sent: ({ name, isOpen }) => `Brief me sent to ${name}: ${briefMeComes(isOpen)}`,
    row: {
      answered: 'Claude has one already',
      onItsWay: 'a Brief me is on its way',
      dropped: 'you ignored it',
    },
  },
}

/** The verdicts that go at once. */
export const AT_ONCE = Object.keys(WORDS) as AtOnce[]

/** Whether a reply goes at once, rather than waiting in Ready to send for Lee's send. */
export const isAtOnce = <T extends { verdict: string }>(
  reply: T,
): reply is T & { verdict: AtOnce } => Object.hasOwn(WORDS, reply.verdict)

/** What opens the toast of one that went nowhere. */
export const refusedWords = (verdict: AtOnce) => WORDS[verdict].refused

/** The toast of one that went nowhere, by why. */
export const nowhereWords = (verdict: AtOnce, why: Nowhere) =>
  `${refusedWords(verdict)}: ${WORDS[verdict].why[why]}`

/** The toast of one gone into another session's inbox, by that session as the send read it. */
export const goneWords = (verdict: AtOnce, to: Went) => WORDS[verdict].sent(to)

/** What of those a send left was left for one like it on its way already, each kind named once. */
export const secondWords = (left: readonly Left[]) => {
  const seconds = left.filter(({ why }) => why === 'onItsWay').filter(isAtOnce)

  return [...new Set(seconds.map(({ verdict }) => WORDS[verdict].named))].join(' or ')
}

/** Why a reply in Ready to send will not go, or never went in, as its row there says it, where it goes at once and has words of its own for it. */
export const rowWords = (reply: { verdict: string }, why: LeftOut) =>
  isAtOnce(reply) ? WORDS[reply.verdict].row[why] : undefined

/**
 * The key of the press that sends one, by its item's address. The press is
 * answered by the `ui.press` hook, inside the press itself, so its submit
 * carries it, as send's does.
 */
export const atOnceKey = (verdict: AtOnce, address: string) => `${verdict}:${address}`

/** Every such press, as the `ui.press` hook matches its key. */
export const AT_ONCE_KEYS = new RegExp(`^(?:${AT_ONCE.join('|')}):`)

/** What a press by its key sends at once, and to which item; none for any other key. */
export const atOnceAt = (
  key: string,
): (Pick<SitrepItemRef, 'session' | 'item'> & { verdict: AtOnce }) | undefined => {
  const verdict = AT_ONCE.find(each => key.startsWith(atOnceKey(each, '')))
  const at = verdict && addressed(key.slice(atOnceKey(verdict, '').length))

  return verdict && at && { ...at, verdict }
}
