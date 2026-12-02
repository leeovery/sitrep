import { expect, test } from './kit'
import { WRITER } from '../cli/main'
import { settlingTicks, ticking } from '../hooks/queue'
import type { SitrepInFlight, SitrepQueued } from '../types'
import {
  answerOf,
  boardMessage,
  boardText,
  checkAnswer,
  checkAsk,
  checkEdit,
  checkExplain,
  droppedRecommendation,
  noLongerRecommended,
  fits,
  parseEntries,
  type Ask,
  type Body,
  type Changes,
  type Checked,
  type EditBody,
  type ReplyFields,
  waitsOnLee,
} from '../core'
import { CLOSES, META, MIN, PROJECT, T0, W1 } from './data'
import {
  choiceAsk,
  delivered,
  file,
  fold,
  multiAsk,
  reply,
  wordsAsk,
  yesAsk,
  type Line,
} from './lines'
import { FIRST_ID, terminal } from './terminal'

const TITLE = 'Choose which reports the nightly export writes'

const OPTIONS = [
  'Open tickets by queue',
  'Agent response times',
  'Customer satisfaction scores',
  'None of these',
]

const [QUEUES, TIMES, SCORES, NONE] = OPTIONS as [string, string, string, string]

/** The multi-choice ask as Claude posts it with the ask tool. */
const ASKED = { wants: 'multi', title: TITLE, options: OPTIONS }

/** A board holding a multi-choice ask recommending two of its options, one recommending none, a single choice recommending one, and a yes. */
const POSTED: Line[] = [
  [T0, multiAsk('k1', TITLE, OPTIONS, [QUEUES, TIMES])],
  [T0, multiAsk('k2', 'Choose the pages to rewrite', ['Inbox', 'Settings'])],
  [T0, choiceAsk('k3', 'Keep the sidebar, or drop it?', ['Keep it', 'Drop it'], 'Keep it')],
  [T0, yesAsk('k4', 'Give the ok for phase 3', 'Go')],
]

const SESSION = fold({ logs: { [W1]: file(...POSTED) } })

const refusal = <T>(checked: Checked<T>) => (checked.ok ? undefined : checked.error)
const value = <T>(checked: Checked<T>) => (checked.ok ? checked.value : undefined)

const edit = (item: string, changes: Changes): Body => ({ type: 'edit', item, changes })

/** The ask `id` as these lines leave it, after the board's own. */
const askAfter = (id: string, ...lines: Line[]) =>
  fold({ logs: { [W1]: file(...POSTED, ...lines) } }).items.get(id) as Ask

/** Lee's tick of these options of k1. */
const tick = (...ticked: string[]): ReplyFields => ({ item: 'k1', verdict: 'tick', ticked })

test('a multi-choice ask takes options, two at least, and recommended as a list, each one of the options; a single text is a list of one', () => {
  expect(value(checkAsk({ ...ASKED, recommended: [QUEUES, SCORES] }))).toEqual({
    type: 'ask',
    wants: 'multi',
    title: TITLE,
    options: OPTIONS,
    recommended: [QUEUES, SCORES],
  })
  expect(value(checkAsk({ ...ASKED, recommended: TIMES }))?.recommended).toEqual([TIMES])
  expect(value(checkAsk({ ...ASKED, recommended: [QUEUES, ` ${QUEUES} `] }))?.recommended).toEqual(
    [QUEUES],
  )
  expect(value(checkAsk(ASKED))?.recommended).toBeUndefined()
  expect(refusal(checkAsk({ ...ASKED, options: [QUEUES] }))).toBe(
    'A multi-choice ask needs at least 2 options.',
  )
  expect(refusal(checkAsk({ ...ASKED, recommended: [QUEUES, 'Tickets'] }))).toBe(
    'Each recommended names one of the options, in its words: “Open tickets by queue”, “Agent response times”, “Customer satisfaction scores” or “None of these”.',
  )
})

