/**
 * The CLI's briefings: `brief` posts one, `answer` takes it each of Lee's
 * three ways, and `list` and `board` tell of it, in words and in JSON.
 */
import { expect, test } from './kit'
import { readSession } from '../cli/files'
import { EXIT, WRITER } from '../cli/main'
import {
  boardMessage,
  foldSession,
  parseEntries,
  toDeliver,
  VERSION,
  type SessionPaths,
} from '../core'
import { LANDED, META, MIN, PLUGIN_VERSION, REF, T0, W1 } from './data'
import { briefing, file, finish, markSeen, yesAsk, type Line } from './lines'
import { FIRST_ID, NOW, terminal } from './terminal'

type Terminal = ReturnType<typeof terminal>

const SESSION = ['--session', META.id]

const DONE = { exit: EXIT.done, out: '', err: '' }

/** The session's window posted an ask and two briefings. */
const POSTED: Line[] = [
  [T0, yesAsk('k1', 'Give the ok for phase 3', 'Go')],
  [T0, briefing('b1', LANDED, REF)],
  [T0, briefing('b2', 'Import dry run landed', 'PR #82')],
]

/** The lines of the CLI's own file in the session, and of its letters in the inbox. */
const own = (t: Terminal, paths: SessionPaths) => parseEntries(t.text(paths.log(WRITER)))
const letters = (t: Terminal, paths: SessionPaths) => parseEntries(t.text(paths.letters(WRITER)))

const answer = (t: Terminal, ...words: string[]) => t.run('answer', ...words, ...SESSION)

type Board = {
  v: number
  session: { waiting: number; briefings: number }
  asks: { id: string }[]
  briefings: object[]
  resolved: { id: string; state: string }[]
  resolvedBriefings: { id: string; state: string }[]
}

const boardOf = async (t: Terminal) =>
  JSON.parse((await t.run('board', '--json', ...SESSION)).out) as Board

/** An open briefing as `board --json` gives it, no answer on it and no snooze. */
const shown = (id: string, title: string, ref: string) => ({
  id,
  title,
  ref,
  state: 'waiting',
  at: T0,
  openedAt: T0,
  reply: null,
  snoozedUntil: null,
  untilItMoves: false,
})

test("brief posts a briefing in the CLI's own file, a line of its title and its ref, and prints its id", async () => {
  const t = terminal()
  const paths = t.seed(META)

  expect(
    await t.run('brief', 'Load test', 'results landed', '--ref', REF, ...SESSION),
  ).toEqual({ exit: EXIT.done, out: `${FIRST_ID}\n`, err: '' })
  expect(own(t, paths)).toEqual([
    {
      v: VERSION,
      at: NOW,
      seq: 1,
      type: 'briefing',
      id: FIRST_ID,
      title: LANDED,
      ref: REF,
    },
  ])
})

test('brief with no ref, an empty one, no title, or a title that runs on, posts nothing and says what it needs', async () => {
  const t = terminal()
  const paths = t.seed(META)
  const refused = async (...words: string[]) => {
    const { exit, out, err } = await t.run('brief', ...words, ...SESSION)

    expect([exit, out]).toEqual([EXIT.refused, ''])

    return err
  }
  const NO_REF = 'sitrep: A briefing needs a ref: where its detail is written down.\n'

  expect(await refused(LANDED)).toBe(NO_REF)
  expect(await refused(LANDED, '--ref', ' ')).toBe(NO_REF)
  expect(await refused('--ref', REF)).toBe(
    'sitrep: A briefing needs a title: one line naming what landed.\n',
  )
  expect(await refused('Load test results landed: linear', '--ref', REF)).toBe(
    "sitrep: A briefing's title names what landed or was found and stops there, with no colon, semicolon or dash to run on from: “Load test results landed: linear” says more. Keep the rest for the chat and the ref.\n",
  )
  expect(t.files.has(paths.log(WRITER))).toBe(false)
})

test('brief on a finished session is refused, prints no id and posts nothing, telling a script to post it elsewhere', async () => {
  const t = terminal()
  const paths = t.seed(META, { lines: [[T0, finish('lee')]] })

  expect(await t.run('brief', LANDED, '--ref', REF, ...SESSION)).toEqual({
    exit: EXIT.refused,
    out: '',
    err: "sitrep: This session is finished, so a briefing on it would show nowhere: post it to a session that isn't finished.\n",
  })
  expect(t.files.has(paths.log(WRITER))).toBe(false)
})

