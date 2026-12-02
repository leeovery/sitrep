import { expect, test, tier } from './kit'
import { parseEntries } from '../core'
import { C } from '../hooks/look'
import { SPECS } from '../hooks/tools'
import { rowsOf } from './drawn'
import { FRAMES, W1 } from './data'
import { asked, SURFACES, world, type World } from './world'

tier('user')

/** The choice, with a third way. */
const THREE_WAY = { ...FRAMES, options: [...FRAMES.options, 'Hold off'] }

/** A pane as narrow as a phone's, in cells: an opened ask's buttons get 36 of them. */
const NARROW = 40

/** The whole board, as the terminal draws it in a pane `cells` across, each row trimmed at both ends. */
const boardRows = async (w: World, cells: number) => {
  const terminal = await w.pane()
  const rows = rowsOf(await terminal.drawn(), cells).map(row => row.trim())

  await terminal.unmount()
  return rows
}

/** The asks of the held session, as the board in `$.state` has them. */
const asksOf = (w: World) => w.state.board?.asks ?? []

test('the ask tool takes recommended, and reads a marker Claude types as it, stripped from the option', async ($, on) => {
  const w = world($, on)
  const { paths } = await w.begin()
  const named = await asked(w, { ...THREE_WAY, recommended: 'Redraw' })
  const marked = await asked(w, {
    ...THREE_WAY,
    options: ['Ship it', 'Redraw', 'Hold off — Recommended'],
  })

  expect(parseEntries(w.text(paths.log(W1))).filter(line => line.type === 'ask')).toMatchObject([
    { id: named, options: THREE_WAY.options, recommended: ['Redraw'] },
    { id: marked, options: THREE_WAY.options, recommended: ['Hold off'] },
  ])
  expect(asksOf(w).map(ask => [ask.id, ask.recommended])).toEqual([
    [named, ['Redraw']],
    [marked, ['Hold off']],
  ])
  expect((await w.call('ask', { ...THREE_WAY, recommended: 'Ship' })).deny).toBe(
    'recommended names one of the options, in its words: “Ship it”, “Redraw” or “Hold off”.',
  )
  expect(
    (await w.call('ask', { wants: 'yes', yes: 'Go', title: 'Give the go', recommended: 'Go' }))
      .deny,
  ).toBe('Only a single-choice or multi-choice ask takes recommended: the options you lean toward.')
})

test('edit sets recommended or clears it; one changing the options keeps it while its option stays, and says so where it goes', async ($, on) => {
  const w = world($, on)

  await w.begin()

  const id = await asked(w, { ...THREE_WAY, recommended: 'Ship it' })
  const recommended = () => asksOf(w)[0]?.recommended

  expect((await w.call('edit', { item: id, options: ['Redraw', 'Ship it'] })).result).toBe(
    `Edited ${id}.`,
  )
  expect(recommended()).toEqual(['Ship it'])
  expect((await w.call('edit', { item: id, options: ['Redraw', 'Hold off'] })).result).toBe(
    `Edited ${id}. Its recommended option “Ship it” is gone, so it recommends none now.`,
  )
  expect(recommended()).toBeUndefined()
  expect((await w.call('edit', { item: id, recommended: 'Hold off' })).result).toBe(`Edited ${id}.`)
  expect(recommended()).toEqual(['Hold off'])
  expect((await w.call('edit', { item: id, recommended: '' })).result).toBe(`Edited ${id}.`)
  expect(recommended()).toBeUndefined()
  expect(
    (await w.call('edit', { item: id, options: ['Redraw [recommended]', 'Hold off'] })).result,
  ).toBe(`Edited ${id}.`)
  expect(asksOf(w)[0]).toMatchObject({ options: ['Redraw', 'Hold off'], recommended: ['Redraw'] })
})

test("edit's answer says the recommendation went exactly where the folded ask lost it unnamed: a reshape, an option removed; never where it moved or was cleared by name", async ($, on) => {
  const w = world($, on)

  await w.begin()

  const cases: [edit: { [key: string]: unknown }, lost: boolean][] = [
    [{ wants: 'words' }, true],
    [{ options: ['Redraw', 'Hold off'] }, true],
    [{ options: ['Redraw (recommended)', 'Hold off'] }, false],
    [{ options: ['Ship it', 'Redraw (recommended)'] }, false],
    [{ recommended: '' }, false],
    [{ recommended: 'Redraw' }, false],
    [{ options: ['Hold off', 'Ship it'] }, false],
  ]

  for (const [changes, lost] of cases) {
    const id = await asked(w, { ...THREE_WAY, recommended: 'Ship it' })
    const answer = String((await w.call('edit', { item: id, ...changes })).result)
    const after = asksOf(w).find(ask => ask.id === id)?.recommended
    const said = `Edited ${id}. Its recommended option “Ship it” is gone, so it recommends none now.`

    expect(answer, JSON.stringify(changes)).toBe(lost ? said : `Edited ${id}.`)
    expect(after === undefined && changes.recommended === undefined, JSON.stringify(changes)).toBe(
      lost,
    )
  }
})

test('edit clearing recommended while its options mark one is refused', async ($, on) => {
  const w = world($, on)

  await w.begin()

  const id = await asked(w, { ...THREE_WAY, recommended: 'Ship it' })

  expect(
    (
      await w.call('edit', {
        item: id,
        options: ['Ship it', 'Redraw (recommended)'],
        recommended: '',
      })
    ).deny,
  ).toBe(
    'Recommend one option: “Redraw” is marked recommended in the options, and recommended says otherwise.',
  )
  expect(asksOf(w)[0]).toMatchObject({ options: THREE_WAY.options, recommended: ['Ship it'] })
})

