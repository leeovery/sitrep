/**
 * What Claude posts, checked and put right before it is written: each text
 * trimmed to one line, nothing empty where something is needed, and an ask
 * holding what its shape takes: a yes its button's words, a single or
 * multi-choice its options and those recommended, words what they are. A
 * refusal says what to fix, in words Claude can act on. Lee's answer to an
 * ask from outside Claude Code, or his explain of one, as the CLI gives it,
 * is checked here too, and Lee's snooze and waking of a session or of one
 * ask, and his drop of a parked item.
 */
import { isTime } from './entries'
import { isSessionId, newItemId, type Random } from './ids'
import { directoryOf, isNameable, type Project } from './project'
import { offeredAs, readOptions, unmarked } from './recommended'
import { needsReload } from './release'
import {
  explainOnItsWay,
  isHandedBack,
  replyOnItsWay,
  snoozedUntilOf,
  waitingOnLee,
  waitsOnLee,
  yesOf,
} from './replies'
import { turnEndOf } from './rows'
import { kindShape, offersOptions, wantsIn, WANTS, type Offering } from './shapes'
import type { StatusFields } from './status'
import { capitalised, inWords, oneLine } from './text'
import {
  EDITABLE,
  type Ask,
  type AskBody,
  type Changes,
  type DropBody,
  type EditBody,
  type FinishBody,
  type Finisher,
  type MoveBody,
  type Item,
  type ParkBody,
  type Parked,
  type ReopenBody,
  type ReplyBody,
  type ResolveBody,
  type SnoozeBody,
  type SnoozeSessionBody,
  type StatusBody,
  type WakeBody,
  type WakeSessionBody,
  type Wants,
  type Session,
} from './types'
import { USER } from './user'
import { firstPerson } from './voice'

export type Checked<T> = { ok: true; value: T } | { ok: false; error: string }

type Fields = { [key: string]: unknown }

/** The fewest options a single or multi-choice offers. */
const LEAST_OPTIONS = 2

/** The most characters a yes button's words take: a word or two, the verb Lee gives. */
const YES_MOST = 20

const STATUS_FIELDS = ['name', 'summary', 'now', 'next'] as const

const NOUNS: Record<Item['type'], string> = { ask: 'an ask', park: 'a parked item' }

const ok = <T>(value: T): Checked<T> => ({ ok: true, value })
const refuse = (error: string): { ok: false; error: string } => ({ ok: false, error })

const fieldsOf = (input: unknown): Fields =>
  typeof input === 'object' && input !== null ? (input as Fields) : {}

/** A text as one line; undefined when it is not text or comes to nothing. */
const line = (value: unknown) =>
  typeof value === 'string' ? oneLine(value) || undefined : undefined

/** A list of lines (one text counts as a list of one), each one line, the empty and repeated dropped; undefined when not text. */
const lines = (value: unknown) => {
  const list = typeof value === 'string' ? [value] : value

  if (!Array.isArray(list) || !list.every(each => typeof each === 'string')) {
    return undefined
  }

  return [...new Set(list.map(oneLine).filter(Boolean))]
}

/** A single or multi-choice's options as given, as lines, each stripped of the markers typed in it, those that carried one, and those two became; undefined when not text. */
const optionsRead = (value: unknown) => {
  const given = lines(value)

  return given === undefined ? undefined : readOptions(given)
}

/** Each quoted, in plain words, those recommended marked so: `“a” (recommended) or “b”`. */
const quotedOr = (answers: readonly string[], recommended: readonly string[] = []) =>
  inWords(
    answers.map(each => (recommended.includes(each) ? `“${each}” (recommended)` : `“${each}”`)),
    'or',
  )

/** Each quoted, in plain words: `“a” and “b”`. */
export const quotedAnd = (texts: readonly string[]) => inWords(texts.map(each => `“${each}”`))

const TWO_MARKED =
  'Recommend one option: more than one is marked recommended. Give the one you lean toward as recommended, and leave the word out of the options.'

/**
 * The options recommended, from those a marker marked and the field given.
 * A multi-choice ask takes every one of both, as does a single choice given
 * several, for its shape to refuse first. Any other takes the field, else
 * the one marked, and is refused where they say different things: two
 * options marked, or one marked and the field naming another, or clearing
 * it. Undefined where neither says any.
 */
const recommendationOf = (
  isMulti: boolean,
  marked: readonly string[],
  given: readonly string[] | undefined,
): Checked<readonly string[] | undefined> => {
  const [one, ...more] = marked

  if (one === undefined) {
    return ok(given)
  }

  if (isMulti || (given?.length ?? 0) > 1) {
    return ok([...new Set([...(given ?? []), ...marked])])
  }

  if (more.length > 0) {
    return refuse(TWO_MARKED)
  }

  return given === undefined || (given.length === 1 && given[0] === one)
    ? ok([one])
    : refuse(
        `Recommend one option: “${one}” is marked recommended in the options, and recommended says otherwise.`,
      )
}

/**
 * The options recommended as given, one text a list of one, each one line
 * with the markers typed in it stripped, the empty and repeated dropped:
 * none for an empty text, which clears them. Undefined when neither text
 * nor a list of it.
 */
const recommendedIn = (value: unknown) => {
  const given = lines(value)

  return given === undefined ? undefined : [...new Set(given.map(each => unmarked(each).text))]
}

/** A project's name: one line, with a letter or a digit to match it by; undefined when not. */
const projectNameOf = (value: unknown) => {
  const name = line(value)

  return name !== undefined && isNameable(name) ? name : undefined
}

/** A project's directory as given: none, or an absolute path, the slashes after it dropped. */
const directoryIn = (value: unknown): Checked<string | undefined> => {
  const path = typeof value === 'string' ? value.trim() : value

  if (path === undefined || path === '') {
    return ok(undefined)
  }

  return typeof path === 'string' && path.startsWith('/')
    ? ok(directoryOf(path))
    : refuse("A project's directory is an absolute path: where the project lives.")
}

/** An ask's shape as it would stand: what it wants back, and what goes with that. */
type Shape = {
  wants: Wants
  yes?: string
  options: readonly string[]
  recommended: readonly string[]
  needs?: string
  /** The options two given ones became, once stripped of their markers. */
  collapsed?: readonly string[]
}

/** An ask of each shape that offers options, as a refusal names it. */
const OFFERING: Record<Offering, string> = {
  single: 'A single-choice ask',
  multi: 'A multi-choice ask',
}

/** Why an ask of a shape that offers options has too few. */
const tooFew = (wants: Offering) => `${OFFERING[wants]} needs at least ${LEAST_OPTIONS} options`

/** The fields of an ask's shape its rules read: what it wants back, and what goes with that. */
type ShapeField = 'wants' | 'yes' | 'options' | 'recommended' | 'needs'

/** Whether an edit changes a field of its ask's shape. */
const isChangedIn = (changes: Changes) => (field: ShapeField) => changes[field] !== undefined

