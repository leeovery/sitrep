import { expect, test, tier } from './kit'
import {
  parseEntries,
  parseMeta,
  parsePresence,
  parseProject,
  projectPaths,
  sessionPaths,
  STALE_MS,
  type Body,
} from '../core'
import { AROUND_MS } from '../hooks/around'
import { SPECS } from '../hooks/tools'
import { WATCH_MS } from '../hooks/window'
import {
  boardPieces,
  ELSEWHERE,
  GO,
  HELP_DESK,
  LEDGER,
  META,
  MIN,
  PERSON,
  PROJECT,
  REPO,
  reviewRound,
  ROOT,
  SENDER,
  T0,
  W1,
  W2,
  W3,
} from './data'
import { choiceAsk, delivered, file, finish, kindAsk, oldNote, park, reply, yesAsk } from './lines'
import { asked, CONVERSATION, postedId, PROMPT, startedId, world, type World } from './world'

tier('user')

const TOOLS = [
  'start',
  'join',
  'status',
  'ask',
  'brief',
  'park',
  'resolve',
  'reopen',
  'edit',
  'finish',
  'project',
  'move',
  'board',
]

/** The lines a file holds. */
const linesOf = (w: World, path: string) => parseEntries(w.text(path))

test("a window's start registers every tool, each schema loaded up front", async ($, on) => {
  const w = world($, on)

  await $.session.start(CONVERSATION)

  expect(w.registered).toEqual(TOOLS.map(name => ({ name, isDeferred: false })))
})

test("Claude's tools call the board's thing a session, never a piece of work, and join takes the session's id", () => {
  const join = SPECS.find(spec => spec.name === 'join')

  expect(join?.inputSchema).toMatchObject({ properties: { session: {} }, required: ['session'] })
  expect(boardPieces(JSON.stringify(SPECS)), 'a session is for a piece of work, never one').toEqual([])
  expect(JSON.stringify(SPECS)).not.toMatch(/\bwork ids?\b/i)
})

test("Claude's tools name the person they are for the user, as Claude Code does, and guess at no pronoun", () => {
  const specs = JSON.stringify(SPECS)

  expect(specs).toContain(
    'Post an ask: something only the user can do or decide, and can act on now.',
  )
  expect(specs).toContain("the move tool does, at the user's word.")
  expect(specs).toContain(
    "A parked item may be dropped by the user from the board: one gone that you didn't close was dropped, so leave it, and park it again or reopen it only at the user's word.",
  )
  expect(specs).not.toMatch(PERSON)
})

test("every tool's answer and refusal names the user, and guesses at no pronoun", async ($, on) => {
  const w = world($, on)
  const lobby = w.elsewhere({ ...META, id: 'sr-bbbbbb', name: 'Lobby', by: W2 })

  lobby.write(finish('lee'))

  const { paths } = await w.begin()
  const answers: string[] = []
  const say = async (tool: string, args: Record<string, unknown> = {}) => {
    const answer = await w.call(tool, args)

    answers.push(String(answer.result ?? answer.deny))

    return answer
  }
  const ask = postedId(await say('ask', reviewRound(1)))
  const parked = postedId(await say('park', { title: 'Look at the glance again' }))

  w.writer(paths)(reply('r1', ask, 'yes'), delivered('r1'))
  await say('status', { now: ['Drawing Inbox'] })
  await say('edit', { item: parked, title: 'Look at the glance once more' })
  await say('resolve', { item: ask })
  await say('reopen', { item: ask })
  await say('resolve', { item: parked })
  await say('reopen', { item: parked })
  await say('brief', { title: 'Load test results landed', ref: 'docs/load-test.md' })
  await say('board')
  await say('finish', { reason: 'Shipped' })
  await say('finish', { reason: 'Shipped', asked: true })
  await say('finish')
  await say('start', { name: 'Board', summary: 'The board', project: 'SitRep' })
  await say('project', { name: 'north wind' })
  await say('project', { directory: '/Users/me/Code/sitrep' })
  await say('move', { project: 'Northwind' })
  await say('move', { project: 'Northwind' })
  await say('join', { session: 'sr-bbbbbb' })

  expect(answers).toContain(
    `Posted ask ${ask}. Put it to the user in full after your last tool call, unless your words already put it to the user in full, earlier in this turn or in your last message, and no call's result, this one included, says they didn't show: then a line naming it is enough.`,
  )
  expect(answers).toContain(`${ask} was closed already by the user: nothing to resolve.`)
  expect(answers).toContain(
    "Another project is already named Northwind. Renaming can't give this project that name. Moving this session there instead is the user's call, so ask first.",
  )
  expect(answers.join('\n')).toContain('It had been finished by the user; joining it reopened it.')
  expect(answers.join('\n')).not.toMatch(PERSON)
})

test('start files the session under the project it names, attaches the window and says to record the id', async ($, on) => {
  const w = world($, on)

  await $.session.start(CONVERSATION)

  const answer = await w.call('start', HELP_DESK)
  const id = startedId(answer)
  const paths = sessionPaths(ROOT, PROJECT.key, id)

  expect(answer.result).toBe(
    `Started Help desk redesign as ${id}, in a new project, Northwind. Record ${id} beside this piece of work, never as the project's session, so a later window carrying on this work can join it.`,
  )
  expect(boardPieces(String(answer.result)), 'a session is for a piece of work, never one').toEqual([])
  expect(parseProject(w.text(projectPaths(ROOT, PROJECT.key).file))?.name).toBe('Northwind')
  expect(parseMeta(w.text(paths.meta))).toEqual({
    id,
    name: HELP_DESK.name,
    summary: HELP_DESK.summary,
    project: 'Northwind',
    root: REPO,
    created: w.clock.now(),
    by: W1,
  })
  expect(parsePresence(w.text(paths.heartbeat(W1)), W1)?.leftAt).toBeUndefined()
  expect(w.state.attachment).toEqual({
    project: PROJECT.key,
    session: id,
    writer: W1,
    attachedAt: w.clock.now(),
  })
  expect(w.state.board?.status.name).toBe('Help desk redesign')
})