test('the board tool reads back which option is recommended, once', async ($, on) => {
  const w = world($, on)

  await w.begin()

  const id = await asked(w, { ...THREE_WAY, recommended: 'Redraw' })
  const board = String((await w.call('board')).result)

  expect(board).toContain(
    `- ${id} wants one of its options, waiting on the user: Ship round 2, or redraw?; options: Ship it | Redraw | Hold off; recommended: Redraw`,
  )
  expect(board.match(/recommended/gi)).toHaveLength(1)
})

test('the ask and edit tools take recommended, and ask Claude to give it whenever it leans, never the word in an option', () => {
  const [ask, edit] = ['ask', 'edit'].map(name => SPECS.find(spec => spec.name === name))
  const property = (spec: typeof ask) =>
    (spec?.inputSchema?.properties as Record<string, { description: string }> | undefined)
      ?.recommended?.description

  expect(property(ask)).toContain('Give it whenever you lean')
  expect(property(edit)).toContain('"" clears it.')
  expect(ask?.description).toContain('give recommended whenever you lean toward any')
  expect(ask?.description).toContain('never the word in an option')
})

test("the pane draws the recommended button first, the word inside it in a darker lilac after a middle dot at its label's end, and on no other, on every surface", async ($, on) => {
  const w = world($, on)

  await w.begin()

  const id = await asked(w, {
    ...THREE_WAY,
    options: ['Ship it', 'Redraw (recommended)', 'Hold off'],
  })

  for (const surface of SURFACES) {
    const ui = await w.pane(surface)
    const options = await Promise.all(
      [0, 1, 2].map(i => ui.find({ key: `choose:${w.item(id)}:${i}` })),
    )

    expect(
      options.map(each => [each?.props.label, each?.props.variant, each?.children]),
      surface,
    ).toEqual([
      ['Redraw', 'primary', ['Redraw', ' ', expect.objectContaining({ type: 'Text' })]],
      ['Ship it', undefined, []],
      ['Hold off', undefined, []],
    ])
    expect(
      (await ui.findAll({ type: 'Text', text: /recommended/i })).map(each => [
        each.props,
        each.children,
      ]),
      surface,
    ).toEqual([[{ color: C.recommended }, ['· recommended']]])
    await ui.unmount()
  }

  const terminal = await w.pane()
  const rows = async (i: number) =>
    rowsOf(await terminal.find({ key: `choose:${w.item(id)}:${i}` }))

  expect([await rows(0), await rows(1), await rows(2)]).toEqual([
    ['[ Redraw · recommended ]'],
    ['[ Ship it ]'],
    ['[ Hold off ]'],
  ])
  await terminal.unmount()
  expect(
    (await boardRows(w, NARROW)).filter(row => row.includes('recommended')),
    'a short option keeps its line, on a narrow pane too',
  ).toEqual(['[ Redraw · recommended ] [ Ship it ]'])
})

test('pressing the recommended option, first, replies with the option alone, never the word', async ($, on) => {
  const w = world($, on)

  await w.begin()

  const id = await asked(w, { ...THREE_WAY, recommended: 'Redraw' })
  const ui = await w.pane()

  await ui.press({ key: `choose:${w.item(id)}:0` })
  expect(rowsOf(await ui.find({ key: `ask:${w.item(id)}` })).at(-1)).toMatch(
    /^└ → Redraw · not sent yet/,
  )
  await ui.press({ key: 'send' })
  expect(w.prompts.map(each => each.text)).toEqual([
    [
      'From the board:',
      `- ${THREE_WAY.title} → Redraw`,
      '  This closes the ask: nothing more to do with it.',
    ].join('\n'),
  ])
  await ui.unmount()
})

test('a long recommended option comes first and wraps inside its own button, the word on the line before its closing bracket', async ($, on) => {
  const w = world($, on)

  await w.begin()

  // 33 cells drawn with the dot: it fits a 36-cell line, but not with the word too.
  const long = 'Redraw every frame, then ship'

  await asked(w, { ...THREE_WAY, options: ['Ship it', long, 'Hold off'], recommended: long })

  const rows = await boardRows(w, NARROW)
  const option = rows.indexOf(`[ ${long} ·`)

  expect(option, 'its button on a line of its own').toBeGreaterThan(0)
  expect(rows.slice(option, option + 3)).toEqual([
    `[ ${long} ·`,
    'recommended ]',
    expect.stringMatching(/^\[ Ship it \] \[ Hold off \]/),
  ])
  expect(rows.filter(row => row.includes('recommended'))).toEqual(['recommended ]'])
})

test('a choice with nothing recommended draws no such word, its first option the primary one', async ($, on) => {
  const w = world($, on)

  await w.begin()

  const id = await asked(w, THREE_WAY)

  for (const surface of SURFACES) {
    const ui = await w.pane(surface)

    expect(await ui.findAll({ type: 'Text', text: /recommended/i }), surface).toEqual([])
    expect((await ui.find({ key: `choose:${w.item(id)}:0` }))?.props.variant, surface).toBe(
      'primary',
    )
    await ui.unmount()
  }
})
