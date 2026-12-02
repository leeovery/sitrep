/**
 * What an ask wants back from Lee, and how an ask written before asks said
 * so reads now: by the kind its line gave, as the shape that kind maps to.
 */
import type { AskKind, Wants } from './types'

/** Every shape of ask, as Claude names one. */
export const WANTS: readonly Wants[] = ['yes', 'single', 'multi', 'words']

/**
 * Single's name until 1 December 2026: a single choice's line still says it,
 * so a window on an older sitrep reads every single choice, and a Claude
 * that remembers it is taken at its word.
 */
const SINGLE_ONCE = 'choice'

/** What an ask wants back as given, `choice` read as single; undefined where it names no shape. */
export const wantsIn = (value: unknown): Wants | undefined =>
  value === SINGLE_ONCE ? 'single' : WANTS.find(wants => wants === value)

/** What an ask wants back as its line says it: a single choice by its old name, which every reader knows. */
export const wantsWritten = (wants: Wants): string => (wants === 'single' ? SINGLE_ONCE : wants)

/** The shapes of ask that offer options: a single and a multi-choice. */
export type Offering = Extract<Wants, 'single' | 'multi'>

/** Whether an ask of a shape offers options: a single or a multi-choice. */
export const offersOptions = (wants: Wants): wants is Offering =>
  wants === 'single' || wants === 'multi'

/** Every kind an ask was once written with. */
export const ASK_KINDS: readonly AskKind[] = ['review', 'decide', 'try', 'do']

/** The words a yes was given in, by the kind of ask it answered; a decide took none. */
const KIND_YES: Record<AskKind, string | undefined> = {
  review: 'Approve',
  decide: undefined,
  try: 'It works',
  do: 'Done',
}

/**
 * An ask written with a kind, as the shape it reads as now: one that needs
 * something back wants words; else a decide wants a single choice, and a
 * review, a try or a do a yes in its own words, which its yes keeps even as
 * words.
 */
export const kindShape = (kind: AskKind, needs?: string): { wants: Wants; yes?: string } => ({
  wants: needs ? 'words' : kind === 'decide' ? 'single' : 'yes',
  yes: KIND_YES[kind],
})
