/**
 * sitrep's values in `$.state`: the session this window is attached
 * to, that session as its files fold, the board as Claude last saw it, the
 * sessions around it as the board draws them, the window's own state as Lee
 * works the board, what Claude's calls named as they were answered, what
 * the window is doing, and Snooze's choices as the app set them.
 *
 * The engine takes only a self-contained contract, so the board's types
 * mirror core's (core/types.ts, core/state.ts). hooks/board.ts converts a
 * folded session to a board and back, and hooks/activity.ts hands the
 * window's activity to core and back, so the compiler holds each to the
 * other.
 */

export type SitrepWants = 'yes' | 'single' | 'multi' | 'words'

export type SitrepAskKind = 'review' | 'decide' | 'try' | 'do'

export type SitrepVerdict =
  | 'yes'
  | 'choose'
  | 'tick'
  | 'answer'
  | 'comment'
  | 'ignore'
  | 'pickup'
  | 'explain'
  | 'brief'

export type SitrepDelivery = 'delivered' | 'waiting' | 'closed' | 'void'

export type SitrepStatus = {
  name: string
  summary: string
  now: string[]
  next?: string
  at: number
  by: string
}

export type SitrepReply = {
  id: string
  item: string
  verdict: SitrepVerdict
  option?: string
  /** A tick's options, in its ask's order of them. */
  ticked?: string[]
  note?: string
  /** A pick-up's: the session it went to, by its id; none on one written before pick-ups said. */
  to?: string
  by: string
  at: number
  delivery: SitrepDelivery
  deliveredAt?: number
  voidedAt?: number
  /** Why it went void, as core's `Voided` says. */
  voided?: 'changed' | 'finished' | 'answered' | 'resolved' | 'dropped' | 'seen'
  /** Settled while its item stood closed, which has reopened since: core's `isHistory`. */
  isHistory?: boolean
}

export type SitrepPosted = {
  id: string
  by: string
  at: number
  openedAt: number
  closedAt?: number
  /** Who closed it: core's `ClosedBy`. */
  closedBy?: 'answer' | 'ignore' | 'claude' | 'drop' | 'seen'
  /** When Claude resolved it after Lee closed it: core's `Posted`'s. */
  alsoResolvedAt?: number
  editedAt?: number
  reason?: string
  ref?: string
}

export type SitrepAsk = SitrepPosted & {
  type: 'ask'
  wants: SitrepWants
  yes?: string
  kind?: SitrepAskKind
  title: string
  where?: string
  options?: string[]
  /** Those of its options Claude recommends: core's `recommended`. */
  recommended?: string[]
  needs?: string
  state: 'waiting' | 'replied' | 'closed' | 'ignored'
  answer?: SitrepReply
  /** Lee's answer on its way to it: core's `answerOnItsWay`. */
  answerOnItsWay?: SitrepReply
  replies: SitrepReply[]
  /** When Lee's snooze of it wakes, while it holds: core's `snoozedUntil`. */
  snoozedUntil?: number
  /** When Lee's snooze of it ran out: core's `wokeAt`. */
  wokeAt?: number
}

export type SitrepParked = SitrepPosted & {
  type: 'park'
  title: string
  where?: string
  state: 'parked' | 'picked' | 'closed' | 'dropped'
  answer?: SitrepReply
  /** Lee's answer on its way to it: core's `answerOnItsWay`. */
  answerOnItsWay?: SitrepReply
  replies: SitrepReply[]
}

/** A briefing: core's `Briefing`. */
export type SitrepBriefing = SitrepPosted & {
  type: 'briefing'
  title: string
  ref: string
  state: 'waiting' | 'briefed' | 'seen' | 'ignored' | 'closed'
  answer?: SitrepReply
  /** Lee's Brief me on its way to it: core's `answerOnItsWay`. */
  answerOnItsWay?: SitrepReply
  replies: SitrepReply[]
  /** When Lee's snooze of its session wakes, while it holds: core's `snoozedUntil`. */
  snoozedUntil?: number
}

export type SitrepItem = SitrepAsk | SitrepParked | SitrepBriefing

/** A change of a session's status: core's `StatusLine`. */
export type SitrepStatusLine = {
  at: number
  by: string
  text: string
  detail: string[]
}

/** Where a window is: core's `Where`. */
export type SitrepWhere = {
  device?: string
  terminal?: string
  tmux?: { socket: string; pane: string }
}

/** A tool as a row shows it: core's `ToolShown`. */
export type SitrepToolShown = { name: string; subject?: string }

