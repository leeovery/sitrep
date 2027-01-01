/**
 * The board as Claude reads it: a session's open items with their ids, and
 * what its project's other sessions parked, for the board tool and for the
 * context a turn takes when the board changed; and every project's sessions
 * with their ids, for the start of a conversation. Undelivered replies are
 * left out: Claude has not been told them, so an ask with a reply of the user's
 * on its way still waits on the user here, or stays snoozed. A snoozed ask says
 * until when, whole and local, so the words change only as the snooze does.
 */
import { briefingsWords, latestSeen, openBriefings } from './briefings'
import { answerOf, isOpen, reaches, yesOf } from './replies'
import { wholeTime } from './snooze'
import {
  UNTIL_IT_MOVES,
  type Ask,
  type Briefing,
  type Finished,
  type Finisher,
  type Item,
  type Parked,
  type Session,
} from './types'
import { USER } from './user'
import { summarise, type ProjectParked, type ProjectSummary, type SessionSummary } from './views'

/** Where an open item stands, as Claude reads it. */
const STANDING: Record<'waiting' | 'replied' | 'finished', string> = {
  waiting: `waiting on ${USER.name}`,
  replied: `${USER.name} replied, yours to act on, then resolve, or reword with edit to hand it back`,
  finished: "can't be answered (the session is finished)",
}

/** A heading, and its lines as a list; `none` when it has none. */
const section = (heading: string, lines: readonly string[]) =>
  [`${heading}:`, ...(lines.length === 0 ? ['none'] : lines).map(line => `- ${line}`)].join('\n')

/** A section, where it has lines: one left out while empty reads as the board did before it could hold any, so no Claude is told of a change that is none. */
const sectionIfAny = (heading: string, lines: readonly string[]) =>
  lines.length === 0 ? [] : [section(heading, lines)]

/** A line's head, then each extra it has, labelled. */
const withExtras = (head: string, extras: Record<string, string | undefined>) =>
  [
    head,
    ...Object.entries(extras).flatMap(([label, value]) => (value ? [`${label}: ${value}`] : [])),
  ].join('; ')

/** What an ask wants back, as Claude reads it: a yes in its button's words, one of its options, any of them, or words. */
const wantsWords = (ask: Ask) => {
  switch (ask.wants) {
    case 'yes':
      return `a yes (${yesOf(ask)})`
    case 'single':
      return 'one of its options'
    case 'multi':
      return 'any of its options'
    case 'words':
      return 'words'
  }
}

/** Whether no reply reaches an item of the session, read where a window holds it or none does, as `isHeld` says: an ask's or a briefing's once the session is finished and no window holds it. */
const isBeyondReach = (item: Item, session: Session, isHeld: boolean) =>
  !reaches(
    isHeld ? session.id : undefined,
    { id: session.id, isFinished: session.finished !== undefined },
    item,
  )

/**
 * Where an open ask stands for Claude, read where a window holds the session
 * or none does, as `isHeld` says: replied, with the user's reply; in a finished
 * session no window holds, which no reply reaches, unanswerable; snoozed,
 * by its time alone, whatever is on its way to it; else waiting on the user.
 */
const standingOf = (ask: Ask, session: Session, isHeld: boolean) => {
  if (ask.state === 'replied' && ask.answer !== undefined) {
    return `${STANDING.replied} (${answerOf(ask, ask.answer)})`
  }

  if (isBeyondReach(ask, session, isHeld)) {
    return STANDING.finished
  }

  if (ask.snoozedUntil === undefined) {
    return STANDING.waiting
  }

  const until =
    ask.snoozedUntil === UNTIL_IT_MOVES
      ? "the session's next turn ends"
      : wholeTime(ask.snoozedUntil)

  return `snoozed by ${USER.name} until ${until} (leave it until then)`
}

const askLine = (ask: Ask, session: Session, isHeld: boolean) => {
  const text = withExtras(ask.title, {
    options: ask.options?.join(' | '),
    recommended: ask.recommended?.join(' | '),
    needs: ask.needs,
    where: ask.where,
    ref: ask.ref,
  })

  return `${ask.id} wants ${wantsWords(ask)}, ${standingOf(ask, session, isHeld)}: ${text}`
}

/** An open briefing's line, marked as an ask's is where no answer reaches it. */
const briefingLine = (briefing: Briefing, session: Session, isHeld: boolean) => {
  const { id, title, ref } = briefing
  const mark = isBeyondReach(briefing, session, isHeld) ? `, ${STANDING.finished}` : ''

  return `${id}${mark}: ${withExtras(title, { ref })}`
}

const parkedText = (parked: Parked) =>
  withExtras(parked.title, { where: parked.where, ref: parked.ref })

