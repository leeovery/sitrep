/**
 * Briefings (`.ledger/specs/built/briefings.md`): a line on the board naming what
 * landed that Lee asked for or should know, which he takes one of three
 * ways. Brief me is a reply, and closes it once Claude has it, to give it in
 * the chat. Seen it and Ignore are lines of Lee's own, and close it at once
 * with no word to Claude. What counts of a session's briefings, which have
 * closed and how, and what its checks take and refuse, in words Claude, Lee
 * or a script can act on.
 *
 * Nothing is held up by one left waiting, so it counts apart from the asks,
 * and posting it wakes no snooze: it waits quietly while its session's holds,
 * which his Brief me ends. It keeps its session on the board, and holds
 * Claude's finish of it back.
 */
import {
  fieldsOf,
  line,
  NOUNS,
  OFF_THE_BOARD,
  ok,
  refuse,
  target,
  type Checked,
  type RefusalWording,
  type Why,
} from './checked'
import { newestClosed } from './closed'
import { isDeliveredByOld, OLD_WINDOW } from './release'
import { isSnoozed, reaches, waitsOnLee, type SnoozedBriefing } from './replies'
import { compareText, quotedAnd } from './text'
import type {
  Briefing,
  BriefingBody,
  BriefingState,
  DropBody,
  ReopenBody,
  ReplyBody,
  SeenBody,
  Session,
} from './types'
import { USER } from './user'

/** How many of the briefings Lee marked seen Claude's board text names: a count, never an age, so the clock alone never changes the text. */
const SEEN_TOLD = 10

/** A session's briefings still open, the oldest first: waiting, on Lee or on a window to deliver his Brief me. */
export const openBriefings = (session: Pick<Session, 'briefings'>): Briefing[] =>
  session.briefings.filter(briefing => briefing.state === 'waiting')

/** A session's briefings waiting on Lee, as every count of his has them, the oldest first: none while his snooze of the session holds, nor once it is finished. */
export const waitingBriefings = (session: Pick<Session, 'briefings' | 'finished'>): Briefing[] =>
  session.finished === undefined
    ? session.briefings.filter(briefing => waitsOnLee(briefing) && !isSnoozed(briefing))
    : []

/** The newest opened first, as posted or reopened: the order of a row's briefings, and of a session's in the feed. */
export const newestOpened = (a: Briefing, b: Briefing) =>
  b.openedAt - a.openedAt || compareText(a.id, b.id)

/** A session's briefings its snooze keeps quiet, the oldest first; none once it is finished. */
export const snoozedBriefings = (
  session: Pick<Session, 'briefings' | 'finished'>,
): SnoozedBriefing[] =>
  session.finished === undefined ? session.briefings.filter(isSnoozed) : []

/** A session's briefings closed, however each was, as its state says, the newest closed first. */
export const closedBriefings = (session: Pick<Session, 'briefings'>): Briefing[] =>
  session.briefings.filter(briefing => briefing.state !== 'waiting').sort(newestClosed)

/** The briefings of a session Lee marked seen latest, the newest first: whose news Claude can take him to have. */
export const latestSeen = (session: Pick<Session, 'briefings'>): Briefing[] =>
  closedBriefings(session)
    .filter(briefing => briefing.state === 'seen')
    .slice(0, SEEN_TOLD)

/** How many briefings, in words: `1 briefing`, `2 briefings`. */
export const briefingsWords = (count: number) => `${count} briefing${count === 1 ? '' : 's'}`

/** Why Claude's finish of a session is refused, naming the briefings it would lose, one Lee's Brief me is on its way to among them; undefined with none open. */
export const finishHeldBack = (session: Session) => {
  const open = openBriefings(session).map(briefing => briefing.title)

  return open.length === 0
    ? undefined
    : `${USER.opening} has yet to take up ${quotedAnd(open)}. Say in the chat what waits, and leave the session open: a finished session's briefings show nowhere. Never resolve one to get the finish through. Only if ${USER.name} has asked for this finish since what waits was posted, give asked as true.`
}

/** How a briefing stands once closed. */
type ClosedState = Exclude<BriefingState, 'waiting'>

/** How a closed briefing closed, in the words its row among those done with says it, on any front end. */
export const BRIEFING_CLOSED: Record<ClosedState, string> = {
  briefed: 'briefed',
  seen: 'seen',
  ignored: 'ignored',
  closed: 'resolved by Claude',
}

/** How a closed briefing closed, as Claude's edit of it is refused. */
const CLOSED_TO_EDIT: Record<ClosedState, string> = {
  briefed: `${USER.name} took it up already`,
  seen: `${USER.name} marked it seen already`,
  ignored: `${USER.name} ignored it already`,
  closed: 'Claude closed it already',
}

