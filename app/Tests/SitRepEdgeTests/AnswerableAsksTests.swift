import Foundation
@testable import SitRepCore
import SitRepEdge
import SitRepPanel
import SitRepTestSupport
import Testing

/// The asks the asks panel answers, as the board gives them to the panel (DESIGN, "Answering from the panel"): each
/// Needs you row's asks, taken from its lines in their order, each timed as its line is; a yes by its one button, a
/// single choice by its options and Claude's pick, a multi-choice by its options and each of Claude's picks, a words
/// ask, or a single choice with no options, with none, answered in Claude; and none for a row of Claude Code's own
/// prompts, nor for a turn's or a working row.
@Suite(.backstop)
struct AnswerableAsksTests {
    private static let board = AsksBoard.board()

    @Test func aRowsAsksAreItsLinesAsksInTheirOrderTimedAsTheirLines() throws {
        let asks = try #require(Self.board.asks[AsksBoard.helpDesk])

        #expect(asks.map(\.id) == ["k1", "k2"])
        #expect(asks.map(\.since) == [AsksBoard.ago(4), AsksBoard.ago(12)].map(Double.init))
        #expect(asks.map(\.title) == ["Thread replies, or keep them flat?", "Review Tickets & Replies, round 1"])
    }

    @Test func aChoiceOffersItsOptionsAndItsPickAndAYesItsButton() throws {
        let asks = try #require(Self.board.asks[AsksBoard.helpDesk])

        #expect(asks[0].answers == ["Threaded", "Flat"] && asks[0].recommended == ["Threaded"])
        #expect(asks[1].answers == ["Approve"] && asks[1].recommended.isEmpty)
    }

    @Test func aWordsAskOffersNoAnswers() throws {
        let asks = try #require(Self.board.asks[AsksBoard.shifts])

        #expect(asks.map(\.id) == ["k1"])
        #expect(asks[0].answers.isEmpty)
    }

    /// A multi-choice offers its options, Claude's picks first as the board lists them, and recommends each of the
    /// picks, saying it wants any of its options for its answer to pass on.
    @Test func aMultiChoiceOffersItsOptionsAndEachOfClaudesPicks() throws {
        let session = AsksBoard.helpDesk, title = "Choose the pages to rewrite"
        let ask = WatchLine.Ask(
            id: "k1", wants: .multi, yes: nil, title: title, options: ["Inbox", "Reports", "Settings"],
            recommended: ["Inbox", "Reports"]
        )
        let row = WatchLine.Row(
            session: session, name: "Help desk redesign", projectName: "Northwind",
            lines: [.init("ask:\(session):k1", .ask, ask: "k1", first: .init(lead: title), since: AsksBoard.ago(4))]
        )
        let project = WatchLine.Project(name: "Northwind", sessions: [
            WatchLine.Session(id: session, name: "Help desk redesign", state: .needsYou, asks: [ask]),
        ])
        var last = LastBoard()

        _ = last.hear(
            .line(WatchLine(at: AsksBoard.at, rows: [row], projects: [project]).text),
            at: Date(timeIntervalSince1970: Double(AsksBoard.at) / 1000)
        )

        let asks = try #require(PanelBoard(last).asks[session])

        #expect(asks.map(\.wants.shape) == [.multi])
        #expect(asks[0].answers == ["Inbox", "Reports", "Settings"] && asks[0].recommended == ["Inbox", "Reports"])
    }

    /// What each wants, as the board says it, for its answer to pass on, so one reshaped since is refused.
    @Test func eachSaysWhatItWantsAsTheBoardSaysIt() throws {
        let helpDesk = try #require(Self.board.asks[AsksBoard.helpDesk])
        let shifts = try #require(Self.board.asks[AsksBoard.shifts])

        #expect(helpDesk.map(\.wants.shape) == [.single, .yes])
        #expect(shifts.map(\.wants.shape) == [.words])
    }

    @Test func aPickNotOfferedIsNone() {
        #expect(
            PanelAsk(id: "k1", title: "Pick", wants: .single, answers: ["A"], recommended: ["B"], since: 0).recommended
                .isEmpty
        )
    }

    /// Invoice ledger waits on a permission prompt alone; Onboarding flow is at Lee's turn; Mobile app works.
    @Test func noRowButAnAsksHasAny() {
        #expect(Set(Self.board.asks.keys) == [AsksBoard.helpDesk, AsksBoard.shifts, AsksBoard.dataImport])
    }

    @Test func anAskTheRowsLinesNoLongerShowIsNone() {
        #expect(AsksBoard.board(without: ["k1"]).asks[AsksBoard.helpDesk]?.map(\.id) == ["k2"])
    }

    @Test func theAgeReadsAsTheRowsTime() {
        let ask = PanelAsk(id: "k1", title: "Pick", wants: .words, since: 0)

        #expect(ask.askedText(at: 30_000) == "Asked just now")
        #expect(ask.askedText(at: 4 * 60_000) == "Asked 4m ago")
        #expect(ask.askedText(at: 2 * 3_600_000) == "Asked 2h ago")
        #expect(ask.ageChanges(after: 30_000) == 60_000)
    }
}