/** A question as a row shows it: core's `QuestionShown`. */
export type SitrepQuestionShown = { text: string; count: number }

/** Tasks of one kind a turn left running: core's `Tasks`. */
export type SitrepTasks = { count: number; first: string }

/** What a turn left pending that will wake its window: core's `Work`. */
export type SitrepWork = {
  agents?: SitrepTasks
  workflows?: SitrepTasks
  shells?: SitrepTasks
  monitors?: SitrepTasks
  others?: SitrepTasks
  wakes?: { count: number; at?: number }
}

/** What a window is doing, and since when: core's `WindowState`. */
export type SitrepWindowState = {
  is: 'working' | 'permission' | 'question' | 'onItsWork' | 'yourTurn'
  since: number
  tool?: SitrepToolShown
  question?: SitrepQuestionShown
  work?: SitrepWork
}

export type SitrepPresence = {
  writer: string
  attachedAt: number
  seenAt: number
  leftAt?: number
  where?: SitrepWhere
  version?: string
  state?: SitrepWindowState
  loadedAt?: number
}

/** A call waiting on Lee: core's `Stop`. */
export type SitrepStop = { call: string; at: number; agentId?: string } & (
  { is: 'permission'; tool: SitrepToolShown } | { is: 'question'; question?: SitrepQuestionShown }
)

/** What this window has heard of its own doing, its heartbeat's state worked out from it: core's `Activity`, with when the load that kept it began. */
export type SitrepActivity = {
  loadedAt?: number
  turnAt?: number
  /** The running turn's id, as its `turn.start` carried it: core's `Activity`'s. None from a load before 29 November 2026. */
  turnId?: string
  endedAt?: number
  /** Set where the last turn ended stopped: core's `Activity`'s. None from a load before 30 November 2026. */
  isAborted?: true
  tools: { call: string; tool: SitrepToolShown }[]
  asked: { call: string; tool: string; input: { [argument: string]: string }; agentId?: string }[]
  stops: SitrepStop[]
  work?: SitrepWork
  /** The monitors heard started: core's `Watch`. */
  watches: { task: string; isPersistent: boolean }[]
}

/** A finished session: core's `Finished`. */
export type SitrepFinished = {
  at: number
  by: string
  who: 'lee' | 'claude'
  reason?: string
}

/** A folded session as plain data: core's `Session`, its map of items and set of ids as lists. */
export type SitrepBoard = {
  id: string
  project: string
  root: string
  created: number
  by: string
  status: SitrepStatus
  asks: SitrepAsk[]
  parked: SitrepParked[]
  /** None from a load before briefings. */
  briefings?: SitrepBriefing[]
  /** Every item, in the order posted. */
  items: SitrepItem[]
  replies: SitrepReply[]
  /** None from a load before the history was the board's. */
  history?: SitrepStatusLine[]
  /** Always empty: a build from before notes went draws a board this one wrote, its drawing reading the notes unguarded. */
  log: []
  presence: SitrepPresence[]
  isOpen: boolean
  deliverer?: string
  waiting: number
  finished?: SitrepFinished
  /** The project its latest move names, by key: core's `movedTo`. */
  movedTo?: string
  /** The key of the project it is filed under, as the window holding it last folded it: its folder's, or the one a move took it to; none from a load before moves (17 November 2026). */
  filedUnder?: ProjectKey
  ids: string[]
  updatedAt: number
}

/**
 * The key of the folder a session's files are in, the project's it was
 * started in, which no move changes: what every ref to a session the window
 * keeps in `$.state` names. Type-only, as `ProjectKey` is: both are strings
 * as stored, branded so the compiler tells one from the other, as core's
 * are. A press makes a kept ref of a drawn one by the session's id
 * (hooks/actions.ts's `kept`, through hooks/folders.ts).
 */
export type FolderKey = string & { readonly __folder: true }

/** The key of the project a session is filed under, its folder's or the one its latest move names: what the board's views draw by, and every ref to a session they draw names. Type-only. */
export type ProjectKey = string & { readonly __project: true }

/** Either kind of key: a ref by which a session's folder is found by its id. */
export type SessionKey = FolderKey | ProjectKey

/** The session this window is attached to, and as whom. */
export type SitrepAttachment = {
  /** The folder its files are in, which no move changes. The project it is filed under is its board's `filedUnder`. */
  project: FolderKey
  session: string
  /** Claude Code's session id the window attached as: its file and heartbeat in the session. */
  writer: string
  attachedAt: number
}

