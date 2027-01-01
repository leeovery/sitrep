/**
 * What every check of what Claude or Lee gives shares: what it comes to,
 * how it reads what it was given, and the item it names. Core's own, never
 * a front end's.
 */
import { oneLine } from './text'
import type { Item, Session } from './types'

export type Checked<T> = { ok: true; value: T } | { ok: false; error: string }

/** How a refusal of Lee's press is worded: to follow the pane's "Not snoozed: " and the like, or as a sentence alone, as the CLI says it, and the app's banner shows it. */
export type RefusalWording = 'after' | 'alone'

/** Why Lee's press is refused, both ways. */
export type Why = Readonly<Record<RefusalWording, string>>

export type Fields = { [key: string]: unknown }

/** An item of each type, as a refusal names it. */
export const NOUNS: Record<Item['type'], string> = {
  ask: 'an ask',
  park: 'a parked item',
  briefing: 'a briefing',
}

/** Why Lee's press on an item is refused, the item gone from the board. */
export const OFF_THE_BOARD = 'it is no longer on the board.'

export const ok = <T>(value: T): Checked<T> => ({ ok: true, value })
export const refuse = (error: string): { ok: false; error: string } => ({ ok: false, error })

export const fieldsOf = (input: unknown): Fields =>
  typeof input === 'object' && input !== null ? (input as Fields) : {}

/** A text as one line; undefined when it is not text or comes to nothing. */
export const line = (value: unknown) =>
  typeof value === 'string' ? oneLine(value) || undefined : undefined

/** The item `fields.item` names on the board, or a refusal. */
export const target = (session: Session, fields: Fields): Checked<Item> => {
  const id = line(fields.item)
  const item = id === undefined ? undefined : session.items.get(id)

  if (id === undefined) {
    return refuse('Name the item by its id, as the board lists it.')
  }

  return item === undefined ? refuse(`There is no item ${id} on this board.`) : ok(item)
}