/** What a shape must hold: each rule, the fields it reads, broken where it says, with what to fix. */
const SHAPE_RULES: readonly [
  reads: readonly ShapeField[],
  breaks: (shape: Shape) => boolean,
  error: string,
][] = [
  [
    ['wants', 'yes'],
    ({ wants, yes }) => wants === 'yes' && yes === undefined,
    `A yes ask needs yes: its button's words, the verb ${USER.name} gives, such as Go, Approve or It works.`,
  ],
  [
    ['wants', 'yes'],
    ({ wants, yes }) => wants !== 'yes' && yes !== undefined,
    'Only a yes ask takes yes.',
  ],
  [
    ['yes'],
    ({ yes }) => (yes?.length ?? 0) > YES_MOST,
    `A yes button's words are a word or two, ${YES_MOST} characters at most, such as Go or Ship it.`,
  ],
  [
    ['wants', 'options', 'recommended'],
    ({ wants, options }) => wants === 'single' && options.length < LEAST_OPTIONS,
    `${tooFew('single')}.`,
  ],
  [
    ['wants', 'options', 'recommended'],
    ({ wants, options }) => wants === 'multi' && options.length < LEAST_OPTIONS,
    `${tooFew('multi')}.`,
  ],
  [
    ['wants', 'options'],
    ({ wants, options }) => !offersOptions(wants) && options.length > 0,
    'Only a single-choice or multi-choice ask takes options.',
  ],
  [
    ['wants', 'recommended'],
    ({ wants, recommended }) => wants === 'single' && recommended.length > 1,
    'A single-choice ask recommends one option: give multi to recommend several.',
  ],
  [
    ['wants', 'needs'],
    ({ wants, needs }) => wants !== 'words' && needs !== undefined,
    'Only a words ask takes needs: what its words are.',
  ],
]

/** Why a single or multi-choice is left too few options by two of them becoming one once stripped of their markers, naming it; undefined where it is not. */
const collapsedMisfit = ({ wants, options, collapsed = [] }: Shape) =>
  offersOptions(wants) && options.length < LEAST_OPTIONS && collapsed.length > 0
    ? `${tooFew(wants)}: ${quotedOr(collapsed)} is given twice, once marked recommended.`
    : undefined

/** Why recommended names none of the options, by the shape: a single choice's one, or each of a multi-choice's. */
const NAMES_NONE: Record<Offering, string> = {
  single: 'recommended names one of the options, in its words',
  multi: 'Each recommended names one of the options, in its words',
}

/** Why the options a shape recommends will not do: on an ask that offers none, or naming none of its options; undefined when they will. */
const recommendedMisfit = ({ wants, options, recommended }: Shape) => {
  if (recommended.length === 0) {
    return undefined
  }

  if (!offersOptions(wants)) {
    return 'Only a single-choice or multi-choice ask takes recommended: the options you lean toward.'
  }

  return recommended.every(each => offeredAs(options, each) !== undefined)
    ? undefined
    : `${NAMES_NONE[wants]}: ${quotedOr(options)}.`
}

/**
 * Why a shape will not do, by the first rule it breaks that reads a field
 * `isJudged` picks, every rule unless told otherwise; undefined when it
 * will. The checks on two given options that became one, and on the
 * option recommended, judge always, as each reads only what is given.
 */
const misfitOf = (shape: Shape, isJudged: (field: ShapeField) => boolean = () => true) =>
  collapsedMisfit(shape) ??
  SHAPE_RULES.find(([reads, breaks]) => reads.some(isJudged) && breaks(shape))?.[2] ??
  recommendedMisfit(shape)

/** A session to start: its name and summary, and its project's name and directory. */
export type StartFields = { name: string; summary: string; project: string; directory?: string }

/** What the project tool changes of a project: its name, its directory, or both. */
export type ProjectChange = { name?: string; directory?: string }

export const checkStart = (input: unknown): Checked<StartFields> => {
  const fields = fieldsOf(input)
  const name = line(fields.name)
  const summary = line(fields.summary)
  const project = projectNameOf(fields.project)
  const directory = directoryIn(fields.directory)

  if (name === undefined) {
    return refuse('A session needs a name: a few words.')
  }

  if (summary === undefined) {
    return refuse('A session needs a summary: one line on what it is for.')
  }

  if (project === undefined) {
    return refuse(
      `A session needs its project: its name as ${USER.name} would say it, such as SitRep or Switchboard.`,
    )
  }

  return directory.ok ? ok({ name, summary, project, directory: directory.value }) : directory
}

/** A project renamed, given a directory, or both. */
export const checkProject = (input: unknown): Checked<ProjectChange> => {
  const fields = fieldsOf(input)
  const name = projectNameOf(fields.name)
  const directory = directoryIn(fields.directory)

  if (fields.name !== undefined && name === undefined) {
    return refuse(
      `A project's name is one line, as ${USER.name} would say it, with a letter or a digit.`,
    )
  }

  if (!directory.ok) {
    return directory
  }

  return name === undefined && directory.value === undefined
    ? refuse('Give the project a new name, a directory, or both.')
    : ok({ name, directory: directory.value })
}

/** Where a session moves: its project's name, and its directory where a new project is made of it. */
export type MoveFields = { project: string; directory?: string }

/** A session moved to another project: named as Lee would say it, with its directory once known. */
export const checkMove = (input: unknown): Checked<MoveFields> => {
  const fields = fieldsOf(input)
  const project = projectNameOf(fields.project)
  const directory = directoryIn(fields.directory)

  if (project === undefined) {
    return refuse(
      `Name the project to move the session to: its name as ${USER.name} would say it, such as SitRep or Switchboard.`,
    )
  }

  return directory.ok ? ok({ project, directory: directory.value }) : directory
}

/** The line moving a session from the project `from` names, by key, to the project `to`; the project it is in already is refused. */
export const checkMoveTo = (
  session: Pick<Session, 'status'>,
  from: string,
  to: Pick<Project, 'key' | 'name'>,
): Checked<MoveBody> =>
  to.key === from
    ? refuse(`${session.status.name} is in ${to.name} already.`)
    : ok({ type: 'move', project: to.key })

/** The session to join, by its id. */
export const checkJoin = (input: unknown): Checked<{ session: string }> => {
  const session = line(fieldsOf(input).session)

  return isSessionId(session)
    ? ok({ session })
    : refuse('Name the session by the id start gave it: sr- and six characters.')
}

