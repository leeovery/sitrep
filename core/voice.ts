/**
 * Claude's own voice in a line the user reads: the first-person words that
 * would name Claude "I" or "me" where an ask or a parked item speaks to the
 * user (DESIGN.md, "Who's who in an ask").
 */

/** What a line quotes, left out of the scan: code in backticks, and words in double quotes, straight or curly. */
const QUOTED = /`[^`]*`|"[^"]*"|“[^”]*”/g

/**
 * "I" and its contractions as a whole word, not touching a "/" or after a
 * "-" (`I/O`, `-I`); and me, my, mine and myself as whole words. Matched in
 * any case, so a lowercase "i" is dropped after (`isLowerI`).
 */
const FIRST_PERSON =
  /(?<![\p{L}\p{N}_/-])I(?:['’](?:m|ll|ve|d))?(?![\p{L}\p{N}_/])|(?<![\p{L}\p{N}_])(?:me|my|mine|myself)(?![\p{L}\p{N}_])/giu

/** Whether a word found is "i" lowercase, which names no one: "I" counts only as a capital. */
const isLowerI = (word: string) => word.startsWith('i')

/** The first-person words a line holds, in their order, its quotes and code left out. */
export const firstPerson = (line: string): readonly string[] =>
  [...line.replace(QUOTED, ' ').matchAll(FIRST_PERSON)]
    .map(([word]) => word)
    .filter(word => !isLowerI(word))