test("--brief goes into the session's inbox as an answer does, and prints nothing: it waits on Lee no more, and its window gives Claude its line", async () => {
  const t = terminal()
  const paths = t.seed(META, { lines: POSTED, seenAt: NOW, version: PLUGIN_VERSION })

  expect(await answer(t, 'b1', '--brief')).toEqual(DONE)
  expect(letters(t, paths)).toEqual([
    { v: VERSION, at: NOW, seq: 1, type: 'reply', id: FIRST_ID, item: 'b1', verdict: 'brief' },
  ])
  expect(t.files.has(paths.log(WRITER)), 'nothing in its own file').toBe(false)

  const session = foldSession(await readSession(t.io, paths), NOW)
  const board = await boardOf(t)

  expect(session && boardMessage(session, toDeliver(session, W1))?.text).toContain(
    '- Load test results landed → brief me\n  The user is here and wants this briefing now:',
  )
  expect(board.session.briefings).toBe(1)
  expect(board.briefings[0]).toEqual({
    ...shown('b1', LANDED, REF),
    reply: { is: 'onItsWay', isAnswer: true, words: 'brief me', since: NOW },
  })
})

test("--seen and --ignore each close a briefing at once, a line in the CLI's own file and none in the inbox, and print nothing", async () => {
  const t = terminal()
  const paths = t.seed(META, { lines: POSTED, seenAt: NOW })

  expect(await answer(t, 'b1', '--seen')).toEqual(DONE)
  expect(await answer(t, 'b2', '--ignore')).toEqual(DONE)
  expect(own(t, paths)).toEqual([
    { v: VERSION, at: NOW, seq: 1, type: 'seen', item: 'b1' },
    { v: VERSION, at: NOW, seq: 2, type: 'drop', item: 'b2' },
  ])
  expect(t.files.has(paths.letters(WRITER))).toBe(false)
  expect(await boardOf(t)).toMatchObject({
    session: { waiting: 1, briefings: 0 },
    briefings: [],
    resolved: [],
    resolvedBriefings: [
      { id: 'b1', state: 'seen' },
      { id: 'b2', state: 'ignored' },
    ],
  })
})

test("an ask's own --ignore still goes into the inbox, and an ask takes neither --brief nor --seen", async () => {
  const t = terminal()
  const paths = t.seed(META, { lines: POSTED })

  for (const flag of ['--brief', '--seen']) {
    expect(await answer(t, 'k1', flag)).toEqual({
      exit: EXIT.refused,
      out: '',
      err: 'sitrep: k1 is an ask, not a briefing.\n',
    })
  }

  expect(await answer(t, 'k1', '--ignore')).toEqual(DONE)
  expect(letters(t, paths)).toMatchObject([{ type: 'reply', item: 'k1', verdict: 'ignore' }])
  expect(t.files.has(paths.log(WRITER))).toBe(false)
})

test('an answer a briefing does not take is refused, writing nothing, and one after another too: words, an explain, two at once, and any once a Brief me is on its way', async () => {
  const t = terminal()
  const paths = t.seed(META, { lines: POSTED })
  const ONE = 'sitrep: b1 is a briefing: answer it with one of --brief, --seen and --ignore.\n'

  expect((await answer(t, 'b1', 'Go')).err).toBe(ONE)
  expect((await answer(t, 'b1', '--explain')).err).toBe(ONE)
  expect((await answer(t, 'b1', '--seen', '--ignore')).err).toBe(ONE)
  expect(t.files.has(paths.letters(WRITER))).toBe(false)

  await answer(t, 'b1', '--brief')

  for (const flag of ['--brief', '--seen', '--ignore']) {
    expect(await answer(t, 'b1', flag)).toEqual({
      exit: EXIT.refused,
      out: '',
      err: 'sitrep: Your Brief me for that briefing is on its way to Claude already.\n',
    })
  }

  expect(letters(t, paths)).toHaveLength(1)
  expect(t.files.has(paths.log(WRITER))).toBe(false)
})

test('--brief is refused while the window delivering the session runs an older sitrep; --seen goes through', async () => {
  const t = terminal()

  t.seed(META, { lines: POSTED, seenAt: NOW, version: '0.1.9' })

  expect((await answer(t, 'b1', '--brief')).err).toBe(
    'sitrep: A window holding this session runs an older sitrep: run /reload-plugins in it first.\n',
  )
  expect(await answer(t, 'b1', '--seen')).toEqual(DONE)
})

test('list tells of the briefings waiting after the asks, one or several, and list --json counts them on the session and its project, its version as it was', async () => {
  const t = terminal()

  t.seed(META, { lines: POSTED })

  const json = JSON.parse((await t.run('list', '--json')).out)

  expect((await t.run('list')).out).toContain(
    `${META.id}  Help desk redesign (1 waiting, 2 briefings)\n`,
  )
  expect(json).toMatchObject({
    v: 2,
    projects: [{ waiting: 1, briefings: 2, sessions: [{ waiting: 1, briefings: 2 }] }],
  })

  await answer(t, 'b1', '--seen')
  expect((await t.run('list')).out).toContain('(1 waiting, 1 briefing)\n')
})