test('start refuses a session with no name, no summary or no project, and writes nothing', async ($, on) => {
  const w = world($, on)
  const noProject =
    'A session needs its project: its name as the user would say it, such as SitRep or Switchboard.'

  await $.session.start(CONVERSATION)

  expect((await w.call('start', { name: 'Help desk', project: 'SitRep' })).deny).toBe(
    'A session needs a summary: one line on what it is for.',
  )
  expect((await w.call('start', { summary: 'Area by area' })).deny).toContain('needs a name')
  expect((await w.call('start', { name: 'Help desk', summary: 'Area by area' })).deny).toBe(
    noProject,
  )
  expect((await w.call('start', { ...HELP_DESK, project: ' -!- ' })).deny).toBe(noProject)
  expect((await w.call('start', { ...HELP_DESK, directory: 'Code/sitrep' })).deny).toBe(
    "A project's directory is an absolute path: where the project lives.",
  )
  expect(w.files.size).toBe(0)
})

test('join attaches to a session by its id, in whichever project it is filed', async ($, on) => {
  const w = world($, on)
  const here = { ...META, id: 'sr-aaaaaa', by: 'cli' }
  const there = { ...META, id: 'sr-bbbbbb', name: 'Lobby', project: 'contoso', by: 'cli' }

  w.seed(here)
  w.seed(there, ELSEWHERE.key)
  await $.session.start(CONVERSATION)

  const joined = await w.call('join', { session: 'sr-bbbbbb' })

  expect(String(joined.result)).toMatch(
    /^Joined Lobby \(sr-bbbbbb\)\. Correct anything on it that is stale against what you know\. The board as it stands:\n/,
  )
  expect(String(joined.result)).toContain('sitrep board: Lobby (sr-bbbbbb)')
  expect(w.state.attachment).toMatchObject({ project: ELSEWHERE.key, session: 'sr-bbbbbb' })
  expect(w.files.has(sessionPaths(ROOT, ELSEWHERE.key, 'sr-bbbbbb').heartbeat(W1))).toBe(true)

  await w.call('join', { session: 'sr-aaaaaa' })

  expect(w.state.attachment).toMatchObject({ project: PROJECT.key, session: 'sr-aaaaaa' })
})

test('join refuses an id of the wrong shape, or one no project holds', async ($, on) => {
  const w = world($, on)

  await $.session.start(CONVERSATION)

  expect((await w.call('join', { session: 'help-desk' })).deny).toContain('by the id start gave it')
  expect((await w.call('join', { session: 'sr-zzzzzz' })).deny).toBe(
    'There is no session sr-zzzzzz on the board, in any project.',
  )
  expect(w.state.attachment).toBeUndefined()
})

test('starting or joining while attached lets go of the session held before', async ($, on) => {
  const w = world($, on)
  const first = await w.begin()

  await w.clock.advance(1_000)

  const second = startedId(await w.call('start', { ...HELP_DESK, name: 'Lobby' }))

  expect(parsePresence(w.text(first.paths.heartbeat(W1)), W1)?.leftAt).toBe(w.clock.now())
  expect(parsePresence(w.text(first.paths.heartbeat(W1)), W1)?.livesOn, 'the conversation goes on').toBeUndefined()
  expect(w.state.attachment?.session).toBe(second)

  await w.call('join', { session: first.id })

  expect(
    parsePresence(w.text(sessionPaths(ROOT, PROJECT.key, second).heartbeat(W1)), W1)?.leftAt,
  ).toBeDefined()
  expect(w.state.attachment?.session).toBe(first.id)
})

test('status sets what changed, keeps the rest, and the board keeps the change in its history', async ($, on) => {
  const w = world($, on)
  const { paths } = await w.begin()

  expect((await w.call('status', { now: ['Drawing Inbox, round 2'] })).result).toBe('Status set.')
  expect(w.state.board?.status).toMatchObject({
    name: HELP_DESK.name,
    summary: HELP_DESK.summary,
    now: ['Drawing Inbox, round 2'],
  })
  expect(w.state.board?.history?.[0]?.text).toBe('now drawing Inbox, round 2')
  expect(linesOf(w, paths.log(W1)).map(line => line.type)).toEqual(['status'])
  expect((await w.call('status', {})).deny).toContain('at least one of')
})

test('ask posts an ask with a fresh id, its answer saying to put it to Lee after the last tool call, unless words before it already did and showed; a single-choice ask with too few options is refused', async ($, on) => {
  const w = world($, on)
  const { paths } = await w.begin()
  const options = ['Keep it', 'Drop it']
  const answer = await w.call('ask', { wants: 'single', title: 'Keep the band?', options })
  const id = postedId(answer)

  expect(answer.result).toBe(
    `Posted ask ${id}. Put it to the user in full after your last tool call, unless your words already put it to the user in full, earlier in this turn or in your last message, and no call's result, this one included, says they didn't show: then a line naming it is enough.`,
  )
  expect(w.state.board?.asks).toMatchObject([{ id, wants: 'single', options, state: 'waiting' }])
  expect(w.state.board?.waiting).toBe(1)
  expect(linesOf(w, paths.log(W1)).at(-1)).toMatchObject({ type: 'ask', id, seq: 1 })
  expect((await w.call('ask', { wants: 'single', title: 'Keep it?' })).deny).toBe(
    'A single-choice ask needs at least 2 options.',
  )
})

test("ask posts a yes in its button's words; one wanting a yes with none, or wanting no shape, is refused", async ($, on) => {
  const w = world($, on)

  await w.begin()

  const id = await asked(w, { wants: 'yes', yes: 'Go', title: 'Give the go' })

  expect(w.state.board?.asks).toMatchObject([{ id, wants: 'yes', yes: 'Go' }])
  expect((await w.call('ask', { wants: 'yes', title: 'Give the go' })).deny).toContain(
    "A yes ask needs yes: its button's words",
  )
  expect((await w.call('ask', { kind: 'review', title: 'Review it' })).deny).toBe(
    "An ask's wants is one of yes, single, multi, words: a yes, one of its options, any of them, or words.",
  )
})

test('ask takes what the words of a words ask are, and edit changes them or clears them with an empty one', async ($, on) => {
  const w = world($, on)
  const { paths } = await w.begin()
  const id = await asked(w, {
    wants: 'words',
    title: 'Run the export',
    needs: "the command's output",
  })
  const needs = () => w.state.board?.asks[0]?.needs

  expect(linesOf(w, paths.log(W1)).at(-1)).toMatchObject({ needs: "the command's output" })
  expect(needs()).toBe("the command's output")
  expect((await w.call('edit', { item: id, needs: 'the exit code' })).result).toBe(`Edited ${id}.`)
  expect(needs()).toBe('the exit code')
  expect((await w.call('edit', { item: id, needs: '' })).result).toBe(`Edited ${id}.`)
  expect(needs()).toBeUndefined()
  expect(
    (await w.call('ask', { wants: 'yes', yes: 'Done', title: 'Run it', needs: 'x' })).deny,
  ).toBe('Only a words ask takes needs: what its words are.')
})

