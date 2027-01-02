import CoreGraphics
@testable import SitRepPanel
import SitRepTestSupport
import Testing

/// Where a briefing's page lays itself out (`.ledger/specs/built/briefings.md`, "The Mac app"): its title and age where
/// an ask's are, where its detail is under them, its two rows, and a foot of Ignore and Open in Claude alone; and what
/// its session is stopped on over its title, pushing the rest down.
@Suite(.backstop)
struct BriefingLayoutTests {
    private static let stops = [
        Session.Line(ask: nil, title: "Allow ", code: "rm -r exports", since: 0),
        Session.Line(ask: nil, title: "Which ledger first?", since: 0),
    ]

    private static func briefing(stops: [Session.Line] = []) -> PanelBriefing {
        PanelBriefing(id: "b1", title: "Load test landed", ref: "docs/load-test.md", since: 0, stops: stops)
    }

    private static func layout(stops: [Session.Line] = [], stopLines: Int = 1, seeLines: Int = 1) -> AsksLayout {
        AsksLayout(.briefing(briefing(stops: stops)), measure: AsksMeasure(
            titleLines: { _ in 1 }, footWidth: { _ in 40 }, stopLines: { _ in stopLines }, seeLines: { _ in seeLines }
        ))
    }

    @Test func itsDetailStandsUnderItsAgeAndItsRowsUnderThat() throws {
        let ask = PanelAsk(id: "k1", title: "Ship?", wants: .yes, answers: ["Ship"], since: 0)
        let asks = AsksLayout(.ask(ask), measure: AsksMeasure(titleLines: { _ in 1 }, footWidth: { _ in 40 }))
        let layout = Self.layout(), own = try #require(layout.briefing)

        #expect(layout.title == asks.title && layout.age == asks.age)
        #expect(own.see.minY == layout.age.maxY + 8 && own.see.height == 16)
        #expect(layout.answers.count == 2 && layout.answers[0].minY == own.see.maxY + 14)
        #expect(own.stops.isEmpty && asks.briefing == nil)
    }

    @Test func itsFootIsIgnoreAndOpenInClaudeAlone() {
        let layout = Self.layout(), middle = { (box: CGRect) in CGPoint(x: box.midX, y: box.midY) }

        #expect(layout.snooze == nil && layout.explain == nil)
        #expect(layout.part(at: middle(layout.ignore), sending: false, page: 0, of: 1, pointsLeft: false) == .ignore)
        #expect(layout.part(at: middle(layout.open), sending: false, page: 0, of: 1, pointsLeft: false) == .open)
        #expect(layout.part(
            at: CGPoint(x: layout.ignore.maxX + 20, y: layout.ignore.midY), sending: false, page: 0, of: 1,
            pointsLeft: false
        ) == nil)
    }

    /// Each as tall as its lines, one under the other from where a title stands, the title 12 under the last, and the
    /// whole page that much taller.
    @Test func whatItsSessionIsStoppedOnStandsOverItsTitle() throws {
        let plain = Self.layout(), layout = Self.layout(stops: Self.stops, stopLines: 2)
        let boxes = try #require(layout.briefing).stops.map(\.box)

        #expect(boxes.map(\.minY) == [plain.title.minY, plain.title.minY + 40])
        #expect(boxes.allSatisfy { $0.height == 36 })
        #expect(layout.title.minY == boxes[1].maxY + 12)
        #expect(layout.height == plain.height + 88)
    }

    @Test func aStopsWordsAndWhereItsDetailIsTakeTheirLinesToAMost() throws {
        let layout = Self.layout(stops: Self.stops, stopLines: 20, seeLines: 9), own = try #require(layout.briefing)

        #expect(own.stops.map(\.lines) == [10, 10])
        #expect(own.seeLines == 3 && own.see.height == 48)
    }

    @Test(arguments: [(30_000.0, "Landed just now"), (240_000, "Landed 4m ago"), (7_200_000, "Landed 2h ago")])
    func itSaysHowLongAgoItLanded(_ ms: Double, _ says: String) {
        #expect(Self.briefing().landedText(at: ms) == says)
    }
}