test('a marker in several options of a multi-choice ask names each of them, beside those recommended names, and nothing is refused', () => {
  const marked = [`${QUEUES} (recommended)`, `${TIMES} [Recommended]`, SCORES]

  expect(value(checkAsk({ ...ASKED, options: marked }))).toMatchObject({
    options: [QUEUES, TIMES, SCORES],
    recommended: [QUEUES, TIMES],
  })
  expect(value(checkAsk({ ...ASKED, options: marked, recommended: SCORES }))?.recommended).toEqual(
    [SCORES, QUEUES, TIMES],
  )
  expect(refusal(checkAsk({ ...ASKED, options: [QUEUES, `${QUEUES} (recommended)`] }))).toBe(
    'A multi-choice ask needs at least 2 options: “Open tickets by queue” is given twice, once marked recommended.',
  )
})

test('a single-choice ask recommends one option: a list of more is refused, saying to give multi, before any marker in its options is weighed', () => {
  const single = { wants: 'single', title: 'Keep it?', options: ['Keep it', 'Drop it'] }
  const marked = ['Keep it (recommended)', 'Drop it']
  const several = 'A single-choice ask recommends one option: give multi to recommend several.'

  expect(refusal(checkAsk({ ...single, recommended: ['Keep it', 'Drop it'] }))).toBe(several)
  expect(refusal(checkEdit(SESSION, { item: 'k3', recommended: ['Keep it', 'Drop it'] }))).toBe(several)
  expect(refusal(checkAsk({ ...single, options: marked, recommended: ['Drop it', 'Keep it'] }))).toBe(several)
  expect(
    refusal(checkEdit(SESSION, { item: 'k3', options: marked, recommended: ['Drop it', 'Keep it'] })),
  ).toBe(several)
  expect(refusal(checkAsk({ ...single, options: marked, recommended: 'Drop it' }))).toBe(
    'Recommend one option: “Keep it” is marked recommended in the options, and recommended says otherwise.',
  )
})

test("what an ask wants is taken as choice, single's old name, on post and on edit", () => {
  expect(value(checkAsk({ ...ASKED, wants: 'choice' }))?.wants).toBe('single')
  expect(value(checkEdit(SESSION, { item: 'k1', wants: 'choice', recommended: QUEUES }))?.changes).toEqual({
    wants: 'single',
    recommended: [QUEUES],
  })
})

test('an edit making a single choice multi keeps its option recommended as a list of one', () => {
  const made = edit('k3', { wants: 'multi' })

  expect(value(checkEdit(SESSION, { item: 'k3', wants: 'multi' }))?.changes).toEqual({ wants: 'multi' })
  expect(askAfter('k3', [T0 + MIN, made])).toMatchObject({ wants: 'multi', recommended: ['Keep it'] })
})

test('an edit making a multi-choice ask single keeps a list of one as its option, and refuses a list of more, saying so', () => {
  expect(value(checkEdit(SESSION, { item: 'k1', wants: 'single', options: [QUEUES, SCORES] }))?.changes).toEqual({
    wants: 'single',
    options: [QUEUES, SCORES],
  })
  expect(
    askAfter('k1', [T0 + MIN, edit('k1', { wants: 'single', options: [QUEUES, SCORES] })]),
  ).toMatchObject({ wants: 'single', recommended: [QUEUES] })
  expect(refusal(checkEdit(SESSION, { item: 'k1', wants: 'single' }))).toBe(
    'A single-choice ask recommends one option, and this one recommends “Open tickets by queue” and “Agent response times”: give recommended as the one to keep, or "" for none.',
  )
  expect(value(checkEdit(SESSION, { item: 'k1', wants: 'single', recommended: TIMES }))?.changes).toEqual({
    wants: 'single',
    recommended: [TIMES],
  })
  expect(value(checkEdit(SESSION, { item: 'k1', wants: 'single', recommended: '' }))?.changes).toEqual({
    wants: 'single',
    recommended: [],
  })
})

test('options an edit removes leave the list recommended, and the edit is told which went and which stay', () => {
  const dropped = (item: string, changes: Changes) =>
    droppedRecommendation(SESSION, { type: 'edit', item, changes } satisfies EditBody)

  expect(askAfter('k1', [T0 + MIN, edit('k1', { options: [TIMES, SCORES, NONE] })])?.recommended).toEqual([
    TIMES,
  ])
  expect(dropped('k1', { options: [TIMES, SCORES, NONE] })).toEqual({ gone: [QUEUES], kept: [TIMES] })
  expect(dropped('k1', { options: [SCORES, NONE] })).toEqual({ gone: [QUEUES, TIMES], kept: [] })
  expect(dropped('k1', { wants: 'yes', yes: 'Go' })).toEqual({ gone: [QUEUES, TIMES], kept: [] })
  expect(dropped('k1', { options: [TIMES, QUEUES] })).toBeUndefined()
  expect(dropped('k1', { options: [SCORES, NONE], recommended: [SCORES] })).toBeUndefined()
})

