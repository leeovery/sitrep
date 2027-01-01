/**
 * A briefing in a window: Lee's Brief me, sent from outside Claude Code,
 * goes in as his own message and closes it; one he marks seen tells Claude
 * so at its next turn, starting none; and until the pane draws briefings,
 * none shows there as an ask.
 */
import { expect, test, tier } from './kit'
import { parseEntries } from '../core'
import { WATCH_MS } from '../hooks/window'
import { MIN, W1 } from './data'
import { briefing, delivered, drop, file, markSeen, reply } from './lines'
import { DOCKED, PROMPT, world, type World } from './world'

tier('user')

const LANDED = 'Load test results landed'

/** As long as the watch takes to fold a letter, and the next look to take it in. */
const TAKE_IN = 2 * WATCH_MS

/** This session with a briefing another writer posted, which the window has read, and Claude been told of. */
const briefed = async (w: World) => {
  const { paths } = await w.begin()

  w.writer(paths)(briefing('b1', LANDED, 'docs/load-test.md'))
  await w.clock.advance(MIN)

  return paths
}

test("Lee's Brief me in the inbox goes in once as his own message, what Claude is asked under it, and is marked: the briefing is briefed", async ($, on) => {
  const w = world($, on)
  const paths = await briefed(w)

  w.put(paths.letters('cli'), file([w.clock.now(), reply('r1', 'b1', 'brief')]))
  await w.clock.advance(TAKE_IN)
  await w.clock.advance(WATCH_MS)

  expect(w.prompts.map(prompt => prompt.text)).toEqual([
    [
      'From the board:',
      `- ${LANDED} → brief me`,
      '  The user is here and wants this briefing now: give it in the chat from what its ref names (docs/load-test.md), its point first, ready to discuss. This closes the briefing: nothing more to do with it on the board.',
    ].join('\n'),
  ])
  expect(parseEntries(w.text(paths.log(W1)))).toMatchObject([delivered('r1')])
  expect(w.state.board?.briefings).toMatchObject([{ id: 'b1', state: 'briefed' }])

  await w.clock.advance(4 * WATCH_MS)
  expect(w.prompts, 'nothing goes in twice').toHaveLength(1)
})

test("a briefing Lee marks seen starts no turn: Claude reads it among those seen with Lee's next prompt, and it waits no more", async ($, on) => {
  const w = world($, on)
  const paths = await briefed(w)
  const told = (await $.prompt.submit(PROMPT)).context?.[0]
  const submitted = [...w.submitted]

  w.put(paths.log('cli'), file([w.clock.now(), markSeen('b1')]))
  await w.clock.advance(4 * WATCH_MS)

  expect(w.submitted).toEqual(submitted)
  expect(told).toContain(`Briefings for the user:\n- b1: ${LANDED}; ref: docs/load-test.md`)

  const next = (await $.prompt.submit(PROMPT)).context?.[0]

  expect(next).toContain(`Briefings the user has seen, the latest first:\n- ${LANDED}`)
  expect(next).not.toContain('b1')
})

test("Claude's resolve of a briefing Lee ignored passes quietly, saying it was ignored", async ($, on) => {
  const w = world($, on)
  const paths = await briefed(w)

  w.put(paths.log('cli'), file([w.clock.now(), drop('b1')]))
  await w.clock.advance(TAKE_IN)

  expect((await w.call('resolve', { item: 'b1', reason: 'Done' })).result).toBe(
    'b1 was ignored already by the user: nothing to resolve.',
  )
  expect(w.written, 'nothing written').not.toContain(paths.log(W1))
})

test('a briefing waiting draws nothing on the board, and nothing there counts it as an ask', async ($, on) => {
  const w = world($, on)

  await briefed(w)

  expect(w.state.board?.briefings).toHaveLength(1)
  expect(w.state.board?.asks).toEqual([])

  const ui = await w.opened(DOCKED)

  expect(await ui.find({ text: LANDED })).toBeUndefined()
  expect(await ui.find({ key: `ask:${w.item('b1')}` })).toBeUndefined()
})
