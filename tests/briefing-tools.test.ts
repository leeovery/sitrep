/**
 * Claude's side of a briefing: the brief tool, what the other tools do with
 * one, and what the guide and the tools' descriptions tell Claude of when to
 * post one.
 */
import { expect, test, tier } from './kit'
import { parseEntries, startText, type Body } from '../core'
import { SPECS } from '../hooks/tools'
import { LANDED, REF, W1 } from './data'
import { delivered, drop, markSeen, reply, resolve } from './lines'
import { PROMPT, world, type World } from './world'

tier('user')

/** The briefing Claude posts. */
const NEWS = { title: LANDED, ref: REF }

/** The brief tool's answer, whole: that it was posted, and nothing to say again in the chat. */
const POSTED = /^Posted briefing ([0-9a-z]{4})\.$/

/** What a finish is refused with while NEWS waits. */
const HELD_BACK =
  "The user has yet to take up “Load test results landed”. Say in the chat what waits, and leave the session open: a finished session's briefings show nowhere. Never resolve one to get the finish through. Only if the user has asked for this finish since what waits was posted, give asked as true."

/** Posts NEWS as Claude does: its id. */
const posted = async (w: World) => {
  const { result } = await w.call('brief', NEWS)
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
  const id = await posted(w)

  expect(parseEntries(w.text(paths.log(W1))).at(-1)).toMatchObject({
    type: 'briefing',
    id,
    ...NEWS,
  })
  expect(w.state.board).toMatchObject({ briefings: [{ id, state: 'waiting' }], asks: [] })
  expect((await w.call('board')).result).toContain(
    `Briefings for the user:\n- ${id}: Load test results landed; ref: docs/load-test.md`,
  )
})

test("brief refuses one with no title, no ref, or a title in Claude's own voice, writing nothing", async ($, on) => {
  const w = world($, on)
  const { paths } = await w.begin()

  expect((await w.call('brief', { ref: NEWS.ref })).deny).toBe(
    'A briefing needs a title: one line naming what landed.',
  )
  expect((await w.call('brief', { title: NEWS.title })).deny).toBe(
    'A briefing needs a ref: where its detail is written down.',
  )
  expect((await w.call('brief', { ...NEWS, title: 'My load test landed' })).deny).toContain(
    'A briefing speaks to the user',
  )
  expect(w.written).not.toContain(paths.log(W1))
})

test("brief and edit refuse a briefing's title that runs on into the news, writing nothing", async ($, on) => {
  const w = world($, on)
  const { paths } = await w.begin()
  const id = await posted(w)
  const before = w.text(paths.log(W1))
  const title = 'Import timings landed: linear, 1.26 s at 50,000 rows'
  const refusal = `A briefing's title names what landed or was found and stops there, with no colon, semicolon or dash to run on from: “${title}” says more. Keep the rest for the chat and the ref.`

  expect((await w.call('brief', { ...NEWS, title })).deny).toBe(refusal)
  expect((await w.call('edit', { item: id, title })).deny).toBe(refusal)
  expect((await w.call('edit', { item: id, text: title })).deny).toBe(refusal)
  expect(w.text(paths.log(W1))).toBe(before)
})