const parkedLine = (parked: Parked) => `${parked.id}: ${parkedText(parked)}`

/** An item another session of the project parked: by its session's name, its id given as the `session` the tools take to act on it. */
const parkedElsewhereLine = (parked: ProjectParked) =>
  `${parked.id}, parked by "${parked.name}" (session: ${parked.session}): ${parkedText(parked)}`

/**
 * A session's open items with their ids, for Claude to check against what
 * it knows and repair. A briefing waiting reads the same while the session
 * is snoozed, or Lee's Brief me is on its way to it; those he marked seen
 * latest follow, by their titles, since Claude can take him to have their
 * news. Parked lists what the session parked, then what the project's other
 * sessions parked, of `projectParked`, the project's.
 * `isHeld` says whether a window holds the session, where a reply to a
 * finished session's ask or briefing still goes in: so the window that reads
 * it does, and the CLI reads whether a live one is attached.
 */
export const boardText = (
  session: Session,
  projectParked: readonly ProjectParked[] = [],
  isHeld = true,
) => {
  const { name, summary, now, next } = session.status
  const elsewhere = projectParked.filter(parked => parked.session !== session.id)

  return [
    `sitrep board: ${name} (${session.id})`,
    `Summary: ${summary}`,
    section('Now', now),
    `Next: ${next ?? 'none'}`,
    section(
      'Open asks',
      session.asks.filter(isOpen).map(ask => askLine(ask, session, isHeld)),
    ),
    ...sectionIfAny(
      `Briefings for ${USER.name}`,
      openBriefings(session).map(briefing => briefingLine(briefing, session, isHeld)),
    ),
    ...sectionIfAny(
      `Briefings ${USER.name} has seen, the latest first`,
      latestSeen(session).map(briefing => briefing.title),
    ),
    section('Parked', [...session.parked.map(parkedLine), ...elsewhere.map(parkedElsewhereLine)]),
  ].join('\n')
}

/** How many of these Lee's snooze holds, his reply on its way to one or not. */
const asleepAmong = (items: readonly (Ask | Briefing)[]) =>
  items.filter(item => item.snoozedUntil !== undefined).length

/**
 * A session in brief as Claude knows it, for the first message's listing:
 * its asks and its briefings waiting as posted count, a reply of the user's
 * on its way to one or not, as its board text lists them, since Claude has
 * not been told that reply; the asks snoozed apart from the rest, and no
 * briefing while the session is.
 */
export const toldSummary = (session: Session): SessionSummary => {
  const summary = summarise(session)
  const snoozed = session.finished === undefined ? asleepAmong(session.asks) : 0
  const quiet = session.finished === undefined ? asleepAmong(session.briefings) : 0

  return {
    ...summary,
    waiting: summary.asked - snoozed,
    snoozed,
    briefings: summary.unbriefed - quiet,
  }
}

/** What waits on the user in a session, as the listing says it: the asks waiting, those snoozed, then the briefings. */
const waitingWords = ({ waiting, snoozed, briefings }: SessionSummary) =>
  [
    ...(waiting === 0 ? [] : [`, ${waiting} waiting on ${USER.name}`]),
    ...(snoozed === 0 ? [] : [`, ${snoozed} snoozed by ${USER.name}`]),
    ...(briefings === 0 ? [] : [`, ${briefingsWords(briefings)} for ${USER.name}`]),
  ].join('')

/** A session's line on the board: its project, its id and name, and what waits on the user. */
const boardLine = (project: string, session: SessionSummary) =>
  `- ${project}: ${session.id} "${session.name}"${waitingWords(session)}`

/** Every current session with its id, project by project in the order given, for Claude to join one by id. */
export const onBoardText = (projects: readonly ProjectSummary[]) =>
  [
    'On the board:',
    ...projects.flatMap(project =>
      project.sessions.map(session => boardLine(project.name, session)),
    ),
  ].join('\n')