test('edit changes what an ask wants back under the same checks: to a yes with its words, to a choice with its options', async ($, on) => {
  const w = world($, on)

  await w.begin()

  const id = await asked(w, { wants: 'words', title: 'Pick the next stage' })

  expect((await w.call('edit', { item: id, wants: 'yes' })).deny).toContain('A yes ask needs yes')
  expect((await w.call('edit', { item: id, wants: 'single' })).deny).toBe(
    'A single-choice ask needs at least 2 options.',
  )
  await w.call('edit', { item: id, wants: 'single', options: ['Stage 3', 'Stage 4'] })
  expect(w.state.board?.asks[0]).toMatchObject({ wants: 'single', options: ['Stage 3', 'Stage 4'] })
  await w.call('edit', { item: id, wants: 'yes', yes: 'Go' })
  expect(w.state.board?.asks[0]).toMatchObject({ wants: 'yes', yes: 'Go' })
  expect(w.state.board?.asks[0]?.options).toBeUndefined()
})

test("edit says an ask the user commented on waits on the user again, to put to the user in the chat; an edit to an ask waiting says nothing more", async ($, on) => {
  const w = world($, on)
  const { paths } = await w.begin()
  const id = await asked(w, { wants: 'yes', yes: 'It works', title: 'Try it on the iPad' })

  expect((await w.call('edit', { item: id, where: 'On the iPad mini' })).result).toBe(
    `Edited ${id}.`,
  )

  w.writer(paths)(reply('r1', id, 'comment', { note: 'What does this need?' }), delivered('r1'))
  await w.clock.advance(WATCH_MS)

  expect((await w.call('edit', { item: id, title: 'Sign in on the iPad, then say' })).result).toBe(
    `Edited ${id}. It waits on the user again: put it to the user in full after your last tool call, unless your words already put it to the user in full as it now reads, earlier in this turn or in your last message, and no call's result, this one included, says they didn't show: then a line naming it is enough.`,
  )
  expect(w.state.board?.asks[0]?.state).toBe('waiting')
})

test("edit says nothing more where the ask won't wait on the user: an edit to its ref alone, the user's second comment on its way, or the session finished", async ($, on) => {
  const w = world($, on)
  const { paths } = await w.begin()
  const id = await asked(w, { wants: 'yes', yes: 'It works', title: 'Try it on the iPad' })
  const plain = `Edited ${id}.`

  w.writer(paths)(reply('r1', id, 'comment', { note: 'What does this need?' }), delivered('r1'))
  await w.clock.advance(WATCH_MS)

  expect((await w.call('edit', { item: id, ref: 'sr-nw0001' })).result, 'its ref').toBe(plain)
  expect(w.state.board?.asks[0]?.state).toBe('replied')

  w.put(
    paths.letters(SENDER),
    file([w.clock.now(), reply('r2', id, 'comment', { note: 'Never mind' })]),
  )
  await w.clock.advance(WATCH_MS)

  expect((await w.call('edit', { item: id, title: 'Sign in' })).result, 'a comment').toBe(plain)
  expect(w.state.board?.asks[0]?.state).toBe('replied')

  w.files.delete(paths.letters(SENDER))
  await w.clock.advance(WATCH_MS)
  await w.call('finish', { reason: 'Shipped' })

  expect((await w.call('edit', { item: id, title: 'Sign in, then say' })).result, 'finished').toBe(
    plain,
  )
})

test("edit says an ask the user commented on waits on the user again where it drops the option of the user's choice or tick on its way, voiding it; one keeping the option says nothing more", async ($, on) => {
  const w = world($, on)
  const { paths } = await w.begin()
  const plain = (id: string) => `Edited ${id}.`
  const handedBack = (id: string) =>
    `Edited ${id}. It waits on the user again: put it to the user in full after your last tool call, unless your words already put it to the user in full as it now reads, earlier in this turn or in your last message, and no call's result, this one included, says they didn't show: then a line naming it is enough.`
  const asks: { wants: string; title: string; answer: (id: string) => Body }[] = [
    {
      wants: 'single',
      title: 'Keep the band?',
      answer: id => reply('r0', id, 'choose', { option: 'Drop it' }),
    },
    {
      wants: 'multi',
      title: 'Choose the bands',
      answer: id => reply('r1', id, 'tick', { ticked: ['Drop it'] }),
    },
  ]

  for (const [i, { wants, title, answer }] of asks.entries()) {
    const id = await asked(w, { wants, title, options: ['Keep it', 'Drop it'] })
    const stateOf = () => w.state.board?.asks.find(ask => ask.id === id)?.state

    w.writer(paths)(reply(`c${i}`, id, 'comment', { note: 'Which is lighter?' }), delivered(`c${i}`))
    w.put(paths.letters(SENDER), file([w.clock.now(), answer(id)]))
    await w.clock.advance(WATCH_MS)

    const edited = async (options: string[]) =>
      (await w.call('edit', { item: id, options })).result

    expect(await edited(['Drop it', 'Keep it', 'Move it']), wants).toBe(plain(id))
    expect(stateOf(), wants).toBe('replied')
    expect(await edited(['Keep it', 'Move it']), wants).toBe(handedBack(id))
    expect(stateOf(), wants).toBe('waiting')

    w.files.delete(paths.letters(SENDER))
    await w.clock.advance(WATCH_MS)
  }
})

test('edit gives a decide written before asks had options a new title, its options left as they were, though it still refuses options too few', async ($, on) => {
  const w = world($, on)
  const { paths } = await w.begin()

  w.writer(paths)(kindAsk('o2', 'decide', 'Which palette?'))
  await w.clock.advance(WATCH_MS)

  expect((await w.call('edit', { item: 'o2', title: 'Which palette for the band?' })).result).toBe(
    'Edited o2.',
  )
  expect(w.state.board?.asks.find(ask => ask.id === 'o2')).toMatchObject({
    title: 'Which palette for the band?',
    wants: 'single',
  })
  expect(linesOf(w, paths.log(W1)).at(-1)).toMatchObject({
    type: 'edit',
    item: 'o2',
    changes: { title: 'Which palette for the band?' },
  })
  expect((await w.call('edit', { item: 'o2', options: ['Dark'] })).deny).toBe(
    'A single-choice ask needs at least 2 options.',
  )
})

