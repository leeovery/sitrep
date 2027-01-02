/**
 * BRIEFINGS: under Asks, a session's briefings, or every session's in a
 * project's view, each naming its session there; drawn only while one is
 * open (`.ledger/specs/built/briefings.md`, "The pane and the band"). A row is an
 * ask's row in the briefing's own colour. Opened, it shows where its detail
 * is written down and its three buttons, each one press: Brief me, which
 * sends at once, on its own, by the `ui.press` hook, as `? explain` does;
 * and Seen it and ignore, written at once with nothing sent to Claude. They
 * give way while a Brief me is on its way, or waits in Ready to send, taken
 * back. One snoozed with its session comes after those waiting, quieted,
 * and hangs when it wakes, its buttons there all the same.
 */
import { waitsOnLee, type ProjectKey } from '../../core'
import type { SitrepItemRef } from '../../types'
import { atOnceKey } from '../atonce'
import { C, GLYPH } from '../look'
import { itemKey, type BriefingAt } from '../places'
import {
  answeredByTheHook,
  asleepWords,
  countsWords,
  drawRow,
  drawStandingReply,
  heading,
  HOTKEY,
  numbered,
  seeRef,
  shown,
  type Block,
  type Drawing,
} from './kit'

/** The mark of a briefing waiting on Lee. */
const MARK = { glyph: GLYPH.briefing, color: C.briefing }

/** The mark of one snoozed with its session: quieted, as a snoozed ask's. */
const SNOOZED = { glyph: GLYPH.briefing, color: C.grey }

/** A briefing's address, since a project's view lists every session's. */
const keyOf = ({ at, briefing }: BriefingAt) => itemKey(at.session, briefing.id)

/** The briefing as the item a reply answers, and a press puts away. */
const refOf = ({ at, briefing }: BriefingAt): SitrepItemRef<ProjectKey> => ({
  ...at,
  item: briefing.id,
})

/** An opened briefing's three buttons, at its title's column, a blank row after them unless it is the last. */
const drawButtons = (d: Drawing, entry: BriefingAt, isLast: boolean) => {
  const { Box, Button } = d.els
  const key = keyOf(entry)

  return (
    <Box
      paddingLeft={2}
      paddingBottom={isLast ? 0 : 1}
      flexDirection="row"
      columnGap={1}
      flexWrap="wrap"
    >
      <Button
        key={atOnceKey('brief', key)}
        variant="primary"
        label="Brief me"
        hotkey={numbered(0)}
        onPress={answeredByTheHook}
      />
      <Button
        key={`seen:${key}`}
        label="Seen it"
        hotkey={numbered(1)}
        onPress={() => d.act.putAway(refOf(entry), 'seen')}
      />
      <Button
        key={`ignore:${key}`}
        dimColor
        label="✕ ignore"
        hotkey={HOTKEY.cross}
        onPress={() => d.act.putAway(refOf(entry), 'ignore')}
      />
    </Box>
  )
}

/** A briefing's row, its title after its session's name where the list names them, quieted while snoozed. */
const drawBriefing = (d: Drawing, entry: BriefingAt, isLast: boolean, isNamed: boolean) => {
  const { briefing, name, snoozedUntil } = entry
  const key = keyOf(entry)
  const isOpen = d.scene.pane.selected === key
  const isAsleep = snoozedUntil !== undefined
  const mark = isAsleep ? SNOOZED : MARK
  const briefMe = drawStandingReply(d, refOf(entry), briefing)

  return drawRow(d, {
    key: `briefing:${key}`,
    mark,
    title: isNamed ? `${name}: ${briefing.title}` : briefing.title,
    at: briefing.openedAt,
    isOpen,
    press: { key: `bpick:${key}`, onPress: () => d.act.select(key), isDim: isAsleep },
    branches: shown(
      isOpen && seeRef(briefing.ref, mark.color),
      isAsleep && { text: asleepWords(snoozedUntil, d.scene.now), color: C.grey },
      briefMe,
    ),
    after: isOpen && briefMe === undefined && drawButtons(d, entry, isLast),
  })
}

/** How many of the briefings listed wait on Lee, and how many are snoozed; where all that do are snoozed, that alone. */
const noteOf = (briefings: readonly BriefingAt[]) => {
  const open = briefings.filter(({ briefing }) => waitsOnLee(briefing))
  const snoozed = open.filter(({ snoozedUntil }) => snoozedUntil !== undefined).length
  const waiting = open.length - snoozed

  return waiting === 0 && snoozed > 0
    ? `${snoozed} snoozed`
    : countsWords(waiting, 'none waiting', [snoozed, 'snoozed'])
}

/** Briefings' heading, then each briefing, naming its session where `isNamed`; none while none is open. */
export const drawBriefings = (
  d: Drawing,
  briefings: readonly BriefingAt[],
  isNamed: boolean,
): Block[] =>
  briefings.length === 0
    ? []
    : [
        { key: 'briefings', element: heading(d, 'BRIEFINGS', C.briefing, noteOf(briefings)) },
        ...briefings.map((each, i) => ({
          key: `briefing:${keyOf(each)}`,
          element: drawBriefing(d, each, i === briefings.length - 1, isNamed),
        })),
      ]