test('resolve, reopen and edit take a briefing', async ($, on) => {
  const w = world($, on)

  await w.begin()

  const id = await posted(w)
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

test('an edit of a briefing the user closed meanwhile is refused, writing nothing, and has Claude post the news anew', async ($, on) => {
  const w = world($, on)
  const { paths } = await w.begin()
  const ways: [close: (id: string) => Body[], how: string][] = [
    [id => [markSeen(id)], 'the user marked it seen already'],
    [id => [drop(id)], 'the user ignored it already'],
    [id => [reply('r1', id, 'brief'), delivered('r1')], 'the user took it up already'],
  ]
  const write = w.writer(paths)

  for (const [close, how] of ways) {
    const id = await posted(w)
    const before = w.text(paths.log(W1))

    write(...close(id))

    expect((await w.call('edit', { item: id, title: 'Both load tests landed' })).deny).toBe(
      `${id} is a closed briefing, so new words on it would go unread: ${how}. Post further news as a new briefing.`,
    )
    expect(w.text(paths.log(W1)), 'nothing written').toBe(before)
  }
})

test("an edit refused leaves the user's close untold: the next prompt carries it, a new briefing posted in between or not", async ($, on) => {
  const w = world($, on)
  const { paths } = await w.begin()
  const write = w.writer(paths)

  for (const isPostedAnew of [false, true]) {
    const id = await posted(w)

    await $.prompt.submit(PROMPT)
    write(markSeen(id))
    expect((await w.call('edit', { item: id, title: 'Both load tests landed' })).deny).toBeDefined()

    if (isPostedAnew) {
      await w.call('brief', { ...NEWS, title: 'Second load test landed' })
    }

    const told = (await $.prompt.submit(PROMPT)).context?.[0]

    expect(told, `posted anew: ${isPostedAnew}`).toContain(
      'Briefings the user has seen, the latest first:\n- Load test results landed',
    )
    expect(told).not.toContain(`- ${id}:`)
  }
})

test('brief is refused once the session is finished, writing nothing; joined again, it posts', async ($, on) => {
  const w = world($, on)
  const { id, paths } = await w.begin()

  await w.call('finish')

  const before = w.text(paths.log(W1))

  expect((await w.call('brief', NEWS)).deny).toBe(
    'This session is finished, so a briefing on it would show nowhere: join it again, or start a session for the work.',
  )
  expect(w.text(paths.log(W1))).toBe(before)

  await w.call('join', { session: id })
  await posted(w)
})

test('reopen and edit of a briefing are refused once its session is finished, writing nothing, however it closed or left open by the finish; joined again, they go through', async ($, on) => {
  const w = world($, on)
  const { id: session, paths } = await w.begin()
  const write = w.writer(paths)
  const close: ((id: string) => Body[])[] = [
    id => [markSeen(id)],
    id => [drop(id)],
    id => [resolve(id)],
    id => [reply('r1', id, 'brief'), delivered('r1')],
  ]
  const closed: string[] = []

  for (const closing of close) {
    const id = await posted(w)

    write(...closing(id))
    closed.push(id)
  }

  const left = await posted(w)

  await w.call('finish', { asked: true })

  const before = w.text(paths.log(W1))
  const FINISHED =
    'This session is finished, so a briefing on it would show nowhere: join it again, or start a session for the work.'

  for (const item of closed) {
    expect((await w.call('reopen', { item })).deny).toBe(FINISHED)
  }

  for (const item of [...closed, left]) {
    expect((await w.call('edit', { item, title: 'Both load tests landed' })).deny).toBe(FINISHED)
  }

  expect(w.text(paths.log(W1)), 'nothing written').toBe(before)

  await w.call('join', { session })

  for (const item of closed) {
    expect((await w.call('reopen', { item })).result).toBe(`Reopened ${item}.`)
  }

  expect((await w.call('edit', { item: left, title: 'Both load tests landed' })).result).toBe(
    `Edited ${left}.`,
  )
})

test("Claude's resolve of a briefing the user closed passes quietly, saying how, and writes nothing", async ($, on) => {
  const w = world($, on)
  const { paths } = await w.begin()
  const ways: [close: (id: string) => Body[], how: string][] = [
    [id => [markSeen(id)], 'seen'],
    [id => [drop(id)], 'ignored'],
    [id => [reply('r1', id, 'brief'), delivered('r1')], 'closed'],
  ]
  const write = w.writer(paths)

  for (const [close, how] of ways) {
    const id = await posted(w)
    const before = w.text(paths.log(W1))

    write(...close(id))

    expect((await w.call('resolve', { item: id, reason: 'Done' })).result).toBe(
      `${id} was ${how} already by the user: nothing to resolve.`,
    )
    expect(w.text(paths.log(W1)), 'nothing written').toBe(before)
  }
})

test('finish is refused while a briefing waits, naming it, and goes through once Claude says the user asked, naming what it leaves untold', async ($, on) => {
  const w = world($, on)

  await w.begin()
  await posted(w)

  for (const input of [{}, { asked: false }]) {
    expect((await w.call('finish', input)).deny).toBe(HELD_BACK)
  }

  expect(w.state.board?.finished).toBeUndefined()
  expect((await w.call('finish', { asked: true })).result).toBe(
    'Finished. It leaves untold “Load test results landed”: say so to the user in a line. This window stays attached; joining the session again reopens it.',
  )
  expect(w.state.board).toMatchObject({ finished: { who: 'claude' } })
})

test('a briefing Claude posts is known to it: the next prompt takes no board for it', async ($, on) => {
  const w = world($, on)

  await w.begin()
  await $.prompt.submit(PROMPT)
  await posted(w)

  expect((await $.prompt.submit(PROMPT)).context ?? []).toEqual([])
})

test('the guide says when to post a briefing and when not, in one bullet after the asks', () => {
  expect(startText([])).toContain(
    `the user reads an open ask as "do this now".\n- Post a briefing for news the user asked for, such as the result of work set going, even in the same turn, or would be surprised not to have been told, such as a broken main branch you came across, whatever the chat has said: it may be unread. It is not for an answer in conversation or work going to plan (a merge, a passing test run, docs brought up to date). News the user must act on or decide goes in the ask alone. One waiting a subject; resolve it only once the user takes it up in the chat, an ask carries it or it's untrue.\n`,
  )
})

test("the brief tool's description alone says what gets in, what stays out, and what becomes of one posted", () => {
  const brief = specOf('brief')

  expect(brief?.inputSchema).toMatchObject({
    properties: {
      title: {
        description:
          'One line in plain words naming what landed or was found, and no more: "Import timings landed", "The main branch can\'t build"; no internal codes such as P- or D-numbers.',
      },
      ref: { description: 'Where its detail is written down: a file, a section, a link.' },
    },
    required: ['title', 'ref'],
  })

  for (const rule of [
    'news the user asked for, such as what a long measurement showed, or would be surprised not to have been told, such as a broken main branch you came across.',
    'It is not for work going to plan (a merge, a passing test run, docs brought up to date), nor for an answer in conversation; but what work the user set going showed is news, even in the same turn.',
    'News that needs the user to do or decide something, such as a fix ready to try, goes in an ask alone, never in both.',
    "Post it even when the chat has said the same, since you can't know the user read it.",
    'Keep to one waiting a subject: for more on it, reword it with edit; for something new once it has gone, post a new one.',
    'Write the detail down first, and say where in ref',
    'Resolve it yourself only once the user takes it up in the chat instead, an ask takes its news over, or it stops being true.',
    "One gone that you didn't close was seen, ignored or given in another window on the session: reopen it, or post the same news again, only at the user's word.",
    "One back that you didn't reopen, the user brought back: it waits again, so leave it until the user takes it up anew.",
    'Claude is "Claude", never "I", "me", "my" or "mine".',
  ]) {
    expect(brief?.description).toContain(rule)
  }
})

test("the other tools' descriptions say they take a briefing, and finish that one holds it back", () => {
  for (const name of ['resolve', 'reopen', 'edit']) {
    expect(specOf(name)?.description, name).toContain('an ask, a briefing or a parked item, by its id')
  }

  expect(specOf('edit')?.inputSchema?.properties).toHaveProperty(
    'ref.description',
    'Where your own record of it is or, for a briefing, where its detail is written down: a file, a section, a link.',
  )

  for (const field of ['title', 'text']) {
    expect(specOf('edit')?.inputSchema?.properties, field).toHaveProperty(
      `${field}.description`,
      "One line in plain words: an ask's or a parked item's starts with the verb, a briefing's names what landed or was found, and no more; no internal codes such as P- or D-numbers.",
    )
  }

  expect(specOf('finish')?.description).toContain(
    "News the user asked for or should know, and hasn't taken up, goes in a briefing first, even where the user asked for this finish beforehand: it holds the finish back until it is taken up, or the user asks again.",
  )
  expect(specOf('finish')?.inputSchema?.properties).toMatchObject({
    asked: {
      type: 'boolean',
      description:
        'True only when the user has asked for this finish since the briefing waiting was posted: it then goes through with that untold.',
    },
  })
})
