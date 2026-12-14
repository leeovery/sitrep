/**
 * Asks: a session's asks, or every session's in a project's view, each
 * naming its session there. An ask is drawn as every list's row: its mark,
 * its title and its age, and, while a reply waits on it or is on its way,
 * that one branch. Opened, it shows its whole title, its tree (what its
 * words are, where to look, Claude's own record of it, and where Lee's
 * reply stands) and its buttons, by what it wants back: a yes in its own
 * words, its options, those Claude recommends first and marked in their
 * buttons, a multi-choice's each a box to tick, the ticked ones the
 * primary, or words, written in the prompt box (DESIGN.md, "Answering an
 * ask"). Any session's asks answer the same way; a reply names the session
 * it goes to. One waiting on Lee offers `? explain` after them, which
 * sends at once, on its own, by the `ui.press` hook; while his explain is
 * in a send of this window's its buttons give way, as for any reply of
 * his, and while one is on its way elsewhere only `? explain` does
 * (DESIGN.md, "Explaining an ask"). While his tick of a multi-choice waits
 * to send, its boxes stay, to tick more, the tick's row under them in the
 * place of the rest of its buttons, not in its tree, so no option moves;
 * closed, the row hangs from its mark, as any reply's.
 *
 * An ask waiting on Lee offers `snooze` among its buttons, which asks in
 * place until when, and snoozes that ask alone. One snoozed, on its own or
 * with its session, comes after those waiting, quieted, and hangs when it
 * wakes, with `wake now`, which wakes what holds it; opened, it answers as
 * any does. Asks a finished session left open wait on no one, but in the
 * session this window holds: each drawn faint, with no buttons, a line
 * under the heading saying why.
 */
import type { RenderElement } from 'claude-code'
import {
  explainOnItsWay,
  isAnswer,
  pickFirst,
  replyOnItsWay,
  shownWords,
  snoozeChoicesAt,
  standingComment,
  VERDICTS,
  waitsOnLee,
  wakeWords,
  yesOf,
  type Ask,
  type ProjectKey,
  type SnoozeChoice,
  type Verdict,
} from '../../core'
import type { SitrepItemRef, SitrepQueued } from '../../types'
import { C, GLYPH } from '../look'
import { addressed, canReach, itemKey, type AskedAt } from '../places'
import { isCarried, queuedOn } from '../queue'
import { askMark, isPulsing } from '../scene'
import {
  ANSWERING,
  answeredByTheHook,
  answeringOf,
  drawOnItsWay,
  drawQuestion,
  drawQueued,
  drawRow,
  drawWrite,
  emptyLine,
  heading,
  HOTKEY,
  isBeingAnswered,
  numbered,
  seeRef,
  shown,
  type Block,
  type Drawing,
} from './kit'

const HINT =
  "Your reply waits in Ready to send. Ignore tells Claude you've seen it and won't act on it. Explain goes at once, for Claude to explain it in the chat."

/** The mark of an ask Lee's send closed. */
const RESOLVED = { glyph: GLYPH.closed, color: C.ok }

/** The mark of an ask Lee snoozed: quieted, as the ● by a count with nothing waiting. */
const SNOOZED = { glyph: GLYPH.ask, color: C.grey }

/** The mark of an ask left open in a finished session: a closed thing, which waits on no one. */
const LEFT_OPEN = { glyph: GLYPH.ask, color: C.faint }

/** Why a finished session's asks offer no reply, under ASKS. */
const FINISHED_LINE = "Finished: its asks can't be answered."

/** What snoozing an ask asks in place. */
const SNOOZE_QUESTION = 'Snooze it? It stops counting until it wakes.'

/** Each of Snooze's choices as its press words it. */
const SNOOZE_WORDS: Record<SnoozeChoice, string> = {
  hour: 'in an hour',
  later: 'later today',
  tonight: 'tonight',
  tomorrow: 'tomorrow',
  weekend: 'this weekend',
  week: 'next week',
}

/** What opens an ask's question of when to snooze it, in place of its buttons: this, then its address. */
const snoozeKey = (key: string) => `snooze:${key}`

/**
 * What opens the key of an ask's `? explain`, its address after it. Its
 * press is answered by the `ui.press` hook, inside the press itself, so its
 * submit carries it, as send's does.
 */
export const EXPLAIN = 'explain:'

/** The ask a press of `? explain` names, by the button's key; none for any other key. */
export const explainedAt = (element: string) =>
  element.startsWith(EXPLAIN) ? addressed(element.slice(EXPLAIN.length)) : undefined

