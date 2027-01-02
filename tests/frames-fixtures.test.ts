import { expect, test } from './kit'
import { drawn, FIXTURES, frameName, misfitsOf, viewAt, type Fixture } from '../cli/frames/fixtures'
import type { Size } from '../cli/panel/cells'
import { layoutOf } from '../cli/panel/layout'
import type { Line } from '../cli/panel/draw'
import { rowKey, type PanelView } from '../cli/panel/view'

/** The sizes the checker's sweep draws at, and a short one. */
const SIZES: readonly Size[] = [
  { width: 39, height: 27 },
  { width: 69, height: 46 },
  { width: 73, height: 36 },
  { width: 114, height: 45 },
  { width: 173, height: 53 },
  { width: 73, height: 15 },
  { width: 24, height: 8 },
]

const lineOf = (text: string): Line => [{ text, pen: {} }]

test('lines fit a size only one a row, each no wider than its columns, a wide glyph counted two', () => {
  const size = { width: 6, height: 2 }

  expect(misfitsOf([lineOf('sitrep'), lineOf('')], size)).toEqual([])
  expect(misfitsOf([lineOf('sitrep')], size)).toEqual(['1 lines drawn for 2 rows'])
  expect(misfitsOf([lineOf('sitrep'), lineOf(''), lineOf('')], size)).toEqual(['3 lines drawn for 2 rows'])
  expect(misfitsOf([lineOf('sitrep!'), lineOf('漢字漢字')], size)).toEqual([
    'line 1 drawn 7 cells wide for 6 columns',
    'line 2 drawn 8 cells wide for 6 columns',
  ])
})

/** What doesn't fit of every fixture, drawn at the size `sizeOf` gives it. */
const misfitsAt = (sizeOf: (fixture: Fixture) => Size) =>
  FIXTURES.flatMap(fixture => {
    const size = sizeOf(fixture)

    return misfitsOf(drawn(fixture, size), size).map(misfit => `${frameName(fixture)}: ${misfit}`)
  })

test('every fixture draws to fit its size', () => {
  expect(misfitsAt(fixture => fixture.size)).toEqual([])
})

// A test a size: together they draw for longer than one test may take on a busy Mac.
for (const size of SIZES) {
  test(`every fixture draws to fit ${size.width}×${size.height}, a size the sweep draws at`, () => {
    expect(misfitsAt(() => size)).toEqual([])
  })
}

/** The row a fixture's view keeps whole in sight: the band's, or, with none, Snoozed's last once opened. */
const keptOf = (view: PanelView) => {
  const last = view.sections.find(section => section.kind === 'snoozed' && section.isOpen)?.rows.at(-1)

  return view.band ?? (last === undefined ? undefined : rowKey(last))
}

/** Of the fixtures whose view keeps a row whole in sight at the size `sizeOf` gives each: all of them, and those drawn without that row though there is room for one. */
const keepingAt = (sizeOf: (fixture: Fixture) => Size) => {
  const kept = FIXTURES.flatMap(fixture => {
    const size = sizeOf(fixture)
    const view = viewAt(fixture, size)
    const key = keptOf(view)

    return key === undefined ? [] : [{ name: frameName(fixture), key, layout: layoutOf(view, size) }]
  })

  return {
    kept: kept.map(({ name }) => name),
    unseen: kept.flatMap(({ name, key, layout: { rows, body } }) =>
      body.to - body.from >= 2 && !rows.some(each => each.key === key) ? [name] : [],
    ),
  }
}

// A test a size here too, for the same reason.
const KEEPING: readonly [at: string, sizeOf: (fixture: Fixture) => Size][] = [
  ['its own size', fixture => fixture.size],
  ...SIZES.map((size): [string, () => Size] => [`${size.width}×${size.height}`, () => size]),
]

for (const [at, sizeOf] of KEEPING) {
  test(`a fixture's keys leave its row whole in view at ${at}, with room for a row: the band, or Snoozed's last once opened`, () => {
    const { kept, unseen } = keepingAt(sizeOf)

    expect(kept).toContain('panel-unfolded-39x27')
    expect(kept).toContain('panel-busy-73x15')
    expect(unseen).toEqual([])
  })
}
