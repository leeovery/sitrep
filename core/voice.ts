/**
 * Claude's own voice in a line the user reads: the first-person words that
 * would name Claude "I" or "me" where an ask, a briefing or a parked item
 * speaks to the user (DESIGN.md, "Who's who in an ask").
 */

/** What a line quotes, left out of the scan: code in backticks, and words in double quotes, straight or curly. */
const QUOTED = /`[^`]*`|"[^"]*"|“[^”]*”/g

/** What a word touches when it is part of a longer one: a letter, a combining mark, a digit or "_"; or a "-" or "/", joining it into a name or a path (`my-app`, `I/O`). */
const JOINED = String.raw`\p{L}\p{M}\p{N}_/-`

/**
 * "I" and its contractions, and me, my, mine and myself, each a word on its
 * own. Matched in any case, so the lowercase "i" is dropped after
 * (`isLowerI`).
 */
const FIRST_PERSON = new RegExp(
  `(?<![${JOINED}])(?:I(?:['’](?:m|ll|ve|d))?|me|my|mine|myself)(?![${JOINED}])`,
  'giu',
)

/** Whether a word found is the "I" branch matched in lowercase, which names no one: "I" counts only as a capital. */
const isLowerI = (word: string) => word[0] === 'i'

/** The first-person words a line holds, in their order, its quotes and code left out. */
export const firstPerson = (line: string): readonly string[] =>
  [...line.replace(QUOTED, ' ').matchAll(FIRST_PERSON)]
    .map(([word]) => word)
    .filter(word => !isLowerI(word))