/** A status: what Claude gives replaces what it names, the rest stays as `current` has it; an empty `next` clears it. */
export const checkStatus = (input: unknown, current: StatusFields): Checked<StatusBody> => {
  const fields = fieldsOf(input)

  if (STATUS_FIELDS.every(key => fields[key] === undefined)) {
    return refuse('A status needs at least one of name, summary, now and next.')
  }

  const given = <T>(key: (typeof STATUS_FIELDS)[number], read: (value: unknown) => T, kept: T) =>
    fields[key] === undefined ? kept : read(fields[key])

  const name = given('name', line, current.name)
  const summary = given('summary', line, current.summary)
  const now = given('now', lines, current.now)
  const next = given('next', line, current.next)

  if (name === undefined || summary === undefined) {
    return refuse('A status keeps a name and a summary: neither can be empty.')
  }

  return now === undefined
    ? refuse('`now` is a list of lines, one for each thing under way.')
    : ok({ type: 'status', name, summary, now, next })
}

/** Why recommended will not read, as given: neither text nor a list of it. */
const RECOMMENDED_UNREAD =
  'recommended is the option you lean toward, in its words, or on a multi-choice ask a list of them.'

/** An ask's shape as given, the options recommended read from the field and the markers typed in the options; or a refusal where they will not read, or say different things. */
const shapeGiven = (fields: Fields, wants: Wants): Checked<Shape> => {
  const given = recommendedIn(fields.recommended)

  if (fields.recommended !== undefined && given === undefined) {
    return refuse(RECOMMENDED_UNREAD)
  }

  const read = optionsRead(fields.options) ?? { options: [], marked: [], collapsed: [] }
  const recommended = recommendationOf(
    wants === 'multi',
    read.marked,
    given?.length === 0 ? undefined : given,
  )

  return recommended.ok
    ? ok({
        wants,
        yes: line(fields.yes),
        options: read.options,
        recommended: recommended.value ?? [],
        needs: line(fields.needs),
        collapsed: read.collapsed,
      })
    : recommended
}

/** What is left of a list, none where it is empty. */
const filled = <T>(list: readonly T[]) => (list.length === 0 ? undefined : [...list])

export const checkAsk = (input: unknown): Checked<Omit<AskBody, 'id'>> => {
  const fields = fieldsOf(input)
  const wants = wantsIn(fields.wants)
  const title = line(fields.title)

  if (wants === undefined) {
    return refuse(
      `An ask's wants is one of ${WANTS.join(', ')}: a yes, one of its options, any of them, or words.`,
    )
  }

  if (title === undefined) {
    return refuse('An ask needs a title: one line, starting with the verb.')
  }

  const shape = shapeGiven(fields, wants)

  if (!shape.ok) {
    return shape
  }

  const misfit = misfitOf(shape.value)

  if (misfit !== undefined) {
    return refuse(misfit)
  }

  return ok({
    type: 'ask',
    wants,
    yes: shape.value.yes,
    title,
    where: line(fields.where),
    options: filled(shape.value.options),
    recommended: filled(shape.value.recommended),
    needs: shape.value.needs,
    ref: line(fields.ref),
  })
}

export const checkPark = (input: unknown): Checked<Omit<ParkBody, 'id'>> => {
  const fields = fieldsOf(input)
  const title = line(fields.title)

  return title === undefined
    ? refuse('A parked item needs a title: one line.')
    : ok({ type: 'park', title, where: line(fields.where), ref: line(fields.ref) })
}

/** A checked post given a fresh item id, unlike any its session uses. */
export const withId = <T>(
  checked: Checked<T>,
  session: Pick<Session, 'ids'>,
  random: Random,
): Checked<T & { id: string }> =>
  checked.ok ? ok({ ...checked.value, id: newItemId(random, session.ids) }) : checked

/**
 * A checked park given a fresh item id, unlike any its session uses, nor any
 * of what its project's other sessions parked (`around`): ids are unique
 * only within a session, and Claude's Parked lists the project's.
 */
export const withParkId = <T>(
  checked: Checked<T>,
  session: Pick<Session, 'ids'>,
  around: readonly Pick<Parked, 'id'>[],
  random: Random,
) => withId(checked, { ids: new Set([...session.ids, ...around.map(parked => parked.id)]) }, random)

/** The item `fields.item` names on the board, or a refusal. */
const target = (session: Session, fields: Fields): Checked<Item> => {
  const id = line(fields.item)
  const item = id === undefined ? undefined : session.items.get(id)

  if (id === undefined) {
    return refuse('Name the item by its id, as the board lists it.')
  }

  return item === undefined ? refuse(`There is no item ${id} on this board.`) : ok(item)
}

const isClosed = (item: Item) => item.state === 'closed' || item.state === 'ignored'

/** Whether an item is open as it was posted: an ask waiting on Lee, an item still parked. */
const isFresh = (item: Item) => item.state === 'waiting' || item.state === 'parked'

/** What resolve and reopen refuse: an item already where either would leave it. */
const ALREADY = {
  resolve: { is: isClosed, where: 'closed' },
  reopen: { is: isFresh, where: 'open' },
}

const closeOrOpen = <T extends keyof typeof ALREADY>(
  type: T,
  session: Session,
  input: unknown,
): Checked<{ type: T; item: string; reason?: string }> => {
  const fields = fieldsOf(input)
  const item = target(session, fields)
  const already = ALREADY[type]

  if (!item.ok) {
    return item
  }

  return already.is(item.value)
    ? refuse(`${item.value.id} is already ${already.where}.`)
    : ok({ type, item: item.value.id, reason: line(fields.reason) })
}

/**
 * The item a line Claude writes into another session of its project names:
 * only a parked item, which is the project's, any session of it acting on
 * it; that session's asks are its own.
 */
export const checkParkedIn = (session: Session, input: unknown): Checked<Item> => {
  const item = target(session, fieldsOf(input))

  if (!item.ok || item.value.type === 'park') {
    return item
  }

  return refuse(
    `${item.value.id} is ${NOUNS[item.value.type]} of ${session.status.name}: of another session, only what it parked is yours to resolve, edit or reopen.`,
  )
}

export const checkResolve = (session: Session, input: unknown): Checked<ResolveBody> =>
  closeOrOpen('resolve', session, input)

/**
 * The item a resolve names where Lee closed it already: an ask by his yes,
 * choice, words or ignore, a parked item by his pick-up or his drop.
 * Resolving it changes nothing, and passes quietly rather than refused,
 * since the message carrying his reply may have read to Claude as leaving
 * it open, and a resolve written would put Claude's reason over Lee's
 * reply.
 * Undefined for any other resolve, which `checkResolve` decides.
 */
export const closedByLee = (session: Session, input: unknown): Ask | Parked | undefined => {
  const item = target(session, fieldsOf(input))

  return item.ok && item.value.closedBy !== undefined && item.value.closedBy !== 'claude'
    ? item.value
    : undefined
}

export const checkReopen = (session: Session, input: unknown): Checked<ReopenBody> =>
  closeOrOpen('reopen', session, input)

/** A text as one line, empty where it comes to nothing: what an edit clears a field with. */
const clearable = (value: unknown) => (typeof value === 'string' ? oneLine(value) : undefined)

