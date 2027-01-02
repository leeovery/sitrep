/**
 * The pages open under the chosen row, an ask's or a briefing's shown: which
 * one the view has open, and its lines, each page's own drawn in its own file
 * (asks.ts, briefings.ts) and laid out with what they share (page.ts).
 */
import { askParts } from './asks'
import { briefingParts } from './briefings'
import type { Lane } from './line'
import { pageLinesOf, type Opened, type PageLine, type PageParts } from './page'
import { isBriefing, pagesOf, rowKey, sendingIn, type PanelPage, type PanelRow, type PanelView } from './view'

/** The answer sending, where it is the page shown's. */
const sendingOn = ({ sending }: PanelView, row: PanelRow, page: PanelPage): Pick<Opened, 'sending'> => {
  if (sending?.row !== rowKey(row) || sending.page !== page.id) {
    return {}
  }

  return { sending: { ring: sending.ring, ...sendingIn(sending) } }
}

/** The pages open under the row, where the view has them open under it. */
export const openedIn = (view: PanelView, row: PanelRow): Opened | undefined => {
  const { paging } = view
  const pages = pagesOf(row)
  const page = paging === undefined ? undefined : pages[paging.at]

  return paging === undefined || page === undefined || rowKey(row) !== paging.row
    ? undefined
    : {
        row,
        pages,
        page,
        at: paging.at,
        offersSnooze: paging.offersSnooze,
        hasMenu: view.menu?.row === rowKey(row),
        ...sendingOn(view, row, page),
        ...(paging.ticking === undefined ? {} : { ticking: paging.ticking }),
      }
}

const partsOf = (opened: Opened, width: number): PageParts => {
  const { page } = opened

  return isBriefing(page) ? briefingParts({ ...opened, page }, width) : askParts({ ...opened, page }, width)
}

/** The opened row's lines at the layout's width, in its section's lane, in `room` rows at most, given way as `pageLinesOf` gives them. */
export const openedLines = (opened: Opened, width: number, lane: Lane, room = Number.MAX_SAFE_INTEGER): PageLine[] =>
  pageLinesOf(opened, partsOf(opened, width), width, lane, room)
