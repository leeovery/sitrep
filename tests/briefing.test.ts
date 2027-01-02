/**
 * A briefing as core folds and checks it: posted, answered by Lee each of
 * his three ways, closed by Claude, edited and brought back; what each check
 * takes and refuses; and the message Lee's Brief me goes in as. What counts
 * of one is briefing-counts.test.ts's.
 */
import { expect, test } from './kit'
import {
  boardMessage,
  checkBriefing,
  checkBriefingAnswer,
  checkBriefingIn,
  checkBringBack,
  checkEdit,
  checkFinish,
  checkParkedIn,
  checkPutAway,
  checkReopen,
  checkResolve,
  closedByLee,
  parseEntries,
  spokenTo,
  toDeliver,
  VERSION,
  waitsOnLee,
  type Session,
} from '../core'
import { briefMe, CLI, LANDED, MIN, PLUGIN_VERSION, REF, SENDER, T0, W1, W2 } from './data'
import {
  beat,
  briefed,
  briefing,
  delivered,
  drop,
  file,
  finish,
  fold,
  markSeen,
  park,
  reopen,
  reply,
  resolve,
  yesAsk,
  type Line,
} from './lines'

const AT = T0 + MIN

/** The session's one briefing. */
const only = (session: Session) => {
  const [first, ...more] = session.briefings

  if (first === undefined || more.length > 0) {
    throw new Error('the session holds other than one briefing')
  }

  return first
}

/** Lee's Brief me, in the inbox. */
const BRIEF_ME: Line = [AT, reply('r1', 'b1', 'brief')]

/** An edit of the briefing. */
const edit = (changes: object): Line[1] => ({ type: 'edit', item: 'b1', changes })

test('a briefing posted waits on Lee: among the briefings, in the order posted, and never an ask or a parked item', () => {
  const session = briefed([
    [AT, yesAsk('k1', 'Review round 1')],
    [AT, park('p1', 'A dark theme')],
    [AT, briefing('b2', 'Import dry run landed', 'PR #82')],
  ])

  expect(session.briefings).toMatchObject([
    { type: 'briefing', id: 'b1', title: LANDED, ref: REF, state: 'waiting', at: T0, by: W1 },
    { id: 'b2', title: 'Import dry run landed', ref: 'PR #82', state: 'waiting' },
  ])
  expect(session.briefings.every(waitsOnLee)).toBe(true)
  expect(session.asks.map(ask => ask.id)).toEqual(['k1'])
  expect(session.parked.map(each => each.id)).toEqual(['p1'])
})

test("a briefing's two lines are written at the format's version as it stood, 1, and one with no title or no ref is no line", () => {
  const text = file([T0, briefing('b1', LANDED)], [AT, markSeen('b1')])
  const torn = text.replace(`,"ref":"${REF}"`, '')

  expect(VERSION).toBe(1)
  expect(parseEntries(text).map(line => [line.v, line.type])).toEqual([
    [1, 'briefing'],
    [1, 'seen'],
  ])
  expect(parseEntries(torn).map(line => line.type)).toEqual(['seen'])
})

test("Lee's Brief me is its answer: on its way it waits on Lee no more and bars a second; delivered, the briefing is briefed", () => {
  const onItsWay = only(briefed([], [BRIEF_ME, [AT + 1, reply('r2', 'b1', 'brief')]]))
  const given = only(briefed([BRIEF_ME, [AT + MIN, delivered('r1')]]))

  expect(onItsWay).toMatchObject({ state: 'waiting', answerOnItsWay: { id: 'r1' } })
  expect(waitsOnLee(onItsWay)).toBe(false)
  expect(onItsWay.replies.map(each => each.voided)).toEqual([undefined, 'answered'])
  expect(given).toMatchObject({
    state: 'briefed',
    closedBy: 'answer',
    closedAt: AT + MIN,
    answer: { id: 'r1', verdict: 'brief' },
  })
})

test('Seen it and Ignore close a briefing at once, each saying which, and the first close stands', () => {
  const seen = only(briefed([[AT, markSeen('b1')], [AT + 1, drop('b1')]]))
  const ignored = only(briefed([[AT, drop('b1')], [AT + 1, markSeen('b1')]]))
  const given = only(briefed([BRIEF_ME, [AT, delivered('r1')], [AT + 1, markSeen('b1')]]))

  expect(seen).toMatchObject({ state: 'seen', closedBy: 'seen', closedAt: AT })
  expect(ignored).toMatchObject({ state: 'ignored', closedBy: 'drop', closedAt: AT })
  expect(given).toMatchObject({ state: 'briefed', closedBy: 'answer' })
})

