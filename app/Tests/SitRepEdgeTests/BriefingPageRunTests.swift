import CoreGraphics
import Foundation
@testable import SitRepCore
@testable import SitRepEdge
@testable import SitRepPanel
import SitRepTestSupport
import Testing

/// A briefing's page on the asks panel as the notch's run has it (`.ledger/specs/built/briefings.md`, "The Mac app"): a
/// row's arrow where a briefing waits; the briefings paged after the asks, by the dots, the arrows and a swipe; the
/// asks panel turning to the first briefing after the last ask, and closing after the last briefing; what its session
/// is stopped on said on it; Brief me sent at once, its row jumping, its page gone and back where the CLI refuses it;
/// Seen it and Ignore held for Undo, jumping nowhere; each by its key too, Brief me's digit acting only as it ends the
/// tap's hold; and nothing of an ask's pressed on it.
@Suite(.backstop)
struct BriefingPageRunTests: AsksRunSuite {
    private typealias Briefings = BriefingsLine

    static var board: PanelBoard { briefings() }
    private static let mobile = "needs:\(Briefings.mobile)"

    /// The briefings' board as the panel has it (`BriefingsLine.line`).
    private static func briefings(
        gone: [String: Set<String>] = [:], isStopped: Bool = true, audit: String = Briefings.audit
    ) -> PanelBoard {
        var last = LastBoard()

        _ = last.hear(
            .line(Briefings.line(at: AsksBoard.at, gone: gone, isStopped: isStopped, audit: audit).text),
            at: Date(timeIntervalSince1970: Double(AsksBoard.at) / 1000)
        )
        return PanelBoard(last)
    }

    private static func heard(_ news: AnswerNews, _ run: NotchRun, _ pointer: CGPoint) {
        run.heard(news, at(run, pointer, setting()))
    }

    private static func answer(
        _ answer: BriefingAnswer, _ briefing: String = "b1", of session: String = Briefings.ledger
    ) -> Answering {
        Answering(answer, briefing: briefing, of: session)
    }

    // MARK: The row's arrow

    /// A row of briefings alone, of stops with one, and of asks; none for stops alone.
    @Test func aRowWithABriefingWaitingShowsItsArrow() throws {
        let setting = Self.setting(), run = Self.opened(setting)

        for row in [Self.helpDesk, Self.ledger, Self.shifts] {
            run.step(Self.at(run, try Self.words(row, run, setting), setting))
            #expect(run.arrows(in: setting) == [row: false], "\(row)")
        }
        run.step(Self.at(run, try Self.words(Self.dataImport, run, setting), setting))
        #expect(run.arrows(in: setting).isEmpty)
    }

    // MARK: Paging

    /// The asks as they were, then the briefings, the newest opened first, by the arrow pointing away from the notch on
    /// either edge; each page its own, a dot each; and back from the first ask closes it.
    @Test(arguments: [false, true])
    func theAsksAreShownThenTheBriefingsADotEach(right: Bool) throws {
        let setting = Self.setting(right: right), (run, pointer) = try Self.asksOpenByKey(Self.helpDesk, setting)
        let outward = Self.outward(setting), back = Self.back(setting)
        var ids: [String] = [], needs: [Need] = []

        for page in 0 ..< 4 {
            let asks = try #require(run.asksShown)

            #expect(asks.page == page && asks.pages == 4 && asks.dots.count == 4)
            #expect(asks.needs[page] == asks.item.need)
            ids.append(asks.item.id)
            needs.append(asks.item.need)
            Self.press(outward, run, pointer, setting)
        }
        #expect(ids == ["k1", "k2", "b2", "b1"])
        #expect(needs == [.ask, .ask, .briefing, .briefing])

        for _ in 0 ..< 4 {
            Self.press(back, run, pointer, setting)
        }
        #expect(run.asksShown == nil)
    }

