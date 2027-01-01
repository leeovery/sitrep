/**
 * Lee's replies: which verdicts fit which item, what a delivered one does to
 * it, which window submits them, the words Claude receives them in, and the
 * lines that record them once Claude has them. And the comment Lee adds on no
 * item, which only his message carries: its words, and what tells it from a
 * reply.
 *
 * A reply changes nothing until it is delivered: the board never claims
 * Claude knows something it was not told.
 */
import {
  UNTIL_IT_MOVES,
  type AddedComment,
  type Ask,
  type AskKind,
  type AskState,
  type Barred,
  type Body,
  type Briefing,
  type ClosedBy,
  type DeliveredBody,
  type Delivery,
  type EditBody,
  type Item,
  type Reply,
  type ReplyBody,
  type Verdict,
  type Voided,
  type Wants,
  type Session,
} from './types'
import { MEDIA_HINT, namesSavedMedia, shownWords } from './media'
import { USER } from './user'

/** What a reply says, whatever it is written as. */
export type ReplyFields = Pick<ReplyBody, 'item' | 'verdict' | 'option' | 'ticked' | 'note'>

/** Whether what Lee says is a comment on no item (`AddedComment`), rather than a reply to one. */
export const isAdded = <T extends { verdict: string }>(
  said: T,
): said is Extract<T, { verdict: AddedComment['verdict'] }> => said.verdict === 'added'

/** What a message carries that is a reply to an item: all but a comment on none. */
type ToItem<T> = Exclude<T, { verdict: AddedComment['verdict'] }>

/** Whether what Lee says is a reply to an item, rather than a comment on none (`isAdded`). */
export const isToItem = <T extends { verdict: string }>(said: T): said is ToItem<T> =>
  !isAdded(said)

/** The verdicts each item takes, as its buttons offer them: by what an ask wants back, its explain whatever that is. A briefing's Seen it and Ignore are no replies: each is a line of its own. */
export const VERDICTS: Record<Wants | 'park' | 'briefing', readonly Verdict[]> = {
  yes: ['yes', 'comment', 'ignore', 'explain'],
  single: ['choose', 'comment', 'ignore', 'explain'],
  multi: ['tick', 'comment', 'ignore', 'explain'],
  words: ['answer', 'ignore', 'explain'],
  park: ['pickup'],
  briefing: ['brief'],
}

/** The verdicts an ask of a kind took, which replies written to it then keep: a decide's a single choice's, the rest a yes's. */
const kindVerdicts = (kind: AskKind) => VERDICTS[kind === 'decide' ? 'single' : 'yes']

/** The verdicts an item takes: an ask its shape's, and, read from its kind, the kind's too. */
const takenBy = (item: Item) => {
  if (item.type !== 'ask') {
    return VERDICTS[item.type]
  }

  return item.kind === undefined
    ? VERDICTS[item.wants]
    : [...VERDICTS[item.wants], ...kindVerdicts(item.kind)]
}

/** Whether an item takes a verdict at all, whatever goes with it. */
export const takes = (item: Item, verdict: Verdict) => takenBy(item).includes(verdict)

/** The verdicts that carry words of Lee's, and fit only with some. */
const WORDED: readonly Verdict[] = ['answer', 'comment']

/** The verdicts that carry nothing of Lee's with them, and fit only so: each asks Claude for something in the chat. */
const BARE: readonly Verdict[] = ['explain', 'brief']

/** The verdicts that answer an ask whatever it was read from. */
const ANSWERS: readonly Verdict[] = ['yes', 'choose', 'tick', 'answer', 'ignore']

/** A pick-up, in the board's words. */
const PICK_UP = 'pick it up'

/** A Brief me, in the board's words. */
const BRIEF_ME = 'brief me'

/** What opens Lee's message carrying replies. */
export const FROM_THE_BOARD = 'From the board:'

/**
 * Whether a reply is Lee's explain of an ask: no answer and no comment, it
 * asks Claude to explain the ask in the chat, and moves nothing.
 */
export const isExplain = (reply: Pick<ReplyFields | AddedComment, 'verdict'>) =>
  reply.verdict === 'explain'