test("Claude's resolve closes a briefing with its reason; one after Lee closed it leaves it as Lee did", () => {
  const closed = only(briefed([[AT, resolve('b1', 'Given in the chat')]]))
  const seen = only(briefed([[AT, markSeen('b1')], [AT + 1, resolve('b1')]]))

  expect(closed).toMatchObject({
    state: 'closed',
    closedBy: 'claude',
    reason: 'Given in the chat',
  })
  expect(seen).toMatchObject({ state: 'seen', closedBy: 'seen', alsoResolvedAt: AT + 1 })
})

test('a Seen it marks nothing but a briefing: an ask and a parked item it names stand as they were', () => {
  const session = briefed([
    [T0, yesAsk('k1', 'Review round 1')],
    [T0, park('p1', 'A dark theme')],
    [AT, markSeen('k1')],
    [AT, markSeen('p1')],
    [AT, markSeen('zz')],
  ])

  expect(session.asks[0]?.state).toBe('waiting')
  expect(session.parked[0]?.state).toBe('parked')
  expect(only(session).state).toBe('waiting')
})

test("whatever closes a briefing, or finishes its session, voids a Brief me on its way, saying why", () => {
  const voidedBy = (line: Line[1]) => only(briefed([[AT + 1, line]], [BRIEF_ME])).replies[0]?.voided

  expect(voidedBy(markSeen('b1'))).toBe('seen')
  expect(voidedBy(drop('b1'))).toBe('dropped')
  expect(voidedBy(resolve('b1'))).toBe('resolved')
  expect(voidedBy(finish('lee'))).toBe('finished')
})

test('a briefing takes a bare Brief me and no other reply, and nothing else takes a Brief me', () => {
  const session = briefed(
    [
      [T0, yesAsk('k1', 'Review round 1')],
      [T0, park('p1', 'A dark theme')],
    ],
    [
      [AT, reply('r1', 'b1', 'yes')],
      [AT, reply('r2', 'b1', 'comment', { note: 'Which page?' })],
      [AT, reply('r3', 'b1', 'explain')],
      [AT, reply('r4', 'b1', 'pickup')],
      [AT, reply('r5', 'b1', 'brief', { note: 'In short' })],
      [AT, reply('r6', 'k1', 'brief')],
      [AT, reply('r7', 'p1', 'brief')],
    ],
  )

  expect(session.replies.map(each => each.voided)).toEqual(Array(7).fill('changed'))
  expect(only(session).state).toBe('waiting')
})

test("Claude's edit rewords a briefing and where its detail is, and leaves Lee's Brief me on its way", () => {
  const edited = only(
    briefed([[AT + 1, edit({ title: 'Both load tests landed', ref: 'docs/both.md', where: 'Paper' })]], [BRIEF_ME]),
  )

  expect(edited).toMatchObject({
    title: 'Both load tests landed',
    ref: 'docs/both.md',
    answerOnItsWay: { id: 'r1' },
  })
  expect('where' in edited).toBe(false)
})

test('an empty title or ref in a line changes nothing: an edit keeps the words it would blank, giving what else it does, and a briefing posted without one is none', () => {
  const before = only(briefed())
  const blanked = only(briefed([[AT, edit({ title: '', ref: '' })]]))
  const half = only(briefed([[AT, edit({ title: '', ref: 'docs/both.md' })]]))
  const posted = briefed([
    [AT, briefing('b2', '')],
    [AT, briefing('b3', 'Import dry run landed', '')],
  ])

  expect(blanked).toEqual(before)
  expect(half).toMatchObject({ title: LANDED, ref: 'docs/both.md' })
  expect(posted.briefings.map(each => each.id)).toEqual(['b1'])
})

test('a briefing reopened waits on Lee as before, however it closed, the Brief me that closed it history', () => {
  const ways: Line[][] = [
    [[AT, markSeen('b1')]],
    [[AT, drop('b1')]],
    [[AT, resolve('b1')]],
    [BRIEF_ME, [AT, delivered('r1')]],
  ]

  for (const closing of ways) {
    const reopened = only(briefed([...closing, [AT + MIN, reopen('b1', 'Asked again')]]))

    expect(reopened).toMatchObject({ state: 'waiting', openedAt: AT + MIN, reason: 'Asked again' })
    expect([reopened.closedAt, reopened.closedBy, reopened.answer]).toEqual([
      undefined,
      undefined,
      undefined,
    ])
    expect(waitsOnLee(reopened)).toBe(true)
    expect(reopened.replies.every(each => each.isHistory)).toBe(true)
  }
})

