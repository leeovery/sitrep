import AppKit
@testable import SitRep
@testable import SitRepEdge
@testable import SitRepPanel
import SitRepTestSupport
import Testing

/// A briefing's page in black (`.ledger/specs/built/briefings.md`, "The Mac app"): where its detail is under its age,
/// its "see" in the briefings' colour; what its session is stopped on over its title, an ask's dot and every word of
/// it; its current dot in the briefings' colour where an ask's is orange; its two rows alike, neither recommended; and
/// a foot with nothing of an ask's.
@MainActor
@Suite(.backstop)
struct BriefingPageDrawnTests {
    private nonisolated static let command = "rsync -av --delete build/reports/ exports/nightly/ --exclude '*.tmp'"
    private static let stops = [
        Session.Line(title: "Allow ", code: command, since: 0),
        Session.Line(title: "Which release should the crash fix go out in?", more: "+2", since: 0),
    ]
    private static let session = Session(
        id: "sr-nw0001", project: "Northwind", name: "Help desk redesign", kind: .needs, title: "", sub: "Northwind",
        since: 0
    )

    private static func item(stops: [Session.Line] = []) -> PanelItem {
        .briefing(PanelBriefing(id: "b1", title: "Load test landed", ref: "docs/load-test.md", since: 0, stops: stops))
    }

    private static let ask = PanelItem.ask(
        PanelAsk(id: "k1", title: "Ship it?", wants: .yes, answers: ["Ship"], since: 0)
    )

    /// The page drawn, the second of two after an ask.
    private static func drawn(_ item: PanelItem, page: Int = 1) throws -> (Drawn, AsksShown) {
        let layout = AsksLayout(item, measure: .drawn), panel = AsksPanelLayer(), picture = CALayer()
        let asks = AsksShown(
            row: "needs:sr-nw0001", session: session, item: item, page: page, needs: [.ask, .briefing], layout: layout,
            frame: CGRect(origin: .zero, size: layout.size), sending: nil, hover: nil
        )

        picture.frame = asks.frame
        panel.show(asks, mirror: .identity, now: 240_000)
        picture.addSublayer(panel.layer)
        return (try Drawn(picture), asks)
    }

    /// Whether any pixel in the box is this colour, to within 12 levels of 8 bits in each channel.
    private static func has(_ colour: CGColor, in box: CGRect, of drawn: Drawn) throws -> Bool {
        let wanted = try #require(NSColor(cgColor: colour)?.usingColorSpace(.sRGB)), step = 1 / drawn.scale

        return stride(from: box.minY, to: box.maxY, by: step).contains { y in
            stride(from: box.minX, to: box.maxX, by: step).contains { x in
                drawn.stored(at: CGPoint(x: x, y: y)).map { got in
                    zip(
                        [got.redComponent, got.greenComponent, got.blueComponent],
                        [wanted.redComponent, wanted.greenComponent, wanted.blueComponent]
                    ).allSatisfy { abs($0 - $1) * 255 <= 12 }
                } ?? false
            }
        }
    }

    @Test func whereItsDetailIsStandsUnderItsAgeAfterASeeInTheBriefingsColour() throws {
        let (drawn, asks) = try Self.drawn(Self.item()), see = try #require(asks.layout.briefing?.see)
        let word = TextLine.width(TextLine.text(PanelBriefing.see, EdgeStyle.sub, EdgeStyle.ink))
        let first = CGRect(x: see.minX, y: see.minY, width: word, height: see.height)
        let after = CGRect(x: see.minX + word + 2, y: see.minY, width: see.width - word - 2, height: see.height)

        #expect(try Self.has(EdgeStyle.colour(of: .briefing), in: first, of: drawn))
        #expect(try Self.has(EdgeStyle.ink2, in: after, of: drawn))
        #expect(try !Self.has(EdgeStyle.colour(of: .briefing), in: after, of: drawn))
        #expect(BriefingPage.lines(ofRef: "docs/load-test.md", most: 3).map(\.string) == ["see docs/load-test.md"])
    }

    /// An ask's dot on each's first line, and its words past it, over the title.
    @Test func whatItsSessionIsStoppedOnIsDrawnOverItsTitle() throws {
        let (drawn, asks) = try Self.drawn(Self.item(stops: Self.stops))
        let rooms = try #require(asks.layout.briefing).stops

        try #require(rooms.count == 2)
        for room in rooms {
            let dot = CGRect(x: room.box.minX, y: room.box.minY, width: 7, height: 18)
            let words = CGRect(x: room.box.minX + 14, y: room.box.minY, width: room.box.width - 14, height: 18)

            #expect(room.box.maxY <= asks.layout.title.minY)
            #expect(try Self.has(EdgeStyle.colour(of: .ask), in: dot, of: drawn))
            #expect(try Self.has(EdgeStyle.ink, in: words, of: drawn))
        }
    }