/** Whether the options a tick names are its ask's to tick: one at least, each among its options, none twice. */
const isTickOf = (item: Item, ticked: readonly string[] = []) =>
  ticked.length > 0 &&
  new Set(ticked).size === ticked.length &&
  ticked.every(option => item.type === 'ask' && item.options?.includes(option) === true)

/** Whether the option a choice names is its ask's to choose: one of its options, in their very words. */
const isChoiceOf = (item: Item, option: string | undefined) =>
  option !== undefined && item.type === 'ask' && item.options?.includes(option) === true

/**
 * Whether a reply fits its item: a verdict the item offers, with the option,
 * the options ticked or the words that verdict needs, a choice's and a
 * tick's among the item's options. A yes, a choice or a tick fits with a
 * comment as its note, or without one; an explain or a Brief me only with
 * none of them.
 */
export const fits = (item: Item, reply: ReplyFields) =>
  takes(item, reply.verdict) &&
  (reply.verdict !== 'choose' || isChoiceOf(item, reply.option)) &&
  (reply.verdict !== 'tick' || isTickOf(item, reply.ticked)) &&
  (!WORDED.includes(reply.verdict) || Boolean(reply.note)) &&
  (!BARE.includes(reply.verdict) || (!reply.option && !reply.ticked && !reply.note))

export const isOpen = (ask: Ask) => ask.state === 'waiting' || ask.state === 'replied'

/** The comment of Lee's an open ask stands with, delivered: Claude's to act on while it stands replied, what Lee said before once Claude's edit handed it back. */
export const standingComment = (ask: Ask) => (isOpen(ask) ? ask.answer?.note : undefined)

/** A yes ask's yes, the button's words, as Lee gives it; a bare `yes` where its line gave none. */
export const yesOf = (ask: Pick<Ask, 'yes'>) => ask.yes ?? 'yes'

/** Whether a reply is on its way: neither delivered, nor void. */
export const isPending = (reply: Reply) =>
  reply.delivery === 'waiting' || reply.delivery === 'closed'

/** Whether a reply on its way moves its ask once delivered: any but an explain. */
const isMovingOnItsWay = (reply: Reply) => isPending(reply) && !isExplain(reply)

/** Lee's explain on its way to an ask, which takes no second. */
export const explainOnItsWay = (ask: Ask) =>
  ask.replies.find(reply => isPending(reply) && isExplain(reply))

/** Whether an edit rewords its ask, changing what Lee reads of it: any field but `ref`, Claude's own record. */
const isRewording = (changes: EditBody['changes']) =>
  Object.entries(changes).some(([field, value]) => field !== 'ref' && value !== undefined)

/**
 * Whether an edit hands its ask back to Lee, read on the ask as the edit
 * leaves it: one standing replied, his comment Claude's to act on, reworded,
 * with no reply of his on its way that it still takes and that moves it, so
 * that once written it waits on him alone.
 */
export const isHandedBack = (edited: Ask, changes: EditBody['changes']) =>
  edited.state === 'replied' &&
  isRewording(changes) &&
  !edited.replies.some(reply => isMovingOnItsWay(reply) && fits(edited, reply))

/**
 * Whether a verdict is Lee's answer to an item, which closes it once
 * delivered: a yes, a choice, a tick, an answer or an ignore to an ask, and a
 * comment to one read from its kind as a decide, whose comment was its
 * answer; a pick-up to a parked item; a Brief me to a briefing. Any other
 * comment leaves its ask open, for Claude to act on.
 */
export const isAnswer = (item: Item, verdict: Verdict) => {
  switch (item.type) {
    case 'ask':
      return ANSWERS.includes(verdict) || (verdict === 'comment' && item.kind === 'decide')
    case 'park':
      return verdict === 'pickup'
    case 'briefing':
      return verdict === 'brief'
  }
}

/** Where Lee's answer leaves an open ask: an ignore ignored, any other answer closed; a comment leaves it replied, Claude's to act on. */
export const askAfter = (ask: Ask, verdict: Verdict): AskState => {
  if (verdict === 'ignore') {
    return 'ignored'
  }

  return isAnswer(ask, verdict) ? 'closed' : 'replied'
}