/** The ask as the item a reply answers. */
const refOf = ({ at, ask }: AskedAt): SitrepItemRef<ProjectKey> => ({ ...at, item: ask.id })

/** The comment button's words: an answer's, on an ask read from its kind as a decide, where a comment closes it. */
const commentLabel = (ask: Ask) => (isAnswer(ask, 'comment') ? '✎ answer' : '✎ comment')

/** What ends the label of an option Claude recommends, in a darker lilac than its own. */
const RECOMMENDED = '· recommended'

/** The option pressed first: the one Claude recommends, else the first. */
const primaryOf = (ask: Ask) => ask.recommended?.[0] ?? ask.options?.[0]

/** The box leading a multi-choice's option, by whether Lee ticked it. */
const boxOf = (isTicked: boolean) => (isTicked ? '■' : '□')

/** An option's button: its words, whether it is the primary, whether Claude recommends it, and a multi-choice's whether Lee ticked it. */
type Option = {
  key: string
  words: string
  isPrimary: boolean
  isRecommended: boolean
  isTicked?: boolean
  hotkey: string | undefined
  onPress: () => void
}

/**
 * An option's button, led by a multi-choice's box, its label ending with
 * the word saying so where Claude recommends it: inside the button, so a
 * long label wraps with it. The label names the control as it reads. The
 * box is plain text, in the button's own colour: a Text with a colour of
 * its own turns into a block of that colour under the pointer.
 */
const drawOption = (
  d: Drawing,
  { key, words, isPrimary, isRecommended, isTicked, hotkey, onPress }: Option,
) => {
  const { Text, Button } = d.els
  const variant = isPrimary ? 'primary' : undefined
  const label = isTicked === undefined ? words : `${boxOf(isTicked)} ${words}`

  return isRecommended ? (
    <Button key={key} variant={variant} label={label} hotkey={hotkey} onPress={onPress}>
      {label} <Text color={C.recommended}>{RECOMMENDED}</Text>
    </Button>
  ) : (
    <Button key={key} variant={variant} label={label} hotkey={hotkey} onPress={onPress} />
  )
}

/** The options of Lee's tick queued on an ask, none where no tick is. */
const tickedOn = ({ queued }: Standing) => (queued?.verdict === 'tick' ? (queued.ticked ?? []) : [])

/**
 * The buttons a verdict puts on an ask, each keyed by the ask's address: one
 * for each option of a single choice, which queues it, and of a
 * multi-choice, a box leading it, which ticks or unticks it in the tick
 * queued on the ask, each ticked the primary: colour says what is ticked
 * and nothing else, Claude's picks marked by their word alone. Its answers
 * are numbered on from `first`, how many are drawn before them; its ignore
 * takes ✕'s key; its explain, drawn last, only while it waits on Lee with
 * no explain of his on its way, takes none.
 */
const buttonsFor = (d: Drawing, ask: Ask, standing: Standing, verdict: Verdict, first: number) => {
  const { Button } = d.els
  const { at, key } = standing
  const options = pickFirst(ask.options ?? [], ask.recommended)
  const isRecommended = (option: string) => ask.recommended?.includes(option) === true
  const reply = (fields: Omit<SitrepQueued, keyof SitrepItemRef>) =>
    d.act.reply({ ...at, ...fields })

  switch (verdict) {
    case 'yes':
      return [
        <Button
          key={`yes:${key}`}
          variant="primary"
          label={`✓ ${yesOf(ask)}`}
          hotkey={numbered(first)}
          onPress={() => reply({ verdict })}
        />,
      ]
    case 'choose':
      return options.map((option, i) =>
        drawOption(d, {
          key: `choose:${key}:${i}`,
          words: option,
          isPrimary: option === primaryOf(ask),
          isRecommended: isRecommended(option),
          hotkey: numbered(first + i),
          onPress: () => reply({ verdict, option }),
        }),
      )
    case 'tick':
      return options.map((option, i) => {
        const isTicked = tickedOn(standing).includes(option)

        return drawOption(d, {
          key: `tick:${key}:${i}`,
          words: option,
          isPrimary: isTicked,
          isRecommended: isRecommended(option),
          isTicked,
          hotkey: numbered(first + i),
          onPress: () => d.act.tick(at, option, ask.options ?? []),
        })
      })
    case 'answer':
      return drawWrite(d, `answer:${key}`, '✎ Answer', answeringOf(d, at, ask, 'answer'), {
        variant: 'primary',
        hotkey: numbered(first),
      })
    case 'comment':
      return drawWrite(d, `comment:${key}`, commentLabel(ask), answeringOf(d, at, ask, 'comment'), {
        hotkey: numbered(first),
      })
    case 'ignore':
      return [
        <Button
          key={`ignore:${key}`}
          dimColor
          label="✕ ignore"
          hotkey={HOTKEY.cross}
          onPress={() => reply({ verdict })}
        />,
      ]
    case 'explain':
      return waitsOnLee(ask) && explainOnItsWay(ask) === undefined
        ? [
            <Button
              key={`${EXPLAIN}${key}`}
              dimColor
              label="? explain"
              onPress={answeredByTheHook}
            />,
          ]
        : []
    case 'pickup':
      return []
  }
}