/** Why Claude's edit of a briefing is refused once it is closed, where its new words would show to no one; undefined while it waits, a Brief me on its way to it or not. */
export const editTooLate = ({ id, state }: Briefing) =>
  state === 'waiting'
    ? undefined
    : `${id} is a closed briefing, so new words on it would go unread: ${CLOSED_TO_EDIT[state]}. Post further news as a new briefing.`

/** Where a title runs on past what landed: a colon or a semicolon before a space, or a dash set off by spaces; so neither a time nor a hyphenated name. */
const RUNS_ON = /[:;]\s|\s(?:[–—]|--?)\s/

/** Why a briefing's title is refused where it runs on into the news itself, which is for the chat; undefined where it stops at naming it. */
export const titleRunsOn = (title: string) =>
  RUNS_ON.test(title)
    ? `A briefing's title names what landed or was found and stops there, with no colon, semicolon or dash to run on from: “${title}” says more. Keep the rest for the chat and the ref.`
    : undefined

/** A briefing as Claude posts one: what landed, and where its detail is written down, so none is lost with the Claude that posted it. */
export const checkBriefing = (input: unknown): Checked<Omit<BriefingBody, 'id'>> => {
  const fields = fieldsOf(input)
  const title = line(fields.title)
  const ref = line(fields.ref)

  if (title === undefined) {
    return refuse('A briefing needs a title: one line naming what landed.')
  }

  const runsOn = titleRunsOn(title)

  if (runsOn !== undefined) {
    return refuse(runsOn)
  }

  return ref === undefined
    ? refuse('A briefing needs a ref: where its detail is written down.')
    : ok({ type: 'briefing', title, ref })
}

const SHOWS_NOWHERE = 'This session is finished, so a briefing on it would show nowhere'

/** Why a finished session takes no briefing, as each who gives it one reads it: Claude; a script, which can't join the session again; or Lee, worded to follow "Not brought back: ". */
const FINISHED_TAKES_NONE = {
  claude: `${SHOWS_NOWHERE}: join it again, or start a session for the work.`,
  script: `${SHOWS_NOWHERE}: post it to a session that isn't finished.`,
  lee: 'its session is finished.',
}

/** Who gives a session a briefing: posts it, or has one it holds wait again or read anew. */
export type Giver = keyof typeof FINISHED_TAKES_NONE

/** Why the session takes no briefing, whoever gives it: none waits in one finished, so it would show nowhere. Undefined while it takes one. */
export const takesNoBriefing = ({ finished }: Pick<Session, 'finished'>, by: Giver) =>
  finished === undefined ? undefined : FINISHED_TAKES_NONE[by]

/** A briefing as Claude or a script posts one to the session, refused once that is finished (`takesNoBriefing`). */
export const checkBriefingIn = (
  session: Session,
  input: unknown,
  by: Exclude<Giver, 'lee'>,
): Checked<Omit<BriefingBody, 'id'>> => {
  const why = takesNoBriefing(session, by)

  return why === undefined ? checkBriefing(input) : refuse(why)
}

/** The line each of Lee's answers to a briefing writes, by the field that gives it: his Brief me, a reply; Seen it; or Ignore, the drop a parked item takes. */
const ANSWERS = {
  brief: (item: string): Omit<ReplyBody, 'id'> => ({ type: 'reply', item, verdict: 'brief' }),
  seen: (item: string): SeenBody => ({ type: 'seen', item }),
  ignore: (item: string): DropBody => ({ type: 'drop', item }),
}

/** What an answer of Lee's to a briefing writes. */
type BriefingAnswered = ReturnType<(typeof ANSWERS)[keyof typeof ANSWERS]>

/** An answer of Lee's to a briefing, by the field that gives it. */
export type BriefingAnswer = keyof typeof ANSWERS

/** The fields an ask's answer is given by, none of which a briefing takes. */
const AN_ASKS = ['answer', 'tick', 'explain', 'wants']

/** Why a briefing takes none of Lee's answers: its session finished, how it closed, or his Brief me on its way to it, since Claude would give what he had put away. */
export const BRIEFING_TAKES_NONE: Record<'finished' | 'onItsWay' | ClosedState, Why> = {
  finished: {
    after: FINISHED_TAKES_NONE.lee,
    alone: 'This session is finished: its briefings wait on you no more.',
  },
  briefed: {
    after: 'Claude has your Brief me for it already.',
    alone: 'Claude has your Brief me for that briefing already.',
  },
  seen: {
    after: 'you marked it seen already.',
    alone: 'You marked that briefing seen already.',
  },
  ignored: { after: 'you ignored it already.', alone: 'You ignored that briefing already.' },
  closed: { after: 'Claude closed it already.', alone: 'Claude closed that briefing already.' },
  onItsWay: {
    after: 'your Brief me for it is on its way to Claude.',
    alone: 'Your Brief me for that briefing is on its way to Claude already.',
  },
}

