/**
 * Lee's ticks on a multi-choice ask, queued in Ready to send as one tick,
 * kept as Claude's edits leave its options (DESIGN.md, "A multi-choice ask"):
 * each read of a session the board draws keeps a tick no send carries to
 * the options its ask still offers, and takes out one left with none.
 */
import type { SitrepQueued } from '../types'
import type { Host } from './host'
import { changeQueue } from './media'
import { filedAt } from './places'
import { settlingTicks } from './queue'
import { sceneOf } from './scene'

const isTick = (reply: SitrepQueued) => reply.verdict === 'tick'

/**
 * Keeps each queued tick to the options its ask, as the board reads it now,
 * offers (`settlingTicks`); nothing read where no tick is queued, and
 * nothing written where none changes.
 */
export const settleTicks = async (host: Host) => {
  const queue = await host.state.queue.read()
  const scene = queue.some(isTick) ? await sceneOf(host) : undefined

  if (scene === undefined) {
    return
  }

  const itemOf = (reply: SitrepQueued) =>
    filedAt(scene, reply.session)?.session.items.get(reply.item)
  const settle = (queue: readonly SitrepQueued[]) => settlingTicks(queue, scene.inFlight, itemOf)

  if (JSON.stringify(settle(scene.queue)) !== JSON.stringify(scene.queue)) {
    await changeQueue(host, settle)
  }
}