/**
 * Where an ask stands as drawn: the reply it waits to send, or the one on
 * its way, and Lee's explain on its way, unless it is the reply waiting
 * frozen in a send of this window's, whether Lee's tick waits to send, no
 * send carrying it, so more can be ticked, whether Lee is answering it in
 * the prompt, when it wakes while snoozed, whether no reply can reach it
 * (`canReach`), left open in a finished session, whether it can be
 * snoozed, waiting on Lee in a session not finished and not snoozed with
 * some choice offered, the choices offered, and whether it is asking when
 * to, opened still.
 */
const standingOf = (d: Drawing, asked: AskedAt) => {
  const { ask, snoozedUntil, isFinished } = asked
  const at = refOf(asked)
  const key = itemKey(at.session, ask.id)
  const queued = queuedOn(d.scene.queue, at.session, ask.id)
  const isClosed = ask.state === 'closed'
  const { selected } = d.scene.pane
  const isChoosing = selected === snoozeKey(key) && !isClosed
  const offered = snoozeChoicesAt(d.scene.now, d.scene.snooze)

  return {
    at,
    key,
    queued,
    sent: queued === undefined ? replyOnItsWay(ask) : undefined,
    explained: queued?.verdict === 'explain' ? undefined : explainOnItsWay(ask),
    isTicking:
      ask.wants === 'multi' && queued?.verdict === 'tick' && !isCarried(d.scene.inFlight, queued),
    isAnswering: isBeingAnswered(d, at),
    isClosed,
    snoozedUntil,
    isUnreachable: !canReach(d.scene, at.session, ask),
    canSnooze: !isFinished && snoozedUntil === undefined && waitsOnLee(ask) && offered.length > 0,
    offered,
    isChoosing,
    isOpen: (selected === key && !isClosed) || isChoosing,
  }
}

type Standing = ReturnType<typeof standingOf>

/**
 * Whether an opened ask offers its buttons: one a reply reaches, which Lee
 * is not answering in the prompt, with nothing of his waiting on it but a
 * comment or an explain on its way, which bar no answer, or his tick
 * waiting to send, to which more can be ticked.
 */
const isAnswerable = (ask: Ask, standing: Standing) =>
  standing.isOpen &&
  !standing.isUnreachable &&
  !standing.isAnswering &&
  (standing.queued === undefined || standing.isTicking) &&
  ask.answerOnItsWay === undefined

/** Whether an opened ask offers its boxes to tick while Lee's tick waits to send: its reply row then stands under them, not in its tree, so the first tick moves no option. */
const isTickingHere = (ask: Ask, standing: Standing) =>
  standing.isTicking && isAnswerable(ask, standing)

/** Lee's reply as the branch the ask's row keeps, opened or not: waiting to be sent, or on its way; or, just closed, with Claude. */
const replyBranch = (d: Drawing, ask: Ask, { queued, sent, isClosed }: Standing) => {
  if (queued !== undefined) {
    return drawQueued(d, ask, queued)
  }

  if (sent !== undefined) {
    return drawOnItsWay(d, ask, sent)
  }

  return isClosed && 'sent, and Claude has it'
}

/** When a snoozed ask wakes, worded at the board's now, and the press that wakes it now. */
const drawAsleep = (d: Drawing, { at, key }: Standing, until: number) => {
  const { Box, Text, Button } = d.els

  return (
    <Box flexDirection="row" columnGap={1}>
      <Text color={C.grey}>{`snoozed until ${wakeWords(until, d.scene.now)}`}</Text>
      <Button key={`wake:${key}`} plain dimColor label="wake now" onPress={() => d.act.wake(at)} />
    </Box>
  )
}

