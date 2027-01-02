import { expect, test } from './kit'
import { cut, widthOf, wordsOf, wrap, wrapIn, wrapTagged } from '../cli/panel/cells'

test("a grapheme's cells: wide and fullwidth two, an emoji two, a combining mark none of its own, an ambiguous glyph one", () => {
  const texts = ['Northwind', '漢字', 'ｈｉ', 'é', '👍', '❤️', '👩‍💻', '🇬🇧', '●○◆◇◌◉✻─▿▹▲▼…']

  expect(texts.map(widthOf)).toEqual([9, 4, 4, 1, 2, 2, 2, 2, 13])
})

test('a cut leaves text that fits whole as it is, and ends any other in `…` within the cells, no space before it', () => {
  expect(cut('Help desk redesign', 18)).toBe('Help desk redesign')
  expect(cut('Help desk redesign', 17)).toBe('Help desk redesi…')
  expect(cut('Help desk redesign', 11)).toBe('Help desk…')
  expect(cut('Help desk redesign', 6)).toBe('Help…')
  expect(cut('Help desk redesign', 1)).toBe('…')
  expect(cut('Help desk redesign', 0)).toBe('')
})

test('a cut never splits a grapheme: a wide glyph that would cross the edge goes whole, a combining mark stays with its letter', () => {
  expect(cut('漢字漢字', 4)).toBe('漢…')
  expect(widthOf(cut('漢字漢字', 4))).toBe(3)
  expect(cut('éééé', 3)).toBe('éé…')
  expect(cut('👩‍💻👩‍💻', 3)).toBe('👩‍💻…')
})

test('words wrap between words at the width, and a word wider than a line goes in pieces', () => {
  expect(wrap("Shift schedules can't be opened here: its terminal has no tmux or zmx.", 20)).toEqual([
    "Shift schedules",
    "can't be opened",
    'here: its terminal',
    'has no tmux or zmx.',
  ])
  expect(wrap('Northwind Fabrikam', 4)).toEqual(['Nort', 'hwin', 'd', 'Fabr', 'ikam'])
  expect(wrap('', 10)).toEqual([])
})

test('words wrapped in rows: past them, the last kept carries the rest, cut with `…`, a broken word whole again', () => {
  const text = "Shift schedules can't be opened here: its terminal has no tmux or zmx."
  const path = "EACCES: open '/Users/me/.local/state/sitrep/sessions/sr-nw0001.json'"

  expect(wrapIn(text, 20, 4)).toEqual(wrap(text, 20))
  expect(wrapIn(text, 20, 3)).toEqual(['Shift schedules', "can't be opened", 'here: its terminal…'])
  expect(wrap(path, 20)).toEqual(['EACCES: open', "'/Users/me/.local/st", 'ate/sitrep/sessions/', "sr-nw0001.json'"])
  expect(wrapIn(path, 20, 2)).toEqual(['EACCES: open', "'/Users/me/.local/s…"])
  expect(wrapIn(path, 20, 3)).toEqual(['EACCES: open', "'/Users/me/.local/st", 'ate/sitrep/sessions…'])
  expect(wrapIn(text, 20, 0)).toEqual([])
})

test('tagged words wrap as words do, the first line narrower, each word keeping its tag, a broken word in pieces each the width of its own line', () => {
  const words = [...wordsOf('Help desk redesign', 'name'), { text: '2', tag: 'count' }]
  const texts = (lines: { text: string; tag: string }[][]) => lines.map(line => line.map(word => `${word.tag}:${word.text}`).join(' '))

  expect(texts(wrapTagged(words, 9, 20))).toEqual(['name:Help name:desk', 'name:redesign count:2'])
  expect(texts(wrapTagged(wordsOf('Northwind', 'meta'), 4, 6))).toEqual(['meta:Nort', 'meta:hwind'])
  expect(texts(wrapTagged(wordsOf('a Northwindsdesk', 'meta'), 4, 6))).toEqual(['meta:a', 'meta:Northw', 'meta:indsde', 'meta:sk'])
  expect(wrapTagged([], 4, 6)).toEqual([])
})

test('the cells kept before a word for its mark count toward its line, and stay with its first piece', () => {
  const count = { text: '12', tag: 'count', lead: 1 }

  expect(wrapTagged([...wordsOf('Help', 'name'), count], 8, 8)).toEqual([[{ text: 'Help', tag: 'name' }, count]])
  expect(wrapTagged([...wordsOf('Help', 'name'), count], 7, 7)).toEqual([[{ text: 'Help', tag: 'name' }], [count]])
  expect(wrapTagged([{ ...count, text: '1234' }], 3, 3)).toEqual([[{ text: '12', tag: 'count', lead: 1 }], [{ text: '34', tag: 'count' }]])
})
