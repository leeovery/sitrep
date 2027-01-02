import Foundation
import SitRepCore
import SitRepPanel

/// The board `watch` last printed, in the panel's terms: its rows as the panel's sessions, in the panel's order, its
/// Snoozed rows apart from them, its head, what lights the notch, and what is new. Core decided the rows; this orders
/// Needs you's asks, briefings and turns (`inPanelOrder`), counts what needs Lee, all three alike, and says them as the
/// panel does.
public struct PanelBoard: Equatable, Sendable {
    /// In the panel's order: the menu's, and the card's but for Snoozed.
    public let sessions: [Session]
    /// The card's Snoozed rows, the soonest to wake first, which the menu leaves out.
    public let snoozed: [Session]
    /// "11 need you": the asks and stops waiting, the briefings, and the sessions at Lee's turn.
    public let head: Head
    /// What lights the notch: an ask while any waits, else a briefing while one does, else Lee's turn while any session
    /// stands at it; nil with none (DESIGN, "The notch and its panel", 13 November 2026).
    public let need: Need?
    /// The rows holding a line needing Lee that is new on this board, by their sessions: the notch's pulse, and each
    /// row's wash.
    public let new: Set<String>
    /// The sessions this board moved into Lee's turn, by their ids (`LastBoard.newTurns`): the notch's pulse.
    public let newTurns: Set<String>
    /// What pulses the notch as it comes, as Lee set it: a new ask, Lee's turn, or both.
    public let pulses: Set<Announced>
    /// While the board is stale, when it was last known current, "as of 12:04".
    public let asOf: String?
    /// The asks the asks panel answers, a yes, a single or multi-choice or a words ask, by their Needs you rows'
    /// sessions: each row's asks waiting on Lee, in its lines' order, the newest first, each timed as its line is. A
    /// row of Claude Code's own prompts alone, or of briefings, has none.
    public let asks: [String: [PanelAsk]]
    /// The briefings it answers, by their rows' sessions, a row's in Needs you, of asks, of stops or of briefings
    /// alone: each waiting on Lee, the newest opened first. A row with neither has no arrow.
    public let briefings: [String: [PanelBriefing]]

    /// Until `watch` prints its first line.
    static let looking = Head(title: "Looking for sessions…", count: "")
    /// `watch` stopped before it printed any.
    public static let unread = Head(title: "SitRep can't read the board", count: "")

    /// Before `watch` prints its first line.
    public init() {
        self.init(LastBoard())
    }

    /// With no `watch` to run, its head says why.
    public init(unrun why: String) {
        self.init(sessions: [], snoozed: [], head: Head(title: why, count: ""))
    }

    /// The board as last heard, the sessions a window holds that this Mac does not show (`notHere`) drawn as away ones
    /// are (DESIGN, stage 8, "The rows"), and what pulses the notch, a new ask alone unless Lee set otherwise. While it
    /// is stale, its rows stay as they were and its head says when it was last known current, "as of 12:04", as the
    /// menu's does.
    public init(
        _ last: LastBoard, notHere: Set<String> = [], pulses: Set<Announced> = [.ask],
        clock: Date.FormatStyle = .init(date: .omitted, time: .shortened)
    ) {
        guard let board = last.board else {
            let head = last.stale == nil ? Self.looking : Self.unread

            self.init(sessions: [], snoozed: [], head: head)
            return
        }

        let waiting = [Eyebrow.Count].waiting { need in
            switch need {
            case .ask: board.head.needYou
            case .briefing: board.head.briefings
            case .turn: board.rows.count { $0.section == .yourTurn }
            }
        }
        let head = Head(needYou: waiting.total, sessions: board.head.sessions)
        let asOf = last.staleSince.map { "as of \($0.formatted(clock))" }
        // stale, the last line's arrivals are not new again
        let isCurrent = last.stale == nil

        self.init(
            sessions: board.rows.map { Session($0, isHere: !notHere.contains($0.session)) }.inPanelOrder(),
            snoozed: board.snoozed.map { Session($0, isHere: !notHere.contains($0.session)) },
            head: asOf.map { Head(title: head.title, count: $0) } ?? head,
            need: waiting.lit,
            new: isCurrent ? board.newRows : [],
            newTurns: isCurrent ? last.newTurns : [],
            pulses: pulses,
            asOf: asOf,
            asks: Self.answerable(board), briefings: board.panelBriefings
        )
    }