/** Lee's comment an open ask stands with: Claude's while it stands replied, said earlier once Claude's edit handed the ask back. */
const commentWords = (ask: Ask, note: string) =>
  ask.state === 'replied'
    ? `you commented: “${shownWords(note)}”. Claude has it.`
    : `you commented earlier: “${shownWords(note)}”`

/**
 * What hangs from an ask's mark: opened, what its words are, where to look,
 * Claude's own record of it in the mark's colour and what Lee commented;
 * then, opened or not, when it wakes while snoozed, Lee's reply, unless it
 * is his tick standing under the boxes (`isTickingHere`), his explain on
 * its way, and Lee writing in the prompt.
 */
const branchesOf = (d: Drawing, ask: Ask, color: string, standing: Standing) => {
  const { queued, sent, explained, isOpen, isAnswering, snoozedUntil } = standing
  const isAnswered = queued !== undefined || sent !== undefined
  const commented = isAnswered ? undefined : standingComment(ask)

  return shown(
    isOpen && ask.needs !== undefined && { text: `needs: ${ask.needs}`, color: C.ask },
    isOpen && ask.where,
    isOpen && seeRef(ask.ref, color),
    isOpen && commented !== undefined && commentWords(ask, commented),
    snoozedUntil !== undefined && drawAsleep(d, standing, snoozedUntil),
    !isTickingHere(ask, standing) && replyBranch(d, ask, standing),
    explained !== undefined && drawOnItsWay(d, ask, explained),
    isAnswering && ANSWERING,
  )
}

/** The press that asks when to snooze an ask waiting on Lee; none for one snoozed, one that waits on Claude or on a reply on its way, or while no choice is offered. */
const snoozeButton = (d: Drawing, { key, canSnooze }: Standing) => {
  const { Button } = d.els

  return canSnooze
    ? [
        <Button
          key={snoozeKey(key)}
          dimColor
          label="snooze"
          hotkey={HOTKEY.snooze}
          onPress={() => d.act.select(snoozeKey(key))}
        />,
      ]
    : []
}

/** An opened ask's buttons, snooze among them where it can be, and the hint under them. */
const drawAnswers = (d: Drawing, ask: Ask, standing: Standing) => {
  const { Box, Text } = d.els
  const buttons = VERDICTS[ask.wants].reduce<RenderElement[]>(
    (drawn, verdict) => [...drawn, ...buttonsFor(d, ask, standing, verdict, drawn.length)],
    [],
  )

  return (
    <Box flexDirection="column">
      <Box flexDirection="row" columnGap={1} flexWrap="wrap">
        {buttons}
        {snoozeButton(d, standing)}
      </Box>
      <Text color={C.grey} italic wrap="wrap">
        {HINT}
      </Text>
    </Box>
  )
}

/** Snooze's question, in place of the ask's buttons: until when, the choices offered at the board's now as the app set them, each time worked out as it is pressed, or cancel, back to the buttons, on `z` as the snooze it replaced, so `z` closes it as it closes every snooze menu. */
const drawSnoozing = (d: Drawing, { at, key, offered }: Standing) =>
  drawQuestion(
    d,
    SNOOZE_QUESTION,
    offered.map(when => ({
      key: `snooze-${when}:${key}`,
      label: SNOOZE_WORDS[when],
      onPress: () => d.act.snooze(at, when),
    })),
    { key: `snooze-no:${key}`, hotkey: HOTKEY.snooze, onPress: () => d.act.select(key) },
  )

/**
 * A multi-choice's options to tick while Lee's tick waits to send, and the
 * tick's reply row under them, undoing it or adding a comment: the rest of
 * its buttons and the hint give way to that row, so the options stay where
 * they stood before the first tick.
 */
const drawTicks = (d: Drawing, ask: Ask, standing: Standing) => {
  const { Box } = d.els
  const { queued } = standing

  return (
    <Box flexDirection="column">
      <Box flexDirection="row" columnGap={1} flexWrap="wrap">
        {buttonsFor(d, ask, standing, 'tick', 0)}
      </Box>
      {queued !== undefined && drawQueued(d, ask, queued)}
    </Box>
  )
}

/** What an opened ask offers in its buttons' place: Snooze's question while it asks it, its options to tick while Lee's tick waits, else its buttons and the hint under them. */
const drawOffered = (d: Drawing, ask: Ask, standing: Standing) => {
  if (standing.isChoosing && standing.canSnooze) {
    return drawSnoozing(d, standing)
  }

  return standing.isTicking ? drawTicks(d, ask, standing) : drawAnswers(d, ask, standing)
}