    @Test func aBriefingIsReachedByItsDotAndByASwipe() throws {
        let setting = Self.setting(), (run, _) = try Self.asksOpenByKey(Self.helpDesk)

        #expect(try Self.click(.page(3), run) == .asks)
        #expect(run.asksShown?.item.id == "b1")
        #expect(try Self.click(.page(1), run) == .asks)
        Self.frames(run, for: 1500, try Self.onAsks(run, down: 70), setting)

        let scrolls = [Scroll(down: 0, phase: .began)]
            + Array(repeating: Scroll(down: 0, along: 10, phase: .changed), count: 20)
            + [Scroll(down: 0, phase: .ended)]

        for scroll in scrolls {
            run.scroll(scroll, Self.at(run, try Self.onAsks(run, down: 70), setting))
        }
        #expect(run.asksShown?.item.id == "b2")
    }

    /// The foot of an ask beside a briefing differs from its, so the two cross-fade as they slide; two briefings' feet
    /// are alike.
    @Test func theFootsOfAnAskAndABriefingCrossFade() throws {
        let setting = Self.setting(), (run, pointer) = try Self.asksOpenByKey(Self.helpDesk, page: 1)

        Self.frames(run, for: 1500, pointer, setting)
        Self.press(.right, run, pointer, setting)
        run.step(Self.at(run, pointer, setting))
        #expect(run.asksShown?.beside?.item.id == "k2" && run.asksShown?.footChange == .middle)
        Self.frames(run, for: 1500, pointer, setting)
        Self.press(.right, run, pointer, setting)
        run.step(Self.at(run, pointer, setting))
        #expect(run.asksShown?.beside?.item.id == "b2" && run.asksShown?.footChange == AsksShown.FootChange.none)
    }

    /// An answer held on the page beside: its sending line's foot is another altogether, so the whole fades, until
    /// Undo, mid-slide, leaves it an ask's foot beside a briefing's.
    @Test func theWholeFootFadesWhileTheAnswerOnThePageBesideIsHeldThenItsMiddleAlone() throws {
        let setting = Self.setting(), (run, pointer) = try Self.asksOpenByKey(Self.helpDesk, page: 1)
        let approve = Answering(.words("Approve"), to: "k2", of: Briefings.helpDesk, wanting: .yes)

        Self.frames(run, for: 1500, pointer, setting)
        Self.heard(Self.held(approve), run, pointer)
        Self.press(.right, run, pointer, setting)
        run.step(Self.at(run, pointer, setting))
        try #require(run.asksShown?.item.id == "b2" && run.asksShown?.sending == nil)
        #expect(run.asksShown?.beside?.sending != nil && run.asksShown?.footChange == .whole)

        Self.heard(.undone(approve), run, pointer)
        run.step(Self.at(run, pointer, setting))
        try #require(run.asksShown?.beside?.item.id == "k2", "slid past before its Undo")
        #expect(run.asksShown?.footChange == .middle)
    }

    // MARK: What it turns to

    /// Turned to the last ask, the first still open: that one is shown next, before any briefing. Then the first
    /// briefing, the next, and closed.
    @Test func afterTheLastAskItTurnsToTheFirstBriefingAndClosesAfterTheLast() throws {
        let (run, pointer) = try Self.asksOpenByKey(Self.helpDesk, page: 1)
        let ask = { Answering(.words($0), to: $1, of: Briefings.helpDesk, wanting: $2) }

        Self.heard(.went(ask("Approve", "k2", .yes)), run, pointer)
        #expect(run.asksShown?.item.id == "k1" && run.asksShown?.pages == 3)
        Self.heard(.went(ask("Flat", "k1", .single)), run, pointer)
        #expect(run.asksShown?.item.id == "b2" && run.asksShown?.page == 0 && run.asksShown?.pages == 2)
        Self.heard(.went(Self.answer(.putAway(.seen), "b2", of: Briefings.helpDesk)), run, pointer)
        #expect(run.asksShown?.item.id == "b1" && run.asksShown?.pages == 1)
        Self.heard(.went(Self.answer(.putAway(.ignore), "b1", of: Briefings.helpDesk)), run, pointer)
        #expect(run.asksShown == nil)
    }

    /// The same as the board drops each, its row going from asks to briefings in its place.
    @Test func asTheBoardDropsTheAsksItStaysBesideTheRowOnItsBriefings() throws {
        let setting = Self.setting(), (run, pointer) = try Self.asksOpenByKey(Self.helpDesk, page: 1)

        _ = run.show(Self.briefings(gone: [Briefings.helpDesk: ["k1", "k2"]]), Self.at(run, pointer, setting))
        #expect(run.asksShown?.row == Self.helpDesk && run.asksShown?.item.id == "b2")
        _ = run.show(
            Self.briefings(gone: [Briefings.helpDesk: ["k1", "k2", "b2", "b1"]]), Self.at(run, pointer, setting)
        )
        #expect(run.asksShown == nil)
    }

