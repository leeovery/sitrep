import CoreGraphics
import Foundation
@testable import SitRepCore
@testable import SitRepEdge
import SitRepPanel
import SitRepTestSupport
import Testing

/// A multi-choice ask on the asks panel as the notch's run has it (DESIGN, "A multi-choice ask", "The keys of a
/// multi-choice ask"): a click, a digit, or Space or `⏎` on the focused option ticks it or unticks it and sends
/// nothing; Send, `⌘⏎`, or Space or `⏎` on Send holds the options ticked as one answer, in the ask's order, wanting
/// multi; the arrows walk the options, then Send once something is ticked, then on to the next row, `↑` arriving on
/// the last stop; the focus follows the pointer and shows while the panel holds the keys; ticks last while the ask is
/// shown or comes back, an edit keeping those on options still offered, and Undo brings them back as they were. A
/// single choice has no focus, its keys as they were.
@Suite(.backstop)
struct MultiChoiceRunTests {
    private static let stage = Stage(height: 982, visibleTop: 24, visibleBottom: 982, notchY: 491)
    private static let frameMS = 1000.0 / 60
    private static let helpDesk = "needs:\(AsksBoard.helpDesk)", shifts = "needs:\(AsksBoard.shifts)"
    private static let board = AsksBoard.board(first: AsksBoard.reports)
    private static let options = AsksBoard.reports.options

    private static func setting(takesKeys: Bool = true) -> NotchRun.Setting {
        NotchRun.Setting(stage: stage, mirror: .identity, style: .meniscus, reducesMotion: false, takesKeys: takesKeys)
    }

    private static func at(_ run: NotchRun, _ pointer: CGPoint?, _ setting: NotchRun.Setting) -> NotchRun.Moment {
        NotchRun.Moment(time: run.time + frameMS, pointer: pointer, setting: setting)
    }

    /// The run holding the keys, the pointer on the row `key`'s words, its asks panel opened by `→`.
    private static func asksOpen(
        _ key: String = helpDesk, board: PanelBoard = board
    ) throws -> (run: NotchRun, pointer: CGPoint) {
        let setting = setting(), folding = Folding()

        folding.set(.snoozed, folded: false)

        let run = NotchRun(at: 1000, in: setting, folding: folding), notch = CGPoint(x: 3, y: run.notchY)

        _ = run.show(board, at(run, nil, setting))
        while run.time < 4000, run.phase != .open || run.frame.isMoving {
            run.step(at(run, notch, setting))
        }

        let panel = try #require(run.frame.panel), index = try #require(run.list.index(of: key))
        let row = run.list.content.laidFrame(index)
        let pointer = CGPoint(x: panel.frame.minX + row.minX + 60, y: panel.frame.minY + row.midY - run.scroll)

        run.step(at(run, pointer, setting))
        try #require(run.holdsKeys)
        try #require(run.key(.right, at(run, pointer, setting)) == .asks)
        try #require(run.asksShown?.row == key)
        return (run, pointer)
    }

    /// The middle of a part of the asks panel as it shows, on the stage.
    private static func part(_ part: AsksPart, _ run: NotchRun) throws -> CGPoint {
        let asks = try #require(run.asksShown), layout = asks.layout
        let own = try #require(
            layout.box(of: part, progress: asks.progress, of: asks.pages, pointsLeft: false, ticked: asks.ticked.count)
        )