/** What an opened ask offers (`drawOffered`), at its title's column, a blank row after them unless it is the last ask. */
const drawButtons = (d: Drawing, ask: Ask, standing: Standing, isLast: boolean) => {
  const { Box } = d.els

  return (
    <Box paddingLeft={2} paddingBottom={isLast ? 0 : 1} flexDirection="column">
      {drawOffered(d, ask, standing)}
    </Box>
  )
}

/** An ask's mark: ticked once Lee's send closed it, faint where no reply can reach it, quieted while snoozed, else its ● as it stands in the pulse. */
const markOf = (d: Drawing, ask: Ask, { isClosed, isUnreachable, snoozedUntil }: Standing) => {
  if (isClosed) {
    return RESOLVED
  }

  if (isUnreachable) {
    return LEFT_OPEN
  }

  return snoozedUntil === undefined ? askMark(d.scene, ask) : SNOOZED
}

/**
 * An ask's row, its title after its session's name where the list names
 * them, quieted while snoozed or while its session finished, no reply
 * reaching it, its buttons drawn where it is answerable (`isAnswerable`):
 * opened where it is not, it shows only its tree.
 */
const drawAsk = (d: Drawing, asked: AskedAt, isLast: boolean, isNamed: boolean) => {
  const { ask, name } = asked
  const standing = standingOf(d, asked)
  const { key, isClosed, isOpen, isChoosing, snoozedUntil, isUnreachable } = standing
  const mark = markOf(d, ask, standing)
  // `select` toggles the key it is given, so the title gives the one the pane holds: one press closes the ask from Snooze's question too.
  const opener = isChoosing ? snoozeKey(key) : key

  return drawRow(d, {
    key: `ask:${key}`,
    mark,
    title: isNamed ? `${name}: ${ask.title}` : ask.title,
    at: ask.at,
    isOpen,
    press: isClosed
      ? undefined
      : {
          key: `pick:${key}`,
          onPress: () => d.act.select(opener),
          isDim: snoozedUntil !== undefined || isUnreachable,
        },
    branches: branchesOf(d, ask, mark.color, standing),
    after: isAnswerable(ask, standing) && drawButtons(d, ask, standing, isLast),
  })
}

/** What Asks lists: how many of its asks wait, and how many are snoozed, whether this session's are among them, and whether each names its session. */
export type AsksListed = { waiting: number; snoozed: number; isHome: boolean; isNamed: boolean }

/** How many asks wait, how many are snoozed where any are, and how many were left open, their session finished, no reply reaching them: `1 waiting · 2 snoozed`, `nothing waiting · 2 left open`. */
const countsOf = ({ waiting, snoozed }: AsksListed, left: number) => {
  const words = waiting > 0 ? `${waiting} waiting` : 'nothing waiting'
  const asides = [
    ...(snoozed > 0 ? [`${snoozed} snoozed`] : []),
    ...(left > 0 ? [`${left} left open`] : []),
  ]

  return [words, ...asides].join(' · ')
}

/** Asks' few words: new while one of this session's asks pulses there, else how many wait, sleep, or were left open. */
const noteOf = (d: Drawing, listing: AsksListed, left: number) => {
  if (listing.isHome && isPulsing(d.scene)) {
    return { note: '✦ new', color: askMark(d.scene).color }
  }

  return { note: countsOf(listing, left), color: C.grey }
}

/** How many of the asks listed were left open, their session finished, no reply reaching them (`canReach`). */
const leftOpen = (d: Drawing, asked: readonly AskedAt[]) =>
  asked.filter(each => each.ask.state !== 'closed' && !canReach(d.scene, each.at.session, each.ask))
    .length

/** Asks' heading, then each ask, keyed by its address, since a project's view lists every session's. */
export const drawAsks = (d: Drawing, asked: readonly AskedAt[], listing: AsksListed): Block[] => {
  const { Box, Text } = d.els
  const left = leftOpen(d, asked)
  const { note, color } = noteOf(d, listing, left)

  return [
    {
      key: 'asks',
      element: (
        <Box flexDirection="column">
          {heading(d, 'ASKS', C.ask, note, color)}
          {asked.length === 0 && emptyLine(d, 'Nothing waiting on you.')}
          {left > 0 && (
            <Text color={C.faint} wrap="wrap">
              {FINISHED_LINE}
            </Text>
          )}
        </Box>
      ),
    },
    ...asked.map((each, i) => ({
      key: `ask:${itemKey(each.at.session, each.ask.id)}`,
      element: drawAsk(d, each, i === asked.length - 1, listing.isNamed),
    })),
  ]
}
