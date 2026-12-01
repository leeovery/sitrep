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

test('"I" counts only as a capital: a lowercase "i" names no one', () => {
  expect(['i merge them', 'i’m on it'].flatMap(line => firstPerson(line))).toEqual([])
})

test('each word counts only as a word on its own: not within a longer one, nor before a combining mark', () => {
  expect(
    [
      'Item 3 is done',
      'Read the IETF draft',
      'Meet at noon',
      'Check the mineral data',
      'Move it to MySQL',
      'Run the meme check',
      'Rename it',
      'Read the me\u0301 note',
    ].flatMap(line => firstPerson(line)),
  ).toEqual([])
})

test('a word joined by a "-" or a "/", on either side, is part of a name or a path, and never counts', () => {
  expect(
    [
      'Check the I/O stats',
      'Split it on /I',
      'Run cc -I include',
      'Take the I-95',
      'Deploy my-app',
      'Read ~/Code/me/notes',
      'Walk the mine-field',
      'Tell me/you which',
    ].flatMap(line => firstPerson(line)),
  ).toEqual([])
})

test('words in backticks and in double quotes, straight or curly, are left out', () => {
  expect(
    [
      'Run `make -C me` in Northwind',
      '`make me`',
      'Reply "I can make Tuesday" to the email',
      'Reply “I can make Tuesday” to the email',
      'Send “Give me a minute”, then `my-tool`',
    ].flatMap(line => firstPerson(line)),
  ).toEqual([])
  expect(firstPerson('Reply "Yes" and I merge it')).toEqual(['I'])
  expect(firstPerson('Say "ok", I merge, then "go"')).toEqual(['I'])
})