        return CGPoint(x: asks.frame.minX + own.midX, y: asks.frame.minY + own.midY)
    }

    @discardableResult
    private static func press(
        _ key: PanelKey, _ run: NotchRun, _ pointer: CGPoint, ending: Int? = nil
    ) -> NotchRun.Press? {
        run.key(key, ending: ending, at(run, pointer, setting()))
    }

    private static func click(_ part: AsksPart, _ run: NotchRun) throws -> NotchRun.Press? {
        run.press(at(run, try Self.part(part, run), setting()))
    }

    private static func ticked(_ options: [String]) -> Answering {
        Answering(.ticked(options), to: "k1", of: AsksBoard.helpDesk, wanting: .multi)
    }

    private static func held(_ answering: Answering) -> AnswerNews {
        let now = Date(timeIntervalSince1970: Double(AsksBoard.at) / 1000)

        return .held(HeldAnswer(answering: answering, heldAt: now, goesAt: now.addingTimeInterval(2)))
    }

    // MARK: Ticking

    /// Its options as rows, Claude's picks first and recommended, with its Send line under them; nothing ticked, the
    /// focus on its first option.
    @Test func itShowsItsOptionsTheFocusOnTheFirst() throws {
        let (run, _) = try Self.asksOpen(), asks = try #require(run.asksShown)

        #expect(asks.ask.answers == Self.options && asks.ask.recommended == Array(Self.options.prefix(2)))
        #expect(asks.layout.send != nil && asks.ticked.isEmpty && asks.focus == .answer(0))
    }

    /// A click on an option ticks it, a second unticks it, sending nothing, whatever it ticked before.
    @Test func aClickOnAnOptionTicksItAndSendsNothing() throws {
        let (run, _) = try Self.asksOpen()

        #expect(try Self.click(.answer(2), run) == .asks)
        #expect(try Self.click(.answer(0), run) == .asks)
        #expect(run.asksShown?.ticked == [0, 2] && run.asksShown?.sending == nil)
        #expect(try Self.click(.answer(2), run) == .asks)
        #expect(run.asksShown?.ticked == [0])
    }

    /// A digit ticks or unticks its option and takes the focus there; one past its options does nothing.
    @Test func aDigitTicksItsOptionAndTakesTheFocus() throws {
        let (run, pointer) = try Self.asksOpen()

        #expect(Self.press(.digit(3), run, pointer) == .asks)
        #expect(run.asksShown?.ticked == [2] && run.asksShown?.focus == .answer(2))
        #expect(Self.press(.digit(5), run, pointer) == nil)
        #expect(Self.press(.digit(3), run, pointer) == .asks)
        #expect(run.asksShown?.ticked == [])
    }

    /// Space, or `⏎` the tap took ending no hold, ticks the focused option or unticks it, and the panel keeps the keys:
    /// on a multi-choice `⏎` never opens in Claude.
    @Test(arguments: [PanelKey.space, .enter])
    func spaceOrReturnTicksTheFocusedOption(_ key: PanelKey) throws {
        let (run, pointer) = try Self.asksOpen()

        Self.press(.down, run, pointer)
        #expect(Self.press(key, run, pointer) == .asks)
        #expect(run.asksShown?.ticked == [1] && run.holdsKeys && run.asksShown != nil)
        #expect(Self.press(key, run, pointer) == .asks)
        #expect(run.asksShown?.ticked == [])
    }

    /// `o` is Open in Claude on a multi-choice too.
    @Test func oStillOpensInClaude() throws {
        let (run, pointer) = try Self.asksOpen()

        guard case .jump? = Self.press(.open, run, pointer, ending: 1) else {
            Issue.record("o did not open in Claude")
            return
        }
        #expect(run.asksShown == nil && !run.holdsKeys)
    }

    // MARK: Sending

    /// Send, `⌘⏎`, or Space on Send holds the options ticked as one answer, in its order whatever order they were
    /// ticked in, wanting multi.
    @Test func sendHoldsTheOptionsTickedInTheAsksOrder() throws {
        let answer = Self.ticked([Self.options[0], Self.options[2]])
        let (clicked, onRow) = try Self.asksOpen(), (keyed, pointer) = try Self.asksOpen()
        let (spaced, resting) = try Self.asksOpen()

        for (run, at) in [(clicked, onRow), (keyed, pointer), (spaced, resting)] {
            Self.press(.digit(3), run, at)
            Self.press(.digit(1), run, at)
        }
        #expect(try Self.click(.send, clicked) == .answer(answer))
        #expect(Self.press(.send, keyed, pointer) == .answer(answer))
        for _ in 0 ..< 4 {
            Self.press(.down, spaced, resting)
        }
        #expect(spaced.asksShown?.focus == .send)
        #expect(Self.press(.space, spaced, resting) == .answer(answer))
    }

    /// With nothing ticked Send takes no click, and `⌘⏎`, still the panel's, does nothing: the asks panel stays as it
    /// was, holding the keys.
    @Test func withNothingTickedSendDoesNothing() throws {
        let (run, pointer) = try Self.asksOpen(), asks = try #require(run.asksShown)
        let pill = try #require(asks.layout.sendPill(ticked: 0, keys: true))
        let middle = CGPoint(x: asks.frame.minX + pill.midX, y: asks.frame.minY + pill.midY)

        #expect(run.keySnapshot == .panel(hold: 1, explains: true, ticks: true))
        #expect(Self.press(.send, run, pointer) == nil)
        #expect(run.holdsKeys && run.asksShown?.ask.id == "k1" && run.asksShown?.sending == nil)
        #expect(run.asksShown?.ticked == [] && run.asksShown?.focus == .answer(0))
        #expect(run.press(Self.at(run, middle, Self.setting())) == nil)
    }

    /// A single choice's `⏎` while its answer sends, which the tap took ending no hold as `⌘Z` was the panel's, reaches
    /// the run as Space, and does nothing still.
    @Test func returnWhileASingleChoiceSendsStillDoesNothing() throws {
        let (run, pointer) = try Self.asksOpen(board: AsksBoard.board()), setting = Self.setting()
        let threaded = Answering(.words("Threaded"), to: "k1", of: AsksBoard.helpDesk, wanting: .single)

        #expect(Self.press(.digit(1), run, pointer) == .answer(threaded))
        run.heard(Self.held(threaded), Self.at(run, pointer, setting))
        try #require(run.keySnapshot == .panel(hold: 1, undoes: true, explains: true))
        #expect(Self.press(.enter, run, pointer) == nil)
        #expect(run.holdsKeys && run.asksShown?.sending?.rows == [0] && run.asksShown?.focus == nil)
    }

    /// Held, its ticked rows send and the rest take no click, nor a digit, nor `⌘⏎`; the sending line names them. Undo
    /// takes it back, the ticks as they were, though the asks panel closed meanwhile.
    @Test func sendingHoldsTheTicksAndUndoBringsThemBack() throws {
        let (run, pointer) = try Self.asksOpen(), setting = Self.setting()
        let answer = Self.ticked([Self.options[0], Self.options[2]])

        Self.press(.digit(1), run, pointer)
        Self.press(.digit(3), run, pointer)
        run.heard(Self.held(answer), Self.at(run, pointer, setting))

        let sending = try #require(run.asksShown?.sending)

        #expect(sending.rows == [0, 2] && sending.words == "Open tickets by queue, Customer satisfaction scores")
        #expect(try Self.click(.answer(1), run) == nil)
        #expect(Self.press(.digit(2), run, pointer) == nil && Self.press(.send, run, pointer) == nil)
        #expect(run.asksShown?.focus == nil)

        Self.press(.escape, run, pointer)
        run.heard(.undone(answer), Self.at(run, pointer, setting))
        try #require(run.key(.right, Self.at(run, pointer, setting)) == .asks)
        #expect(run.asksShown?.ticked == [0, 2] && run.asksShown?.sending == nil)
    }

    /// A refusal brings the ask back with its ticks, though the asks panel closed while its answer was held.
    @Test(arguments: [false, true])
    func aRefusalKeepsTheTicks(closing: Bool) throws {
        let (run, pointer) = try Self.asksOpen(), setting = Self.setting()
        let answer = Self.ticked([Self.options[1]])

        Self.press(.digit(2), run, pointer)
        run.heard(Self.held(answer), Self.at(run, pointer, setting))
        if closing {
            Self.press(.escape, run, pointer)
        }
        run.heard(.went(answer), Self.at(run, pointer, setting))
        run.heard(.ended(answer, .refused("k1 is closed.")), Self.at(run, pointer, setting))
        if closing {
            Self.press(.right, run, pointer)
        } else {
            #expect(run.asksShown?.ask.id == "k2")
            Self.press(.left, run, pointer)
        }
        #expect(run.asksShown?.ask.id == "k1" && run.asksShown?.ticked == [1])
    }

    /// A sent answer's ticks are its own until it ends: held, the asks panel closed and the row needing Lee no more,
    /// a refusal finds them as they were once the row needs him again; written, they are gone.
    @Test(arguments: [false, true])
    func aSentAnswersTicksLastUntilItEnds(written: Bool) throws {
        let (run, pointer) = try Self.asksOpen(), setting = Self.setting()
        let answer = Self.ticked([Self.options[1]])
        let away = AsksBoard.board(without: ["k1", "k2"], first: AsksBoard.reports)

        Self.press(.digit(2), run, pointer)
        run.heard(Self.held(answer), Self.at(run, pointer, setting))
        Self.press(.escape, run, pointer)
        run.heard(.went(answer), Self.at(run, pointer, setting))
        _ = run.show(away, Self.at(run, pointer, setting))
        try #require(run.board.asks[AsksBoard.helpDesk] == nil)
        run.heard(.ended(answer, written ? .written : .refused("k1 is closed.")), Self.at(run, pointer, setting))
        _ = run.show(Self.board, Self.at(run, pointer, setting))
        try #require(run.key(.right, Self.at(run, pointer, setting)) == .asks)
        #expect(run.asksShown?.ask.id == "k1" && run.asksShown?.ticked == (written ? [] : [1]))
    }

    // MARK: The walk

    /// Paging away from a multi-choice and back starts its focus on its first option again, wherever it was.
    @Test func pagingOntoAMultiChoiceStartsOnItsFirstOption() throws {
        let (run, pointer) = try Self.asksOpen()

        Self.press(.digit(4), run, pointer)
        Self.press(.down, run, pointer)
        try #require(run.asksShown?.focus == .send)
        Self.press(.right, run, pointer)
        try #require(run.asksShown?.ask.id == "k2")
        Self.press(.left, run, pointer)
        #expect(run.asksShown?.ask.id == "k1" && run.asksShown?.focus == .answer(0) && run.asksShown?.ticked == [3])
    }

    /// Send with the focus on it, an edit taking away its one option ticked: the focus falls back to the last option,
    /// and `↓` goes on to the next row.
    @Test func sendGoneTheFocusFallsBackToTheLastOption() throws {
        let (run, pointer) = try Self.asksOpen(), setting = Self.setting()
        var edited = AsksBoard.reports

        Self.press(.digit(3), run, pointer)
        Self.press(.down, run, pointer)
        Self.press(.down, run, pointer)
        try #require(run.asksShown?.focus == .send)
        edited.options.remove(at: 2)
        _ = run.show(AsksBoard.board(first: edited), Self.at(run, pointer, setting))
        #expect(run.asksShown?.ticked == [] && run.asksShown?.focus == .answer(2))
        #expect(Self.press(.down, run, pointer) == .asks && run.asksShown?.row == Self.shifts)
    }

    /// `↓` walks the options, then Send once something is ticked, then on to the next row's first ask.
    @Test(arguments: [false, true])
    func downWalksTheOptionsThenSendThenTheNextRow(ticking: Bool) throws {
        let (run, pointer) = try Self.asksOpen()

        if ticking {
            Self.press(.space, run, pointer)
        }
        for stop in 1 ..< Self.options.count {
            #expect(Self.press(.down, run, pointer) == .asks)
            #expect(run.asksShown?.focus == .answer(stop))
        }
        if ticking {
            #expect(Self.press(.down, run, pointer) == .asks)
            #expect(run.asksShown?.focus == .send && run.asksShown?.row == Self.helpDesk)
        }
        #expect(Self.press(.down, run, pointer) == .asks)
        #expect(run.asksShown?.row == Self.shifts)
    }

    /// `↑` mirrors it: from the row below it arrives on the last stop, Send where something is ticked, else the last
    /// option; from the first option it goes on to the row above, here none, where it does nothing.
    @Test(arguments: [false, true])
    func upArrivesOnTheLastStop(ticking: Bool) throws {
        let (run, pointer) = try Self.asksOpen()

        if ticking {
            Self.press(.digit(1), run, pointer)
        }
        try #require(run.asksShown?.focus == .answer(0))
        #expect(Self.press(.up, run, pointer) == nil && run.asksShown?.focus == .answer(0))
        while run.asksShown?.row == Self.helpDesk {
            Self.press(.down, run, pointer)
        }
        #expect(Self.press(.up, run, pointer) == .asks)
        #expect(run.asksShown?.row == Self.helpDesk)
        #expect(run.asksShown?.focus == (ticking ? .send : .answer(3)))
    }

    /// Coming by `↓` from the row above, the focus starts on the first option, wherever it was before.
    @Test func downArrivesOnTheFirstOption() throws {
        let views = WatchLine.Ask(
            id: "k1", wants: .multi, yes: nil, title: "Choose the rota's views", options: ["Week", "Month", "Day"]
        )
        var line = AsksBoard.line(), last = LastBoard()

        line.projects[1].sessions[0].asks = [views]
        _ = last.hear(.line(line.text), at: Date(timeIntervalSince1970: Double(AsksBoard.at) / 1000))

        let (run, pointer) = try Self.asksOpen(Self.shifts, board: PanelBoard(last))

        Self.press(.down, run, pointer)
        Self.press(.down, run, pointer)
        try #require(run.asksShown?.focus == .answer(2))
        while run.asksShown?.row == Self.shifts {
            Self.press(.up, run, pointer)
        }
        try #require(run.asksShown?.row == Self.helpDesk)
        #expect(Self.press(.down, run, pointer) == .asks)
        #expect(run.asksShown?.row == Self.shifts && run.asksShown?.focus == .answer(0))
    }

    /// The focus follows the pointer onto an option or Send, and stays where the keys put it while the pointer rests.
    @Test func theFocusFollowsThePointer() throws {
        let (run, _) = try Self.asksOpen(), setting = Self.setting()
        let third = try Self.part(.answer(2), run)

        run.step(Self.at(run, third, setting))
        #expect(run.asksShown?.focus == .answer(2))
        Self.press(.down, run, third)
        run.step(Self.at(run, third, setting))

        let asks = try #require(run.asksShown)

        #expect(asks.focus == .answer(3) && asks.lifts(.answer(3)) && !asks.lifts(.answer(2)))
    }

    /// Shown while the panel holds the keys alone, as the keycaps are; without them the pointer lifts what it is on.
    @Test func theFocusShowsWhileThePanelHoldsTheKeys() throws {
        let setting = Self.setting(takesKeys: false), run = NotchRun(at: 1000, in: setting)
        let notch = CGPoint(x: 3, y: run.notchY)

        _ = run.show(Self.board, Self.at(run, nil, setting))
        while run.time < 4000, run.phase != .open || run.frame.isMoving {
            run.step(Self.at(run, notch, setting))
        }

        let index = try #require(run.list.index(of: Self.helpDesk))

        run.toggleAsks(index)
        run.step(Self.at(run, notch, setting))
        #expect(run.asksShown?.ask.isMulti == true && run.asksShown?.focus == nil && !run.holdsKeys)
    }

    // MARK: Ticks lasting

    /// Paging to another ask and back, or walking to another row and back, finds the ticks; the asks panel closing
    /// lets them go.
    @Test func ticksLastWhileTheAskIsShownOrComesBack() throws {
        let (run, pointer) = try Self.asksOpen()

        Self.press(.digit(1), run, pointer)
        Self.press(.right, run, pointer)
        try #require(run.asksShown?.ask.id == "k2")
        Self.press(.left, run, pointer)
        #expect(run.asksShown?.ticked == [0])
        while run.asksShown?.row == Self.helpDesk {
            Self.press(.down, run, pointer)
        }
        Self.press(.up, run, pointer)
        #expect(run.asksShown?.row == Self.helpDesk && run.asksShown?.ticked == [0])
        Self.press(.escape, run, pointer)
        Self.press(.right, run, pointer)
        #expect(run.asksShown?.row == Self.helpDesk && run.asksShown?.ticked == [])
    }

    /// An edit keeps the ticks on options still offered, and the focus on its option; one making it a single choice
    /// lets them go, so making it multi again finds none.
    @Test func anEditKeepsTheTicksOnOptionsStillOffered() throws {
        let (run, pointer) = try Self.asksOpen(), setting = Self.setting()
        var edited = AsksBoard.reports, single = AsksBoard.reports

        edited.options.remove(at: 1)
        single.wants = .single
        Self.press(.digit(2), run, pointer)
        Self.press(.digit(1), run, pointer)
        Self.press(.digit(3), run, pointer)
        Self.press(.digit(3), run, pointer)
        _ = run.show(AsksBoard.board(first: edited), Self.at(run, pointer, setting))
        #expect(run.asksShown?.ticked == [0] && run.asksShown?.focus == .answer(1))
        _ = run.show(AsksBoard.board(first: single), Self.at(run, pointer, setting))
        #expect(run.asksShown?.ticked == [] && run.asksShown?.focus == nil)
        _ = run.show(Self.board, Self.at(run, pointer, setting))
        #expect(run.asksShown?.ticked == [])
    }

    // MARK: The tap

    /// The tap is told while a multi-choice shows, so it takes Space and `⌘⏎` and `⏎` ticks; not on a single choice.
    @Test func theTapIsToldWhileAMultiChoiceShows() throws {
        let (multi, _) = try Self.asksOpen()
        let (single, _) = try Self.asksOpen(board: AsksBoard.board())

        #expect(multi.keySnapshot == .panel(hold: 1, explains: true, ticks: true))
        #expect(single.keySnapshot == .panel(hold: 1, explains: true))
    }

    /// The tap is told no more once the asks panel pages to another ask, or `esc` closes it.
    @Test(arguments: [PanelKey.right, .escape])
    func theTapIsToldNoMoreAwayFromAMultiChoice(_ key: PanelKey) throws {
        let (run, pointer) = try Self.asksOpen()

        try #require(run.keySnapshot == .panel(hold: 1, explains: true, ticks: true))
        Self.press(key, run, pointer)
        #expect(run.keySnapshot == .panel(hold: 1, explains: key == .right))
    }

    /// Closed, it shows no multi-choice, before anything places it again.
    @Test func closedItShowsNoMultiChoice() throws {
        let (run, _) = try Self.asksOpen()

        run.asking.close()
        #expect(run.asking.shown != nil && !run.asking.showsMulti)
    }

    /// A single choice has no focus: `↓` moves the lit row as before, and Space does nothing.
    @Test func aSingleChoiceHasNoFocus() throws {
        let (run, pointer) = try Self.asksOpen(board: AsksBoard.board())

        #expect(run.asksShown?.focus == nil)
        #expect(Self.press(.space, run, pointer) == nil)
        #expect(Self.press(.down, run, pointer) == .asks && run.asksShown?.row == Self.shifts)
    }
}
