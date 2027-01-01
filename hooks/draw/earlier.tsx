/**
 * A session's RESOLVED, at the foot of its view: the asks closed earlier, and
 * the briefings closed, the newest closed first. An ask opens to how it
 * closed; a briefing's row says how it did, and opens to where its detail is
 * written down, one Lee marked seen or ignored with a press that brings it
 * back. It shows the latest few, and a press opens it to every one.
 */
import {
  checkBringBack,
  closingReply,
  listingOf,
  shownAnswerOf,
  type Ask,
  type Briefing,
  type BriefingState,
  type Filed,
} from '../../core'
import { resolvedList } from '../lists'
import { C, GLYPH } from '../look'
import { itemKey } from '../places'
import { resolvedEarlier } from '../scene'
import { drawRow, heading, seeRef, shown, type Block, type Drawing, type Ending } from './kit'
import { drawPast } from './past'

const MARK = { glyph: GLYPH.closed, color: C.ok }

/** What Resolved lists: an ask, or a briefing. */
type Closed = Ask | Briefing

/** What a closed item is opened by, apart from the item itself, which its own section opens: this, then its address. */
export const RESOLVED_KEY = 'resolved:'

const resolvedKey = (session: string, item: Closed) =>
  `${RESOLVED_KEY}${itemKey(session, item.id)}`

/** How an ask closed: the reply of Lee's that closed it, or Claude's resolve, with why. */
const howClosed = (ask: Ask) => {
  const reply = closingReply(ask)

  if (reply !== undefined) {
    return shownAnswerOf(ask, reply)
  }

  return ask.reason === undefined ? 'resolved by Claude' : `resolved by Claude: ${ask.reason}`
}

/** How a briefing closed, as its row says it. */
const BRIEFED: Record<Exclude<BriefingState, 'waiting'>, string> = {
  briefed: 'briefed',
  seen: 'seen',
  ignored: 'ignored',
  closed: 'resolved by Claude',
}

/** What a closed item's row says after its title: how a briefing closed; of an ask, nothing. */
const endingOf = (item: Closed): Ending | undefined =>
  item.type === 'briefing' && item.state !== 'waiting' ? { how: BRIEFED[item.state] } : undefined

/** What a closed item opens to: how an ask closed; Claude's reason for closing a briefing, and where its detail is written down. */
const detailOf = (item: Closed) =>
  item.type === 'ask' ? [howClosed(item)] : shown(item.reason, seeRef(item.ref, MARK.color))

/** The press that brings back a briefing Lee put away, under its tree. */
const drawBringBack = (d: Drawing, { project, session }: Filed, item: Closed) => {
  const { Box, Button } = d.els

  return (
    <Box paddingLeft={2}>
      <Button
        key={`back:${itemKey(session.id, item.id)}`}
        label="bring it back"
        onPress={() => d.act.bringBack({ project, session: session.id, item: item.id })}
      />
    </Box>
  )
}

/** A closed item's row, as a block of its own. */
const drawClosed = (d: Drawing, filed: Filed, item: Closed): Block => {
  const { session } = filed
  const key = resolvedKey(session.id, item)
  const isOpen = d.scene.pane.selected === key
  const row = `closed:${itemKey(session.id, item.id)}`

  return {
    key: row,
    element: drawRow(d, {
      key: row,
      mark: MARK,
      title: item.title,
      ending: endingOf(item),
      at: item.closedAt ?? item.at,
      isOpen,
      press: { key, onPress: () => d.act.select(key) },
      branches: isOpen ? detailOf(item) : [],
      after: isOpen && checkBringBack(session, item.id).ok && drawBringBack(d, filed, item),
    }),
  }
}

/** RESOLVED's heading, the closed items it shows, and its press; none while none has closed. */
export const drawResolved = (d: Drawing, filed: Filed): Block[] => {
  const { session } = filed
  const closed = resolvedEarlier(session, d.scene.now)

  if (closed.length === 0) {
    return []
  }

  return [
    { key: 'resolved', element: heading(d, 'RESOLVED', C.ok, `${closed.length} resolved`) },
    ...drawPast(d, {
      list: resolvedList(session.id),
      listing: listingOf(closed, true),
      draw: item => drawClosed(d, filed, item),
      opens: item => resolvedKey(session.id, item),
    }),
  ]
}