/** How each field an edit changes is read: undefined when what was given will not do. */
const READERS: { [K in keyof Changes]-?: (value: unknown) => Changes[K] | undefined } = {
  wants: wantsIn,
  yes: line,
  title: line,
  where: line,
  options: value => optionsRead(value)?.options,
  recommended: recommendedIn,
  needs: clearable,
  ref: line,
}

/** The other name an edit gives an item's one line by, its title, whatever the item. */
const TEXT = 'text'

/** The names an edit gives fields by: each field's own, and its one line's other. */
const NAMES = [...Object.keys(READERS), TEXT]

/** The field an edit's name changes: its one line, by either name. */
const fieldOf = (name: string) => (name === TEXT ? 'title' : name) as keyof Changes

/** The fields an edit to an item changes, as a refusal lists them, its one line as title or text. */
const editableOf = (item: Item) =>
  EDITABLE[item.type].map(key => (key === 'title' ? 'title or text' : key)).join(', ')

/** Whether an edit gives its item's one line twice, as text and as title, each a line, in different words; an empty one is refused by its own name. */
const isTwoLines = (fields: Fields) => {
  const [text, title] = [line(fields.text), line(fields.title)]

  return text !== undefined && title !== undefined && text !== title
}

/** An edit's changes as read, or a refusal naming the first field that will not do, by the name Claude gave it. */
const changesFor = (item: Item, fields: Fields): Checked<Changes> => {
  const named = NAMES.filter(key => fields[key] !== undefined)
  const changes: Changes = {}

  if (named.length === 0) {
    return refuse(`An edit names a field to change: for ${NOUNS[item.type]}, ${editableOf(item)}.`)
  }

  if (isTwoLines(fields)) {
    return refuse(
      "An edit gives an item's one line as text or as title, not both with different words.",
    )
  }

  for (const key of named) {
    const field = fieldOf(key)

    if (!EDITABLE[item.type].includes(field)) {
      return refuse(`An edit to ${NOUNS[item.type]} changes ${editableOf(item)}; not ${key}.`)
    }

    const value = READERS[field](fields[key])

    if (value === undefined) {
      return refuse(`An edit cannot leave ${key} empty or of the wrong kind.`)
    }

    Object.assign(changes, { [field]: value })
  }

  return ok(changes)
}

/** What an edit leaves of a field: what it gives, an empty one clearing it, else what the ask had, where its shape keeps it. */
const kept = <T>(given: T | undefined, had: T | undefined, isKept: boolean) =>
  given === undefined ? (isKept ? had : undefined) : given || undefined

/** What an ask wants back once edited, and the options it then offers. */
const editedChoice = (ask: Ask, changes: Changes) => {
  const wants = changes.wants ?? ask.wants

  return { wants, options: kept(changes.options, ask.options, offersOptions(wants)) ?? [] }
}

/** The options an ask recommends that an edit naming none leaves it: those among the options it then offers. */
const recommendedKept = (ask: Ask, changes: Changes) => {
  const { wants, options } = editedChoice(ask, changes)
  const recommended = offersOptions(wants) ? (ask.recommended ?? []) : []

  return recommended.filter(each => offeredAs(options, each) !== undefined)
}

/** Why an edit making a multi-choice ask single, naming none recommended, will not do: it leaves several; undefined where it does not. */
const severalKept = (ask: Ask, changes: Changes) => {
  const recommended = changes.recommended === undefined ? recommendedKept(ask, changes) : []

  return editedChoice(ask, changes).wants === 'single' && recommended.length > 1
    ? `A single-choice ask recommends one option, and this one recommends ${quotedAnd(recommended)}: give recommended as the one to keep, or "" for none.`
    : undefined
}

/**
 * Why an ask, once edited, would not hold what its shape takes, judged by
 * what the edit changes: by each rule reading a field of the shape the edit
 * changes, so an edit to what the ask wants answers for the whole shape. A
 * rule the ask broke already, on fields the edit leaves alone, refuses
 * none of it: a decide written before asks had options takes a new title.
 * The checks on two given options that became one, and on the option
 * recommended, judge every edit, as each reads only what the edit gives.
 * Undefined when it would.
 */
const editedMisfit = (item: Item, changes: Changes, collapsed: readonly string[]) => {
  if (item.type !== 'ask') {
    return undefined
  }

  const { wants, options } = editedChoice(item, changes)
  const shape = {
    wants,
    yes: kept(changes.yes, item.yes, wants === 'yes'),
    options,
    recommended: changes.recommended ?? [],
    needs: kept(changes.needs, item.needs, wants === 'words'),
    collapsed,
  }

  return severalKept(item, changes) ?? misfitOf(shape, isChangedIn(changes))
}

/**
 * An edit's changes with the options it recommends in the words the ask
 * offers them in: an option posted before markers were read may still carry
 * one, and is named without it.
 */
const offeredIn = (item: Item, changes: Changes): Changes => {
  if (item.type !== 'ask' || changes.recommended === undefined) {
    return changes
  }

  const { options } = editedChoice(item, changes)

  return {
    ...changes,
    recommended: changes.recommended.map(each => offeredAs(options, each) ?? each),
  }
}

/**
 * An edit's changes with the options its options mark recommended read as
 * its field, as `recommendationOf` reads them for what the ask then wants:
 * on any but a multi-choice, refused where two are marked, or one is and
 * the edit's recommended says otherwise.
 */
const markedIn = (item: Item, changes: Changes, fields: Fields): Checked<Changes> => {
  const marked = optionsRead(fields.options)?.marked ?? []
  const isMulti = item.type === 'ask' && editedChoice(item, changes).wants === 'multi'
  const recommended = recommendationOf(isMulti, marked, changes.recommended)

  if (!recommended.ok) {
    return recommended
  }

  return ok(
    recommended.value === undefined
      ? changes
      : { ...changes, recommended: [...recommended.value] },
  )
}

/** The options an ask recommended that an edit leaves it without, and those it keeps. */
export type Unrecommended = { gone: readonly string[]; kept: readonly string[] }

/**
 * The options an ask recommended that an edit leaves it without, though the
 * edit never named any: their options gone from the options, or the ask
 * offering none now; and those it keeps. Undefined where it keeps them all,
 * the edit names its own, or it had none.
 */
export const droppedRecommendation = (
  session: Session,
  { item, changes }: EditBody,
): Unrecommended | undefined => {
  const ask = session.items.get(item)

  if (ask?.type !== 'ask' || ask.recommended === undefined || changes.recommended !== undefined) {
    return undefined
  }

  const kept = recommendedKept(ask, changes)
  const gone = ask.recommended.filter(each => !kept.includes(each))

  return gone.length === 0 ? undefined : { gone, kept }
}

/**
 * The options a multi-choice ask recommended, still among its options, that
 * an edit giving its own recommended leaves out: by name, or by the markers
 * in its options, which replace the list. None where it keeps them all, or
 * the ask is no multi-choice once edited.
 */
