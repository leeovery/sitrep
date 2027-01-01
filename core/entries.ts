/**
 * The lines of a writer's file: one JSON object per line, each stamped with
 * the format's version, the time and the writer's own count.
 *
 * A reader can catch a file mid-write, so parsing never throws: a torn last
 * line, a bad line or a line of a kind or version it does not know is
 * skipped, and the rest stands. A line of a past version is read in today's
 * shape (see versions.ts).
 *
 * A single-choice ask's line, and an edit's, keep the words lines had before
 * multi-choice asks, so a window on an older sitrep reads every single
 * choice: `choice` for what it wants, and the option recommended as text.
 * Only these lines know them; memory holds today's (see shapes.ts).
 */
import { isSafeName } from './paths'
import { ASK_KINDS, wantsIn, wantsWritten } from './shapes'
import type { AskKind, Body, Entry, Finisher, SentReply, Verdict, Wants } from './types'
import { upgraded, versionOf, type Raw, type Upgrade } from './versions'

/** How a line of each past version is brought to the next: none yet, the format being at its first. */
const UPGRADES: readonly Upgrade[] = []

/** The format's version: a line of a later one is skipped. */
export const VERSION = versionOf(UPGRADES)

/** What appending bodies to a file makes: the stamped entries and the whole file after. */
export type Appended = {
  entries: Entry[]
  text: string
}

const VERDICTS: readonly Verdict[] = [
  'yes',
  'choose',
  'tick',
  'answer',
  'comment',
  'ignore',
  'pickup',
  'explain',
  'brief',
]

const FINISHERS: readonly Finisher[] = ['lee', 'claude']

type Check = (value: unknown) => boolean

/** Whether a value read from JSON is an object of keys: not null, and not a list. */
export const isObject = (value: unknown): value is { [key: string]: unknown } =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

/**
 * A JSON object's text in today's shape, through its format's upgrades;
 * undefined when it is torn, not an object, or of a version this reader
 * does not know.
 */
export const parseVersioned = (text: string, upgrades: readonly Upgrade[]): Raw | undefined => {
  let raw: unknown

  try {
    raw = JSON.parse(text)
  } catch {
    return undefined
  }

  return isObject(raw) ? upgraded(raw, upgrades) : undefined
}

/** Whether a value read from JSON is text with something in it. */
export const isFilled = (value: unknown): value is string =>
  typeof value === 'string' && value !== ''

/** The furthest a `Date` holds from the epoch, either side, in milliseconds. */
const DATE_RANGE_MS = 8.64e15

/** Whether a value read from JSON is a time: a number a `Date` holds, so it compares and words as one. */
export const isTime = (value: unknown): value is number =>
  typeof value === 'number' && Math.abs(value) <= DATE_RANGE_MS

/** Whether a value read from JSON is a count from one up. */
export const isCount = (value: unknown): value is number =>
  Number.isSafeInteger(value) && (value as number) > 0

const isText: Check = value => typeof value === 'string'
const isTexts: Check = value => Array.isArray(value) && value.every(isText)
const isTextOrTexts: Check = value => isText(value) || isTexts(value)
const isWants: Check = value => wantsIn(value) !== undefined
const isAskKind: Check = value => ASK_KINDS.includes(value as AskKind)
const isVerdict: Check = value => VERDICTS.includes(value as Verdict)
const isFinisher: Check = value => FINISHERS.includes(value as Finisher)
/** A project's key as a folder's name, so no reader makes a path of one that climbs out of its folder. */
const isKey: Check = value => typeof value === 'string' && isSafeName(value)
const maybe =
  (check: Check): Check =>
  value =>
    value === undefined || check(value)

/**
 * What an edit may carry; it carries at least one of them. A note's `text`
 * and `detail` are read and ignored, as a note's line is read for its id
 * alone: an edit of a note from before notes went still dates its session
 * and counts in its writer's file.
 */