test('the ask and edit tools offer wants as yes, single, multi or words, and take recommended as text or a list; the ask says multi offers "None of these" where none is a real answer', () => {
  const [ask, edit] = ['ask', 'edit'].map(name => SPECS.find(spec => spec.name === name))

  for (const spec of [ask, edit]) {
    expect(spec?.inputSchema?.properties, spec?.name).toMatchObject({
      wants: { enum: ['yes', 'single', 'multi', 'words'] },
      recommended: { anyOf: [{ type: 'string' }, { type: 'array', items: { type: 'string' } }] },
    })
  }

  expect(ask?.description).toContain(
    'multi for any of them, at least one, offering "None of these" among them where choosing none is a real answer;',
  )
  expect(edit?.description).toContain(
    'one changed to want a single or multi choice needs options. Its recommended options stay while they are among the options, a single choice keeping one.',
  )
})

test('ask and edit take wants choice as single, as Claude knew it before multi-choice asks; a multi-choice ask posts its options and those recommended', async ($, on) => {
  const w = world($, on)
  const { paths } = await w.begin()
  const options = ['Inbox', 'Settings', 'Reports']
  const single = await asked(w, { wants: 'choice', title: 'Keep the band?', options: ['Keep it', 'Drop it'] })
  const multi = await asked(w, { wants: 'multi', title: 'Choose the pages to rewrite', options, recommended: ['Inbox', 'Reports'] })

  expect(w.state.board?.asks.map(({ id, wants, recommended }) => [id, wants, recommended])).toEqual([
    [single, 'single', undefined],
    [multi, 'multi', ['Inbox', 'Reports']],
  ])
  expect((await w.call('edit', { item: multi, wants: 'choice', recommended: 'Reports' })).result).toBe(`Edited ${multi}.`)
  expect(linesOf(w, paths.log(W1)).at(-1)).toMatchObject({ type: 'edit', changes: { wants: 'single', recommended: ['Reports'] } })
  expect(w.text(paths.log(W1)).trimEnd().split('\n').at(-1), 'on disk in the words of lines before').toContain(
    '"changes":{"wants":"choice","recommended":"Reports"}',
  )
})

test("edit's answer names each recommended option gone, and those still recommended", async ($, on) => {
  const w = world($, on)

  await w.begin()

  const id = await asked(w, {
    wants: 'multi',
    title: 'Choose the pages to rewrite',
    options: ['Inbox', 'Settings', 'Reports', 'Billing'],
    recommended: ['Inbox', 'Settings', 'Reports'],
  })

  expect((await w.call('edit', { item: id, options: ['Reports', 'Billing'] })).result).toBe(
    `Edited ${id}. Its recommended options “Inbox” and “Settings” are gone, so it recommends “Reports” now.`,
  )
  expect((await w.call('edit', { item: id, options: ['Inbox', 'Billing'] })).result).toBe(
    `Edited ${id}. Its recommended option “Reports” is gone, so it recommends none now.`,
  )
})

test("edit's answer names the options of a multi-choice ask, still offered, that its own recommended leaves out, given by name or by markers in its options", async ($, on) => {
  const w = world($, on)

  await w.begin()

  const id = await asked(w, {
    wants: 'multi',
    title: 'Choose the pages to rewrite',
    options: ['Inbox', 'Settings', 'Reports'],
    recommended: ['Inbox', 'Reports'],
  })
  const edited = async (changes: { [key: string]: unknown }) =>
    (await w.call('edit', { item: id, ...changes })).result

  expect(await edited({ options: ['Inbox (recommended)', 'Settings', 'Reports'] })).toBe(
    `Edited ${id}. “Reports” is no longer recommended.`,
  )
  expect(w.state.board?.asks[0]?.recommended).toEqual(['Inbox'])
  expect(await edited({ recommended: ['Inbox', 'Settings', 'Reports'] })).toBe(`Edited ${id}.`)
  expect(await edited({ recommended: ['Settings'] })).toBe(
    `Edited ${id}. “Inbox” and “Reports” are no longer recommended.`,
  )
})

test("the ask and edit tools take wants, yes, options and needs; the ask says how to choose a shape, word its yes, say it in the chat, and what the user's explain asks", () => {
  const [ask, edit] = ['ask', 'edit'].map(name => SPECS.find(spec => spec.name === name))

  for (const field of ['wants', 'yes', 'options', 'needs']) {
    expect(ask?.inputSchema?.properties, field).toHaveProperty(field)
    expect(edit?.inputSchema?.properties, field).toHaveProperty(field)
  }

  expect(ask?.inputSchema?.required).toEqual(['wants', 'title'])
  expect(ask?.inputSchema?.properties).not.toHaveProperty('kind')
  expect(ask?.description).toContain(
    'Want a yes for a go, an approval, or word that it works or is done, its button the verb given (Go, Approve, Done)',
  )
  expect(ask?.description, 'an ask for what Lee is left to do, as the guide wants one').toContain(
    "Ask when you cannot go on without the user, when the user's judgement changes what happens next, or when you leave the user something to do, such as a release, a merge or a command to run;",
  )
  expect(ask?.description).toContain(
    "say it in full in the chat as well, after your last tool call: the board never stands in for the chat. If your words already said it in full, earlier in the turn or in your last message, and no call's result says they didn't show, a line naming it is enough.",
  )
  expect(ask?.description, 'every reply has a line under it, an explain alike').toContain(
    'A reply from the user arrives as a message from the board, with a line under it saying what to do:',
  )
  expect(ask?.description, 'who is who in an ask').toContain(
    'An ask speaks to the user in every word: "you" in it is the user, and Claude is "Claude", never "I", "me", "my" or "mine" ("Claude merges the eight", "You merge them, then tell Claude to swap"); words in backticks or double quotes are left out, for a name, a path or the words the user will send.',
  )
  expect(ask?.description).not.toContain('whether it closed the ask')
  expect(ask?.description, "the user's explain, beside the other replies").toContain(
    'An explain asks you to explain the ask in the chat and put it to the user again there, or, if it no longer stands, to resolve it and say so in a line: it leaves the ask on the board as it stands, so never post it again, but reword it with edit if its words were the trouble.',
  )
})

test('the options, park and edit each say their words speak to the user, Claude named Claude', () => {
  const [ask, park, edit] = ['ask', 'park', 'edit'].map(name =>
    SPECS.find(spec => spec.name === name),
  )

  expect(ask?.inputSchema?.properties).toHaveProperty(
    'options.description',
    'For wants single or multi: the options, one line each; two at least, each speaking to the user, Claude named "Claude", never "I", "me", "my" or "mine". For multi, where choosing none is a real answer, offer "None of these" as one. Never write "recommended" into one: give it as recommended.',
  )
  expect(park?.description).toContain(
    'Its words speak to the user, as an ask\'s do: Claude is "Claude", never "I", "me", "my" or "mine".',
  )
  expect(edit?.description).toContain("The words it gives speak to the user, as an ask's do.")
  expect(edit?.description, 'a blocked ask resolved, never a condition edited in').toContain(
    'Never edit a condition into an ask, such as "once the fix merges": resolve one that waits on other work, saying why, and post it again once it can be done.',
  )
})

