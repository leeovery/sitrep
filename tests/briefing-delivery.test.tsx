/**
 * Lee's Brief me delivered: sent from outside Claude Code, it goes into the
 * window as his own message, and closes the briefing once Claude has it.
 * What the board does with a briefing is briefing-pane's and
 * briefing-answers', and core's folding and checking of one briefing.test.ts's.
 */
import { expect, test, tier } from './kit'
import { parseEntries } from '../core'
import { WATCH_MS } from '../hooks/window'
import { briefMe, W1 } from './data'
import { delivered, file, reply } from './lines'
import { landedHere, world } from './world'

tier('user')

/** As long as the watch takes to fold a letter, and the next look to take it in. */
const TAKE_IN = 2 * WATCH_MS

test("Lee's Brief me in the inbox goes in once as his own message, what Claude is asked under it, and is marked: the briefing is briefed", async ($, on) => {
  const w = world($, on)
  const { paths } = await landedHere(w)

  w.put(paths.letters('cli'), file([w.clock.now(), reply('r1', 'b1', 'brief')]))
  await w.clock.advance(TAKE_IN)
  await w.clock.advance(WATCH_MS)

  expect(w.prompts.map(prompt => prompt.text)).toEqual([briefMe()])
  expect(parseEntries(w.text(paths.log(W1)))).toMatchObject([delivered('r1')])
  expect(w.state.board?.briefings).toMatchObject([{ id: 'b1', state: 'briefed' }])

  await w.clock.advance(4 * WATCH_MS)
  expect(w.prompts, 'nothing goes in twice').toHaveLength(1)
})
