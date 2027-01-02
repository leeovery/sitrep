/** The order every list of items off the board keeps them in. */
import type { Item } from './types'

/** When an item closed; as it was posted, for one still open. */
const closedTime = (item: Item) => item.closedAt ?? item.at

/** The newest closed first. */
export const newestClosed = (a: Item, b: Item) => closedTime(b) - closedTime(a)