    // MARK: The board changing under it

    /// An ask landing goes before the briefings: the one shown stays, at the page it moved to, sliding nowhere.
    @Test func anAskLandingLeavesItOnItsBriefingItsPageMovedOn() throws {
        let setting = Self.setting(), before = Self.briefings(gone: [Briefings.helpDesk: ["k2"]])
        let (run, pointer) = try Self.asksOpenByKey(Self.helpDesk, page: 2, setting, board: before)

        try #require(run.asksShown?.item.id == "b1" && run.asksShown?.pages == 3)
        Self.frames(run, for: 1500, pointer, setting)
        _ = run.show(Self.briefings(), Self.at(run, pointer, setting))

        let asks = try #require(run.asksShown)

        #expect(asks.item.id == "b1" && asks.page == 3 && asks.needs == [.ask, .ask, .briefing, .briefing])
        #expect(asks.slid == 0 && asks.beside == nil)
    }

    /// Its briefing leaving, the one that took its page is shown, or the last; with no briefing left, the last ask, as
    /// it waits still.
    @Test func itsBriefingLeavingWithAsksBeforeItShowsTheNextBriefingThenTheLastAsk() throws {
        let setting = Self.setting()
        let after = { (page: Int, left: Set<String>) in
            let (run, pointer) = try Self.asksOpenByKey(Self.helpDesk, page: page, setting)

            _ = run.show(Self.briefings(gone: [Briefings.helpDesk: left]), Self.at(run, pointer, setting))
            return try #require(run.asksShown.map { [$0.item.id, "\($0.page)", "\($0.pages)"] })
        }

        #expect(try after(2, ["b2"]) == ["b1", "2", "3"])
        #expect(try after(3, ["b1"]) == ["b2", "2", "3"])
        #expect(try after(3, ["b1", "b2"]) == ["k2", "1", "2"])
    }

    /// An ask landing as the briefing shown leaves never takes its place while another briefing waits.
    @Test func itsBriefingLeavingAsAnAskLandsShowsTheBriefingLeftNotTheAsk() throws {
        let setting = Self.setting(), before = Self.briefings(gone: [Briefings.helpDesk: ["k1", "k2"]])
        let (run, pointer) = try Self.asksOpenByKey(Self.helpDesk, setting, board: before)

        try #require(run.asksShown?.item.id == "b2" && run.asksShown?.page == 0)
        _ = run.show(Self.briefings(gone: [Briefings.helpDesk: ["b2"]]), Self.at(run, pointer, setting))
        #expect(run.asksShown?.item.id == "b1" && run.asksShown?.page == 2)
    }

    enum Change: CaseIterable {
        /// The prompt it is stopped on ended, its page drawing up.
        case stopEnding
        case rewording

        var board: PanelBoard {
            switch self {
            case .stopEnding: BriefingPageRunTests.briefings(isStopped: false)
            case .rewording: BriefingPageRunTests.briefings(audit: "The audit is done, with two rows to check")
            }
        }
    }

    /// Changed under the pointer, its page takes no click nor `1` for the beat of 300ms, as an ask's doesn't, so a
    /// Brief me never goes for words Lee hadn't read; then it takes them.
    @Test(arguments: Change.allCases, [false, true])
    func itChangingHoldsAClickAndItsDigitForTheBeat(_ change: Change, byKey: Bool) throws {
        let setting = Self.setting()
        let press = { (run: NotchRun, pointer: CGPoint) in
            byKey
                ? run.key(.digit(1), ending: run.hold.number, Self.at(run, pointer, setting))
                : try Self.click(.answer(0), run)
        }

        for (wait, isTaken) in [(0, false), (AsksPanel.settle - 2 * Self.frameMS, false), (AsksPanel.settle, true)] {
            let (run, pointer) = try Self.asksOpenByKey(Self.ledger)
            let was = try #require(run.asksShown?.item)

            Self.frames(run, for: 1500, pointer, setting)
            _ = run.show(change.board, Self.at(run, pointer, setting))
            try #require(run.asksShown?.item != was && run.asksShown?.item.id == "b1")
            Self.frames(run, for: wait, pointer, setting)

            let came = try press(run, pointer)

            if case .brief? = came {
                #expect(isTaken, "after \(wait)ms")
            } else {
                #expect(came == nil && !isTaken, "after \(wait)ms")
            }
        }
        #expect(AsksPanel.settle == 300)
    }