export const noLongerRecommended = (session: Session, { item, changes }: EditBody) => {
  const ask = session.items.get(item)
  const named = changes.recommended

  if (ask?.type !== 'ask' || named === undefined) {
    return []
  }

  const { wants, options } = editedChoice(ask, changes)

  return wants === 'multi'
    ? recommendedKept(ask, changes).filter(each => !named.includes(offeredAs(options, each) ?? each))
    : []
}

/** What an ask wants back as an edit leaves it: as the edit says, else by its kind as written or as the edit gives it. */
const wantedBy = (ask: Ask, { wants, kind, needs }: EditBody['changes']): Ask => {
  if (wants !== undefined) {
    return { ...ask, wants, kind: undefined }
  }

  const asKind = kind ?? ask.kind

  return asKind === undefined
    ? ask
    : { ...ask, kind: asKind, ...kindShape(asKind, needs === undefined ? ask.needs : needs) }
}

/** An ask as an edit leaves it, as far as decides the replies it takes: what it wants back, and the options it offers then, in the words the edit stores them in, as the fold applies them. */
const shapedBy = (ask: Ask, changes: EditBody['changes']): Ask => {
  const wanted = wantedBy(ask, changes)

  return {
    ...wanted,
    options: offersOptions(wanted.wants) ? (changes.options ?? ask.options) : undefined,
  }
}

/** Whether an edit leaves its ask waiting on Lee, handed back, in a session not finished: as the fold will read it once the edit is written. */
export const handsBack = (session: Session, { item, changes }: EditBody) => {
  const ask = session.items.get(item)

  return (
    ask?.type === 'ask' &&
    session.finished === undefined &&
    isHandedBack(shapedBy(ask, changes), changes)
  )
}

/** The fields whose change reshapes an ask: what it wants back, and what goes with that, not the option it recommends. */
const SHAPE_FIELDS: readonly ShapeField[] = ['wants', 'yes', 'options', 'needs']

/**
 * An edit's changes as written. One changing the shape of an ask still read
 * from its kind says what it wants back, so it reads by its shape from then
 * on; any other keeps the kind, so the replies written to it keep their
 * meaning.
 */
const written = (item: Item, changes: Changes): Changes =>
  item.type === 'ask' && item.kind !== undefined && SHAPE_FIELDS.some(isChangedIn(changes))
    ? { wants: item.wants, ...changes }
    : changes

export const checkEdit = (session: Session, input: unknown): Checked<EditBody> => {
  const fields = fieldsOf(input)
  const item = target(session, fields)

  if (!item.ok) {
    return item
  }

  const read = changesFor(item.value, fields)
  const marked = read.ok ? markedIn(item.value, read.value, fields) : read

  if (!marked.ok) {
    return marked
  }

  const changes = offeredIn(item.value, marked.value)
  const misfit = editedMisfit(item.value, changes, optionsRead(fields.options)?.collapsed ?? [])

  return misfit === undefined
    ? ok({
        type: 'edit',
        item: item.value.id,
        changes: written(item.value, changes),
        reason: line(fields.reason),
      })
    : refuse(misfit)
}

/** The words of an item the user reads: its one line, where, options, needs and yes; not ref, Claude's own record, nor recommended, one of the options already. */
type Spoken = {
  title?: string
  where?: string
  options?: readonly string[]
  needs?: string
  yes?: string
}

/** A line an item says to the user, by the name of its field. */
type SpokenLine = readonly [field: string, said: string]

/** Each line an item says to the user, by the name of its field, its one line by the name Claude gave it; an empty one, which clears its field, left out. */
const spokenLines = (
  { title, where, options = [], needs, yes }: Spoken,
  titleAs = 'title',
): SpokenLine[] => {
  const given: (readonly [field: string, said: string | undefined])[] = [
    [titleAs, title],
    ['where', where],
    ...options.map(option => ['options', option] as const),
    ['needs', needs],
    ['yes', yes],
  ]

  return given.flatMap(([field, said]) => (said ? [[field, said] as const] : []))
}

/**
 * Why an item's words speak in Claude's own voice, naming each line that
 * does, by its field, and the first such word in it; undefined where they
 * all speak to the user (DESIGN.md, "Who's who in an ask").
 */
const inClaudesVoice = (type: Item['type'], lines: readonly SpokenLine[]) => {
  const found = lines.flatMap(([field, said]) => {
    const [word] = firstPerson(said)

    return word === undefined ? [] : [`${field} “${said}” (“${word}”)`]
  })

  return found.length === 0
    ? undefined
    : `${capitalised(NOUNS[type])} speaks to ${USER.name}: in its words “you” is ${USER.name}, and Claude is “Claude”, never “I”, “me”, “my” or “mine” (“Claude merges them”, “You merge them, then tell Claude to swap”). Reword ${inWords(found)}. Words in backticks or double quotes are left out: quote a name, a path or a flag.`
}

/**
 * A checked ask or park whose words speak to the user, Claude named
 * "Claude"; refused where any line holds Claude's own "I" or "me". Only the
 * mod's tools hold Claude to it: the CLI's ask and park, which scripts post,
 * take what they are given.
 */
export const spokenTo = <B extends Omit<AskBody, 'id'> | Omit<ParkBody, 'id'>>(
  checked: Checked<B>,
): Checked<B> => {
  const voiced = checked.ok
    ? inClaudesVoice(checked.value.type, spokenLines(checked.value))
    : undefined

  return voiced === undefined ? checked : refuse(voiced)
}

/** A checked edit whose words speak to the user, as `spokenTo` holds a post: only the fields it gives, each by the name Claude gave it. */
export const editSpokenTo = (
  session: Session,
  input: unknown,
  checked: Checked<EditBody>,
): Checked<EditBody> => {
  const item = checked.ok ? session.items.get(checked.value.item) : undefined
  const titleAs = fieldsOf(input).title === undefined ? TEXT : 'title'
  const voiced =
    checked.ok && item !== undefined
      ? inClaudesVoice(item.type, spokenLines(checked.value.changes, titleAs))
      : undefined

  return voiced === undefined ? checked : refuse(voiced)
}

/** Finishes the session, by Lee or by Claude, with Claude's reason; refused once it is. */
export const checkFinish = (
  session: Session,
  who: Finisher,
  input?: unknown,
): Checked<FinishBody> =>
  session.finished === undefined
    ? ok({ type: 'finish', who, reason: line(fieldsOf(input).reason) })
    : refuse('This session is already finished.')

/** Why Lee's press on an item is refused, the item gone from the board. */
const OFF_THE_BOARD = 'it is no longer on the board.'

/** Why Lee's drop of a parked item is refused once the item is off Parked, by how it left. */
const OFF_PARKED: Record<Exclude<Parked['state'], 'parked'>, string> = {
  picked: 'it was picked up already.',
  closed: 'Claude closed it already.',
  dropped: 'you dropped it already.',
}

/**
 * Lee's drop of an item the session parked, from the board: refused once it
 * is off Parked, and while his pick-up of it is on its way to Claude, who
 * would be told to pick up what the board no longer holds. A finished
 * session's item drops as any other.
 */