/**
 * A session by a project's key and its id. Every ref the window keeps names
 * the folder its files are in (`FolderKey`, the default); one the board's
 * views draw names the project they show the session in (`ProjectKey`),
 * until a press keeps it, which finds the folder by its id.
 */
export type SitrepSessionRef<K extends SessionKey = FolderKey> = {
  project: K
  session: string
}

/** An item of a session's, wherever the board shows it. */
export type SitrepItemRef<K extends SessionKey = FolderKey> = SitrepSessionRef<K> & { item: string }

/** A reply of Lee's to an item, waiting in Ready to send: the item it answers, and what it says. */
export type SitrepQueuedReply<K extends SessionKey = FolderKey> = SitrepItemRef<K> & {
  verdict: SitrepVerdict
  option?: string
  /** A tick's options, in its ask's order of them. */
  ticked?: string[]
  note?: string
}

/**
 * A comment of Lee's on no item, waiting in Ready to send, which only his
 * message to the window's own Claude carries: its words; the session the
 * window held as Lee began it; and, as its item, an id of its own that is
 * no item's. A build before it finds no item by that id, so leaves it where
 * it is, undrawn and unsent.
 */
export type SitrepAdded = SitrepItemRef & { verdict: 'added'; note: string }

/** What waits in Ready to send: a reply to an item, or a comment on none, told apart by the verdict (core's `isAdded`). */
export type SitrepQueued = SitrepQueuedReply | SitrepAdded

/** What the prompt box's next Enter writes to, and where Lee began it. */
type SitrepWriting<K extends SessionKey = FolderKey> = SitrepItemRef<K> & {
  /** Where Lee began it, and the only surface whose Enter it takes: the terminal's prompt, or Claude's app's. */
  surface: 'terminal' | 'mobile'
  /** The words the mode put in the prompt box to be written again, if any. */
  filled?: string
}

/**
 * An item Lee is writing to in the prompt box: the next Enter there queues
 * what was written as an ask's answer or a comment on it, or as the note of
 * a parked item's pick-up, and nothing goes to Claude. The item's title, for
 * the band to name it wherever the item is.
 */
export type SitrepAnsweringItem<K extends SessionKey = FolderKey> = SitrepWriting<K> & {
  /** What the words are: an ask's answer or a comment on it, or a pick-up's note. An older load's value is one of the first two. */
  as: 'answer' | 'comment' | 'pickup'
  title: string
}

/** A comment on no item Lee is writing in the prompt box (`SitrepAdded`), which the next Enter there queues by the id it is given here. */
export type SitrepAdding = SitrepWriting & { as: 'added' }

/** What Lee is writing in the prompt box for Ready to send: to an item, or a comment on none. */
export type SitrepAnswering = SitrepAnsweringItem | SitrepAdding

/** Replies this window wrote into another session's inbox, by their ids: shown in Ready to send until Claude has them. */
export type SitrepSent = SitrepSessionRef & { replies: string[] }

/** A reply as a line of a session's file: core's `ReplyBody`. */
export type SitrepReplyBody = {
  type: 'reply'
  id: string
  item: string
  verdict: SitrepVerdict
  option?: string
  ticked?: string[]
  note?: string
  to?: string
}

/** A comment on no item as a message in flight carries it, with the id its claim drew: a line of no session's file, as `SitrepReplyBody` is one. */
export type SitrepAddedBody = { id: string; item: string; verdict: 'added'; note: string }

/** What a message in flight carries: a reply to an item, or a comment on none. */
export type SitrepCarried = SitrepReplyBody | SitrepAddedBody

/** Whose replies a message carries: Lee's send from this window's board, or what other sessions left in its inbox. */
export type SitrepSource = 'send' | 'inbox'

/**
 * Lee's replies submitted as Lee's own message, one message submitted at a
 * time whatever its source: held by the window while Claude is mid-turn, or
 * behind a message ahead of it, then on their way until Claude Code has
 * taken it and its lines are written into the session it went to, and a
 * pick-up of another session's item into that session.
 */