    // MARK: What its page says

    @Test func itsPageSaysWhatLandedWhereItsDetailIsAndWhen() throws {
        let (run, _) = try Self.asksOpenByKey(Self.helpDesk, page: 2)
        let asks = try #require(run.asksShown), briefing = try #require(asks.item.briefing)

        #expect(briefing.title == "Two reply templates rewritten, and one needs your eye"
            && briefing.ref == "docs/reply-templates.md")
        #expect(asks.item.ageText(at: Double(AsksBoard.at)) == "Landed 6m ago")
        #expect(asks.item.answers == ["Brief me", "Seen it"])
        #expect(briefing.stops.isEmpty)
    }

    /// Its row says none of what the prompts ask, so its page, all the row opens to, says each, and has room for it.
    @Test func whatItsSessionIsStoppedOnIsSaidOnItsPage() throws {
        let (run, _) = try Self.asksOpenByKey(Self.mobile)
        let asks = try #require(run.asksShown), briefing = try #require(asks.item.briefing)

        #expect(briefing.stops.map(\.title) == ["Allow ", "Which release should the crash fix go out in?"])
        #expect(briefing.stops.map(\.stop) == [.permission, .question])
        #expect(briefing.stops.map { $0.code?.hasPrefix("rsync") } == [true, nil])
        #expect(asks.layout.briefing?.stops.count == 2)
    }

    /// None of Brief me's on its way, nor of a session's whose row counts none, as one asleep.
    @Test func onlyABriefingWaitingOnLeeHasAPage() {
        #expect(Self.briefings().briefings[Briefings.shifts]?.map(\.id) == ["b1"])
        #expect(Self.briefings().briefings[Briefings.dataImport] == nil)
    }

    // MARK: Brief me

    /// By its row and by its digit: sent at once as its row jumps, closing it and letting go of the keys.
    @Test(arguments: [false, true])
    func briefMeIsSentAtOnceAndItsRowJumps(byKey: Bool) throws {
        let setting = Self.setting(), (run, pointer) = try Self.asksOpenByKey(Self.ledger)
        let press = byKey
            ? run.key(.digit(1), ending: run.hold.number, Self.at(run, pointer, setting))
            : try Self.click(.answer(0), run)

        guard case let .brief(answering, jumping: session, to: target, click: _)? = press else {
            Issue.record("Brief me came to \(String(describing: press))")
            return
        }
        #expect(answering == Self.answer(.brief))
        #expect(session.id == Briefings.ledger && target == Briefings.ledger)
        #expect(run.asksShown == nil && !run.holdsKeys)
    }

    /// Gone as it is sent: its arrow with it where nothing else waits, so none can be sent twice; back once refused.
    @Test func itsPageGoesAsBriefMeIsSentAndComesBackWhereItIsRefused() throws {
        let setting = Self.setting(), (run, pointer) = try Self.asksOpenByKey(Self.ledger)

        _ = try Self.click(.answer(0), run)
        Self.heard(.went(Self.answer(.brief)), run, pointer)
        run.step(Self.at(run, pointer, setting))
        #expect(run.arrows(in: setting).isEmpty)
        _ = run.show(Self.briefings(), Self.at(run, pointer, setting))
        #expect(run.arrows(in: setting).isEmpty)
        Self.heard(.ended(Self.answer(.brief), .refused("b1 is already closed.")), run, pointer)
        #expect(run.arrows(in: setting) == [Self.ledger: false])
    }

    /// The tap tells its digit from an answer's: on a briefing's page `1` ends the hold, and nowhere else; one read on
    /// the page before it, ending none, sends nothing, and one read as Brief me answers no ask.
    @Test func briefMesDigitActsOnlyAsItEndsTheHold() throws {
        let setting = Self.setting(), (run, pointer) = try Self.asksOpenByKey(Self.helpDesk, page: 1)

        #expect(!Self.briefs(run) && Self.explains(run))
        #expect(run.key(.digit(1), ending: run.hold.number, Self.at(run, pointer, setting)) == nil)

        let (turned, there) = try Self.asksOpenByKey(Self.helpDesk, page: 2)

        #expect(Self.briefs(turned) && !Self.explains(turned))
        #expect(turned.key(.digit(1), Self.at(turned, there, setting)) == nil)
        #expect(turned.asksShown?.item.id == "b2")
    }

    private static func briefs(_ run: NotchRun) -> Bool {
        if case .panel(_, _, _, briefs: true, _, _, _) = run.keySnapshot { true } else { false }
    }

    private static func explains(_ run: NotchRun) -> Bool {
        if case .panel(_, _, explains: true, _, _, _, _) = run.keySnapshot { true } else { false }
    }

    // MARK: Seen it, and Ignore

    @Test(arguments: [false, true])
    func seenItAndIgnoreAreHeldAndJumpNowhere(byKey: Bool) throws {
        let setting = Self.setting(), (run, pointer) = try Self.asksOpenByKey(Self.ledger)
        let press = { (part: AsksPart, key: PanelKey) in
            byKey ? run.key(key, Self.at(run, pointer, setting)) : try Self.click(part, run)
        }

        #expect(try press(.answer(1), .digit(2)) == .answer(Self.answer(.putAway(.seen))))
        #expect(try press(.ignore, .ignore) == .answer(Self.answer(.putAway(.ignore))))
        #expect(run.asksShown?.item.id == "b1" && run.holdsKeys)
    }

    /// The sending line says which, in the terminal view's words; while it shows nothing of the page is pressed, Brief
    /// me by its digit neither; and Undo, or `⌘Z`, takes it back.
    @Test(arguments: [
        (BriefingAnswer.putAway(.seen), [1], "Marking", "seen" as String?), (.putAway(.ignore), [], "Ignoring", nil),
    ])
    func heldItSaysWhichUntilUndoTakesItBack(
        _ answer: BriefingAnswer, rows: [Int], lead: String, words: String?
    ) throws {
        let setting = Self.setting(), (run, pointer) = try Self.asksOpenByKey(Self.ledger)

        Self.heard(Self.held(Self.answer(answer)), run, pointer)

        let sending = try #require(run.asksShown?.sending)

        #expect(sending.rows == rows && sending.lead == lead && sending.words == words)
        #expect(!Self.briefs(run))
        #expect(run.key(.digit(1), Self.at(run, pointer, setting)) == nil)
        #expect(run.key(.digit(2), Self.at(run, pointer, setting)) == nil)
        #expect(run.key(.undo, Self.at(run, pointer, setting)) == .undo)
        #expect(try Self.click(.undo, run) == .undo)
        Self.heard(.undone(Self.answer(answer)), run, pointer)
        #expect(run.asksShown?.sending == nil && run.asksShown?.item.id == "b1")
    }

    // MARK: The rest of its foot

    @Test func openInClaudeJumpsAndSendsNothing() throws {
        let (run, _) = try Self.asksOpenByKey(Self.ledger)

        guard case let .jump(session, to: _, click: _)? = try Self.click(.open, run) else {
            Issue.record("Open in Claude did not jump")
            return
        }
        #expect(session.id == Briefings.ledger)
    }

    /// Nothing of an ask's: no Explain nor Snooze, by key or in its foot, no third row, and nothing ticked.
    @Test func nothingOfAnAsksIsOnItsPage() throws {
        let setting = Self.setting(), (run, pointer) = try Self.asksOpenByKey(Self.ledger)
        let layout = try #require(run.asksShown?.layout)

        #expect(layout.snooze == nil && layout.explain == nil && layout.send == nil)
        for key in [PanelKey.snooze, .digit(3), .space] {
            #expect(run.key(key, Self.at(run, pointer, setting)) == nil)
        }
        #expect(run.key(.explain, ending: run.hold.number, Self.at(run, pointer, setting)) == nil)
        #expect(run.asksShown?.item.id == "b1" && run.asksShown?.ticked == [])
    }
}