test('park puts an item by to come back to; one with no title is refused', async ($, on) => {
  const w = world($, on)

  await w.begin()

  const answer = await w.call('park', { title: 'Look at the glance again', where: 'In the spike' })
  const id = postedId(answer)

  expect(answer.result).toBe(`Parked ${id}.`)
  expect(w.state.board?.parked).toMatchObject([{ id, title: 'Look at the glance again' }])
  expect((await w.call('park', {})).deny).toBe('A parked item needs a title: one line.')
})

test('resolve closes an item, reopen opens it again; each refuses where the item already is', async ($, on) => {
  const w = world($, on)

  await w.begin()

  const id = await asked(w, reviewRound(1))

  expect((await w.call('reopen', { item: id })).deny).toBe(`${id} is already open.`)
  expect((await w.call('resolve', { item: id, reason: 'Approved in the chat' })).result).toBe(
    `Resolved ${id}.`,
  )
  expect(w.state.board?.asks[0]).toMatchObject({ state: 'closed', reason: 'Approved in the chat' })
  expect((await w.call('resolve', { item: id })).deny).toBe(`${id} is already closed.`)
  expect((await w.call('reopen', { item: id })).result).toBe(`Reopened ${id}.`)
  expect(w.state.board?.asks[0]?.state).toBe('waiting')
  expect((await w.call('resolve', { item: 'zzzz' })).deny).toBe(
    'There is no item zzzz on this board.',
  )
})

test("resolving what the user closed, an ask answered or ignored or a parked item picked up, passes quietly, writing nothing; one commented on, or whose answer is still on its way, resolves as ever", async ($, on) => {
  const w = world($, on)
  const { paths } = await w.begin()
  const post = async (args: Record<string, unknown>) => await asked(w, args)
  const answered = await post(reviewRound(1))
  const ignored = await post({ wants: 'yes', yes: 'Done', title: 'Run the apply' })
  const commented = await post(GO)
  const coming = await post(reviewRound(2))
  const parked = postedId(await w.call('park', { title: 'Look at the glance again' }))

  w.writer(paths)(
    reply('r1', answered, 'yes', { note: 'Tighten the gutters' }),
    reply('r2', ignored, 'ignore'),
    reply('r3', commented, 'comment', { note: 'After the copy pass' }),
    reply('r4', parked, 'pickup'),
    reply('r5', coming, 'yes'),
    delivered('r1', 'r2', 'r3', 'r4'),
  )

  const before = linesOf(w, paths.log(W1))

  for (const item of [answered, ignored, parked]) {
    expect((await w.call('resolve', { item, reason: 'Done' })).result, item).toBe(
      `${item} was closed already by the user: nothing to resolve.`,
    )
  }

  expect(linesOf(w, paths.log(W1))).toEqual(before)
  expect(w.state.board?.asks.find(each => each.id === answered)).toMatchObject({
    state: 'closed',
  })
  expect(w.state.board?.asks.find(each => each.id === answered)?.reason).toBeUndefined()
  expect((await w.call('resolve', { item: commented })).result).toBe(`Resolved ${commented}.`)
  expect((await w.call('resolve', { item: commented })).deny).toBe(
    `${commented} is already closed.`,
  )
  expect((await w.call('resolve', { item: coming, reason: 'Approved in the chat' })).result).toBe(
    `Resolved ${coming}.`,
  )
  expect(linesOf(w, paths.log(W1)).at(-1)).toMatchObject({ type: 'resolve', item: coming })
})

test('an ask Lee answered, then Claude reopened, resolves as ever; answered again, it passes quietly', async ($, on) => {
  const w = world($, on)
  const { paths } = await w.begin()
  const id = await asked(w, reviewRound(1))
  const write = w.writer(paths)
  // Each line a minute on, so the fold reads Lee's lines and Claude's in the order they came.
  const lee = async (...bodies: Parameters<typeof write>) => {
    await w.clock.advance(MIN)
    write(...bodies)
    await w.clock.advance(MIN)
  }

  await lee(reply('r1', id, 'yes'), delivered('r1'))
  expect((await w.call('reopen', { item: id })).result).toBe(`Reopened ${id}.`)
  await w.clock.advance(MIN)
  expect((await w.call('resolve', { item: id })).result).toBe(`Resolved ${id}.`)
  expect(linesOf(w, paths.log(W1)).at(-1)).toMatchObject({ type: 'resolve', item: id })

  await w.clock.advance(MIN)
  expect((await w.call('reopen', { item: id })).result).toBe(`Reopened ${id}.`)
  await lee(reply('r2', id, 'yes'), delivered('r2'))

  const before = linesOf(w, paths.log(W1))

  expect((await w.call('resolve', { item: id })).result).toBe(
    `${id} was closed already by the user: nothing to resolve.`,
  )
  expect(linesOf(w, paths.log(W1))).toEqual(before)
})

test("resolving another session's parked item Lee picked up passes quietly, writing nothing into that session", async ($, on) => {
  const w = world($, on)
  const ledger = w.elsewhere(LEDGER)

  ledger.write(park('p1', 'Export the ledger as CSV'), reply('r1', 'p1', 'pickup'), delivered('r1'))
  await w.begin()
  expect((await w.call('resolve', { item: 'p1', session: LEDGER.id })).result).toBe(
    'p1 was closed already by the user: nothing to resolve.',
  )
  expect(() => w.text(ledger.paths.log(W1))).toThrow()
})

/** The ledger, with two things parked, an ask and a note from before notes went, finished: its folder's paths. */
const ledgerParked = (w: World) => {
  const ledger = w.elsewhere(LEDGER)

  ledger.write(
    park('p1', 'Export the ledger as CSV'),
    park('p2', 'Archive old invoices'),
    yesAsk('k1', 'Run the export', 'Done'),
    oldNote('n1', 'Wrote the schema'),
    finish('claude', 'Shipped'),
  )

  return ledger.paths
}