test("an edit giving a multi-choice ask's recommended, by name or by markers in its options, which replace the list, is told those still offered it leaves out", () => {
  const left = (input: { [key: string]: unknown }) => {
    const checked = checkEdit(SESSION, input)

    return checked.ok ? noLongerRecommended(SESSION, checked.value) : checked.error
  }

  expect(left({ item: 'k1', options: [`${QUEUES} (recommended)`, TIMES, SCORES, NONE] })).toEqual([TIMES])
  expect(left({ item: 'k1', recommended: [SCORES] })).toEqual([QUEUES, TIMES])
  expect(left({ item: 'k1', recommended: '' })).toEqual([QUEUES, TIMES])
  expect(left({ item: 'k1', options: [QUEUES, SCORES, NONE], recommended: SCORES }), 'one gone with its option').toEqual([
    QUEUES,
  ])
  expect(left({ item: 'k1', recommended: [TIMES, SCORES, QUEUES] })).toEqual([])
  expect(left({ item: 'k1', options: [TIMES, QUEUES, SCORES] })).toEqual([])
  expect(left({ item: 'k3', recommended: 'Drop it' }), 'a single choice moves its one').toEqual([])
  expect(left({ item: 'k1', wants: 'single', recommended: SCORES }), 'nor a multi-choice made single').toEqual([])
})

test('a tick fits a multi-choice ask while every option ticked is among its options, one at least, none twice; no other ask takes one', () => {
  const ask = SESSION.items.get('k1') as Ask

  expect(fits(ask, tick(QUEUES, SCORES))).toBe(true)
  expect(fits(ask, { ...tick(QUEUES), note: 'Weekly is enough' })).toBe(true)
  expect(fits(ask, tick())).toBe(false)
  expect(fits(ask, tick(QUEUES, 'Tickets'))).toBe(false)
  expect(fits(ask, tick(QUEUES, QUEUES))).toBe(false)
  expect(fits(ask, { item: 'k1', verdict: 'choose', option: QUEUES })).toBe(false)
  expect(fits(ask, { item: 'k1', verdict: 'explain', ticked: [QUEUES] })).toBe(false)
  expect(fits(SESSION.items.get('k3') as Ask, { ...tick('Keep it'), item: 'k3' })).toBe(false)
})

test('a tick delivered closes its ask, a comment riding as its note or not; a comment alone leaves it replied', () => {
  const sent = (id: string, fields: Omit<ReplyFields, 'item'>): Line[] => [
    [T0 + MIN, reply(id, 'k1', fields.verdict, fields)],
    [T0 + 2 * MIN, delivered(id)],
  ]

  expect(askAfter('k1', ...sent('r1', { verdict: 'tick', ticked: [QUEUES] }))).toMatchObject({
    state: 'closed',
    closedBy: 'answer',
    answer: { id: 'r1', ticked: [QUEUES] },
  })
  expect(
    askAfter('k1', ...sent('r1', { verdict: 'tick', ticked: [QUEUES], note: 'Weekly' }))?.state,
  ).toBe('closed')
  expect(askAfter('k1', ...sent('r1', { verdict: 'comment', note: 'Which runs fastest?' }))?.state).toBe(
    'replied',
  )
})

test('an edit dropping a ticked option, or making the ask want anything else, voids a tick on its way; one keeping them leaves it on its way', () => {
  const ticked: Line = [T0 + MIN, reply('r1', 'k1', 'tick', { ticked: [QUEUES, SCORES] })]
  const voided = (...changes: Changes[]) =>
    askAfter('k1', ticked, ...changes.map((each, i): Line => [T0 + (2 + i) * MIN, edit('k1', each)]))
      .replies[0]?.voided

  expect(voided()).toBeUndefined()
  expect(voided({ options: [SCORES, QUEUES, NONE] })).toBeUndefined()
  expect(voided({ title: 'Choose the nightly reports' })).toBeUndefined()
  expect(voided({ options: [QUEUES, TIMES, NONE] })).toBe('changed')
  expect(voided({ wants: 'single', recommended: [] })).toBe('changed')
  expect(askAfter('k1', ticked).answerOnItsWay?.id).toBe('r1')
})