test("a Brief me closes a briefing with no reason of Claude's left on it from an edit or a reopen before", () => {
  const ways: Line[][] = [
    [[AT, { type: 'edit', item: 'b1', changes: { ref: 'PR #82' }, reason: 'Moved' }]],
    [[AT, markSeen('b1')], [AT, reopen('b1', 'Asked again')]],
  ]

  for (const before of ways) {
    expect(only(briefed(before)).reason).toBeDefined()
    expect(
      only(briefed([...before, [AT + 1, reply('r1', 'b1', 'brief')], [AT + 2, delivered('r1')]])),
    ).toMatchObject({ state: 'briefed', closedBy: 'answer', reason: undefined })
  }
})

test("every line about a briefing moves its session's time, its drop and its Seen it among them; a parked item's drop still doesn't", () => {
  const updated = (...lines: Line[]) => briefed(lines).updatedAt
  const later = T0 + 5 * MIN

  expect(updated([later, briefing('b2', 'Import dry run landed')])).toBe(later)
  expect(updated([later, markSeen('b1')])).toBe(later)
  expect(updated([later, drop('b1')])).toBe(later)
  expect(updated([AT, reply('r1', 'b1', 'brief')], [later, delivered('r1')])).toBe(later)
  expect(updated([later, drop('p1')], [T0, park('p1', 'A dark theme')])).toBe(T0)
  expect(updated([later, drop('zz')]), 'a drop naming nothing').toBe(T0)
})

test("Lee's Brief me goes in as the board's words, then what Claude is asked: to give it from its ref, and that it is closed", () => {
  const session = fold(
    {
      logs: { [W1]: file([T0, briefing('b1', LANDED)]) },
      inbox: { [SENDER]: file(BRIEF_ME) },
      presence: { [W1]: beat(W1, { attachedAt: T0, seenAt: AT }) },
    },
    AT,
  )

  expect(boardMessage(session, toDeliver(session, W1))?.text).toBe(briefMe())
})

test('a briefing is posted with a title and a ref, each on one line; without either it is refused, naming it', () => {
  expect(checkBriefing({ title: ' Load test\nresults landed ', ref: ' docs/load-test.md' })).toEqual({
    ok: true,
    value: { type: 'briefing', title: LANDED, ref: REF },
  })
  expect(checkBriefing({ title: ' ', ref: REF })).toEqual({
    ok: false,
    error: 'A briefing needs a title: one line naming what landed.',
  })
  expect(checkBriefing({ title: LANDED, ref: '' })).toEqual({
    ok: false,
    error: 'A briefing needs a ref: where its detail is written down.',
  })
})

test("a briefing's title is held to the voice an ask's is: Claude is named, never I", () => {
  const spoken = (title: string) => spokenTo(checkBriefing({ title, ref: REF }))

  expect(spoken('Claude ran the load tests').ok).toBe(true)
  expect(spoken('I ran the load tests')).toMatchObject({
    ok: false,
    error: expect.stringContaining('A briefing speaks to the user'),
  })
})

test('an edit gives a briefing a title or a ref, neither of them empty, and nothing else', () => {
  const session = briefed()

  expect(checkEdit(session, { item: 'b1', title: 'Both landed', ref: 'docs/both.md' })).toMatchObject({
    ok: true,
    value: { changes: { title: 'Both landed', ref: 'docs/both.md' } },
  })
  expect(checkEdit(session, { item: 'b1', title: ' ' }).ok).toBe(false)
  expect(checkEdit(session, { item: 'b1', ref: '' }).ok).toBe(false)
  expect(checkEdit(session, { item: 'b1', where: 'Paper' })).toEqual({
    ok: false,
    error: 'An edit to a briefing changes title or text, ref; not where.',
  })
})