export const checkDrop = (session: Session, id: string): Checked<DropBody> => {
  const item = session.items.get(id)

  if (item?.type !== 'park') {
    return refuse(OFF_THE_BOARD)
  }

  if (item.state !== 'parked') {
    return refuse(OFF_PARKED[item.state])
  }

  return item.answerOnItsWay === undefined
    ? ok({ type: 'drop', item: id })
    : refuse('your pick-up of it is on its way to Claude.')
}

/** The words a yes or a single-choice ask is answered in outside Claude Code: its yes, or one of its options. A words ask takes its own path, `wordsGiven`, and a multi-choice ask its ticks, `ticked`. */
const answersOf = (ask: Ask): readonly string[] =>
  ask.wants === 'yes' ? [yesOf(ask)] : (ask.options ?? [])

/** A rule an ask Lee acts on from outside Claude Code keeps, broken where it says, with why. */
type AskRule<Why = string> = readonly [breaks: (ask: Ask) => boolean, error: (ask: Ask) => Why]

/** What an ask needs to take an answer or a snooze: open still, neither closed nor ignored. */
const OPEN_RULES: readonly AskRule[] = [[isClosed, ask => `${ask.id} is already ${ask.state}.`]]

/** What any answer from outside Claude Code needs of its ask. */
const ANSWER_RULES: readonly AskRule[] = [
  ...OPEN_RULES,
  [ask => ask.answerOnItsWay !== undefined, ask => `An answer to ${ask.id} is on its way already.`],
]

/** Why the first rule any of the asks breaks refuses them, the rules in their order, then the asks in theirs; undefined while none does. */
const brokenBy = <Why>(rules: readonly AskRule<Why>[], asks: readonly Ask[]) => {
  for (const [breaks, error] of rules) {
    const ask = asks.find(breaks)

    if (ask !== undefined) {
      return error(ask)
    }
  }

  return undefined
}

const FINISHED = 'This session is finished: its asks wait on you no more.'

/** Why an answer or an explain is refused while the window delivering the session runs an older sitrep (`isDeliveredByOld`): alone, as the CLI says it, and after the pane's "Not explained: ". */
export const OLD_WINDOW: AskWhy = {
  alone: 'A window holding this session runs an older sitrep: run /reload-plugins in it first.',
  after: 'a window holding this session runs an older sitrep: run /reload-plugins in it first.',
}

/**
 * Whether the window that delivers the session's inbox runs a sitrep behind
 * `version`, the CLI's or the pane's window's own, and needs
 * `/reload-plugins`, as `watch` tells it (`needsReload`): it delivers by its
 * release's rules, and one from before second answers were voided would
 * give Claude two at once, one from before explains drop them.
 */
export const isDeliveredByOld = (session: Session, version: string | undefined) => {
  const window = session.presence.find(each => each.writer === session.deliverer)

  return window !== undefined && needsReload(window.version, version)
}

type Answer = Checked<Omit<ReplyBody, 'id'>>

/** What an ask wants back, as a refusal says it. */
const WANTED: Record<Wants, string> = {
  yes: 'a yes',
  single: 'one of its options',
  multi: 'any of its options',
  words: 'words',
}

/** Why the shape the caller showed, `--wants`, is no shape; undefined with none shown, or one that is, `choice` as single. */
const unshaped = (shown: unknown) =>
  shown === undefined || wantsIn(shown) !== undefined
    ? undefined
    : `--wants is one of ${WANTS.join(', ')}.`

/**
 * Why the shape the caller showed, `--wants`, no longer fits the ask:
 * Claude reshaped it since, so an answer to what was shown is never taken
 * for an answer to what it is now, as "Go" for a words ask's words.
 * Undefined with none shown, or with the one it wants.
 */
const reshaped = (ask: Ask, shown: unknown) => {
  const wants = wantsIn(shown)

  if (wants === undefined) {
    return unshaped(shown)
  }

  return wants === ask.wants
    ? undefined
    : `${ask.id} now wants ${WANTED[ask.wants]}, not ${WANTED[wants]}: look at it again.`
}

/** What an ask wants back, as a refusal says it, given ticks it takes none of. */
const wantedOf = (ask: Ask, isTicked: boolean) =>
  `${WANTED[ask.wants]}${isTicked ? ', not ticks' : ''}`

/** A yes or a single choice in the words given, the ask's own; or why they will not answer it, saying ticks take no part where they were given. */
const offered = (ask: Ask, given: string | undefined, isTicked: boolean): Answer => {
  const answers = answersOf(ask)
  const wanted = wantedOf(ask, isTicked)

  if (answers.length === 0) {
    return refuse(`${ask.id} gives no options to choose from: answer it in Claude Code's prompt.`)
  }

  const answer = given === undefined ? undefined : offeredAs(answers, given)

  if (answer === undefined) {
    return refuse(
      `${ask.id} wants ${wanted}: answer it with ${quotedOr(answers, ask.recommended)}.`,
    )
  }

  return ok(
    ask.wants === 'yes'
      ? { type: 'reply', item: ask.id, verdict: 'yes' }
      : { type: 'reply', item: ask.id, verdict: 'choose', option: answer },
  )
}

/** A words ask's answer, the words given its note, as the pane's words answer is; or a refusal where none are given, saying ticks take no part where they were. */
const wordsGiven = (ask: Ask, given: string | undefined, isTicked: boolean): Answer =>
  given === undefined
    ? refuse(`${ask.id} wants ${wantedOf(ask, isTicked)}: give them after its id.`)
    : ok({ type: 'reply', item: ask.id, verdict: 'answer', note: given })

/** The options ticked as given, `--tick` once for each, each one line; undefined with none given, or with what is not text. */
const ticksIn = (value: unknown) => {
  const list = typeof value === 'string' ? [value] : value

  return Array.isArray(list) && list.every(each => typeof each === 'string')
    ? list.map(oneLine)
    : undefined
}

/**
 * A multi-choice ask's answer: the options ticked, each `--tick` one in its
 * words, matched as an answer is, the reply holding them in the ask's order
 * of them. Refused where words are given or no tick, and where a tick names
 * none of the options, or one is ticked twice.
 */
const ticked = (ask: Ask, given: string | undefined, ticks: readonly string[] = []): Answer => {
  if (given !== undefined || ticks.length === 0) {
    return refuse(`${ask.id} wants any of its options: give each as --tick.`)
  }

  const options = ask.options ?? []
  const named = ticks.map(each => offeredAs(options, each))
  const twice = named.find((each, at) => named.indexOf(each) !== at)

  if (named.includes(undefined)) {
    return refuse(
      `${ask.id} wants any of its options: answer it with any of ${quotedOr(options, ask.recommended)}, each as --tick.`,
    )
  }

  return twice === undefined
    ? ok({
        type: 'reply',
        item: ask.id,
        verdict: 'tick',
        ticked: options.filter(option => named.includes(option)),
      })
    : refuse(`${ask.id} wants any of its options, each ticked once: “${twice}” is ticked twice.`)
}

