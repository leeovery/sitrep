@testable import SitRepCore
@testable import SitRepEdge
import SitRepPanel
import SitRepTestSupport
import Testing

/// The asks panel's ticks and focus on its multi-choice asks (DESIGN, "A multi-choice ask"): a tick toggles, its focus
/// going there; the ticks read in the ask's order; a new board keeps those on options still offered, letting go of an
/// ask it no longer lists or that wants other than multi; an answer written lets them go, and the asks panel closing
/// all but those of an ask whose answer is held or on its way; the focus walks the options, then Send once something
/// is ticked, held by the option's words as an edit moves the options.
@Suite(.backstop)
struct AsksChoosingTests {
    private static let session = AsksBoard.helpDesk
    private static let reports = PanelAsk(
        id: "k1", title: "Choose which reports the nightly export writes", wants: .multi,
        answers: AsksBoard.reports.options, since: 0
    )
    private static let k1 = ItemOf(session: session, item: "k1")

    private static func ticking(_ rows: Int...) -> AsksChoosing {
        rows.reduce(into: AsksChoosing()) { $0.tick($1, of: reports, of: session) }
    }

    @Test func aTickTogglesAndReadsInTheAsksOrder() {
        var choosing = Self.ticking(2, 0)
        let options = choosing.options(of: Self.reports, of: Self.session)

        #expect(choosing.rows(of: Self.reports, of: Self.session) == [0, 2])
        #expect(options == ["Open tickets by queue", "Customer satisfaction scores"])
        #expect(choosing.focus(on: Self.reports, of: Self.session) == .answer(0))
        choosing.tick(2, of: Self.reports, of: Self.session)
        #expect(choosing.rows(of: Self.reports, of: Self.session) == [0])
    }

    /// An ask's ticks are its own: another session's ask of the same id has none.
    @Test func ticksAreTheirAsksOwn() {
        #expect(Self.ticking(1).rows(of: Self.reports, of: AsksBoard.shifts).isEmpty)
    }

    /// Kept to a board: options still offered stay ticked; an ask gone, or wanting other than multi, has none.
    @Test func aBoardKeepsTheTicksOnOptionsStillOffered() {
        var edited = AsksBoard.reports, single = AsksBoard.reports, kept = Self.ticking(0, 1), gone = kept

        edited.options.remove(at: 1)
        single.wants = .single
        kept.keep(to: AsksBoard.board(first: edited))
        #expect(kept.options(of: Self.reports, of: Self.session) == ["Open tickets by queue"])
        gone.keep(to: AsksBoard.board(first: single))
        #expect(gone.rows(of: Self.reports, of: Self.session).isEmpty)

        var left = Self.ticking(0)

        left.keep(to: AsksBoard.board(without: ["k1"]))
        #expect(left.rows(of: Self.reports, of: Self.session).isEmpty)
    }

    /// An answer written lets its ask's ticks go, another's staying.
    @Test func writtenItsTicksGo() {
        var choosing = Self.ticking(0, 3)
        let other = PanelAsk(id: "k5", title: "Pick", wants: .multi, answers: Self.reports.answers, since: 0)

        choosing.tick(1, of: other, of: Self.session)
        choosing.forget(Self.k1)
        #expect(choosing.rows(of: Self.reports, of: Self.session).isEmpty)
        #expect(choosing.rows(of: other, of: Self.session) == [1])
    }

    /// The asks panel closing lets every tick go, and the focus, but those of an ask whose answer is held or on its
    /// way, which Undo or a refusal finds as they were.
    @Test func closedTheTicksGoButASendingAnswers() {
        var choosing = Self.ticking(0, 3)
        let other = PanelAsk(id: "k5", title: "Pick", wants: .multi, answers: Self.reports.answers, since: 0)

        choosing.tick(1, of: other, of: Self.session)
        choosing.send(Self.k1)
        choosing.forget()
        #expect(choosing.rows(of: Self.reports, of: Self.session) == [0, 3])
        #expect(choosing.rows(of: other, of: Self.session).isEmpty)
        #expect(choosing.focus(on: Self.reports, of: Self.session) == .answer(0))
    }

    /// A sending answer's ticks stay as they were sent, whatever the board, until it ends; taken back or refused,
    /// they follow the board again.
    @Test func aSendingAnswersTicksOutlastTheBoard() {
        var choosing = Self.ticking(1, 3)
        let away = AsksBoard.board(without: ["k1", "k2"], first: AsksBoard.reports)

        choosing.send(Self.k1)
        choosing.keep(to: away)
        #expect(choosing.rows(of: Self.reports, of: Self.session) == [1, 3])
        choosing.unsend(Self.k1)
        choosing.keep(to: AsksBoard.board(first: AsksBoard.reports))
        #expect(choosing.rows(of: Self.reports, of: Self.session) == [1, 3])
        choosing.keep(to: away)
        #expect(choosing.rows(of: Self.reports, of: Self.session).isEmpty)
    }

    /// The focus is held by its option's words: an edit moving the options leaves it on the same option; one taking
    /// that option away puts it on the first.
    @Test func theFocusIsHeldByItsOptionsWords() {
        var choosing = AsksChoosing()
        let moved = PanelAsk(
            id: "k1", title: "Pick", wants: .multi, answers: ["None of these", "Customer satisfaction scores"], since: 0
        )
        let gone = PanelAsk(id: "k1", title: "Pick", wants: .multi, answers: ["A", "B"], since: 0)

        choosing.focus(.answer(2), on: Self.reports, of: Self.session)
        #expect(choosing.focus(on: moved, of: Self.session) == .answer(1))
        #expect(choosing.focus(on: gone, of: Self.session) == .answer(0))
    }

    /// The focus walks the options, then Send once something is ticked, and no further; on Send with nothing ticked
    /// since, it falls back to the last option.
    @Test func theFocusWalksTheStops() {
        var choosing = Self.ticking(1)

        choosing.focus(.answer(3), on: Self.reports, of: Self.session)

        let ontoSend = choosing.walk(1, on: Self.reports, of: Self.session)

        #expect(ontoSend && choosing.focus(on: Self.reports, of: Self.session) == .send)

        let pastSend = choosing.walk(1, on: Self.reports, of: Self.session)

        #expect(!pastSend)
        choosing.forget(Self.k1)
        #expect(choosing.focus(on: Self.reports, of: Self.session) == .answer(3))
        choosing.arrive(on: Self.reports, of: Self.session, last: false)

        let beforeFirst = choosing.walk(-1, on: Self.reports, of: Self.session)

        #expect(!beforeFirst && choosing.focus(on: Self.reports, of: Self.session) == .answer(0))
    }

    /// Any other ask has no focus, and nothing to walk.
    @Test func anyOtherAskHasNoFocus() {
        var choosing = AsksChoosing()
        let single = PanelAsk(id: "k1", title: "Pick", wants: .single, answers: ["A", "B"], since: 0)

        choosing.focus(.answer(1), on: single, of: Self.session)

        let walked = choosing.walk(1, on: single, of: Self.session)

        #expect(choosing.focus(on: single, of: Self.session) == nil && !walked)
    }
}