/** The reply that closed an ask, where Lee's answer closed it. */
export const closingReply = (ask: Ask) => (ask.closedBy === 'answer' ? ask.answer : undefined)

/** The reply an item waits on Claude with, sent from a board into its session's inbox, or in a live window's message to it from the claim: Lee's answer, else the latest comment. An explain on its way leaves it waiting on Lee. */
export const replyOnItsWay = (item: Item) =>
  item.answerOnItsWay ?? item.replies.findLast(isMovingOnItsWay)

/** Why an item closed each way takes no reply. */
const BARRED_BY: Record<ClosedBy, Barred> = {
  answer: 'answered',
  ignore: 'answered',
  claude: 'resolved',
  drop: 'dropped',
  seen: 'seen',
}

/** Why a closed item takes no reply: `answered` where Lee's answer or ignore closed it, `resolved` where Claude did, `dropped` where Lee dropped it, `seen` where he marked it so. */
export const closedReason = (item: Pick<Item, 'closedBy'>): Barred =>
  BARRED_BY[item.closedBy ?? 'answer']

/**
 * What keeps an item from taking a reply of Lee's with this verdict now;
 * undefined while it takes one. A closed item takes none; an open one, no
 * second answer while Lee's is on its way.
 */
export const barredBy = (item: Item, verdict: Verdict): Barred | undefined => {
  if (item.closedBy !== undefined) {
    return closedReason(item)
  }

  return isAnswer(item, verdict) && item.answerOnItsWay !== undefined ? 'answered' : undefined
}

/**
 * Whether a reply on its way still goes in once Lee's answer closes its
 * item: a comment, which is no answer, alone. An answer or an explain goes
 * void with the close.
 */
export const outlivesAnswer = (item: Item, verdict: Verdict) =>
  verdict === 'comment' && !isAnswer(item, verdict)

/**
 * What settles a reply on its way, so it goes in no more, as its item
 * stands: the item edited so the reply fits it no more; closed by Claude,
 * whatever the reply; dropped; marked seen; or closed by Lee's answer
 * delivered first, where the reply is an answer or an explain, a comment
 * going in all the same unless Claude resolved the item since, which voids
 * the comments on their way, as the fold does. Undefined while the item
 * stands to take it, and for an answer barred only by another still on its
 * way: the fold sorts those two out, and should the other go void, this one
 * stands.
 */
export const settledBy = (
  item: Item,
  reply: ReplyFields & Pick<ReplyBody, 'id'>,
): Exclude<Voided, 'finished'> | undefined => {
  if (!fits(item, reply)) {
    return 'changed'
  }

  if (item.closedBy !== 'answer' && item.closedBy !== 'ignore') {
    return item.closedBy === undefined ? undefined : closedReason(item)
  }

  const isOther = !outlivesAnswer(item, reply.verdict) && item.answer?.id !== reply.id

  return isOther || item.alsoResolvedAt !== undefined ? 'answered' : undefined
}

/**
 * Whether an ask or a briefing waits on Lee: open as posted, with no reply
 * of Lee's on its way to it, an answer or a comment, in its session's inbox
 * or in a live window's message from the claim. One Lee replied to waits on
 * a window to deliver the reply, and counts nowhere as waiting on Lee; his
 * explain on its way leaves its ask waiting on him.
 */
export const waitsOnLee = (item: Ask | Briefing) =>
  item.state === 'waiting' && replyOnItsWay(item) === undefined

/**
 * Whether a reply can reach an item of `session` from the window holding the
 * session `held`, none where no window does, as for a line read from the
 * files: a parked item's pick-up always, since it goes to the window's own
 * Claude; an ask's where its session is not finished, its inbox letting the
 * reply in, or is the one held, finished or not, where a reply goes in that
 * window's own message, to the Claude right there; a briefing's only where
 * its session is not finished, held or not, since none waits in one that is.
 * The one rule every reply goes by: the board's presses, its sends and the
 * fold's.
 */
export const reaches = (
  held: string | undefined,
  session: { id: string; isFinished: boolean },
  item: Item,
) =>
  item.type === 'park' || !session.isFinished || (item.type === 'ask' && session.id === held)