test('board lists the briefings waiting, and board --json the whole of each beside the asks, its version as it was; a finished session keeps them, counting none', async () => {
  const t = terminal()
  const paths = t.seed(META, { lines: POSTED })
  const board = await boardOf(t)

  expect((await t.run('board', ...SESSION)).out).toContain(
    'Briefings for the user:\n- b1: Load test results landed; ref: docs/load-test.md\n- b2: Import dry run landed; ref: PR #82\n',
  )
  expect(board.v).toBe(4)
  expect(board.session).toMatchObject({ waiting: 1, briefings: 2 })
  expect(board.asks.map(ask => ask.id)).toEqual(['k1'])
  expect(board.briefings).toEqual([
    shown('b1', LANDED, REF),
    shown('b2', 'Import dry run landed', 'PR #82'),
  ])

  t.files.set(paths.log(W1), {
    text: file(...POSTED, [T0 + MIN, finish('lee')]),
    mtimeMs: T0 + MIN,
  })

  const finished = await boardOf(t)

  expect(finished.session.briefings).toBe(0)
  expect(finished.briefings).toHaveLength(2)
})

test("board --json's resolved stays its asks, in the shape it had; the briefings closed are in a field of their own, each whole, the newest closed first, saying how it closed", async () => {
  const t = terminal()

  t.seed(META, {
    lines: [
      ...POSTED,
      [T0 + 1, { type: 'resolve', item: 'k1', reason: 'Shipped' }],
      [T0 + 2, markSeen('b1')],
      [T0 + 3, { type: 'resolve', item: 'b2', reason: 'Given in the chat' }],
    ],
  })

  const { resolved, resolvedBriefings } = await boardOf(t)

  expect(resolved).toMatchObject([
    { id: 'k1', state: 'closed', closedAt: T0 + 1, reason: 'Shipped' },
  ])
  expect(resolved[0]).not.toHaveProperty('type')
  expect(resolvedBriefings).toEqual([
    {
      ...shown('b2', 'Import dry run landed', 'PR #82'),
      state: 'closed',
      closedAt: T0 + 3,
      reason: 'Given in the chat',
    },
    {
      ...shown('b1', LANDED, REF),
      state: 'seen',
      closedAt: T0 + 2,
      reason: null,
    },
  ])
})

test('a session with only briefings snoozes from the CLI, saying so on each, and wakes', async () => {
  const t = terminal()

  t.seed(META, { lines: POSTED.slice(1) })

  const snoozed = async () => {
    const { session, briefings } = await boardOf(t)

    return [session.briefings, briefings.map(each => 'untilItMoves' in each && each.untilItMoves)]
  }

  expect(await t.run('snooze', ...SESSION)).toEqual(DONE)
  expect(await snoozed()).toEqual([0, [true, true]])
  expect(await t.run('wake', ...SESSION)).toEqual(DONE)
  expect(await snoozed()).toEqual([2, [false, false]])
})

test("--brief wakes a snoozed session, as --explain on an ask it holds does; snooze's help says so", async () => {
  const t = terminal()

  t.seed(META, { lines: POSTED })
  await t.run('snooze', 'k1', ...SESSION)
  expect((await boardOf(t)).session).toMatchObject({ waiting: 0, snoozed: 1, briefings: 0 })

  expect(await answer(t, 'b1', '--brief')).toEqual(DONE)
  expect((await boardOf(t)).session).toMatchObject({ waiting: 1, snoozed: 0, briefings: 1 })
  expect((await t.run('snooze', '--help')).out).toContain(
    "until a new ask, the user's reply to an ask it holds, a Brief me on one of its briefings, or a prompt typed in its window wakes it.",
  )
  expect((await t.run('snooze', '--help')).out).toContain(
    'none for a row of briefings, or of its turn alone\n',
  )
})

test("brief's help gives its ref as needed, and answer's says what each of a briefing's answers does", async () => {
  const t = terminal()
  const brief = (await t.run('brief', '--help')).out
  const answers = (await t.run('answer', '--help')).out

  expect(brief).toContain('Usage: sitrep brief <title> --ref <ref> [--session <id>]\n')
  expect(answers).toMatch(/^ {2}<ask\|briefing> +the ask's id, or the briefing's, as the board lists it$/m)
  expect(answers).toContain(
    'A briefing takes --brief, --seen or --ignore alone: --brief goes into the inbox as an answer does, and has Claude give it in the chat; the other two close it at once,',
  )
})