/**
 * An answer as the ask takes one: a multi-choice ask's ticks; any other's
 * words, a words ask's own, or a yes or a single choice in the ask's words.
 * A tick given any other is refused as no answer is, saying it takes no
 * ticks, and what it takes.
 */
const answered = (ask: Ask, given: string | undefined, ticks: readonly string[] | undefined): Answer => {
  if (ask.wants === 'multi') {
    return ticked(ask, given, ticks)
  }

  const isTicked = ticks !== undefined
  const words = isTicked ? undefined : given

  return ask.wants === 'words'
    ? wordsGiven(ask, words, isTicked)
    : offered(ask, words, isTicked)
}

/** Lee's ignore, as the board's `✕ ignore` gives it: seen, and not to be acted on, whatever the ask wants back; refused beside an answer. */
const ignored = (ask: Ask, isAnswered: boolean): Answer =>
  isAnswered
    ? refuse('Give an answer or --ignore, not both.')
    : ok({ type: 'reply', item: ask.id, verdict: 'ignore' })

/** The ask an id names on the board, or a refusal: no id, no item, or one that is no ask. */
const askIn = (session: Session, id: unknown): Checked<Ask> => {
  const item = target(session, { item: id })

  if (!item.ok) {
    return item
  }

  return item.value.type === 'ask'
    ? ok(item.value)
    : refuse(`${item.value.id} is ${NOUNS[item.value.type]}, not an ask.`)
}

/** The ask an answer names, in a session still waiting on Lee whose window can take an answer in; or a refusal. */
const askAnswered = (
  session: Session,
  fields: Fields,
  version: string | undefined,
): Checked<Ask> => {
  if (session.finished !== undefined) {
    return refuse(FINISHED)
  }

  const ask = askIn(session, fields.ask)

  return ask.ok && isDeliveredByOld(session, version) ? refuse(OLD_WINDOW.alone) : ask
}

/**
 * Lee's answer to an ask of the session, as the CLI gives it from outside
 * Claude Code: a yes in its button's words, or one of a single choice's
 * options, as the board shows them; the options of a multi-choice he
 * ticked, each given as `--tick`; a words ask's words, on one line; or,
 * given `--ignore`, Lee's ignore, which any ask takes. A comment and a
 * permission prompt need Claude Code's prompt.
 * Refused in a finished session, whose asks wait on Lee no more; while the
 * window delivering the session runs a sitrep behind `version`, the CLI's;
 * and for an ask closed or ignored, or with another answer of Lee's on its
 * way already, since it takes no second answer. A comment on its way bars
 * none. Given the shape the caller showed, refused where the ask now wants
 * something else, its ignore among them.
 */
export const checkAnswer = (session: Session, input: unknown, version?: string): Answer => {
  const fields = fieldsOf(input)
  const asked = askAnswered(session, fields, version)

  if (!asked.ok) {
    return asked
  }

  const ask = asked.value
  const broken = brokenBy(ANSWER_RULES, [ask]) ?? reshaped(ask, fields.wants)

  if (broken !== undefined) {
    return refuse(broken)
  }

  const given = line(fields.answer)
  const ticks = ticksIn(fields.tick)

  return fields.ignore === true
    ? ignored(ask, given !== undefined || ticks !== undefined)
    : answered(ask, given, ticks)
}
const isRefusal = <T>(checked: Checked<T>): checked is { ok: false; error: string } => !checked.ok

/** Why a snooze is refused where an ask waits on Lee that the row did not show: it came in since, and is never snoozed unseen. */
const UNSEEN = 'An ask waits on you that the snooze did not name: look at it, then snooze again.'

/**
 * Why the asks a snooze names, those its row showed, by their ids, will not
 * do: an id that is no item, or no ask; or an ask waiting on Lee, not
 * snoozed, that they leave out. Undefined while they do.
 */
const unshown = (session: Session, fields: Fields) => {
  const named = (lines(fields.ask) ?? []).map(id => askIn(session, id))
  const refused = named.find(isRefusal)

  if (refused !== undefined) {
    return refused.error
  }

  const ids = new Set(named.flatMap(each => (each.ok ? [each.value.id] : [])))

  return waitingOnLee(session).every(ask => ids.has(ask.id)) ? undefined : UNSEEN
}

/** Whether a session needs anything of Lee that a snooze puts off at `now`: an ask waiting on him, snoozed or not, or its turn. */
const needsLeeAt = (session: Session, now: number) =>
  session.asks.some(waitsOnLee) || turnEndOf(session, now) !== undefined

/** When a snooze wakes, as given: whole milliseconds since the epoch, as a number or in digits, that a `Date` holds; undefined where it is no time. */
const timeIn = (value: unknown) => {
  const time = typeof value === 'string' && /^\d+$/.test(value.trim()) ? Number(value) : value

  return isTime(time) && Number.isInteger(time) ? time : undefined
}

const TIME_COME = 'That time has come already: give one still to come.'

/**
 * Lee's snooze of the session until a time, as the app's row menu and the
 * CLI give it: everything it needs of Lee, its asks waiting and its turn,
 * put off together. The asks named are those the row showed, so one that
 * came in since is never snoozed unseen. Refused in a finished session, and
 * in one needing nothing of Lee, a window's stops being its own; snoozed
 * already, it is snoozed again, to the new time, still to come at `now`.
 * With no time it holds until it moves, as the session's next turn ends.
 * The line holds the asks waiting on Lee as it is checked, snoozed or not:
 * one whose answer is on its way then is not his to put off.
 */
export const checkSnooze = (
  session: Session,
  input: unknown,
  now: number,
): Checked<SnoozeSessionBody> => {
  if (session.finished !== undefined) {
    return refuse(FINISHED)
  }

  const fields = fieldsOf(input)
  const unseen = unshown(session, fields)

  if (unseen !== undefined) {
    return refuse(unseen)
  }

  if (!needsLeeAt(session, now)) {
    return refuse(`${session.status.name} needs nothing of you: there is nothing to snooze.`)
  }

  const asks = session.asks.filter(waitsOnLee).map(ask => ask.id)

  if (fields.until === undefined) {
    return ok({ type: 'snoozeSession', asks })
  }

  const until = timeIn(fields.until)

  if (until === undefined) {
    return refuse(
      'A snooze wakes at a time in milliseconds since the epoch, or with none until it moves.',
    )
  }

  return until > now
    ? ok({ type: 'snoozeSession', until, asks })
    : refuse(TIME_COME)
}

/** How a refusal of Lee's snooze of one ask is worded: to follow the pane's "Not snoozed: ", or as a sentence alone. */
export type AskSnoozeWording = 'after' | 'alone'

