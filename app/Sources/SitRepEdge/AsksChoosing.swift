import SitRepCore
import SitRepPanel

/// The asks panel's multi-choice asks (DESIGN, "A multi-choice ask"): the options Lee ticked on each, and where the
/// keys' focus is. Ticks last for each ask until its answer is written, the asks panel closes, or the ask leaves or
/// stops wanting multi, an edit keeping those on options still offered, so paging to another ask or walking to another
/// row and back finds them. The ticks of an ask whose answer is held or on its way are its answer's: only its end lets
/// them go, the asks panel closing and the board aside, so Undo or a refusal finds them as they were. The focus is on
/// one stop of the ask shown: one of its options, held by its words so an edit moving the options never moves it to
/// another, or its Send once something is ticked.
struct AsksChoosing {
    /// A stop the focus can be on: an option, by its words, or Send.
    private enum Stop: Equatable {
        case option(String)
        case send
    }

    private var ticked: [ItemOf: Set<String>] = [:]
    /// The asks whose answers are held or on their way, whose ticks neither the board nor a close lets go.
    private var sending: Set<ItemOf> = []
    /// The stop the focus was last put on, and its ask; an ask it was put on none of starts on its first option.
    private var focused: (ask: ItemOf, stop: Stop)?

    /// An ask's rows ticked, by their places among its answers, in their order.
    func rows(of ask: PanelAsk, of session: String) -> [Int] {
        let ticked = ticked[ItemOf(session: session, item: ask.id)] ?? []

        return ask.answers.indices.filter { ticked.contains(ask.answers[$0]) }
    }

    /// An ask's options ticked, in its order: what Send sends.
    func options(of ask: PanelAsk, of session: String) -> [String] {
        rows(of: ask, of: session).map { ask.answers[$0] }
    }

    /// The option at this row ticked, or unticked where it was, the focus taken there.
    mutating func tick(_ row: Int, of ask: PanelAsk, of session: String) {
        let key = ItemOf(session: session, item: ask.id), option = ask.answers[row]
        var options = ticked[key] ?? []

        if options.remove(option) == nil {
            options.insert(option)
        }
        ticked[key] = options.isEmpty ? nil : options
        focused = (key, .option(option))
    }

    /// An ask's answer held: its ticks are its answer's until it ends.
    mutating func send(_ ask: ItemOf) {
        sending.insert(ask)
    }

    /// An ask's answer taken back or refused: its ticks are Lee's again, as they were, following the board.
    mutating func unsend(_ ask: ItemOf) {
        sending.remove(ask)
    }

    /// An ask's ticks let go, as its answer is written.
    mutating func forget(_ ask: ItemOf) {
        sending.remove(ask)
        ticked[ask] = nil
    }

    /// Every tick but a sending answer's, and the focus, let go, as the asks panel closes.
    mutating func forget() {
        ticked = ticked.filter { sending.contains($0.key) }
        focused = nil
    }

    /// Kept to a new board: the ticks of an ask it no longer lists, or that wants other than multi, let go; an edit's
    /// options kept where still offered. A sending answer's stay as they were sent.
    mutating func keep(to board: PanelBoard) {
        ticked = ticked.reduce(into: [:]) { kept, entry in
            let ask = board.asks[entry.key.session]?.first { $0.id == entry.key.item }
            let offered = ask.map { $0.isMulti ? entry.value.intersection($0.answers) : [] } ?? []
            let stays = sending.contains(entry.key) ? entry.value : offered

            if !stays.isEmpty {
                kept[entry.key] = stays
            }
        }
    }

    /// An ask's stops, as the arrows walk them: its options, then Send once something is ticked; none but a
    /// multi-choice's.
    private func stops(of ask: PanelAsk, of session: String) -> [Stop] {
        guard ask.isMulti else {
            return []
        }

        let send: [Stop] = rows(of: ask, of: session).isEmpty ? [] : [.send]

        return ask.answers.map(Stop.option) + send
    }

    /// Where the focus is on an ask: the stop it was put on while that is one still; else its last option, as for Send
    /// with nothing ticked now, or its first, as for an option an edit took away, or on an ask it was put on none of.
    /// None on any ask but a multi-choice.
    func focus(on ask: PanelAsk, of session: String) -> AsksPart? {
        let stops = stops(of: ask, of: session)

        guard let first = stops.first else {
            return nil
        }

        let was = focused.flatMap { $0.ask == ItemOf(session: session, item: ask.id) ? $0.stop : nil }
        let stop = if let was, stops.contains(was) {
            was
        } else if was == .send {
            stops[ask.answers.count - 1]
        } else {
            first
        }

        return Self.part(stop, of: ask)
    }

    /// The focus put on a stop of an ask, as the pointer moving onto it puts it; nothing where it is none of its
    /// stops.
    mutating func focus(_ part: AsksPart, on ask: PanelAsk, of session: String) {
        if let stop = Self.stop(part, of: ask), stops(of: ask, of: session).contains(stop) {
            focused = (ItemOf(session: session, item: ask.id), stop)
        }
    }

    /// The focus come onto an ask: at its first stop, or at its `last`, as `↑` comes onto it from the row below.
    mutating func arrive(on ask: PanelAsk, of session: String, last: Bool) {
        let stops = stops(of: ask, of: session)

        if let stop = last ? stops.last : stops.first {
            focused = (ItemOf(session: session, item: ask.id), stop)
        }
    }

    /// The focus walked a stop along an ask, down or up; whether it moved, which it doesn't past its first stop or its
    /// last, nor on an ask with none.
    mutating func walk(_ step: Int, on ask: PanelAsk, of session: String) -> Bool {
        let stops = stops(of: ask, of: session)

        guard let at = focus(on: ask, of: session).flatMap({ Self.stop($0, of: ask) }).flatMap(stops.firstIndex),
              stops.indices.contains(at + step)
        else {
            return false
        }

        focused = (ItemOf(session: session, item: ask.id), stops[at + step])
        return true
    }

    /// The stop a part of an ask is: an option's row, by its words, or Send; none for any other part.
    private static func stop(_ part: AsksPart, of ask: PanelAsk) -> Stop? {
        switch part {
        case let .answer(row): ask.answers.indices.contains(row) ? .option(ask.answers[row]) : nil
        case .send: .send
        case .page, .ignore, .snooze, .explain, .open, .undo: nil
        }
    }

    /// The part a stop of an ask is: its option's row, or Send.
    private static func part(_ stop: Stop, of ask: PanelAsk) -> AsksPart? {
        switch stop {
        case let .option(option): ask.answers.firstIndex(of: option).map(AsksPart.answer)
        case .send: .send
        }
    }
}