    /// Every word, over as many lines as it takes, each broken at a space, never in a flag, and a question's count
    /// after it; a command of 200 characters, the longest the board keeps, whole in the room it has, though its words
    /// leave each line half empty.
    @Test func noWordOfWhatItsSessionIsStoppedOnIsCut() {
        let lines = { BriefingPage.lines(ofStop: $0, most: BriefingLayout.stopMost).map(\.string) }
        let longest = Session.Line(
            title: "Allow ", code: Array(repeating: "exports/nightly/daily", count: 9).joined(separator: " "), since: 0
        )
        let width = AsksLayout.inner - 2 * AsksLayout.textSide - BriefingLayout.stopIndent

        #expect(lines(Self.stops[0]).count > 1)
        #expect(lines(Self.stops[0]).joined(separator: " ") == "Allow \(Self.command)")
        #expect(lines(Self.stops[1]).joined(separator: " ") == "Which release should the crash fix go out in? +2")
        #expect(BriefingPage.lines(ofStop: longest, most: BriefingLayout.stopMost).allSatisfy {
            TextLine.width($0) <= width
        })
        #expect(lines(longest).joined(separator: " ") == longest.title + (longest.code ?? ""))
        #expect(AsksMeasure.drawn.stopLines(Self.stops[0]) == lines(Self.stops[0]).count)
    }

    /// A word wider than a line breaks where it must, in itself; and where a briefing's detail is, anywhere, its path
    /// starting after its "see".
    @Test func aWordWiderThanALineAndADetailsPathBreakInThemselves() {
        let path = "research/mobile/crash-reports/2026-11-comparison-of-three-releases.md"
        let stop = BriefingPage.lines(ofStop: Session.Line(title: "Allow ", code: path, since: 0), most: 10)
            .map(\.string)
        let see = BriefingPage.lines(ofRef: path, most: 3).map(\.string)

        #expect(stop.count == 3 && stop[0] == "Allow" && stop[1...].joined() == path)
        #expect(see.count == 2 && see.joined() == "see \(path)")
    }

    /// The dot shown is its page's: a briefing's in the briefings' colour, and an ask's orange beside a briefing.
    @Test func thePageDotShownIsInItsPagesColour() throws {
        let (briefing, shown) = try Self.drawn(Self.item()), (ask, asked) = try Self.drawn(Self.ask, page: 0)

        #expect(try Self.has(EdgeStyle.colour(of: .briefing), in: shown.dots[1], of: briefing))
        #expect(try Self.has(EdgeStyle.colour(of: .ask), in: asked.dots[0], of: ask))
        #expect(try !Self.has(EdgeStyle.colour(of: .briefing), in: asked.dots[1], of: ask))
    }

    /// Nothing between Ignore and Open in Claude, where an ask's foot has Snooze ▾ and Explain.
    @Test func itsFootHasNothingOfAnAsks() throws {
        let (drawn, asks) = try Self.drawn(Self.item()), layout = asks.layout
        let between = CGRect(
            x: layout.ignore.maxX, y: layout.foot.minY, width: layout.open.minX - layout.ignore.maxX - 1, height: 28
        )

        #expect(try !Self.has(EdgeStyle.ink2, in: between, of: drawn))
        #expect(try Self.has(EdgeStyle.ink2, in: layout.ignore, of: drawn))
    }

    // MARK: Sliding

    /// Halfway from an ask to a briefing, or back, only what the briefing's foot lacks fades: Ignore and Open in Claude
    /// stand at full strength, as between two asks, and Snooze ▾ and Explain at half.
    @Test(arguments: [true, false])
    func halfwayFromAnAskOnlySnoozeAndExplainFade(toBriefing: Bool) throws {
        let (from, to) = toBriefing ? (Self.ask, Self.item()) : (Self.item(), Self.ask)
        let asked = AsksLayout(Self.ask, measure: .drawn)
        let layout = AsksLayout(from, measure: .drawn), panel = AsksPanelLayer(), picture = CALayer()
        var asks = AsksShown(
            row: "needs:sr-nw0001", session: Self.session, item: from, page: toBriefing ? 0 : 1,
            needs: [.ask, .briefing], layout: layout, frame: .zero, sending: nil, hover: nil,
            slid: (toBriefing ? 1 : -1) * AsksLayout.width / 2,
            beside: AsksShown.Beside(
                page: toBriefing ? 1 : 0, item: to, layout: AsksLayout(to, measure: .drawn), sending: nil
            )
        )

        asks.stand(besideRowAt: 200, front: AsksLayout.overlap, within: 0 ... 1000)
        picture.frame = CGRect(x: 0, y: 0, width: asks.frame.width, height: asks.frame.maxY)
        panel.show(asks, mirror: .identity, now: 240_000)
        picture.addSublayer(panel.layer)

        let drawn = try Drawn(picture), down = asks.frame.maxY - asked.height
        let placed = { (box: CGRect) in box.offsetBy(dx: asks.frame.minX, dy: down) }
        let open = placed(asked.open), snooze = placed(try #require(asked.snooze))

        #expect(try Self.has(EdgeStyle.ink2, in: placed(asked.ignore), of: drawn))
        #expect(try Self.has(EdgeStyle.ink, in: open, of: drawn))
        for middle in [snooze, placed(try #require(asked.explain))] {
            #expect(try !Self.has(EdgeStyle.ink2, in: middle, of: drawn))
            #expect(try Self.has(
                CGColor(srgbRed: 0x4C / 255, green: 0x4C / 255, blue: 0x50 / 255, alpha: 1), in: middle, of: drawn
            ))
        }
    }
}
