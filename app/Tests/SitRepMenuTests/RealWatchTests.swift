@testable import SitRepCore
import SitRepLines
import SitRepMenu
import SitRepTestSupport
import Testing

/// What the real `sitrep watch` printed (`Lines`): a new ask on an away session, the board the window was built over,
/// and a board of rows by session.
@Suite(.backstop)
struct RealWatchTests {
    private static let asked = heard(Lines.newAsk.map(Heard.line))

    /// Its click goes to the away session, for the jump to carry it on (stage 8); it tells of its ask.
    @Test func aNewAskSendsANoticeNamingItsProjectAndSession() {
        #expect(Notices.due(Self.asked, .notifyingAsks) == [
            Banner(
                title: "Choose how long the archive keeps reports", subtitle: "Woodgrove · Usage", body: "",
                work: "sr-k3dg0r", ask: ItemOf(session: "sr-k3dg0r", item: "a6xm")
            ),
        ])
    }

    @Test func theRunsFirstLineSendsNothing() {
        #expect(Notices.due(heard([.line(Lines.newAsk[0])]), .notifyingAsks).isEmpty)
    }

    @Test func theMenuListsTheAwayAskAndTheGlyphLights() {
        let menu = MenuBoard(Self.asked, clock: london)
        let rows = menu.items.compactMap(\.session)

        #expect(menu.heading == "1 needs you")
        #expect(rows.map { $0.menuTitle(at: 0) } == ["Usage"])
        #expect(rows.map(\.away) == [true])
        #expect(menu.glyph == .lit(.ask))
    }

    /// Litware's window waiting on a wake due at 1_792_670_195_432, and Trey Research's on three agents.
    @Test func aRowOnItsOwnWorkIsFaintItsSubjectPlainAndAWakeCountedDownAsItTicks() {
        let menu = MenuBoard(heard([.line(Lines.onItsWork)]), clock: london)
        let rows = menu.items.compactMap(\.session)
        let due = 1_792_670_195_432.0

        #expect(rows.map(\.kind) == [.onItsWork, .onItsWork])
        #expect(rows[0].menuLine(at: due - 690_000) == MenuTitle(words: "Wakes in 12m", mono: nil, more: nil, isFaint: true))
        #expect(rows[0].menuTitle(at: due - 30_000) == "Wakes in 1m")
        #expect(rows[0].menuTitle(at: due) == "Wakes now")
        #expect(rows[1].menuLine(at: due) == MenuTitle(words: "Waiting on 3 agents", mono: nil, more: nil, isFaint: true))
        #expect(menu.nextTick(after: due - 30_000) == due)
    }

    /// Six asks and stops and one session at Lee's turn, all of it Needs you, in core's order.
    @Test func theWindowsBoardListsItsRowsWithNoHairlineWhileNothingFollowsNeedsYou() {
        let menu = MenuBoard(heard([.line(Lines.watch[0])]), clock: london)

        #expect(menu.heading == "7 need you")
        #expect(menu.items.map(\.key) == ["needs:sr-d6k1vt", "needs:sr-m4h6qe", "needs:sr-g2r8mw", "turn:sr-rq7dgr"])
        #expect(menu.reloads.isEmpty)
    }

    /// Woodgrove's ask and permission prompt are one item, its session's name then "2"; Tailspin's three asks one,
    /// "3"; Lucerne's one away ask its name alone; then the session at Lee's turn, in Needs you, 7 needing him.
    @Test func aSessionWithSeveralLinesIsOneItemItsNameThenHowManyWait() {
        let menu = MenuBoard(heard([.line(Lines.bySession[0])]), clock: london)
        let rows = menu.items.compactMap(\.session)

        #expect(menu.heading == "7 need you")
        #expect(rows.map(\.id) == ["sr-d6k1vt", "sr-4t2kq8", "sr-g2r8mw", "sr-v9d2wj", "sr-m4h6qe", "sr-k7bt2s"])
        #expect(rows[0].menuTitle(at: 0) == "Dashboard redesign 2")
        #expect(rows[1].menuTitle(at: 0) == "Finish the Tailspin migration 3")
        #expect(rows[2].menuTitle(at: 0) == "Onboarding")
        #expect(rows.prefix(3).map(\.sub) == ["Woodgrove", "Tailspin", "No window holds it. Carry it on in Claude."])
    }

    /// A session with an ask and a briefing is its ask's item, both counted in words; those with briefings alone are items
    /// of their newest's words, between the asks and the turns. A briefing landing, on the second line, notifies of
    /// nothing and sounds nothing.
    @Test func theMenuListsTheBriefingsBetweenTheAskAndTheTurnAndNoneOfThemNotifiesOrSounds() {
        let menu = MenuBoard(heard([.line(Lines.briefings[0])]), clock: london)
        let landed = heard(Lines.briefings.prefix(2).map(Heard.line))
        var settings = AppSettings.notifyingAsks

        settings.notifiesTurns = true
        settings.playsTurnSound = true

        #expect(menu.heading == "7 need you")
        #expect(menu.items.compactMap(\.session).map { $0.menuTitle(at: 0) } == [
            "Help desk redesign: 1 ask, 1 briefing", "Import dry run landed: 2 briefings", "Palette study landed", "Export formats compared",
            "Try the sign-in",
        ])
        #expect(menu.items.compactMap(\.session).map(\.sub) == [
            "Northwind", "Contoso · Shift schedules", "Tailspin · Onboarding flow", "Fabrikam · Invoice ledger",
            "Woodgrove · Mobile app",
        ])
        #expect(menu.glyph == .lit(.ask))
        #expect(landed.board?.head.briefings == 6)
        #expect(Notices.due(landed, settings).isEmpty && Chime.due(landed, settings) == nil)
    }

    /// The fourth ask posted into Tailspin's session, its row's newest line: a notice of its own, naming the session,
    /// telling of its ask.
    @Test func aNewAskInASessionWithOthersWaitingSendsANoticeOfItsOwn() {
        #expect(Notices.due(heard(Lines.bySession.map(Heard.line)), .notifyingAsks) == [
            Banner(
                title: "Choose the branch the fixes land on", subtitle: "Tailspin · Finish the Tailspin migration",
                body: "", work: "sr-4t2kq8",
                ask: ItemOf(session: "sr-4t2kq8", item: "y51h")
            ),
        ])
    }
}