test("resolve, edit and reopen act on what another session of the project parked, named with its session's id, written into that session in this window's own file there", async ($, on) => {
  const w = world($, on)
  const ledger = ledgerParked(w)
  const kept = w.text(ledger.log(W2))

  await w.clock.advance(MIN)
  await w.begin()

  expect(
    (await w.call('edit', { item: 'p1', session: LEDGER.id, title: 'Export it as CSV' })).result,
  ).toBe('Edited p1.')
  expect((await w.call('resolve', { item: 'p2', session: LEDGER.id })).result).toBe('Resolved p2.')
  expect((await w.call('resolve', { item: 'p2', session: LEDGER.id })).deny).toBe(
    'p2 is already closed.',
  )
  expect(String((await w.call('board')).result).split('Parked:\n')[1]).toBe(
    '- p1, parked by "Invoice ledger" (session: sr-1edger): Export it as CSV',
  )
  expect((await w.call('reopen', { item: 'p2', session: LEDGER.id })).result).toBe('Reopened p2.')
  expect(linesOf(w, ledger.log(W1)).map(line => line.type)).toEqual(['edit', 'resolve', 'reopen'])
  expect(w.text(ledger.log(W2)), "the ledger's own lines as they were").toBe(kept)
  expect(String((await w.call('board')).result)).toContain(
    '- p2, parked by "Invoice ledger" (session: sr-1edger): Archive old invoices',
  )
})

test('of another session, the tools act only on what it parked: its ask is refused, an old note of it is no item, as is a session of another project, or one not on the board', async ($, on) => {
  const w = world($, on)
  const ledger = ledgerParked(w)
  const shifts = w.elsewhere({ ...META, id: 'sr-0sh1ft', name: 'Shift schedules' }, ELSEWHERE.key)

  shifts.write(park('p1', 'Later'))
  await w.begin()

  expect((await w.call('resolve', { item: 'k1', session: LEDGER.id })).deny).toBe(
    'k1 is an ask of Invoice ledger: of another session, only what it parked is yours to resolve, edit or reopen.',
  )
  expect((await w.call('edit', { item: 'n1', session: LEDGER.id, text: 'Wrote it' })).deny).toBe(
    'There is no item n1 on this board.',
  )
  expect((await w.call('resolve', { item: 'p1', session: 'sr-0sh1ft' })).deny).toBe(
    "sr-0sh1ft is a session of another project: only what a session of this one's project parked is yours to act on.",
  )
  expect((await w.call('resolve', { item: 'p1', session: 'sr-n0ne00' })).deny).toBe(
    'There is no session sr-n0ne00 on the board, in any project.',
  )
  expect((await w.call('reopen', { item: 'p1', session: 'ledger' })).deny).toBe(
    'Name the session by the id start gave it: sr- and six characters.',
  )
  expect(w.files.has(ledger.log(W1)), 'nothing written there').toBe(false)
})

test("another session's ask Lee answered is refused all the same, named with its session's id: of another session, only what it parked is Claude's", async ($, on) => {
  const w = world($, on)
  const ledger = w.elsewhere(LEDGER)

  ledger.write(yesAsk('k1', 'Run the export', 'Done'), reply('r1', 'k1', 'yes'), delivered('r1'))
  await w.begin()
  expect((await w.call('resolve', { item: 'k1', session: LEDGER.id })).deny).toBe(
    'k1 is an ask of Invoice ledger: of another session, only what it parked is yours to resolve, edit or reopen.',
  )
  expect(w.files.has(ledger.paths.log(W1)), 'nothing written there').toBe(false)
})

test("the attached session's own id as session acts on its own item, whatever it is", async ($, on) => {
  const w = world($, on)
  const { id } = await w.begin()
  const posted = await asked(w, { wants: 'yes', yes: 'Go', title: 'Run it' })

  expect((await w.call('resolve', { item: posted, session: id })).result).toBe(
    `Resolved ${posted}.`,
  )
  expect(w.state.board?.asks[0]?.state).toBe('closed')
})

test("edit corrects an item's own fields; a field its kind has not is refused", async ($, on) => {
  const w = world($, on)

  await w.begin()

  const id = postedId(await w.call('park', { title: 'Look at the glanse again' }))

  expect((await w.call('edit', { item: id, where: 'In the spike' })).result).toBe(`Edited ${id}.`)
  expect(w.state.board?.parked[0]?.where).toBe('In the spike')
  expect((await w.call('edit', { item: id, yes: 'Done' })).deny).toContain('not yes')
})

test("edit takes an item's one line as text or as title alike: an ask's text, a parked item's title; both, saying different things, are refused", async ($, on) => {
  const w = world($, on)

  await w.begin()

  const ask = await asked(w, reviewRound(1))
  const parked = postedId(await w.call('park', { title: 'Look at the glanse again' }))

  expect((await w.call('edit', { item: ask, text: 'Review round 2' })).result).toBe(
    `Edited ${ask}.`,
  )
  expect(w.state.board?.asks[0]?.title).toBe('Review round 2')
  expect((await w.call('edit', { item: parked, text: 'Look at the glance again' })).result).toBe(
    `Edited ${parked}.`,
  )
  expect(w.state.board?.parked[0]?.title).toBe('Look at the glance again')
  expect((await w.call('edit', { item: parked, text: 'Later', title: 'Sooner' })).deny).toBe(
    "An edit gives an item's one line as text or as title, not both with different words.",
  )
})

/** How a refusal of Claude's own voice starts, for an ask or a parked item. */
const IN_CLAUDES_VOICE = (noun: string) =>
  `${noun} speaks to the user: in its words “you” is the user, and Claude is “Claude”, never “I”, “me”, “my” or “mine”`