/** Lee's choice of this option of k3, the single choice. */
const choose = (option?: string): ReplyFields => ({ item: 'k3', verdict: 'choose', option })

test("a choice fits a single-choice ask while its option is one of the ask's options, in their very words", () => {
  const ask = SESSION.items.get('k3') as Ask

  expect(fits(ask, choose('Keep it'))).toBe(true)
  expect(fits(ask, { ...choose('Drop it'), note: 'It crowds the inbox' })).toBe(true)
  expect(fits(ask, choose())).toBe(false)
  expect(fits(ask, choose('Rework it'))).toBe(false)
  expect(fits(ask, choose('keep it'))).toBe(false)
  expect(fits(ask, choose('Keep it (recommended)'))).toBe(false)
})

test('an edit dropping the option chosen voids a choice on its way, and the ask waits on Lee again; one keeping it leaves it on its way', () => {
  const chosen: Line = [T0 + MIN, reply('r1', 'k3', 'choose', { option: 'Drop it' })]
  const after = (changes: Changes) => askAfter('k3', chosen, [T0 + 2 * MIN, edit('k3', changes)])
  const kept = (changes: Changes) => after(changes).answerOnItsWay?.id

  expect(kept({ options: ['Drop it', 'Keep it'] })).toBe('r1')
  expect(kept({ options: ['Keep it', 'Drop it', 'Move it'] })).toBe('r1')
  expect(kept({ title: 'Keep the sidebar?' })).toBe('r1')

  const dropped = after({ options: ['Keep it', 'Move it'] })

  expect(dropped.replies[0]).toMatchObject({
    delivery: 'void',
    voided: 'changed',
    voidedAt: T0 + 2 * MIN,
  })
  expect(dropped.answerOnItsWay).toBeUndefined()
  expect(waitsOnLee(dropped)).toBe(true)
})

test('a choice delivered stands whatever a later edit does to the options: the ask stays closed, the choice its answer', () => {
  const ask = askAfter(
    'k3',
    [T0 + MIN, reply('r1', 'k3', 'choose', { option: 'Drop it' })],
    [T0 + 2 * MIN, delivered('r1')],
    [T0 + 3 * MIN, edit('k3', { options: ['Keep it', 'Move it'] })],
  )

  expect(ask).toMatchObject({
    state: 'closed',
    closedBy: 'answer',
    answer: { id: 'r1', option: 'Drop it' },
  })
  expect(ask.replies[0]).toMatchObject({ delivery: 'delivered' })
  expect(ask.replies[0]?.voided).toBeUndefined()
})

test("Lee's message gives a tick as how many of how many, then each option ticked as a list item, then that it closes the ask", () => {
  expect(boardMessage(SESSION, [tick(QUEUES, SCORES)])?.text).toBe(
    [
      'From the board:',
      '- Choose which reports the nightly export writes → 2 of 4:',
      '  - Open tickets by queue',
      '  - Customer satisfaction scores',
      '  This closes the ask: nothing more to do with it.',
    ].join('\n'),
  )
})

test("a tick's comment goes under its list: quoted on its line where it is one line, fenced under it where it is several", () => {
  expect(boardMessage(SESSION, [{ ...tick(NONE), note: 'Nothing runs at night yet' }])?.text).toBe(
    [
      'From the board:',
      '- Choose which reports the nightly export writes → 1 of 4:',
      '  - None of these',
      '  with a comment: “Nothing runs at night yet”',
    ].join('\n') + CLOSES,
  )
  expect(boardMessage(SESSION, [{ ...tick(TIMES), note: 'Median\nand p95' }])?.text).toBe(
    [
      'From the board:',
      '- Choose which reports the nightly export writes → 1 of 4:',
      '  - Agent response times',
      '  with a comment:',
      '  ```',
      '  Median',
      '  and p95',
      '  ```',
    ].join('\n') + CLOSES,
  )
})

test('on the board a tick is an arrow and its options joined, its comment after by its first line', () => {
  const ask = SESSION.items.get('k1') as Ask

  expect(answerOf(ask, tick(QUEUES, SCORES))).toBe(
    '→ Open tickets by queue, Customer satisfaction scores',
  )
  expect(answerOf(ask, { ...tick(QUEUES), note: 'Weekly\nis enough' })).toBe(
    '→ Open tickets by queue, with a comment: “Weekly”',
  )
})

