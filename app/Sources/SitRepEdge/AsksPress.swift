import CoreGraphics
import SitRepCore
import SitRepPanel

/// What a press on the asks panel comes to, for the run holding it to act on.
enum AsksPress: Equatable {
    /// A page dot paged it, and nothing else.
    case paged
    /// A multi-choice's option ticked or unticked, and nothing sent.
    case ticked
    /// An answer's row, Ignore, or a multi-choice's Send: the answer to hold.
    case answer(Answering)
    /// The sending line's Undo: the answer held taken back.
    case undo
    /// Snooze ▾: the ask it shows, by its id, and its session's, to snooze from a menu at this point on the stage.
    case snooze(ask: String, of: String, at: CGPoint)
    /// Explain: the ask it shows, to explain, and the jump its row makes, as Open in Claude's, the row by its key.
    case explain(ItemOf, row: String)
    /// A briefing's Brief me: the answer to send at once, and the jump its row makes, as Explain's.
    case brief(Answering, row: String)
    /// Open in Claude: the jump its row makes, the row by its key.
    case open(row: String)
}

extension AsksPanel {
    /// A press at a point on the stage on it as shown (DESIGN, "Answering from the panel"): a page dot slides to its ask
    /// at once, as it pages the same whatever ask shows, though not under the fingers; the rest once its asks have
    /// stopped sliding and what it shows has settled (`settle`). An answer's row, or Ignore, holds that answer, while
    /// none is held, but a multi-choice's option, which it ticks or unticks, and its Send, which holds the options
    /// ticked (DESIGN, "A multi-choice ask"); Undo takes the held one back; Snooze ▾ offers the snooze of the ask
    /// shown; Explain explains it, while no answer is held, and jumps as Open in Claude does; Open in Claude jumps as
    /// its row does. On a briefing's page, its own (`pressed(_:of:on:)`). Nil off it, or on nothing of it that takes a
    /// press now.
    mutating func press(
        at point: CGPoint, _ rows: some AsksRows, _ board: PanelBoard, mirror: CGAffineTransform, reducesMotion: Bool,
        at time: Double
    ) -> AsksPress? {
        guard let asks = shown, asks.contains(point) else {
            return nil
        }

        let part = part(at: point, mirror: mirror)

        if case let .page(page)? = part, !isFollowing {
            self.page(to: page, rows, board, reducesMotion: reducesMotion)
            return .paged
        }
        guard !isSliding, isSettled(at: time), let part else {
            return nil
        }

        return pressed(part, of: asks, at: point)
    }

    /// A key pressing a part of it (DESIGN, "Keys"), on the ask shown wherever the pointer is, as a click on the part's
    /// middle does (`press`): nothing where the part doesn't show or takes no click now, as an answer's row, Ignore or
    /// Explain while an answer is held, Snooze ▾ while Snooze offers no time, or Undo with no sending line, nor while
    /// fingers carry its asks. A page dot pages it beat or none, as its click does, the beat after it holding the next
    /// key only where it paged within one; any other part waits out the beat after a change the keys didn't make
    /// (`isSettled(forKeysAt:)`), its asks sliding or not.
    mutating func key(
        _ part: AsksPart, _ rows: some AsksRows, _ board: PanelBoard, mirror: CGAffineTransform, reducesMotion: Bool,
        at time: Double
    ) -> AsksPress? {
        guard let asks = shown, !isFollowing, let middle = asks.middle(of: part),
              Self.part(of: asks, own: middle, holding: isHolding) == part
        else {
            return nil
        }
        if case let .page(page) = part {
            self.page(
                to: page, rows, board, reducesMotion: reducesMotion, byKeys: true, settled: isSettled(forKeysAt: time)
            )
            return .paged
        }

        return isSettled(forKeysAt: time) ? pressed(part, of: asks, at: asks.stagePoint(middle, mirror: mirror)) : nil
    }

    /// What a press on a part of the page shown comes to, at this point on the stage, a page dot's paging aside: the
    /// sending line's Undo and Open in Claude, which an ask's page and a briefing's have alike, else the page's own.
    private mutating func pressed(_ part: AsksPart, of asks: AsksShown, at point: CGPoint) -> AsksPress? {
        switch (part, asks.item) {
        case (.undo, _): .undo
        case (.open, _): .open(row: asks.row)
        case let (_, .ask(ask)): pressed(part, of: ask, on: asks, at: point)
        case let (_, .briefing(briefing)): pressed(part, of: briefing, on: asks)
        }
    }

    /// What a press on a part of an ask's own page comes to.
    private mutating func pressed(
        _ part: AsksPart, of ask: PanelAsk, on asks: AsksShown, at point: CGPoint
    ) -> AsksPress? {
        let session = asks.session.id

        switch part {
        case let .answer(row) where ask.isMulti:
            choosing.tick(row, of: ask, of: session)
            return .ticked
        case let .answer(row):
            return .answer(Answering(.words(ask.answers[row]), to: ask.id, of: session, wanting: ask.wants.shape))
        case .send:
            let options = choosing.options(of: ask, of: session)

            return options.isEmpty
                ? nil : .answer(Answering(.ticked(options), to: ask.id, of: session, wanting: .multi))
        case .ignore:
            return .answer(Answering(.ignore, to: ask.id, of: session, wanting: ask.wants.shape))
        case .snooze:
            return .snooze(ask: ask.id, of: session, at: point)
        case .explain:
            return .explain(ItemOf(session: session, item: ask.id), row: asks.row)
        case .page, .open, .undo:
            return nil
        }
    }
}