    /// A board of these rows, none in Snoozed, as a picture of the edge shows one, in the panel's order: its head from
    /// their counts, the rows new on it by their sessions, which pulse the notch, and the asks and the briefings the
    /// asks panel answers, by their sessions.
    public init(
        rows: [Session], new: Set<String> = [], asks: [String: [PanelAsk]] = [:],
        briefings: [String: [PanelBriefing]] = [:]
    ) {
        let waiting = [Eyebrow.Count].waiting(in: rows.filter { $0.section == .needsYou })

        self.init(
            sessions: rows.inPanelOrder(), snoozed: [], head: Head(needYou: waiting.total, sessions: rows.count),
            need: waiting.lit, new: new, asks: asks, briefings: briefings
        )
    }

    private init(
        sessions: [Session], snoozed: [Session], head: Head, need: Need? = nil, new: Set<String> = [],
        newTurns: Set<String> = [], pulses: Set<Announced> = [.ask], asOf: String? = nil,
        asks: [String: [PanelAsk]] = [:], briefings: [String: [PanelBriefing]] = [:]
    ) {
        self.sessions = sessions
        self.snoozed = snoozed
        self.head = head
        self.need = need
        self.new = new
        self.newTurns = newTurns
        self.pulses = pulses
        self.asOf = asOf
        self.asks = asks
        self.briefings = briefings
    }

    /// What the asks panel shows of a session, a page each: its asks, then its briefings.
    func items(of session: String) -> [PanelItem] {
        (asks[session] ?? []).map(PanelItem.ask) + (briefings[session] ?? []).map(PanelItem.briefing)
    }

    /// The asks each Needs you row's lines show that the board lists, waiting on Lee, by the rows' sessions: none for a
    /// row whose lines are Claude Code's own prompts alone, its briefings or its turn.
    private static func answerable(_ board: Board) -> [String: [PanelAsk]] {
        board.rows.filter { $0.section == .needsYou }.reduce(into: [:]) { asks, row in
            let answerable = row.lines.compactMap { line in
                line.ask.flatMap { board.ask($0, of: row.session) }.flatMap {
                    $0.waitsOnLee ? PanelAsk($0, of: line) : nil
                }
            }

            if !answerable.isEmpty {
                asks[row.session] = answerable
            }
        }
    }

    /// Whether anything needs Lee, an ask, a briefing or his turn: the notch lit, at its size for it.
    public var needsLee: Bool { need != nil }

    /// Tells the notch what this board brings after the last: a row new on it, or a session moved into Lee's turn,
    /// pulses the notch where Lee has that pulse on; something needing Lee where nothing did, with no pulse, as on
    /// every run's first line or a briefing landing, lights it with none. Nothing needing Lee any more the notch hears
    /// from its frames' `needsLee`.
    public func tell(_ notch: any Notch, after last: PanelBoard) {
        if pulses.contains(.ask) && !new.isEmpty || pulses.contains(.turn) && !newTurns.isEmpty {
            notch.newAsk()
        } else if needsLee, !last.needsLee {
            notch.needsLeeQuietly()
        }
    }

    /// The board told again, as what this Mac shows changes: nothing on it new again, so nothing pulses or washes
    /// twice for one line.
    public var retold: PanelBoard {
        PanelBoard(
            sessions: sessions, snoozed: snoozed, head: head, need: need, pulses: pulses, asOf: asOf,
            asks: asks, briefings: briefings
        )
    }

    /// The card's rows: the panel's, then Snoozed's.
    public var cardSessions: [Session] { sessions + snoozed }

    /// Nothing for the card to list: no row, nor any in Snoozed.
    public var isEmpty: Bool { sessions.isEmpty && snoozed.isEmpty }
}

extension Session {
    /// A row as the panel draws it, keyed by its session so it keeps its place: its project by name; its session's
    /// name; its lines, and how many briefings wait beside an ask's; and what its title leaves unsaid beneath them
    /// (`Board.Row.beneath`). Not here, a held one is drawn away, keeping its words.
    init(_ row: Board.Row, isHere: Bool = true) {
        self.init(
            id: row.session, project: row.projectName, name: row.name, kind: Kind(row.newest.kind),
            away: row.isAway || !isHere, lines: row.lines.map(Line.init),
            briefingsBeside: row.needsLee ? row.briefings : 0, sub: row.beneath
        )
    }