test("a briefing's title stops at what landed: a colon, a semicolon or a spaced dash running on is refused, posted or edited; one inside a word or a time is no break", () => {
  const breaks = [
    'Import timings landed: linear',
    'Import timings landed; linear',
    'Import timings landed – linear',
    'Import timings landed — linear',
    'Import timings landed - linear',
    'Import timings landed -- linear',
  ]
  const whole = [
    'The 10:30 import run landed',
    'core:main can\'t build',
    'Re-run load-test results landed',
    'Timings for 2–4 workers landed',
    'Import timings landed, both runs',
  ]
  const isTaken = (title: string) => [
    checkBriefing({ title, ref: REF }).ok,
    checkEdit(briefed(), { item: 'b1', title }).ok,
  ]

  for (const title of breaks) {
    expect(isTaken(title), title).toEqual([false, false])
  }

  for (const title of whole) {
    expect(isTaken(title), title).toEqual([true, true])
  }
})

test("a line already written keeps its title, run on or not, and its ref can still be edited", () => {
  const title = 'Import timings landed: linear'
  const session = briefed([[AT, briefing('b2', title)]])

  expect(session.briefings.map(each => each.title)).toContain(title)
  expect(checkEdit(session, { item: 'b2', ref: 'docs/both.md' }).ok).toBe(true)
})

test('an edit of a briefing closed is refused, saying how it closed; one a Brief me is on its way to still takes it', () => {
  const fields = { item: 'b1', title: 'Both landed' }
  const ways: [session: Session, how: string][] = [
    [briefed([[AT, markSeen('b1')]]), 'the user marked it seen already'],
    [briefed([[AT, drop('b1')]]), 'the user ignored it already'],
    [briefed([BRIEF_ME, [AT, delivered('r1')]]), 'the user took it up already'],
    [briefed([[AT, resolve('b1')]]), 'Claude closed it already'],
  ]

  for (const [session, how] of ways) {
    expect(checkEdit(session, fields), how).toEqual({
      ok: false,
      error: `b1 is a closed briefing, so new words on it would go unread: ${how}. Post further news as a new briefing.`,
    })
  }

  expect(checkEdit(briefed([], [BRIEF_ME]), fields).ok).toBe(true)
})

test("another session's Claude can't act on a briefing, as it can't on an ask", () => {
  expect(checkParkedIn(briefed(), { item: 'b1' })).toMatchObject({
    ok: false,
    error: expect.stringContaining('b1 is a briefing of Help desk redesign'),
  })
})

test("Claude's resolve of a briefing Lee closed passes as Lee's own close, each way he closes one; one Claude closed is refused", () => {
  const seen = briefed([[AT, markSeen('b1')]])
  const ignored = briefed([[AT, drop('b1')]])
  const given = briefed([BRIEF_ME, [AT, delivered('r1')]])
  const closed = briefed([[AT, resolve('b1')]])

  expect([seen, ignored, given].map(each => closedByLee(each, { item: 'b1' })?.id)).toEqual([
    'b1',
    'b1',
    'b1',
  ])
  expect(closedByLee(closed, { item: 'b1' })).toBeUndefined()
  expect(checkResolve(closed, { item: 'b1' })).toEqual({ ok: false, error: 'b1 is already closed.' })
})

test('each answer writes its own line: Brief me a reply, Seen it its own, Ignore the drop a parked item takes', () => {
  const answered = (fields: object) => checkBriefingAnswer(briefed(), { ask: 'b1', ...fields })

  expect(answered({ brief: true })).toEqual({
    ok: true,
    value: { type: 'reply', item: 'b1', verdict: 'brief' },
  })
  expect(answered({ seen: true })).toEqual({ ok: true, value: { type: 'seen', item: 'b1' } })
  expect(answered({ ignore: true })).toEqual({ ok: true, value: { type: 'drop', item: 'b1' } })
})

test('an answer to a briefing is one of the three alone', () => {
  const ONE = 'b1 is a briefing: answer it with one of --brief, --seen and --ignore.'
  const errors = [
    {},
    { brief: true, seen: true },
    { seen: true, ignore: true },
    { answer: 'Yes' },
    { ignore: true, answer: 'Yes' },
    { brief: true, tick: ['A'] },
    { explain: true },
    { seen: true, wants: 'yes' },
  ].map(fields => checkBriefingAnswer(briefed(), { ask: 'b1', ...fields }))

  expect(errors).toEqual(errors.map(() => ({ ok: false, error: ONE })))
})