test("a tick on its way after Claude reorders the options still fits, and reads in the ask's order of them now, in Lee's message and on the board", () => {
  const reorder = edit('k1', { options: [SCORES, NONE, TIMES, QUEUES] })
  const reordered = fold({ logs: { [W1]: file(...POSTED, [T0 + MIN, reorder]) } })
  const ask = reordered.items.get('k1') as Ask

  expect(fits(ask, tick(QUEUES, SCORES))).toBe(true)
  expect(boardMessage(reordered, [tick(QUEUES, SCORES)])?.text).toBe(
    [
      'From the board:',
      '- Choose which reports the nightly export writes → 2 of 4:',
      '  - Customer satisfaction scores',
      '  - Open tickets by queue',
    ].join('\n') + CLOSES,
  )
  expect(answerOf(ask, tick(QUEUES, SCORES))).toBe(
    '→ Customer satisfaction scores, Open tickets by queue',
  )
})

test("Claude's board text says a multi-choice ask wants any of its options, a single choice one of them, the options and those recommended each joined by bars", () => {
  const text = boardText(SESSION)

  expect(text).toContain(
    '- k1 wants any of its options, waiting on the user: Choose which reports the nightly export writes; options: Open tickets by queue | Agent response times | Customer satisfaction scores | None of these; recommended: Open tickets by queue | Agent response times\n',
  )
  expect(text).toContain(
    '- k3 wants one of its options, waiting on the user: Keep the sidebar, or drop it?; options: Keep it | Drop it; recommended: Keep it\n',
  )
})

test("the CLI's answer ticks a multi-choice ask's options, one --tick each, in the ask's order of them, matched as an option is", () => {
  expect(value(checkAnswer(SESSION, { ask: 'k1', tick: [SCORES, `${QUEUES} (recommended)`], wants: 'multi' }))).toEqual({
    type: 'reply',
    item: 'k1',
    verdict: 'tick',
    ticked: [QUEUES, SCORES],
  })
  expect(value(checkAnswer(SESSION, { ask: 'k1', ignore: true, wants: 'multi' }))?.verdict).toBe('ignore')
})

test("the CLI's answer refuses a multi-choice ask's words, no tick, a tick naming no option or one given twice, and a tick on any other ask", () => {
  const refused = (fields: { [key: string]: unknown }) => refusal(checkAnswer(SESSION, fields))

  expect(refused({ ask: 'k1', answer: QUEUES })).toBe('k1 wants any of its options: give each as --tick.')
  expect(refused({ ask: 'k1' })).toBe('k1 wants any of its options: give each as --tick.')
  expect(refused({ ask: 'k1', tick: [QUEUES], answer: TIMES })).toBe(
    'k1 wants any of its options: give each as --tick.',
  )
  expect(refused({ ask: 'k1', tick: [QUEUES, 'Tickets'] })).toBe(
    'k1 wants any of its options: answer it with any of “Open tickets by queue” (recommended), “Agent response times” (recommended), “Customer satisfaction scores” or “None of these”, each as --tick.',
  )
  expect(refused({ ask: 'k1', tick: [QUEUES, `${QUEUES} (recommended)`] })).toBe(
    'k1 wants any of its options, each ticked once: “Open tickets by queue” is ticked twice.',
  )
  expect(refused({ ask: 'k3', tick: ['Keep it'] })).toBe(
    'k3 wants one of its options, not ticks: answer it with “Keep it” (recommended) or “Drop it”.',
  )
  expect(refused({ ask: 'k4', tick: ['Go'] })).toBe(
    'k4 wants a yes, not ticks: answer it with “Go”.',
  )
  expect(refused({ ask: 'k3', answer: 'Keep' })).toBe(
    'k3 wants one of its options: answer it with “Keep it” (recommended) or “Drop it”.',
  )

  const words = fold({ logs: { [W1]: file([T0, wordsAsk('k5', 'Paste the export log')]) } })

  expect(refusal(checkAnswer(words, { ask: 'k5', tick: ['Done'] }))).toBe(
    'k5 wants words, not ticks: give them after its id.',
  )
  expect(refused({ ask: 'k1', tick: [QUEUES], ignore: true })).toBe(
    'Give an answer or --ignore, not both.',
  )
  expect(refusal(checkExplain(SESSION, { ask: 'k1', tick: [QUEUES], explain: true }))).toBe(
    'Give an answer or --explain, not both.',
  )
})