test("ask, park and edit refuse words in Claude's own voice, after their own checks, writing nothing; spoken to the user, each posts", async ($, on) => {
  const w = world($, on)
  const { paths } = await w.begin()
  const choice = { wants: 'single', title: 'Choose who merges' }
  const mine = ['Hand me the merges', 'You merge them, then tell Claude to swap']

  expect((await w.call('ask', { ...choice, options: mine })).deny).toBe(
    `${IN_CLAUDES_VOICE('An ask')} (“Claude merges them”, “You merge them, then tell Claude to swap”). Reword options “Hand me the merges” (“me”). Words in backticks or double quotes are left out: quote a name, a path or a flag.`,
  )
  expect(
    (await w.call('ask', { ...choice, options: ['I merge them'] })).deny,
    'its own checks first',
  ).toBe('A single-choice ask needs at least 2 options.')
  expect((await w.call('park', { title: 'Look at my glance again' })).deny).toContain(
    IN_CLAUDES_VOICE('A parked item'),
  )
  expect(w.files.has(paths.log(W1))).toBe(false)

  const ask = await asked(w, {
    ...choice,
    options: ['Claude merges them', 'You merge them, then tell Claude to swap'],
    recommended: 'Claude merges them',
    ref: 'DESIGN.md: what I found',
  })
  const parked = postedId(
    await w.call('park', { title: 'Look at the glance again', ref: 'my notes' }),
  )
  const posted = w.text(paths.log(W1))
  const refused = [
    await w.call('edit', { item: ask, text: 'Choose who merges for me' }),
    await w.call('edit', { item: ask, options: ['I merge them', 'You merge them'] }),
    await w.call('edit', { item: parked, where: 'In my branch' }),
  ]

  expect(refused.map(answer => answer.deny)).toEqual([
    expect.stringContaining(IN_CLAUDES_VOICE('An ask')),
    expect.stringContaining('Reword options “I merge them” (“I”).'),
    expect.stringContaining('Reword where “In my branch” (“my”).'),
  ])
  expect(w.text(paths.log(W1)), 'no refused edit written').toBe(posted)
  expect(
    (
      await w.call('edit', {
        item: ask,
        title: 'Choose who merges the eight',
        reason: 'I misread it',
      })
    ).result,
  ).toBe(`Edited ${ask}.`)
  expect(w.state.board?.asks[0]?.title).toBe('Choose who merges the eight')
})

test("an edit in Claude's own voice to what another session of the project parked is refused, writing nothing in either session", async ($, on) => {
  const w = world($, on)
  const ledger = ledgerParked(w)
  const kept = w.text(ledger.log(W2))

  await w.clock.advance(MIN)

  const { paths } = await w.begin()

  expect(
    (await w.call('edit', { item: 'p1', session: LEDGER.id, title: 'Export my ledger as CSV' }))
      .deny,
  ).toContain(IN_CLAUDES_VOICE('A parked item'))
  expect(w.files.has(ledger.log(W1)), 'nothing written there').toBe(false)
  expect(w.text(ledger.log(W2)), "the ledger's own lines as they were").toBe(kept)
  expect(w.files.has(paths.log(W1)), 'nothing written here').toBe(false)
})

test("an edit leaving an older line in Claude's own voice untouched passes: only the words it gives are read", async ($, on) => {
  const w = world($, on)
  const { paths } = await w.begin()

  w.writer(paths)(choiceAsk('k2', 'Choose who merges', ['I merge them', 'You merge them']))
  await w.clock.advance(WATCH_MS)

  expect(
    (
      await w.call('edit', {
        item: 'k2',
        title: 'Choose who merges the eight',
        recommended: 'I merge them',
      })
    ).result,
  ).toBe('Edited k2.')
})

/** The ledger, open and parking `parked`, beside this session, whose Claude has been told of them by its first prompt: the ledger's own file. */
const toldOfLedgers = async (w: World, $: Parameters<typeof world>[0]) => {
  const ledger = w.elsewhere(LEDGER)

  ledger.write(park('p1', 'Export the ledger as CSV'), park('p2', 'Archive old invoices'))
  await w.begin()
  await w.clock.advance(AROUND_MS)

  return { ledger, told: (await $.prompt.submit(PROMPT)).context?.[0] }
}

test("a session Claude starts counts as seen with what Claude gave it alone: what its project's other sessions parked rides into the next prompt", async ($, on) => {
  const w = world($, on)
  const { told } = await toldOfLedgers(w, $)

  expect(told).toContain(
    '- p1, parked by "Invoice ledger" (session: sr-1edger): Export the ledger as CSV',
  )
  expect(told).toContain(
    '- p2, parked by "Invoice ledger" (session: sr-1edger): Archive old invoices',
  )
})

test("Claude's own act on another session's parked item is known: the next prompt takes no board for it, though it does for what that session parked meanwhile", async ($, on) => {
  const w = world($, on)
  const { ledger } = await toldOfLedgers(w, $)

  await w.call('resolve', { item: 'p2', session: LEDGER.id })
  expect((await $.prompt.submit(PROMPT)).context, 'its own resolve').toBeUndefined()

  ledger.write(park('p3', 'Retry the export'))
  await w.call('resolve', { item: 'p1', session: LEDGER.id })

  const context = (await $.prompt.submit(PROMPT)).context?.[0]

  expect(context).toContain(
    '- p3, parked by "Invoice ledger" (session: sr-1edger): Retry the export',
  )
  expect(context).not.toContain('Export the ledger as CSV')
})

test("Claude's own edit or reopen of another session's parked item is known as well: the board as it stood before, each item in its place, is the one Claude had seen", async ($, on) => {
  const w = world($, on)

  await toldOfLedgers(w, $)
  await w.call('edit', { item: 'p1', session: LEDGER.id, title: 'Export the ledger as JSON' })
  expect((await $.prompt.submit(PROMPT)).context, 'its own edit').toBeUndefined()

  await w.call('resolve', { item: 'p1', session: LEDGER.id })
  await w.call('reopen', { item: 'p1', session: LEDGER.id })
  expect((await $.prompt.submit(PROMPT)).context, 'its own reopen').toBeUndefined()
})

test('finish finishes the attached session with its reason, the window staying attached; a second is refused', async ($, on) => {
  const w = world($, on)
  const { id, paths } = await w.begin()

  await w.call('ask', reviewRound(1))

  expect((await w.call('finish', { reason: '  Shipped in PR #82 ' })).result).toBe(
    'Finished. This window stays attached; joining the session again reopens it.',
  )
  expect(linesOf(w, paths.log(W1)).at(-1)).toMatchObject({
    type: 'finish',
    who: 'claude',
    reason: 'Shipped in PR #82',
  })
  expect(w.state.attachment?.session).toBe(id)
  expect(w.state.board).toMatchObject({ waiting: 0, finished: { who: 'claude', by: W1 } })
  expect((await w.call('finish')).deny).toBe('This session is already finished.')
})