test('each answer is refused on an item that is no briefing, in a finished session, and on a briefing closed, saying how', () => {
  const refused = (session: Session, ask = 'b1') => {
    const checked = checkBriefingAnswer(session, { ask, seen: true })

    return checked.ok ? undefined : checked.error
  }

  expect(refused(briefed([[AT, yesAsk('k1', 'Review round 1')]]), 'k1')).toBe(
    'k1 is an ask, not a briefing.',
  )
  expect(refused(briefed([[AT, park('p1', 'A dark theme')]]), 'p1')).toBe(
    'p1 is a parked item, not a briefing.',
  )
  expect(refused(briefed(), 'zz')).toBe('There is no item zz on this board.')
  expect(refused(briefed([[AT, finish('lee')]]))).toBe(
    'This session is finished: its briefings wait on you no more.',
  )
  expect(refused(briefed([[AT, markSeen('b1')]]))).toBe('You marked that briefing seen already.')
  expect(refused(briefed([[AT, drop('b1')]]))).toBe('You ignored that briefing already.')
  expect(refused(briefed([[AT, resolve('b1')]]))).toBe('Claude closed that briefing already.')
  expect(refused(briefed([BRIEF_ME, [AT, delivered('r1')]]))).toBe(
    'Claude has your Brief me for that briefing already.',
  )
})

test('while a Brief me is on its way every answer is refused, a Seen it and an Ignore among them', () => {
  const answers = [{ brief: true }, { seen: true }, { ignore: true }].map(fields =>
    checkBriefingAnswer(briefed([], [BRIEF_ME]), { ask: 'b1', ...fields }),
  )

  expect(answers).toEqual(
    answers.map(() => ({
      ok: false,
      error: 'Your Brief me for that briefing is on its way to Claude already.',
    })),
  )
})

test("a Brief me is refused while the window that would deliver it runs an older sitrep, in the explain's words; a Seen it and an Ignore go through", () => {
  const onVersion = (version: string) =>
    fold(
      {
        logs: { [W1]: file([T0, briefing('b1', LANDED)]) },
        presence: { [W1]: beat(W1, { attachedAt: T0, seenAt: AT, version }) },
      },
      AT,
    )
  const answer = (version: string, fields: object) =>
    checkBriefingAnswer(onVersion(version), { ask: 'b1', ...fields }, PLUGIN_VERSION)

  expect(answer('0.1.0', { brief: true })).toEqual({
    ok: false,
    error:
      'A window holding this session runs an older sitrep: run /reload-plugins in it first.',
  })
  expect(answer('0.1.0', { seen: true }).ok).toBe(true)
  expect(answer('0.1.0', { ignore: true }).ok).toBe(true)
  expect(answer(PLUGIN_VERSION, { brief: true }).ok).toBe(true)
})

/** Each way a briefing closes, by the lines that close it. */
const CLOSINGS: readonly [how: string, closing: readonly Line[]][] = [
  ['briefed', [BRIEF_ME, [AT, delivered('r1')]]],
  ['seen', [[AT, markSeen('b1')]]],
  ['ignored', [[AT, drop('b1')]]],
  ['closed by Claude', [[AT, resolve('b1', 'Given in the chat')]]],
]

for (const [how, closing] of CLOSINGS) {
  test(`Lee brings back a briefing ${how} by a reopen in his own file: it waits on him from then, with no reason left on it, and his next Brief me closes it`, () => {
    const closed = briefed(closing)
    const back = (...after: Line[]) =>
      only(
        fold({
          logs: {
            [W1]: file([T0, briefing('b1', LANDED)], ...closing),
            [CLI]: file([AT + MIN, reopen('b1')], ...after),
          },
        }),
      )

    expect(only(closed).state).not.toBe('waiting')
    expect(checkBringBack(closed, 'b1')).toEqual({
      ok: true,
      value: { type: 'reopen', item: 'b1' },
    })
    expect(back()).toMatchObject({ state: 'waiting', openedAt: AT + MIN, reason: undefined })
    expect(waitsOnLee(back())).toBe(true)
    expect(
      back([AT + 2 * MIN, reply('r2', 'b1', 'brief')], [AT + 3 * MIN, delivered('r2')]),
    ).toMatchObject({ state: 'briefed', answer: { id: 'r2' }, closedAt: AT + 3 * MIN })
  })
}

