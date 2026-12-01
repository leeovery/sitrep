import { expect, test } from './kit'
import { firstPerson } from '../core'

test('each first-person word counts, in its order: "I" and its contractions, either apostrophe, and me, my, mine and myself in any case', () => {
  expect(firstPerson('I merge the eight myself, then tell you to swap')).toEqual(['I', 'myself'])
  expect(
    [
      "I'm on it",
      'I’m on it',
      "I'll merge",
      'I’ll merge',
      "I've merged",
      'I’ve merged',
      "I'd merge",
      'I’d merge',
      'Hand me the merges',
      'Me first',
      'Check my branch',
      'My branch',
      'The branch is mine',
      'MINE',
      'Merged by myself',
    ].map(line => firstPerson(line)),
  ).toEqual([
    ["I'm"],
    ['I’m'],
    ["I'll"],
    ['I’ll'],
    ["I've"],
    ['I’ve'],
    ["I'd"],
    ['I’d'],
    ['me'],
    ['Me'],
    ['my'],
    ['My'],
    ['mine'],
    ['MINE'],
    ['myself'],
  ])
})

test('"I" counts only as a capital standing alone: not lowercase, not touching a "/", not after a "-"', () => {
  expect(
    [
      'i merge them',
      'i’m on it',
      'Check the I/O stats',
      'Split it on /I',
      'Run cc -I include',
      'Item 3 is done',
      'Read the IETF draft',
    ].flatMap(line => firstPerson(line)),
  ).toEqual([])
})

test('me, my, mine and myself count only as whole words', () => {
  expect(
    [
      'Meet at noon',
      'Check the mineral data',
      'Move it to MySQL',
      'Run the meme check',
      'Rename it',
    ].flatMap(line => firstPerson(line)),
  ).toEqual([])
})

test('words in backticks and in double quotes, straight or curly, are left out', () => {
  expect(
    [
      'Run `make -C me` in Northwind',
      'Reply "I can make Tuesday" to the email',
      'Reply “I can make Tuesday” to the email',
      'Send “Give me a minute”, then `my-tool`',
    ].flatMap(line => firstPerson(line)),
  ).toEqual([])
  expect(firstPerson('Reply "Yes" and I merge it')).toEqual(['I'])
})