/** What is snoozed, and when it wakes. */
type Snoozed<T> = T & { snoozedUntil: number }

/** An ask snoozed, and when it wakes. */
export type SnoozedAsk = Snoozed<Ask>

/** A briefing its session's snooze keeps quiet, and when it wakes. */
export type SnoozedBriefing = Snoozed<Briefing>

/** When Lee's snooze of a session wakes, while it holds at `now`; none once it has run out, or the session is finished. */
export const snoozedUntilOf = (
  session: Pick<Session, 'snooze' | 'finished'>,
  now: number,
): number | undefined =>
  session.finished === undefined && session.snooze !== undefined && now < session.snooze.until
    ? session.snooze.until
    : undefined

/** Whether Lee's snooze of the session holds until it moves, so its next turn ending wakes it, where one with a time sleeps through. */
export const isUntilItMoves = (session: Pick<Session, 'snooze' | 'finished'>) =>
  session.finished === undefined && session.snooze?.until === UNTIL_IT_MOVES

/**
 * Whether an ask or a briefing is snoozed, on Lee's side: waiting on Lee,
 * with Lee's snooze of it, or of its session, holding on it. One Lee's reply
 * is on its way to waits on Lee no more, and is no longer snoozed either,
 * though the snooze stands.
 */
export const isSnoozed = <T extends Ask | Briefing>(item: T): item is Snoozed<T> =>
  waitsOnLee(item) && item.snoozedUntil !== undefined

/** A session's asks waiting on Lee, those snoozed aside, the oldest first; none once it is finished. */
export const waitingOnLee = (session: Pick<Session, 'asks' | 'finished'>): Ask[] =>
  session.finished === undefined
    ? session.asks.filter(ask => waitsOnLee(ask) && !isSnoozed(ask))
    : []

/** A session's asks snoozed, the oldest first; none once it is finished. */
export const snoozedAsks = (session: Pick<Session, 'asks' | 'finished'>): SnoozedAsk[] =>
  session.finished === undefined ? session.asks.filter(isSnoozed) : []

/** When an ask or a briefing wakes, where it is snoozed in its session (`isSnoozed`): none once the session is finished. */
export const snoozedUntilIn = (session: { isFinished: boolean }, item: Ask | Briefing) =>
  !session.isFinished && isSnoozed(item) ? item.snoozedUntil : undefined

/**
 * Where Lee's reply to an ask or a briefing stands: on its way, in its
 * session's inbox until a window of the session delivers it, or in a live
 * window's message until it is written down; delivered, Claude having it;
 * or not delivered, Claude having closed it first. `since` is when it was
 * sent, delivered, or left.
 */
export type ReplyState = {
  is: 'onItsWay' | 'delivered' | 'notDelivered'
  reply: Reply
  /** Whether it is Lee's answer, not a comment; on its way, whether it is the answer on its way, which bars another. */
  isAnswer: boolean
  since: number
}

/** When a reply last moved: delivered, gone void, or else sent. */
const movedAt = (reply: Reply) => reply.deliveredAt ?? reply.voidedAt ?? reply.at

const standing = (
  item: Ask | Briefing,
  is: ReplyState['is'],
  reply: Reply | undefined,
): ReplyState | undefined =>
  reply === undefined
    ? undefined
    : {
        is,
        reply,
        isAnswer: is === 'onItsWay' ? reply === item.answerOnItsWay : isAnswer(item, reply.verdict),
        since: movedAt(reply),
      }

/** Where Lee's reply to an ask or a briefing stands, from those not history to it, his explains aside, which are never its reply; on one still open, an answer Claude has may be one an edit left unfit. */
export const replyState = (item: Ask | Briefing): ReplyState | undefined => {
  if (item.closedBy === 'answer' || item.closedBy === 'ignore') {
    return standing(item, 'delivered', item.answer)
  }

  const since = item.replies.filter(reply => !reply.isHistory && !isExplain(reply))
  const had = since.findLast(
    reply => reply.deliveredAt !== undefined && isAnswer(item, reply.verdict),
  )
  const left = since.findLast(reply => reply.voided === 'resolved')

  if (item.closedBy === 'claude') {
    return standing(item, 'delivered', had) ?? standing(item, 'notDelivered', left)
  }

  return standing(item, 'onItsWay', replyOnItsWay(item)) ?? standing(item, 'delivered', had)
}