test('nothing of a briefing closed before closes it once brought back: a mark of its old Brief me arriving late, twice or after another window resolved it, or a second Brief me barred by the first', () => {
  const late = [AT + 3, delivered('r1')] satisfies Line
  const back = [AT + 2, reopen('b1')] satisfies Line
  const ways: [how: string, here: Line[], there: Line[], inbox: Line[]][] = [
    ['marked again by another window', [BRIEF_ME, [AT, delivered('r1')], back], [late], []],
    ['resolved by another window, then marked', [back, late], [[AT + 1, resolve('b1')]], [BRIEF_ME]],
    [
      'two Brief mes, the barred one marked late',
      [[AT + 1, delivered('r1')], back],
      [[AT + 3, delivered('r2')]],
      [BRIEF_ME, [AT, reply('r2', 'b1', 'brief')]],
    ],
  ]

  for (const [how, here, there, inbox] of ways) {
    const session = fold({
      logs: { [W1]: file([T0, briefing('b1', LANDED)], ...here), [W2]: file(...there) },
      inbox: inbox.length === 0 ? {} : { [SENDER]: file(...inbox) },
    })

    expect(only(session), how).toMatchObject({ state: 'waiting', openedAt: AT + 2 })
    expect(waitsOnLee(only(session)), how).toBe(true)
    expect(checkBriefingAnswer(session, { ask: 'b1', brief: true }).ok, how).toBe(true)
  }
})

test('brought back from two windows at once it waits once, and a Brief me sent between the two stays on its way', () => {
  const back = (...there: Line[]) =>
    only(
      fold({
        logs: {
          [W1]: file([T0, briefing('b1', LANDED)], [AT, resolve('b1')], [AT + 1, reopen('b1')]),
          [W2]: file([AT + 3, reopen('b1')], ...there),
        },
        inbox: { [SENDER]: file([AT + 2, reply('r1', 'b1', 'brief')]) },
      }),
    )

  expect(back()).toMatchObject({ state: 'waiting', answerOnItsWay: { id: 'r1' } })
  expect(back([AT + 4, delivered('r1')]).state).toBe('briefed')
})

test('the board puts a briefing away as seen or ignored by the line the CLI writes, refused as the CLI refuses it, in words that follow the press', () => {
  const put = (session: Session, id = 'b1') =>
    (['seen', 'ignore'] as const).map(as => {
      const checked = checkPutAway(session, id, as)

      return checked.ok ? checked.value : checked.error
    })
  const twice = (why: string) => [why, why]

  expect(put(briefed())).toEqual([
    { type: 'seen', item: 'b1' },
    { type: 'drop', item: 'b1' },
  ])
  expect(put(briefed([], [BRIEF_ME]))).toEqual(
    twice('your Brief me for it is on its way to Claude.'),
  )
  expect(put(briefed([BRIEF_ME, [AT, delivered('r1')]]))).toEqual(
    twice('Claude has your Brief me for it already.'),
  )
  expect(put(briefed([[AT, markSeen('b1')]]))).toEqual(twice('you marked it seen already.'))
  expect(put(briefed([[AT, drop('b1')]]))).toEqual(twice('you ignored it already.'))
  expect(put(briefed([[AT, resolve('b1')]]))).toEqual(twice('Claude closed it already.'))
  expect(put(briefed([[AT, finish('claude')]]))).toEqual(twice('its session is finished.'))
  expect(put(briefed([[AT, park('p1', 'A dark theme')]]), 'p1')).toEqual(
    twice('it is no longer on the board.'),
  )
})

test("his Seen it and Ignore are refused for what any front end's are: a notch's words alone are the CLI's, and a Brief me's", () => {
  const sessions = [
    briefed([], [BRIEF_ME]),
    briefed([BRIEF_ME, [AT, delivered('r1')]]),
    briefed([[AT, markSeen('b1')]]),
    briefed([[AT, drop('b1')]]),
    briefed([[AT, resolve('b1')]]),
    briefed([[AT, finish('claude')]]),
  ]
  const why = (checked: { ok: true } | { ok: false; error: string }) =>
    checked.ok ? undefined : checked.error

  for (const session of sessions) {
    const alone = why(checkPutAway(session, 'b1', 'seen', 'alone'))

    expect(alone).toMatch(/^[A-Z].*\.$/)
    expect(why(checkPutAway(session, 'b1', 'ignore', 'alone'))).toBe(alone)
    for (const answer of ['brief', 'seen', 'ignore']) {
      expect(why(checkBriefingAnswer(session, { ask: 'b1', [answer]: true }))).toBe(alone)
    }
  }

  expect(why(checkPutAway(briefed(), 'b9', 'seen', 'alone'))).toBe(
    'That briefing is no longer on the board.',
  )
})