/** Why Lee's snooze or explain of one ask is refused, both ways: alone as the CLI says it, and the app's banner shows it; after the pane's "Not snoozed: ". */
type AskWhy = Readonly<Record<AskSnoozeWording, string>>

const ASK_GONE: AskWhy = { after: OFF_THE_BOARD, alone: 'That ask is no longer on the board.' }

/** What Lee's snooze or explain of one ask needs of it: open, and waiting on him as posted, neither his reply on its way to it nor his comment Claude's to act on. */
const WAITING_RULES: readonly AskRule<AskWhy>[] = [
  [
    isClosed,
    ask => ({ after: `it is ${ask.state} already.`, alone: `That ask is ${ask.state} already.` }),
  ],
  [
    ask => replyOnItsWay(ask) !== undefined,
    () => ({
      after: 'your reply to it is on its way to Claude.',
      alone: 'Your reply to that ask is on its way to Claude.',
    }),
  ],
  [
    ask => ask.state === 'replied',
    () => ({
      after: "it waits on Claude: your comment is Claude's to act on.",
      alone: "That ask waits on Claude: your comment is Claude's to act on.",
    }),
  ],
]

/**
 * Lee's snooze of one ask until a time, as the pane gives it: that ask
 * put off, the session's other asks left waiting. Where it leaves every
 * ask waiting on him snoozed, the turn standing as it is written sleeps
 * with them too; a turn ending after it is his. Refused in a finished
 * session, for an ask gone or no longer waiting on him, and for a time
 * come already at `now`; one snoozed already is snoozed again, to the new
 * time. A refusal of the ask is worded to follow the pane's "Not snoozed: ",
 * or alone.
 */
export const checkSnoozeAsk = (
  session: Session,
  id: string,
  until: number,
  now: number,
  wording: AskSnoozeWording = 'after',
): Checked<SnoozeBody> => {
  if (session.finished !== undefined) {
    return refuse(FINISHED)
  }

  const ask = session.items.get(id)

  if (ask?.type !== 'ask') {
    return refuse(ASK_GONE[wording])
  }

  const broken = brokenBy(WAITING_RULES, [ask])

  if (broken !== undefined) {
    return refuse(broken[wording])
  }

  return until > now ? ok({ type: 'snooze', item: id, until }) : refuse(TIME_COME)
}

/**
 * Lee's snooze of one ask as the CLI gives it, for the asks panel: the ask
 * by its id (`item`) and its time, which it needs, as the pane offers only
 * times; then checked as the pane's is (`checkSnoozeAsk`), each refusal a
 * sentence alone. Refused where it names the asks a row showed too, as a
 * session's snooze does.
 */
export const checkSnoozeOneAsk = (
  session: Session,
  input: unknown,
  now: number,
): Checked<SnoozeBody> => {
  const fields = fieldsOf(input)

  if ((lines(fields.ask) ?? []).length > 0) {
    return refuse('Snooze one ask with --ask, or the asks the row shows: not both.')
  }

  const until = timeIn(fields.until)

  return until === undefined
    ? refuse('An ask snoozes until a time in milliseconds since the epoch.')
    : checkSnoozeAsk(session, String(fields.item), until, now, 'alone')
}

/** Why an explain given beside an answer or an ignore is refused: it answers nothing, and goes alone. Undefined with neither. */
const besideAnswer = (fields: Fields) => {
  if (fields.ignore === true) {
    return 'Give --ignore or --explain, not both.'
  }

  return line(fields.answer) === undefined && fields.tick === undefined
    ? undefined
    : 'Give an answer or --explain, not both.'
}

/**
 * Lee's explain of an ask of the session, as the CLI gives it for the asks
 * panel and the terminal view, in place of an answer: it answers nothing,
 * and the ask waits on him still. Refused as an answer is, in a finished
 * session, for an item no ask, and while the window delivering the session
 * runs a sitrep behind `version`; and as his snooze of one ask is, for an
 * ask no longer waiting on him (`WAITING_RULES`), each refusal a sentence
 * alone. Every ask takes it, whatever it wants back, so the shape the
 * caller showed is read, never judged. Nothing to write, none, where his
 * explain is on its way to the ask already: it takes no second. The older
 * window is refused first, so an explain such a window cannot read, there
 * since before it took the session up, makes no press after it silent.
 */
export const checkExplain = (
  session: Session,
  input: unknown,
  version?: string,
): Checked<Omit<ReplyBody, 'id'> | undefined> => {
  const fields = fieldsOf(input)
  const asked = askAnswered(session, fields, version)

  if (!asked.ok) {
    return asked
  }

  const ask = asked.value
  const broken =
    brokenBy(WAITING_RULES, [ask])?.alone ?? besideAnswer(fields) ?? unshaped(fields.wants)

  if (broken !== undefined) {
    return refuse(broken)
  }

  return ok(
    explainOnItsWay(ask) === undefined
      ? { type: 'reply', item: ask.id, verdict: 'explain' }
      : undefined,
  )
}

/** Whether a snooze of Lee's stands on an ask: holding it, or run out at its time and not yet ended. */
const isUnderSnooze = (ask: Ask) => ask.snoozedUntil !== undefined || ask.wokeAt !== undefined

/**
 * Lee's waking of the session now, whatever he snoozed of it: refused in a
 * finished session, and with no snooze of his standing. One run out at its
 * time, or one of an ask, or an old line's of a turn the session has moved
 * on from, still stands until woken, so a Wake now pressed as its time
 * comes is never refused.
 */
export const checkWake = (session: Session): Checked<WakeSessionBody> => {
  if (session.finished !== undefined) {
    return refuse(FINISHED)
  }

  const isAsleep =
    session.snooze !== undefined ||
    session.turnSnooze !== undefined ||
    session.asks.some(isUnderSnooze)

  return isAsleep ? ok({ type: 'wakeSession' }) : refuse(`${session.status.name} is not snoozed.`)
}

/** Lee's waking of an ask from his own snooze of it: refused in a finished session, and with none standing. */
const checkWakeOwn = (session: Session, id: string): Checked<WakeBody> => {
  if (session.finished !== undefined) {
    return refuse(FINISHED)
  }

  const ask = session.items.get(id)

  return ask?.type === 'ask' && isUnderSnooze(ask)
    ? ok({ type: 'wake', item: id })
    : refuse('it is not snoozed.')
}

/**
 * Lee's waking of a snoozed ask at `now`, as the pane's `wake now` gives
 * it: while the session's snooze holds the ask, the session, as `checkWake`
 * wakes it; else that ask alone, from its own snooze. One the session's
 * snooze held until it ran out, then snoozed on its own, wakes alone, so
 * the session's other asks sleep on.
 */
export const checkWakeAsk = (
  session: Session,
  id: string,
  now: number,
): Checked<WakeSessionBody | WakeBody> =>
  snoozedUntilOf(session, now) !== undefined && session.snooze?.asks.includes(id) === true
    ? checkWake(session)
    : checkWakeOwn(session, id)