test("the CLI's answer is refused where the ask wants other than --wants gives, choice taken as single", () => {
  const refused = (fields: { [key: string]: unknown }) => refusal(checkAnswer(SESSION, fields))

  expect(refused({ ask: 'k1', tick: [QUEUES], wants: 'single' })).toBe(
    'k1 now wants any of its options, not one of its options: look at it again.',
  )
  expect(refused({ ask: 'k3', answer: 'Keep it', wants: 'multi' })).toBe(
    'k3 now wants one of its options, not any of its options: look at it again.',
  )
  expect(value(checkAnswer(SESSION, { ask: 'k3', answer: 'Keep it', wants: 'choice' }))?.option).toBe(
    'Keep it',
  )
})

test('sitrep ask posts a multi-choice ask, --recommended once for each, and takes choice as single; a single choice given several is refused', async () => {
  const t = terminal()
  const paths = t.seed(META)
  const session = ['--session', META.id]
  const options = OPTIONS.flatMap(option => ['--option', option])

  await t.run('ask', TITLE, '--wants', 'multi', ...options, '--recommended', QUEUES, '--recommended', TIMES, ...session)
  await t.run('ask', 'Keep it?', '--wants', 'choice', '--option', 'Keep it', '--option', 'Drop it', ...session)

  const refused = await t.run(
    'ask',
    'Keep it?',
    '--wants',
    'single',
    '--option',
    'Keep it',
    '--option',
    'Drop it',
    '--recommended',
    'Keep it',
    '--recommended',
    'Drop it',
    ...session,
  )
  const [multi, single] = t.text(paths.log(WRITER)).split('\n').map(line => (line === '' ? {} : JSON.parse(line)))

  expect(multi).toMatchObject({ wants: 'multi', options: OPTIONS, recommended: [QUEUES, TIMES] })
  expect(single).toMatchObject({ wants: 'choice', options: ['Keep it', 'Drop it'] })
  expect(refused.err).toBe(
    'sitrep: A single-choice ask recommends one option: give multi to recommend several.\n',
  )
})

test("sitrep answer --tick writes a tick into the session's inbox, the options in the ask's order", async () => {
  const t = terminal()
  const paths = t.seed(META, { lines: POSTED })

  expect(
    (await t.run('answer', 'k1', '--tick', SCORES, '--tick', QUEUES, '--wants', 'multi', '--session', META.id)).exit,
  ).toBe(0)
  expect(parseEntries(t.text(paths.letters(WRITER)))).toMatchObject([
    { type: 'reply', id: FIRST_ID, item: 'k1', verdict: 'tick', ticked: [QUEUES, SCORES] },
  ])
  expect((await t.run('answer', 'k4', '--tick', 'Go', '--session', META.id)).err).toBe(
    'sitrep: k4 wants a yes, not ticks: answer it with “Go”.\n',
  )
})

test("board --json gives a multi-choice ask's wants as multi and its recommended as a list, empty where none; a single choice's as single and text", async () => {
  const t = terminal()

  t.seed(META, { lines: POSTED })

  const json = JSON.parse((await t.run('board', '--json', '--session', META.id)).out) as {
    asks: { id: string; wants: string; options: string[]; recommended: unknown }[]
  }

  expect(json.asks.map(({ id, wants, options, recommended }) => [id, wants, options, recommended])).toEqual([
    ['k1', 'multi', OPTIONS, [QUEUES, TIMES]],
    ['k2', 'multi', ['Inbox', 'Settings'], []],
    ['k3', 'single', ['Keep it', 'Drop it'], 'Keep it'],
    ['k4', 'yes', [], null],
  ])
})

/** Where Lee's replies to k1, k3 and k4 go, as Ready to send names them. */
const K1 = { project: PROJECT.key, session: META.id, item: 'k1' }
const K3 = { ...K1, item: 'k3' }
const K4 = { ...K1, item: 'k4' }