    /// A Snoozed row as the card draws it, its asks', its briefings' or its turn's, named as a Needs you row is: its
    /// project beneath its name; when its soonest line wakes in its time's place, none for a turn snoozed until it
    /// moves.
    init(_ row: Board.SnoozedRow, isHere: Bool = true) {
        self.init(
            id: row.session, project: row.projectName, name: row.name, kind: Kind(asleep: row.kind),
            away: row.isAway || !isHere, lines: row.lines.map(Line.init), sub: row.projectName,
            wakesAt: row.wakesAt.map { $0.timeIntervalSince1970 * 1000 }
        )
    }
}

private extension Board.Row {
    /// What goes beneath a row's title. Needing Lee, its session's name is its title, so its project, or, away, that no
    /// window holds it; any other's title is its newest line's words, so its project and its session, away or not, as
    /// nothing else on it names them.
    var beneath: String {
        guard needsLee else {
            return "\(projectName) · \(name)"
        }

        return isAway ? second : projectName
    }
}

extension Session.Line {
    /// A line as the panel draws it: its lead, then after a space its subject, in mono or plain, or the wake it counts
    /// down to, and a question's "+2"; its time from `since`.
    init(_ line: Board.Row.Line) {
        let words = line.first
        let isFollowed = words.mono != nil || words.subject != nil || words.until != nil

        self.init(
            ask: line.ask, stop: Session.Stop(line.kind), title: isFollowed ? words.lead + " " : words.lead,
            code: words.mono, subject: words.subject, until: words.until.map { $0.timeIntervalSince1970 * 1000 },
            more: words.more, since: line.since.timeIntervalSince1970 * 1000
        )
    }

    /// An ask asleep, a briefing or a turn, its title its words, its time from `since`.
    init(_ line: Board.SnoozedRow.Line) {
        self.init(ask: line.ask, title: line.first.lead, since: line.since.timeIntervalSince1970 * 1000)
    }
}

private extension PanelAsk {
    /// An ask as the asks panel answers it: a yes by its one button, a single or multi-choice by its options and
    /// Claude's picks among them, a words ask in Claude; timed as its line on the row is.
    init(_ ask: Board.Ask, of line: Board.Row.Line) {
        let (wants, answers, recommended): (Wants, [String], [String]) = switch ask.wants {
        case .yes: (.yes, ask.yes.map { [$0] } ?? [], [])
        case .single: (.single, ask.options, Array(ask.recommended.prefix(1)))
        case .multi: (.multi, ask.options, ask.recommended)
        case .words: (.words, [], [])
        }

        self.init(
            id: ask.id, title: ask.title, wants: wants, answers: answers, recommended: recommended,
            since: line.since.timeIntervalSince1970 * 1000
        )
    }
}

extension PanelAsk.Wants {
    /// What it wants, as the board and `sitrep answer --wants` say it.
    public var shape: Board.Ask.Wants {
        switch self {
        case .yes: .yes
        case .single: .single
        case .multi: .multi
        case .words: .words
        }
    }
}

private extension Session.Stop {
    /// What a line of this kind stops its window on; nil for an ask, a briefing or a turn.
    init?(_ kind: Board.Row.Line.Kind) {
        switch kind {
        case .permission: self = .permission
        case .question: self = .question
        case .ask, .briefing, .yourTurn, .working, .onItsWork: return nil
        }
    }
}

private extension Session.Kind {
    /// A row's, by its newest line's.
    init(_ kind: Board.Row.Line.Kind) {
        self = switch kind {
        case .ask, .permission, .question: .needs
        case .briefing: .briefing
        case .yourTurn: .turn
        case .working: .working
        case .onItsWork: .onItsWork
        }
    }

    /// A Snoozed row's, by what it is of.
    init(asleep kind: Board.SnoozedRow.Line.Kind) {
        self = switch kind {
        case .ask: .snoozed
        case .briefing: .snoozedBriefing
        case .yourTurn: .snoozedTurn
        }
    }
}