const CHANGES: Record<string, Check> = {
  wants: maybe(isWants),
  yes: maybe(isText),
  kind: maybe(isAskKind),
  title: maybe(isText),
  where: maybe(isText),
  options: maybe(isTexts),
  recommended: maybe(isTextOrTexts),
  needs: maybe(isText),
  ref: maybe(isText),
  text: maybe(isText),
  detail: maybe(isTexts),
}

const isChanges: Check = value =>
  isObject(value) &&
  Object.keys(CHANGES).some(key => value[key] !== undefined) &&
  Object.entries(CHANGES).every(([key, check]) => check(value[key]))

/** Each kind of line's fields, as a reader checks them; the fields a line has beyond these are dropped. */
const SHAPES: { [T in Body['type']]: Record<string, Check> } = {
  status: { name: isText, summary: isText, now: isTexts, next: maybe(isText) },
  ask: {
    id: isText,
    wants: maybe(isWants),
    yes: maybe(isText),
    kind: maybe(isAskKind),
    title: isText,
    where: maybe(isText),
    options: maybe(isTexts),
    recommended: maybe(isTextOrTexts),
    needs: maybe(isText),
    ref: maybe(isText),
  },
  note: { id: isText },
  park: { id: isText, title: isText, where: maybe(isText), ref: maybe(isText) },
  briefing: { id: isText, title: isFilled, ref: isFilled },
  resolve: { item: isText, reason: maybe(isText) },
  reopen: { item: isText, reason: maybe(isText) },
  edit: { item: isText, changes: isChanges, reason: maybe(isText) },
  reply: {
    id: isText,
    item: isText,
    verdict: isVerdict,
    option: maybe(isText),
    ticked: maybe(isTexts),
    note: maybe(isText),
    to: maybe(isText),
  },
  delivered: { replies: isTexts },
  drop: { item: isText },
  seen: { item: isText },
  finish: { who: isFinisher, reason: maybe(isText) },
  unfinish: {},
  move: { project: isKey },
  snoozeSession: { until: maybe(isTime), asks: isTexts },
  wakeSession: {},
  snooze: { item: isText, until: isTime },
  wake: { item: isText },
  snoozeTurn: { turn: isTime, until: maybe(isTime) },
  wakeTurn: { turn: isTime },
}

/** What a kind of line needs beyond its fields one by one: an ask says what it wants back, or, written before asks did, its kind. */
const WHOLE: Partial<Record<Body['type'], (raw: Raw) => boolean>> = {
  ask: raw => raw.wants !== undefined || raw.kind !== undefined,
}

const isType = (value: unknown): value is Body['type'] =>
  typeof value === 'string' && Object.hasOwn(SHAPES, value)

/** The fields `shape` checks, as `raw` holds them, those beyond them dropped; undefined where one does not read. */
const fieldsIn = (shape: Record<string, Check>, raw: Raw): Raw | undefined => {
  const fields = Object.entries(shape)

  if (!fields.every(([key, check]) => check(raw[key]))) {
    return undefined
  }

  return Object.fromEntries(
    fields.flatMap(([key]) => (raw[key] === undefined ? [] : [[key, raw[key]]])),
  )
}

/** What an ask's line, or an edit's changes, says of the ask's shape in words of its own. */
type Shaped = { wants?: Wants; recommended?: string[] }

/** recommended as a line holds it, as a list: text, as a single choice's line holds its one, a list of one, and an empty text, which clears it, none. */
const listedFrom = (held: string | string[]) =>
  typeof held !== 'string' ? held : held === '' ? [] : [held]

/** An ask's fields, or an edit's changes, as their line holds them, in today's words: `choice` as single, and recommended as a list. */
const shapeRead = (fields: Raw): Raw => ({
  ...fields,
  ...(fields.wants === undefined ? {} : { wants: wantsIn(fields.wants) }),
  ...(fields.recommended === undefined
    ? {}
    : { recommended: listedFrom(fields.recommended as string | string[]) }),
})

