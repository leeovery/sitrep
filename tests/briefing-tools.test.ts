/**
 * Claude's side of a briefing: the brief tool, what the other tools do with
 * one, and what the guide and the tools' descriptions tell Claude of when to
 * post one.
 */
import { expect, test, tier } from './kit'
import { parseEntries, startText } from '../core'
import { SPECS } from '../hooks/tools'
import { W1 } from './data'
import { markSeen } from './lines'
import { PROMPT, world, type World } from './world'

tier('user')

const LANDED = { title: 'Load test results landed', ref: 'docs/load-test.md' }

/** The brief tool's answer, whole: that it was posted, and nothing to say again in the chat. */
const POSTED = /^Posted briefing ([0-9a-z]{4})\.$/

/** What a finish is refused with while LANDED waits. */
const HELD_BACK =
  "The user has yet to take up “Load test results landed”. Leave the session open until then, since a finished session's briefings show nowhere. Only where the user asked for this finish, give asked as true."

/** Posts LANDED as Claude does: its id. */
const briefed = async (w: World) => {
  const { result } = await w.call('brief', LANDED)
  const id = POSTED.exec(String(result))?.[1]

  if (id === undefined) {
    throw new Error(`Not posted: ${result}`)
  }

  return id
}

const specOf = (name: string) => SPECS.find(spec => spec.name === name)

test('brief posts a briefing with a fresh id, its answer saying that alone; Claude reads it back among the briefings', async ($, on) => {
  const w = world($, on)
  const { paths } = await w.begin()
  const id = await briefed(w)

  expect(parseEntries(w.text(paths.log(W1))).at(-1)).toMatchObject({
    type: 'briefing',
    id,
    ...LANDED,
  })
  expect(w.state.board).toMatchObject({ briefings: [{ id, state: 'waiting' }], asks: [] })
  expect((await w.call('board')).result).toContain(
    `Briefings for the user:\n- ${id}: Load test results landed; ref: docs/load-test.md`,
  )
})

test("brief refuses one with no title, no ref, or a title in Claude's own voice, writing nothing", async ($, on) => {
  const w = world($, on)
  const { paths } = await w.begin()

  expect((await w.call('brief', { ref: LANDED.ref })).deny).toBe(
    'A briefing needs a title: one line naming what landed.',
  )
  expect((await w.call('brief', { title: LANDED.title })).deny).toBe(
    'A briefing needs a ref: where its detail is written down.',
  )
  expect((await w.call('brief', { ...LANDED, title: 'My load test landed' })).deny).toContain(
    'A briefing speaks to the user',
  )
  expect(w.written).not.toContain(paths.log(W1))
})

test('resolve, reopen and edit take a briefing', async ($, on) => {
  const w = world($, on)

  await w.begin()

  const id = await briefed(w)
  const title = 'Load test results landed, both runs'

  expect((await w.call('edit', { item: id, title })).result).toBe(`Edited ${id}.`)
  expect(w.state.board?.briefings).toMatchObject([{ id, title, state: 'waiting' }])

  expect((await w.call('resolve', { item: id, reason: 'Given in the chat' })).result).toBe(
    `Resolved ${id}.`,
  )
  expect(w.state.board?.briefings).toMatchObject([{ id, state: 'closed' }])

  expect((await w.call('reopen', { item: id })).result).toBe(`Reopened ${id}.`)
  expect(w.state.board?.briefings).toMatchObject([{ id, state: 'waiting' }])
})

test("Claude's resolve of a briefing the user marked seen passes quietly, saying it was seen", async ($, on) => {
  const w = world($, on)
  const { paths } = await w.begin()
  const id = await briefed(w)
  const before = w.text(paths.log(W1))

  w.writer(paths)(markSeen(id))

  expect((await w.call('resolve', { item: id })).result).toBe(
    `${id} was marked seen already by the user: nothing to resolve.`,
  )
  expect(w.text(paths.log(W1)), 'nothing written').toBe(before)
})

test('finish is refused while a briefing waits, naming it, and goes through once Claude says the user asked', async ($, on) => {
  const w = world($, on)

  await w.begin()
  await briefed(w)

  for (const input of [{}, { asked: false }]) {
    expect((await w.call('finish', input)).deny).toBe(HELD_BACK)
  }

  expect(w.state.board?.finished).toBeUndefined()
  expect((await w.call('finish', { asked: true })).result).toBe(
    'Finished. This window stays attached; joining the session again reopens it.',
  )
  expect(w.state.board).toMatchObject({ finished: { who: 'claude' } })
})

test('a briefing Claude posts is known to it: the next prompt takes no board for it', async ($, on) => {
  const w = world($, on)

  await w.begin()
  await $.prompt.submit(PROMPT)
  await briefed(w)

  expect((await $.prompt.submit(PROMPT)).context ?? []).toEqual([])
})

test('the guide says when to post a briefing and when not, in one bullet after the asks', () => {
  expect(startText([])).toContain(
    `the user reads an open ask as "do this now".\n- Post a briefing when something lands that the user asked for, or would be surprised not to have been told ("Load test results landed"), even if the chat has said it: you can't know the user read it. Work going to plan is none: a merge, a passing test run, docs brought up to date. Keep to one a subject, and resolve it when the user takes it up in the chat.\n`,
  )
})

test("the brief tool's description alone says what gets in, what stays out, and what becomes of one posted", () => {
  const brief = specOf('brief')

  expect(brief?.inputSchema).toMatchObject({
    properties: {
      title: {
        description:
          'One line in plain words naming what landed, not explaining it; no internal codes such as P- or D-numbers.',
      },
      ref: { description: 'Where its detail is written down: a file, a section, a link.' },
    },
    required: ['title', 'ref'],
  })

  for (const rule of [
    'something the user asked for, or would be surprised not to have been told, has landed, such as "Load test results landed".',
    'Work going to plan is none: a merge, a passing test run, docs brought up to date.',
    'Something for the user to do, such as a fix ready to try, is an ask.',
    "Post it even when the chat has said the same, since you can't know the user read it.",
    'Keep to one a subject: for more on one still waiting, reword that with edit.',
    'Write the detail down first, and say where in ref',
    'if the user takes it up in the chat instead, resolve it yourself.',
    "One gone that you didn't close was seen or ignored, so leave it, and reopen it or post it again only at the user's word.",
    'Claude is "Claude", never "I", "me", "my" or "mine".',
  ]) {
    expect(brief?.description).toContain(rule)
  }
})

test("the other tools' descriptions say they take a briefing, and finish that one holds it back", () => {
  for (const name of ['resolve', 'reopen', 'edit']) {
    expect(specOf(name)?.description, name).toContain('an ask, a briefing or a parked item, by its id')
  }

  expect(specOf('finish')?.description).toContain(
    'a briefing waiting holds it back unless the user asked for this finish.',
  )
  expect(specOf('finish')?.inputSchema?.properties).toMatchObject({ asked: { type: 'boolean' } })
})