export type SitrepInFlight = SitrepSessionRef & {
  source: SitrepSource
  /** The window's writer as it claimed the message: whose file in the session records it, and in the session of each item another session of its project parked. */
  writer: string
  /** The message, exactly as submitted: the text the turn it starts carries. */
  text: string
  /** The replies the message carries, their ids fixed as it was claimed: each naming its item by its own id, or a pick-up of another session's item by its address (`sr-q7rx01:k3f9`), its session's id first, since two sessions' items can share an id. A send's comments on no item come last, each by the id it was queued under. */
  replies: SitrepCarried[]
  /** Each reply's line in its text, in the order of `replies`, an ask's last ending with where the message leaves it, so a held message can go without a reply settled meanwhile. None on one an older load claimed, which goes as claimed, nor on an answer that went in with Lee's prompt, never held. */
  lines?: string[]
  /** When it was claimed: with a reply it carries, what tells this claim from any other, its text written again as replies leave it. */
  claimedAt: number
  /** Whether the window still holds it, not yet submitted, for Claude's current step, its turn's end, or the message ahead of it: a send can be taken back until then. One an older load left, submitted as it was claimed, is not. */
  isHeld: boolean
  /** Whether Claude Code has taken the message, its lines still to write. */
  isTaken: boolean
  /** Set on an answer that went in with Lee's own prompt, rewritten, an image with it: never held nor submitted by the window. Builds before it read it as a send. */
  ride?: SitrepRide
}

/** The item an answer going in with Lee's prompt replies to, named as its claim's reply names it, and what it displaced in Ready to send there: the reply queued before, if one was, put back should the answer not go in. */
export type SitrepRide = { item: string; was?: SitrepQueued }

/**
 * The messages in flight as `$.state` keeps them, in the order claimed: one
 * alone, as builds before several sends kept it, several in a list, none as
 * null, so a build switched back to still reads one.
 */
export type SitrepStoredFlights = SitrepInFlight | SitrepInFlight[] | null

/** A session in brief: core's `SessionSummary`. */
export type SitrepSummary = {
  id: string
  name: string
  summary: string
  project: string
  now: string[]
  next?: string
  isOpen: boolean
  isFinished: boolean
  waiting: number
  snoozed: number
  asked: number
  /** Briefings waiting on Lee, and those waiting as posted; neither from a load before briefings. */
  briefings?: number
  unbriefed?: number
  parked: number
  created: number
  updatedAt: number
}

/** A session as views beyond its own draw it: core's `SessionBrief`. */
export type SitrepBrief = SitrepSummary & {
  parkedItems: SitrepParked[]
  asks: SitrepAsk[]
  /** None from a load before the pane drew briefings. */
  briefingItems?: SitrepBriefing[]
}

/** A parked item of a project's, and the session that parked it, by its id and its name: core's `ProjectParked`. */
export type SitrepProjectParked = SitrepParked & { session: string; name: string }

/** A list of the board's past as a view shows it, as the look carries it: core's `Listing`. */
export type SitrepListing<T> = { entries: T[]; count: number }

/** A session of a project's that is not current, in brief, and when it ended: core's `EndedSession`. */
export type SitrepEndedSession = SitrepSummary & { endedAt: number }

/**
 * A project as last read: its key, its current sessions other than the held
 * one, in brief, and what every session of it but the held one parked; and,
 * only for the projects the board draws them for, its sessions' names, what
 * was taken off their Parked, and its old sessions.
 */
export type SitrepProject = {
  key: ProjectKey
  /** Its name, as its sessions read name it; none from a load before parked items were the project's. */
  name?: string
  sessions: SitrepBrief[]
  /** Oldest first, finished and idle sessions' included; none from a load before parked items were the project's. */
  parked?: SitrepProjectParked[]
  /** Every session filed under it but the held one, finished and idle ones included, by id: what names the session a pick-up went to, and says which sessions the look filed under it. Only for the held session's project, and the project of the place the open board shows; none otherwise. */
  names?: Partial<Record<string, string>>
  /** The sessions filed under other projects that the pick-ups its views list went to, by id: what names them. Only while the look carries what was taken off its Parked, and one of them went to such a session; none otherwise. */
  pickers?: Partial<Record<string, string>>
  /** What was taken off the Parked of every session filed under it, finished and idle ones included, the newest taken off first: the latest its views show, every one while they show all. Only while the open board shows a view of the project, its own or a session's, which draw them; none otherwise. */
  takenOff?: SitrepListing<SitrepProjectParked>
  /** Its sessions that are not current, the latest ended first: the latest its view shows, every one while it shows all. Only while the open board shows the project's view, which draws them; none otherwise. */
  old?: SitrepListing<SitrepEndedSession>
}

/** Another session the board draws in full, and the project it is filed under. */
export type SitrepOther = {
  project: ProjectKey
  board: SitrepBoard
}

/** Where the board is looking: a session, by its folder as the window keeps it, or as a view drew it, by its project; a project's sessions; or every project. */
export type SitrepPlace<K extends SessionKey = FolderKey> =
  | ({ level: 'session' } & SitrepSessionRef<K>)
  | { level: 'project'; project: ProjectKey }
  | { level: 'all' }