/** The ask a queued reply answers, as the board reads the session. */
const itemOf = (reply: Pick<SitrepQueued, 'item'>) => SESSION.items.get(reply.item)

/** A send of Lee's in flight carrying a tick of k1. */
const CARRYING: SitrepInFlight = {
  ...K1,
  source: 'send',
  writer: W1,
  text: '',
  replies: [{ type: 'reply', id: 'r1', item: 'k1', verdict: 'tick', ticked: [QUEUES] }],
  claimedAt: T0,
  isHeld: true,
  isTaken: false,
}

test("a press ticks an option into the tick queued on its ask, or unticks it, in place, in the ask's order of its options; the first queues it, the last unticked takes it out, its note with it", () => {
  const first = ticking([{ ...K4, verdict: 'yes' }], K1, SCORES, OPTIONS)
  const more = ticking(ticking(first, K1, NONE, OPTIONS), K1, QUEUES, OPTIONS)

  expect(first).toEqual([{ ...K4, verdict: 'yes' }, { ...K1, verdict: 'tick', ticked: [SCORES] }])
  expect(more[1]).toEqual({ ...K1, verdict: 'tick', ticked: [QUEUES, SCORES, NONE] })

  const noted = [{ ...K1, verdict: 'tick' as const, ticked: [SCORES], note: 'Weekly' }]

  expect(ticking(noted, K1, TIMES, OPTIONS)).toEqual([{ ...noted[0], ticked: [TIMES, SCORES] }])
  expect(ticking(noted, K1, SCORES, OPTIONS)).toEqual([])
})

test('a press on an ask whose queued tick names none of the options offered now, or holding a comment, starts a tick afresh, keeping the comment as its note', () => {
  const stale = [{ ...K1, verdict: 'tick' as const, ticked: ['Gone'], note: 'Weekly' }]
  const bare = [{ ...K1, verdict: 'tick' as const, ticked: ['Gone'] }]
  const comment = [{ ...K1, verdict: 'comment' as const, note: 'Why four?' }]

  expect(ticking(stale, K1, TIMES, OPTIONS)).toEqual([
    { ...K1, verdict: 'tick', ticked: [TIMES], note: 'Weekly' },
  ])
  expect(ticking(bare, K1, TIMES, OPTIONS)).toEqual([{ ...K1, verdict: 'tick', ticked: [TIMES] }])
  expect(ticking(comment, K1, TIMES, OPTIONS)).toEqual([
    { ...K1, verdict: 'tick', ticked: [TIMES], note: 'Why four?' },
  ])
})

test("an edit to a multi-choice ask's options keeps a queued tick's ticks on those still there, in their new order; one left with none is taken out, unless it carries a comment, which keeps it queued as it was", () => {
  const queued = [{ ...K1, verdict: 'tick' as const, ticked: [QUEUES, SCORES], note: 'Weekly' }]
  const bare = [{ ...K1, verdict: 'tick' as const, ticked: [QUEUES, SCORES] }]
  const edited = (options: string[]) => (): Ask => ({ ...(itemOf(K1) as Ask), options })

  expect(settlingTicks(queued, [], edited([SCORES, 'Backlog age', QUEUES]))).toEqual([
    { ...queued[0], ticked: [SCORES, QUEUES] },
  ])
  expect(settlingTicks(queued, [], edited([TIMES, SCORES]))).toEqual([
    { ...queued[0], ticked: [SCORES] },
  ])
  expect(settlingTicks(bare, [], edited([TIMES, 'Backlog age']))).toEqual([])
  expect(settlingTicks(queued, [], edited([TIMES, 'Backlog age']))).toEqual(queued)
})

test('settling leaves a tick a send carries as it is, and one on an ask not read or no longer multi, and every other reply', () => {
  const tick = { ...K1, verdict: 'tick' as const, ticked: ['Gone'] }
  const onSingle = { ...tick, item: 'k3' }
  const others = [
    { ...K3, verdict: 'choose' as const, option: 'Keep it' },
    { ...K4, verdict: 'yes' as const },
  ]

  expect(settlingTicks([tick], [CARRYING], itemOf)).toEqual([tick])
  expect(settlingTicks([tick], [], () => undefined)).toEqual([tick])
  expect(settlingTicks([onSingle], [], itemOf)).toEqual([onSingle])
  expect(settlingTicks(others, [], itemOf)).toEqual(others)
})