/** How Claude keeps the board and talks to the user beside it: a session for each piece of work, which project it is on, when to start, join or leave one, where its id is kept, what to post as it goes, and the turn's order. */
const GUIDE = [
  `sitrep is ${USER.possessive} board inside Claude Code: where each session stands and what waits on ${USER.name}. Keep it current, since away from this window it tells ${USER.name} what waits; but in the chat talk as if it weren't there: the chat alone says everything ${USER.name} needs.`,
  `- Each session is for one piece of work: a feature, a fix, a design, an investigation. Start one when the work will run across several turns or will need ${USER.name}, once it is clear enough to name, and post nothing to another session meanwhile. Not for a quick question. Name it for its work in plain words, as ${USER.name} would say it, with no internal codes.`,
  `- Touch the board only once it is clear which project the work is on: the project being discussed, whatever folder this window started in. Join a session, by its id with the sitrep join tool, only to carry on its own piece of work: ${USER.name} names it, or that work's plan, spec, handoff or line in the project's notes gives its id. Another session in the same project is not this work, however broad its name: for new work, start one, naming its project as ${USER.name} would say it (SitRep, Switchboard), by the name it has on the board when it is one there, and giving the project's directory once you know it.`,
  `- When this window moves on to a new piece of work, because the last one landed (merged, released or decided) or the talk turned to something else, start a session for the new piece, and finish the old one if nothing is left on it. Status lines that no longer fit the session's name mean the work has changed.`,
  `- Record a session's id beside its own piece of work, in its plan, spec, handoff or line in the project's notes, so a later window carrying on that work can join it; never as the project's session. Drop it once the work lands.`,
  `- When ${USER.name} asks to move this session to another project, move it with the sitrep move tool: the whole session goes, so never start a new one there instead. Move one only at ${USER.possessive} word.`,
  `- As it goes: set the status when what's under way changes; post an ask whenever you need something only ${USER.name} can do or decide, and resolve it yourself when ${USER.name} answers it in the chat; resolve what's done; when the session is complete, with nothing left on it, finish it: what it parked stays its project's, and holds no finish back.`,
  `- A turn that ends on a decision or a question for ${USER.name}, or that leaves ${USER.name} something to do, such as a release, a merge or a command to run, even said as a statement ("It's ready for you to release"), posts it as an ask, so the board shows it waiting on ${USER.name}, never only in the status. Plain conversation needs none.`,
  `- An ask is only for what ${USER.name} can act on now, so post it once your work toward it is done. If an open ask comes to wait on other work, such as a fix to merge before a release, resolve it, saying why, and put what it waits on in the status's next line; post it again once it can be done. Never edit a condition into an open ask: ${USER.name} reads an open ask as "do this now".`,
  `- Post a briefing for news ${USER.name} asked for, such as what work ${USER.name} set going showed, even in the same turn, or would be surprised not to have been told, such as a broken main branch you came across, whatever the chat has said: ${USER.name} may not have read it. It is not for an answer in conversation, nor for work going to plan (a merge, a passing test run, docs brought up to date). News that needs ${USER.name} to act or decide goes in the ask alone. Keep to one waiting a subject; resolve it only once ${USER.name} takes it up in the chat, an ask takes it over or it stops being true.`,
  `- In the chat, give an ask's question and steps whole, and never point ${USER.name} to the board: no "it's on the board", no "check the board". Saying you parked something is fine, as is naming the asks still open now and then, when several wait, though not at every turn's end. An ask ${USER.name} hasn't answered that you still need, raise again in the chat.`,
  `- Every board call of a turn comes before your closing message to ${USER.name}, never after it. Before any tool call, write ${USER.name} a line at most: longer words before a tool call can reach ${USER.name} as a short summary, or not at all. What ${USER.name} must read goes after the turn's last tool call. If your words already said it in full, earlier in the turn or in your last message, they reached ${USER.name} unless a tool call's result says they didn't: give again only what such a result says was lost, and for an ask they put whole, a line naming it is enough.`,
  `- Item and session ids are yours alone: ${USER.name} sees none of them on the board or in the app, so never name one in the chat. Name an ask, a briefing, a parked item or a session by its words.`,
].join('\n')

/** What a conversation starts knowing of the board: how to keep it, every current session by project, and the one this window already holds. */
export const startText = (projects: readonly ProjectSummary[], held?: SessionSummary) => {
  if (projects.every(project => project.sessions.length === 0)) {
    return GUIDE
  }

  const holding =
    held === undefined
      ? []
      : [
          `This window already holds ${held.id} (${held.name}): post to its board while the work is that session's; for a new piece of work, start a session.`,
        ]

  return [GUIDE, onBoardText(projects), ...holding].join('\n')
}

const FINISHERS: Record<Finisher, string> = { lee: USER.name, claude: 'Claude' }

/** What a join tells Claude of a finished session it reopened: who had finished it, and why. */
export const reopenedText = ({ who, reason }: Finished) =>
  `It had been finished by ${FINISHERS[who]}${reason === undefined ? '' : ` (${reason})`}; joining it reopened it.`

/** What a join tells Claude of the other live windows on the session it joined: nothing with none. */
export const sharedText = (others: number) => {
  if (others === 0) {
    return ''
  }

  return others === 1
    ? "Another window is on this session now: carry on here only if your work is that window's; if it is new, start a session of your own."
    : `${others} other windows are on this session now: carry on here only if your work is theirs; if it is new, start a session of your own.`
}