/** How much of a list of the board's past shows, opened: the latest few, or every one. */
export type SitrepShowing = 'latest' | 'all'

/** Where Claude Code seated the board: docked beside the transcript, or inline above the prompt. */
export type SitrepPlacement = 'dock' | 'inline'

/** The board pane as the window keeps it. */
export type SitrepPane = {
  /** Whether the pane is open and drawn, which the band's button follows. */
  isOpen: boolean
  /** Null at home: this session. */
  place: SitrepPlace | null
  /** The item (or status change) opened under its line, or the press asking in place what it should do (`finish:<session>`, `snooze:<session>:<ask>`, the ask opened still, `drop:<session>:<item>`, the parked item opened still). */
  selected: string | null
  /** How much each list of the board's past shows, by the list (`history:<session>`): a list missing shows as it starts, RESOLVED its latest, Status's history and Parked's picked up closed. A pane an older load saved lacks it, and is read as none. */
  shown: Partial<Record<string, SitrepShowing>>
  /** The held send Ready to send's one row for several shows, by the ids of the replies it carries, where the box has no row for each; null for the first of them. A pane an older load saved lacks it, and is read as none. */
  heldShown: string | null
  /** Where Claude Code last seated the board on each surface, as the board drawn there said; kept across closes. A surface whose board never said is missing, as is the whole from a pane an older load saved. */
  placement: Partial<Record<string, SitrepPlacement>>
}

/** How far down the docked board's list stands: the place it was moved at, and the list's first row showing there. */
export type SitrepScroll = {
  place: SitrepPlace
  top: number
}

/** New asks pulsing, and how many frames of the pulse are left. */
export type SitrepPulse = {
  asks: string[]
  frames: number
}

/** What a call's row names, as the call was answered: the call's id, and the item's title or the session's name. */
export type SitrepNamed = {
  call: string
  name: string
}

export type SitrepTimeOfDay = { hour: number; minute: number }

export type SitrepSnoozeDay =
  | 'monday'
  | 'tuesday'
  | 'wednesday'
  | 'thursday'
  | 'friday'
  | 'saturday'
  | 'sunday'

/** Snooze's choices as the app's `snooze.json` sets them (core's `SnoozeSettings`). */
export type SitrepSnooze = {
  hour: { isOn: boolean }
  later: { isOn: boolean; hours: 1 | 2 | 3 | 4 }
  tonight: { isOn: boolean; at: SitrepTimeOfDay }
  tomorrow: { isOn: boolean; at: SitrepTimeOfDay }
  weekend: { isOn: boolean; day: 'saturday' | 'sunday'; at: SitrepTimeOfDay }
  week: { isOn: boolean; day: SitrepSnoozeDay; at: SitrepTimeOfDay }
}

declare module 'claude-code' {
  interface PluginState {
    sitrep: {
      attachment: SitrepAttachment | null
      /** The attached session, folded; null with none attached. */
      board: SitrepBoard | null
      /** `boardText` as Claude last saw it: a start, a join, a read, its own post, or a turn's context. */
      seen: string | null
      /** Every project holding a current session or something parked, and the held session's, as last read. */
      projects: SitrepProject[]
      /** The other sessions the board draws in full: the session it looks at, and those replies wait for or went to. */
      others: SitrepOther[]
      /** Ready to send, in the order queued: Lee's replies, and his comments on no item. */
      queue: SitrepQueued[]
      /** Where replies written into other sessions' inboxes went, until Claude has them. */
      sent: SitrepSent[]
      /** The messages on their way to Claude. */
      inFlight: SitrepStoredFlights
      /** Whether Lee stopped Claude's turn and Claude Code refuses the window's prompts until his input, as its last refusal said. */
      stopped: boolean
      pane: SitrepPane
      /** How far down the docked board's list stands, or null at its top. */
      scroll: SitrepScroll | null
      /** What the next Enter in the prompt box writes, to an item or on none, or null. */
      answering: SitrepAnswering | null
      pulse: SitrepPulse
      /** How many replies from the board the band is flashing as just taken in; 0 for none. */
      flash: number
      /** What the latest naming calls' rows name, the latest last. */
      named: SitrepNamed[]
      /** A count moved on as time passes, so what the board draws from the time is drawn again. */
      tick: number
      /** Snooze's choices as the app's `snooze.json` last read set them, the defaults before the first look or with no file. */
      snooze: SitrepSnooze
      /** What this window has heard of its own doing, held or not: its turn, the tools it runs, the calls put to Lee, and what waits on Lee. */
      activity: SitrepActivity
    }
  }
}