/** Why a briefing of the session takes none of Lee's answers as it stands (`BRIEFING_TAKES_NONE`), whichever he gives; undefined while it takes any. */
const whyNone = (session: Session, briefing: Briefing): Why | undefined => {
  const { state, answerOnItsWay } = briefing
  const at = { id: session.id, isFinished: session.finished !== undefined }

  if (!reaches(undefined, at, briefing)) {
    return BRIEFING_TAKES_NONE.finished
  }

  if (state !== 'waiting') {
    return BRIEFING_TAKES_NONE[state]
  }

  return answerOnItsWay === undefined ? undefined : BRIEFING_TAKES_NONE.onItsWay
}

/** The one answer given to a briefing; undefined with none, with several, or beside what only an ask takes. */
const answerIn = (fields: { [key: string]: unknown }): BriefingAnswer | undefined => {
  const [given, ...more] = (Object.keys(ANSWERS) as BriefingAnswer[]).filter(key => fields[key] === true)

  return more.length > 0 || AN_ASKS.some(key => fields[key] !== undefined) ? undefined : given
}

/** The briefing an id names on the board, or a refusal: no id, no item, or one that is no briefing. */
const briefingIn = (session: Session, id: unknown): Checked<Briefing> => {
  const item = target(session, { item: id })

  if (!item.ok) {
    return item
  }

  return item.value.type === 'briefing'
    ? ok(item.value)
    : refuse(`${item.value.id} is ${NOUNS[item.value.type]}, not a briefing.`)
}

/** Whether what answers an item of the session, its id as `ask`, is for a briefing's check (`checkBriefingAnswer`): it names one, or gives what only a briefing takes. */
export const answersBriefing = (session: Session, input: unknown) => {
  const fields = fieldsOf(input)

  return fields.brief === true || fields.seen === true || briefingIn(session, fields.ask).ok
}

/** What becomes of Lee's Brief me once it is sent, as any front end says it: Claude gives it in the chat a window on its session holds, or, with no Claude there, once the session is carried on. */
export const briefMeComes = (hasClaude: boolean) =>
  hasClaude
    ? "Claude will brief you in that session's chat."
    : 'Claude will brief you once that session is carried on.'

/** Lee's two ways to put a briefing away with no word to Claude: seen, and ignored. */
export type PutAway = Exclude<BriefingAnswer, 'brief'>

const BRIEFING_GONE: Why = {
  after: OFF_THE_BOARD,
  alone: 'That briefing is no longer on the board.',
}

/**
 * Lee's Seen it or Ignore of a briefing, by its id, from any front end: the
 * line it writes, in the writer's own file. Refused for one gone, and while
 * it takes none of his answers (`whyNone`), worded to follow the pane's
 * "Not marked seen: ", or alone.
 */
export const checkPutAway = (
  session: Session,
  id: string,
  as: PutAway,
  wording: RefusalWording = 'after',
): Checked<SeenBody | DropBody> => {
  const briefing = session.items.get(id)
  const why = briefing?.type === 'briefing' ? whyNone(session, briefing) : BRIEFING_GONE

  return why === undefined ? ok(ANSWERS[as](id)) : refuse(why[wording])
}

/**
 * Lee's answer to a briefing of the session, as the CLI gives it: `brief`,
 * his Brief me; `seen`; or `ignore`; one of them alone. Refused for an item
 * that is no briefing; Seen it and Ignore as any front end's are
 * (`checkPutAway`), and a Brief me by the same rule, and too while the
 * window delivering the session runs a sitrep behind `version`, which would
 * not read it. Each refusal is a sentence alone.
 */
export const checkBriefingAnswer = (
  session: Session,
  input: unknown,
  version?: string,
): Checked<BriefingAnswered> => {
  const fields = fieldsOf(input)
  const named = briefingIn(session, fields.ask)

  if (!named.ok) {
    return named
  }

  const { id } = named.value
  const answer = answerIn(fields)

  if (answer === undefined) {
    return refuse(`${id} is a briefing: answer it with one of --brief, --seen and --ignore.`)
  }

  if (answer !== 'brief') {
    return checkPutAway(session, id, answer, 'alone')
  }

  const why =
    whyNone(session, named.value) ?? (isDeliveredByOld(session, version) ? OLD_WINDOW : undefined)

  return why === undefined ? ok(ANSWERS.brief(id)) : refuse(why.alone)
}

/**
 * Lee's bringing back of a closed briefing, however it closed, waiting as
 * before: a reopen, as Claude's is, in the writer's own file. Not in a
 * finished session (`takesNoBriefing`). Each refusal is worded to follow
 * "Not brought back: ".
 */
export const checkBringBack = (session: Session, id: string): Checked<ReopenBody> => {
  const briefing = session.items.get(id)

  if (briefing?.type !== 'briefing') {
    return refuse(OFF_THE_BOARD)
  }

  const why =
    takesNoBriefing(session, 'lee') ??
    (briefing.state === 'waiting' ? 'it is waiting already.' : undefined)

  return why === undefined ? ok({ type: 'reopen', item: id }) : refuse(why)
}