test('no other item is his to bring back: a briefing waiting, an ask, a parked item, one not there, or any in a finished session, however it closed', () => {
  const refused = (session: Session, id = 'b1') => {
    const checked = checkBringBack(session, id)

    return checked.ok ? undefined : checked.error
  }

  expect(refused(briefed())).toBe('it is waiting already.')
  expect(refused(briefed([[AT, yesAsk('k1', 'Review round 1')]]), 'k1')).toBe(
    'it is no longer on the board.',
  )
  expect(refused(briefed([[AT, park('p1', 'A dark theme')]]), 'p1')).toBe(
    'it is no longer on the board.',
  )
  expect(refused(briefed(), 'zz')).toBe('it is no longer on the board.')

  for (const [how, closing] of CLOSINGS) {
    expect(refused(briefed([...closing, [AT, finish('claude')]])), how).toBe(
      'its session is finished.',
    )
  }
})

test("a finished session takes no briefing, by any hand, in words that suit who gives it: none posted, by Claude or a script, none of Claude's reopened or edited", () => {
  const NOWHERE = 'This session is finished, so a briefing on it would show nowhere'
  const FOR_CLAUDE = {
    ok: false,
    error: `${NOWHERE}: join it again, or start a session for the work.`,
  }
  const finished = briefed([[AT, finish('lee')]])
  const news = { title: LANDED, ref: REF }

  expect(checkBriefingIn(finished, news, 'claude')).toEqual(FOR_CLAUDE)
  expect(checkBriefingIn(finished, news, 'script')).toEqual({
    ok: false,
    error: `${NOWHERE}: post it to a session that isn't finished.`,
  })
  expect(checkEdit(finished, { item: 'b1', title: 'Both landed' })).toEqual(FOR_CLAUDE)

  for (const [how, closing] of CLOSINGS) {
    const closed = briefed([...closing, [AT, finish('lee')]])

    expect(checkReopen(closed, { item: 'b1' }), how).toEqual(FOR_CLAUDE)
    expect(checkEdit(closed, { item: 'b1', title: 'Both landed' }), how).toEqual(FOR_CLAUDE)
    expect(checkReopen(briefed(closing), { item: 'b1' }).ok, how).toBe(true)
  }
})

test('a finished session still takes an ask and a parked item reopened or edited', () => {
  const session = briefed([
    [AT, yesAsk('k1', 'Review round 1')],
    [AT, park('p1', 'A dark theme')],
    [AT, yesAsk('k2', 'Review round 2')],
    [AT, resolve('k2')],
    [AT, park('p2', 'A light theme')],
    [AT, resolve('p2')],
    [AT, finish('lee')],
  ])

  for (const item of ['k1', 'p1']) {
    expect(checkEdit(session, { item, title: 'Review round 3' }).ok, item).toBe(true)
  }

  for (const item of ['k2', 'p2']) {
    expect(checkReopen(session, { item }).ok, item).toBe(true)
  }
})

test("Claude's finish is refused while a briefing is open, naming each, one a Brief me is on its way to among them, unless it says the user asked; Lee's goes through", () => {
  const session = briefed(
    [
      [AT, briefing('b2', 'Import dry run landed')],
      [AT, briefing('b3', 'Palette study landed')],
      [AT, markSeen('b3')],
    ],
    [BRIEF_ME],
  )

  expect(checkFinish(session, 'claude', { reason: 'Shipped' })).toEqual({
    ok: false,
    error:
      "The user has yet to take up “Load test results landed” and “Import dry run landed”. Say in the chat what waits, and leave the session open: a finished session's briefings show nowhere. Never resolve one to get the finish through. Only if the user has asked for this finish since what waits was posted, give asked as true.",
  })
  expect(checkFinish(session, 'claude', { reason: 'Shipped', asked: true })).toEqual({
    ok: true,
    value: { type: 'finish', who: 'claude', reason: 'Shipped' },
  })
  expect(checkFinish(session, 'lee').ok).toBe(true)
})

test("Claude's finish goes through once no briefing is open", () => {
  expect(checkFinish(briefed([[AT, markSeen('b1')]]), 'claude').ok).toBe(true)
  expect(checkFinish(briefed([[AT, finish('lee')]]), 'claude')).toEqual({
    ok: false,
    error: 'This session is already finished.',
  })
})