/**
 * recommended as a line holds it: a multi-choice ask's as a list; else its
 * one option as text, as lines held it before multi-choice asks, so an
 * older reader reads a single choice's, and an edit to one, an empty text
 * clearing it. An edit that does not say what its ask wants writes several
 * as a list, which only a multi-choice takes.
 */
const recommendedWritten = (recommended: readonly string[], wants: Wants | undefined) =>
  wants === 'multi' || recommended.length > 1 ? recommended : (recommended[0] ?? '')

/** An ask's fields, or an edit's changes, as their line holds them: a single choice by its old name, and recommended as `recommendedWritten` writes it. */
const shapeWritten = <T extends Shaped>(fields: T) => ({
  ...fields,
  ...(fields.wants === undefined ? {} : { wants: wantsWritten(fields.wants) }),
  ...(fields.recommended === undefined
    ? {}
    : { recommended: recommendedWritten(fields.recommended, fields.wants) }),
})

/** A line's fields in today's words, read as `shapeRead` reads an ask's shape. */
const readIn = (type: Body['type'], fields: Raw): Raw => {
  switch (type) {
    case 'ask':
      return shapeRead(fields)
    case 'edit':
      return { ...fields, changes: shapeRead(fields.changes as Raw) }
    default:
      return fields
  }
}

/** An entry as its line holds it, an ask's shape written as `shapeWritten` writes it. */
const writtenOut = (entry: Entry) => {
  switch (entry.type) {
    case 'ask':
      return shapeWritten(entry)
    case 'edit':
      return { ...entry, changes: shapeWritten(entry.changes) }
    default:
      return entry
  }
}

/** A line's entry in today's shape, or undefined for a line that is torn, bad, or of a kind or version this reader does not know. */
const decode = (line: string): Entry | undefined => {
  const raw = parseVersioned(line, UPGRADES)

  if (raw === undefined || !isTime(raw.at) || !isCount(raw.seq) || !isType(raw.type)) {
    return undefined
  }

  const fields = fieldsIn(SHAPES[raw.type], raw)

  if (fields === undefined || WHOLE[raw.type]?.(raw) === false) {
    return undefined
  }

  return { v: raw.v, at: raw.at, seq: raw.seq, type: raw.type, ...readIn(raw.type, fields) } as Entry
}

/** A reply as a message in flight carries it, read as a reply line's fields are; undefined where one does not read. */
export const parseSentReply = (value: unknown): SentReply | undefined =>
  isObject(value) ? (fieldsIn(SHAPES.reply, value) as SentReply | undefined) : undefined

/** Every entry a file's text holds, in file order. */
export const parseEntries = (text: string): Entry[] =>
  text.split('\n').map(decode).filter(entry => entry !== undefined)

/** An entry as one line of its file, newline included. */
export const serialise = (entry: Entry) => `${JSON.stringify(writtenOut(entry))}\n`

/**
 * What goes before lines appended to a file's text: a newline ending a last
 * line left torn mid-write, so the torn line stays the only casualty;
 * nothing after a whole one.
 */
export const tornLineEnd = (text: string) => (text !== '' && !text.endsWith('\n') ? '\n' : '')

/** Stamps bodies as the writer's next entries, its count going on from the highest `text` holds. */
export const stamp = (text: string, bodies: readonly Body[], at: number): Entry[] => {
  const last = parseEntries(text).reduce((most, entry) => Math.max(most, entry.seq), 0)

  return bodies.map((body, i): Entry => ({ v: VERSION, at, seq: last + i + 1, ...body }))
}

/** What adds entries to the end of a file whose text is `file`: a newline ending a torn last line first. */
export const addition = (file: string, entries: readonly Entry[]) =>
  `${tornLineEnd(file)}${entries.map(serialise).join('')}`

/** Stamps bodies as the writer's next entries and says what the file becomes, a torn last line ended first. */
export const append = (text: string, bodies: readonly Body[], at: number): Appended => {
  const entries = stamp(text, bodies, at)

  return { entries, text: text + addition(text, entries) }
}