const quoted = (note: string) => `“${note}”`

/** A note's first line: all of it the board shows on its one row. */
const firstLine = (note: string) => note.split('\n', 1)[0] ?? ''

/** How many lines a reply's words run to past their first: what the board's one row of them leaves out. */
export const moreLines = ({ note }: Pick<ReplyFields, 'note'>) =>
  note === undefined ? 0 : note.split('\n').length - 1

/** A note as it follows the words leading into it: on their line, or on the lines under them. */
type Quote = (note: string) => string

/** A note as the board shows it, on one row: its first line, quoted after its lead. */
const onTheBoard: Quote = note => ` ${quoted(firstLine(note))}`

/** Backticks enough to fence a note: more than any run of them in it, so none of its lines closes the fence. */
const fenceFor = (note: string) =>
  '`'.repeat(Math.max(3, ...(note.match(/`+/g) ?? []).map(run => run.length + 1)))

/** A note of several lines, fenced and indented to sit under its reply's line, every line as typed. */
const fenced = (note: string) => {
  const fence = fenceFor(note)

  return [fence, ...note.split('\n'), fence].map(line => `  ${line}`).join('\n')
}

/** A note as Lee's message carries it: one line as `inLine` puts it on its lead's line; several fenced under it. */
const inMessage =
  (inLine: (note: string) => string): Quote =>
  note =>
    note.includes('\n') ? `\n${fenced(note)}` : ` ${inLine(note)}`

const IN_MESSAGE = inMessage(quoted)

/** A pick-up's note, said after its title as it is rather than quoted. */
const PICK_UP_NOTE = inMessage(note => note)

/** A note with a yes, a choice, a tick or a pick-up: a comment, or, on an ask read from its kind, what it needed back. */
const withNote = (note: string | undefined, quote: Quote, needs?: string) =>
  note === undefined || note === '' ? '' : `, with ${needs ?? 'a comment'}:${quote(note)}`

/** How a reply's words are put where they go: its note after the words leading into it, and a tick's options, with its note. */
type Wording = {
  quote: Quote
  ticks: (ask: Ask, ticked: readonly string[], note: string | undefined) => string
}

/** A reply on the board's one row: a tick's options joined, its note after them. */
const ON_THE_BOARD: Wording = {
  quote: onTheBoard,
  ticks: (_, ticked, note) => `${ticked.join(', ')}${withNote(note, onTheBoard)}`,
}

/**
 * A reply in Lee's message: a tick as how many of its ask's options, then
 * each ticked as a list under it, so an option's commas never run into the
 * next, its note under the list.
 */
const IN_A_MESSAGE: Wording = {
  quote: IN_MESSAGE,
  ticks: (ask, ticked, note) =>
    [
      `${ticked.length} of ${ask.options?.length ?? 0}:`,
      ...ticked.map(option => `  - ${option}`),
      ...(note ? [`  with a comment:${IN_MESSAGE(note)}`] : []),
    ].join('\n'),
}

/** A tick's options in its ask's order of them as it stands, an edit having reordered them since; any it no longer offers after. */
const inOrderOf = (ask: Ask, ticked: readonly string[]) => {
  const options = ask.options ?? []

  return [
    ...options.filter(option => ticked.includes(option)),
    ...ticked.filter(option => !options.includes(option)),
  ]
}

/** A reply to an ask in a few words, bare of any arrow, put as `wording` puts it, a tick's options in the ask's order of them now. */
const words = (ask: Ask, { verdict, option, ticked = [], note }: ReplyFields, wording: Wording): string => {
  const { quote } = wording

  switch (verdict) {
    case 'yes':
      return `${yesOf(ask)}${withNote(note, quote, ask.needs)}`
    case 'choose':
      return `${option ?? ''}${withNote(note, quote, ask.needs)}`
    case 'tick':
      return wording.ticks(ask, inOrderOf(ask, ticked), note)
    case 'answer':
      return `${ask.needs ?? 'answer'}:${quote(note ?? '')}`
    case 'comment':
      return `${isAnswer(ask, verdict) ? 'answer' : 'comment'}:${quote(note ?? '')}`
    case 'ignore':
      return 'ignored'
    case 'pickup':
      return PICK_UP
    case 'explain':
      return 'explain'
    case 'brief':
      return BRIEF_ME
  }
}

/** The marks the board shows a verdict after: an arrow before what Lee gave, in the ask's own words; the explain button's own before his explain. */
const MARKED: Partial<Record<Verdict, string>> = { yes: '→', choose: '→', tick: '→', explain: '?' }

/**
 * A reply in a few words on one row, as the board shows it under its item:
 * a yes in its label's words, a choice and a tick's options after an arrow,
 * an explain as its button reads, an answer as its words, each note, a
 * pick-up's too, by its first line.
 */
export const answerOf = (item: Item, reply: ReplyFields) => {
  if (item.type === 'park') {
    return `${PICK_UP}${withNote(reply.note, onTheBoard)}`
  }

  if (item.type === 'briefing') {
    return BRIEF_ME
  }

  if (reply.verdict === 'answer') {
    return quoted(firstLine(reply.note ?? ''))
  }

  const answer = words(item, reply, ON_THE_BOARD)
  const mark = MARKED[reply.verdict]

  return mark === undefined ? answer : `${mark} ${answer}`
}

/** A reply on one row as Lee sees it, each saved attachment its note names shown short (`shownWords`); Claude's reading and the CLI's JSON keep `answerOf`'s path. */
export const shownAnswerOf = (item: Item, reply: ReplyFields) =>
  answerOf(item, reply.note === undefined ? reply : { ...reply, note: shownWords(reply.note) })

/** A comment on no item on one row as Lee sees it: its first line, quoted, each saved attachment it names shown short. */
export const shownAdded = ({ note }: Pick<AddedComment, 'note'>) =>
  quoted(firstLine(shownWords(note)))

/** A comment on no item as Lee's message carries it: said to be on no ask, its words after it as a reply's are. */
const addedLine = ({ note }: Pick<AddedComment, 'note'>) =>
  `- Comment, on no ask in particular:${IN_MESSAGE(note)}`

/** Whose a picked-up item was, as Lee's message says it: the name of the session that parked it, where that is another than the message's. */
const parkedBy = (name: string | undefined) => (name === undefined ? '' : `, ${name}'s`)

/**
 * A reply as Lee's message carries it: the item's title and the answer on a
 * line, a note of several lines under it; no ids, since Lee sends it as
 * their own. A pick-up of an item another session of the project parked
 * names that session, `elsewhere`.
 */
export const replyLine = (item: Item, reply: ReplyFields, elsewhere?: string) => {
  switch (item.type) {
    case 'ask':
      return `- ${item.title} → ${words(item, reply, IN_A_MESSAGE)}`
    case 'park':
      return `- Pick up from parked${parkedBy(elsewhere)}: ${item.title}${reply.note ? `.${PICK_UP_NOTE(reply.note)}` : ''}`
    case 'briefing':
      return `- ${item.title} → ${BRIEF_ME}`
  }
}

/** What Claude is told a message leaves an ask as: closed, with nothing more to do; closed by an answer of Lee's sent apart from it; or open, Claude's to act on and resolve, or to reword back to Lee. */
const LEFT_AS = {
  closed: '  This closes the ask: nothing more to do with it.',
  apart: `  An answer from ${USER.name} to this ask, sent apart from this message, closes it.`,
  open: `  This leaves the ask open: act on it, then resolve it, or reword it with edit to hand it back to ${USER.name}.`,
} as const

/**
 * Where a message leaves an ask, from the verdicts it carries for it that
 * move it: closed by any answer among them, else by Lee's answer apart from
 * it, on its way there or delivered and closing it already, else open, with
 * a comment among them or one Claude has already. None where the message
 * moves nothing of an ask waiting on Lee.
 */
const leftAs = (ask: Ask, verdicts: readonly Verdict[]) => {
  if (verdicts.some(verdict => isAnswer(ask, verdict))) {
    return LEFT_AS.closed
  }

  const isApart =
    ask.answerOnItsWay !== undefined || ask.closedBy === 'answer' || ask.closedBy === 'ignore'

  if (isApart) {
    return LEFT_AS.apart
  }

  return verdicts.length > 0 || ask.state === 'replied' ? LEFT_AS.open : undefined
}

/**
 * What Claude is asked under Lee's explain of an ask: to explain it in the
 * chat and put it to Lee there again, the ask on the board as it stands and
 * never posted twice, or to resolve it where it no longer stands. It says
 * the ask waits on Lee where no line says where the message leaves it.
 */
const explainAsked = (isWaiting: boolean) =>
  `  ${USER.opening} wants this ask explained: say in the chat what it needs and why, as the work stands now, then put it to ${USER.name} again there. The ask stays on the board${isWaiting ? `, waiting on ${USER.name}` : ''}: don't post it again; reword it with edit if its words were the trouble. If it no longer stands, resolve it and say so in a line.`

/** What Claude is asked under Lee's Brief me: to give the briefing in the chat, where Lee is, from where its detail is written down; the briefing is done with. */
const briefingAsked = ({ ref }: Briefing) =>
  `  ${USER.opening} is here and wants this briefing now: give it in the chat from what its ref names (${ref}), its point first, ready to discuss. This closes the briefing: nothing more to do with it on the board.`

/** A reply a message carries, the item it answers, that item's address, and the reply's line. */
type Carried<R> = { reply: R; item: Item; key: string; line: string }

/** Where an ask's replies fall in a message: its first explain, and its last reply that moves it, with the verdicts of those that do. */
type Placed = { explain?: number; moving?: number; verdicts: Verdict[] }

/** Where each ask's replies fall in a message, by the ask's address. */
const placed = <R extends ReplyFields>(carried: readonly Carried<R>[]) => {
  const places = new Map<string, Placed>()

  carried.forEach(({ key, reply }, at) => {
    const place = places.get(key) ?? { verdicts: [] }

    if (!isExplain(reply)) {
      place.moving = at
      place.verdicts.push(reply.verdict)
    } else if (place.explain === undefined) {
      place.explain = at
    }

    places.set(key, place)
  })

  return places
}

/**
 * The lines under the line of a reply to an ask, at `at` in a message: under
 * the ask's first explain, the explain asked for, then, where nothing else
 * in the message moves the ask, where it stands (`leftAs`); under its last
 * reply that moves it, where the message leaves it; none under any other.
 * Undefined for a later explain, which rides on the first's line.
 */
const askLinesUnder = (ask: Ask, place: Placed, reply: ReplyFields, at: number) => {
  const left = leftAs(ask, place.verdicts)

  if (!isExplain(reply)) {
    return place.moving === at && left !== undefined ? [left] : []
  }

  if (place.explain !== at) {
    return undefined
  }

  const stands = place.moving === undefined && left !== undefined ? [left] : []

  return [explainAsked(left === undefined), ...stands]
}

/** The lines under the line of a reply, at `at` in a message: an ask's as `askLinesUnder` has them; under a Brief me, what Claude is asked; none under a pick-up's, which says it all. */
const linesUnder = (item: Item, place: Placed | undefined, reply: ReplyFields, at: number) => {
  if (item.type === 'briefing') {
    return [briefingAsked(item)]
  }

  return item.type === 'ask' && place !== undefined ? askLinesUnder(item, place, reply, at) : []
}

/** A message's lines, one for each reply, each with the lines under it (`linesUnder`): empty for a later explain to an ask, which rides on the first's. */
const messageLines = <R extends ReplyFields>(carried: readonly Carried<R>[]) => {
  const places = placed(carried)

  return carried.map(({ item, key, line, reply }, at) => {
    const under = linesUnder(item, places.get(key), reply, at)

    return under === undefined ? '' : [line, ...under].join('\n')
  })
}

/** The replies a message carries but an explain of an ask it carries Lee's answer to: that answer settles the ask, and the explain goes void as the answer is delivered. */
const withoutAnsweredExplains = <R extends ReplyFields>(carried: readonly Carried<R>[]) => {
  const answered = new Set(
    carried.flatMap(({ item, key, reply }) => (isAnswer(item, reply.verdict) ? [key] : [])),
  )

  return carried.filter(({ key, reply }) => !isExplain(reply) || !answered.has(key))
}

/** Lee's message carrying replies, from each reply's line in it, an empty one adding none; and, where any reply's note names a saved attachment, what to do with one. */
export const messageText = (
  lines: readonly string[],
  notes: readonly (string | undefined)[] = [],
) =>
  [
    FROM_THE_BOARD,
    ...lines.filter(line => line !== ''),
    ...(notes.some(namesSavedMedia) ? [MEDIA_HINT] : []),
  ].join('\n')

/**
 * Lee's message to a session carrying replies, the replies it carries, and
 * each one's line in it, in their order: those that fit an item of the
 * session `answered` reads each in, the message's own unless it says
 * another, as for a pick-up of an item another session of the project
 * parked, but an explain of an ask the message carries Lee's answer to;
 * undefined when none does. Under its last reply to each ask that moves it,
 * a line says where the message leaves the ask, on that reply's line; under
 * an explain or a Brief me, what Claude is asked. Several explains to one
 * ask go as the first's line, the rest's empty, so a press made twice asks
 * once. The comments on no item come after every reply, whatever their place
 * among those given, and none is ever left out.
 */
export const boardMessage = <R extends ReplyFields | AddedComment>(
  session: Session,
  said: readonly R[],
  answered: (reply: ToItem<R>) => Session | undefined = () => session,
) => {
  const added = said.filter(isAdded)
  const fitting = said.filter(isToItem).flatMap(reply => {
    const holding = answered(reply)
    const item = holding?.items.get(reply.item)
    const elsewhere = holding?.id === session.id ? undefined : holding?.status.name

    return holding !== undefined && item !== undefined && fits(item, reply)
      ? [
          {
            reply,
            item,
            key: `${holding.id}/${item.id}`,
            line: replyLine(item, reply, elsewhere),
          },
        ]
      : []
  })
  const carried = withoutAnsweredExplains(fitting)

  const replies: R[] = [...carried.map(({ reply }) => reply), ...added]

  if (replies.length === 0) {
    return undefined
  }

  const lines = [...messageLines(carried), ...added.map(addedLine)]

  return {
    text: messageText(lines, replies.map(reply => reply.note)),
    lines,
    replies,
  }
}

/** The replies a window submits now: every one on its way when it is the session's deliverer, else none. */
export const toDeliver = (session: Session, writer: string) =>
  session.deliverer === writer ? session.replies.filter(isPending) : []

const isDelivered = (session: Session, id: string) =>
  session.replies.some(reply => reply.id === id && reply.delivery === 'delivered')

/**
 * The lines recording Lee's replies to the session's own items once Claude
 * Code has taken the message carrying them: each reply, and the mark naming
 * them. None once their ids are written, so recording twice (a reload cut
 * the first short) writes once.
 */
export const sentLines = (session: Session, replies: readonly ReplyBody[]): Body[] =>
  replies.every(reply => session.ids.has(reply.id))
    ? []
    : [...replies, { type: 'delivered', replies: replies.map(reply => reply.id) }]

/** The mark that Claude has these inbox replies, naming those not marked yet; none once every one is. */
export const deliveredMark = (session: Session, ids: readonly string[]): DeliveredBody[] => {
  const unmarked = ids.filter(id => !isDelivered(session, id))

  return unmarked.length === 0 ? [] : [{ type: 'delivered', replies: unmarked }]
}

/**
 * Where replies sent into a session's inbox stand, by their ids: waiting to
 * go in while any is on its way, held by its window or with no window open
 * for one to join; else delivered, unless every one went void. A reply the
 * fold has not read yet is on its way.
 */
export const deliveryOf = (session: Session, ids: readonly string[]): Delivery => {
  const sent = ids.map(id => session.replies.find(reply => reply.id === id))

  if (sent.some(reply => reply === undefined || isPending(reply))) {
    return session.isOpen ? 'waiting' : 'closed'
  }

  return sent.some(reply => reply?.delivery === 'delivered') ? 'delivered' : 'void'
}