test('join reopens a finished session, saying who had finished it and why', async ($, on) => {
  const w = world($, on)
  const lobby = w.elsewhere({ ...META, id: 'sr-bbbbbb', name: 'Lobby', by: W2 })
  const themes = w.elsewhere({ ...META, id: 'sr-cccccc', name: 'Themes', by: W2 })

  lobby.write({ type: 'ask', id: 'k1', wants: 'yes', yes: 'Done', title: 'Run it' }, finish('lee'))
  themes.write(finish('claude', 'Shipped'))
  await w.clock.advance(MIN)
  await $.session.start(CONVERSATION)

  const joined = String((await w.call('join', { session: 'sr-bbbbbb' })).result)

  expect(joined).toMatch(
    /^Joined Lobby \(sr-bbbbbb\)\. It had been finished by the user; joining it reopened it\. Correct anything on it that is stale against what you know\. The board as it stands:\n/,
  )
  expect(linesOf(w, lobby.paths.log(W1)).map(line => line.type)).toEqual(['unfinish'])
  expect(w.state.board).toMatchObject({ waiting: 1 })
  expect(w.state.board?.finished).toBeUndefined()

  expect(String((await w.call('join', { session: 'sr-cccccc' })).result)).toContain(
    'It had been finished by Claude (Shipped); joining it reopened it.',
  )
})

/** What a join onto a session other live windows are on says of them. */
const SHARED_ONE =
  "Another window is on this session now: carry on here only if your work is that window's; if it is new, start a session of your own."

test('a join onto a session another live window is on goes through, saying so before the rest', async ($, on) => {
  const w = world($, on)
  const lobby = w.elsewhere({ ...META, id: 'sr-bbbbbb', name: 'Lobby', by: W2 })

  lobby.beat()
  await $.session.start(CONVERSATION)

  const joined = await w.call('join', { session: 'sr-bbbbbb' })

  expect(String(joined.result)).toStartWith(
    `Joined Lobby (sr-bbbbbb). ${SHARED_ONE} Correct anything on it that is stale against what you know. The board as it stands:\n`,
  )
  expect(w.state.attachment).toMatchObject({ session: 'sr-bbbbbb' })
})

test('a join onto a session several other live windows are on counts them', async ($, on) => {
  const w = world($, on)
  const lobby = w.elsewhere({ ...META, id: 'sr-bbbbbb', name: 'Lobby', by: W2 })

  lobby.beat()
  w.beat('sr-bbbbbb', { writer: W3, attachedAt: T0, seenAt: w.clock.now() })
  await $.session.start(CONVERSATION)

  expect(String((await w.call('join', { session: 'sr-bbbbbb' })).result)).toContain(
    'Joined Lobby (sr-bbbbbb). 2 other windows are on this session now: carry on here only if your work is theirs; if it is new, start a session of your own. Correct anything',
  )
})

test('a join counts a window last seen STALE_MS ago, and says nothing of one seen any earlier', async ($, on) => {
  const w = world($, on)
  const lobby = w.elsewhere({ ...META, id: 'sr-bbbbbb', name: 'Lobby', by: W2 })
  const themes = w.elsewhere({ ...META, id: 'sr-cccccc', name: 'Themes', by: W3 })

  lobby.beat()
  themes.beat()
  await $.session.start(CONVERSATION)
  await w.clock.advance(STALE_MS)

  expect(String((await w.call('join', { session: 'sr-bbbbbb' })).result)).toStartWith(
    `Joined Lobby (sr-bbbbbb). ${SHARED_ONE} Correct anything`,
  )

  await w.clock.advance(1)

  expect(String((await w.call('join', { session: 'sr-cccccc' })).result)).toStartWith(
    'Joined Themes (sr-cccccc). Correct anything',
  )
})

test('the conversation after a /clear, joining the session the one before held, is told of no other window', async ($, on) => {
  const w = world($, on)
  const { id } = await w.begin()

  await $.session.end({ reason: 'clear', sessionId: W1, resume: { id: W1 } })
  w.become({ conversation: W2 })
  await w.clock.advance(MIN)

  expect(String((await w.call('join', { session: id })).result)).toStartWith(
    `Joined Help desk redesign (${id}). Correct anything`,
  )
})

test('a window joining the session it holds again is told of no other window', async ($, on) => {
  const w = world($, on)
  const { id } = await w.begin()

  await w.clock.advance(MIN)

  expect(String((await w.call('join', { session: id })).result)).toStartWith(
    `Joined Help desk redesign (${id}). Correct anything`,
  )
})

test('a join reopening a finished session another live window is on says both, the reopening first', async ($, on) => {
  const w = world($, on)
  const lobby = w.elsewhere({ ...META, id: 'sr-bbbbbb', name: 'Lobby', by: W2 })

  lobby.write(finish('lee'))
  lobby.beat()
  await $.session.start(CONVERSATION)

  expect(String((await w.call('join', { session: 'sr-bbbbbb' })).result)).toStartWith(
    `Joined Lobby (sr-bbbbbb). It had been finished by the user; joining it reopened it. ${SHARED_ONE} Correct anything on it that is stale against what you know.`,
  )
})

test('a line posted to a finished session leaves it finished: only a join reopens it, once', async ($, on) => {
  const w = world($, on)
  const lobby = w.elsewhere({ ...META, id: 'sr-bbbbbb', name: 'Lobby', by: W2 })

  w.put(
    lobby.paths.log('cli'),
    file([T0, finish('lee')], [T0 + MIN, park('p1', 'From a script')]),
  )
  await w.clock.advance(2 * MIN)
  await $.session.start(CONVERSATION)
  await w.call('join', { session: 'sr-bbbbbb' })
  await w.call('join', { session: 'sr-bbbbbb' })

  expect(linesOf(w, lobby.paths.log(W1)).map(line => line.type)).toEqual(['unfinish'])
})

test("board reads back the session's open items with their ids", async ($, on) => {
  const w = world($, on)
  const { id } = await w.begin()
  const ask = await asked(w, reviewRound(1))
  const read = String((await w.call('board')).result)

  expect(read).toContain(`sitrep board: Help desk redesign (${id})`)
  expect(read).toContain(`- ${ask} wants a yes (Approve), waiting on the user: Review round 1`)
})

test('every tool but start and join refuses while no session is attached, saying to start or join one', async ($, on) => {
  const w = world($, on)

  await $.session.start(CONVERSATION)

  for (const tool of TOOLS.slice(2)) {
    expect(
      (await w.call(tool, { item: 'k1', text: 'x', title: 'x', wants: 'yes', yes: 'Done' })).deny,
      tool,
    ).toBe('No session is attached to this window: start one, or join one by its id, first.')
  }
})

test("a subagent's call is refused, telling it to put the item in its report", async ($, on) => {
  const w = world($, on)

  await w.begin()

  const before = new Map(w.files)

  for (const tool of TOOLS) {
    const answer = await w.call(
      tool,
      { ...HELP_DESK, wants: 'yes', yes: 'Done', title: 'Run it' },
      'a1',
    )

    expect(answer.deny, tool).toContain('Put this in your report instead')
  }

  expect(w.files).toEqual(before)
})
