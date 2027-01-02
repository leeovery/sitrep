import SitRepMenu
import SitRepPanel
import SitRepTestSupport
import Testing

/// The menu's words cut to their share of its width, measured run by run in each one's face: here a point a
/// character, two in mono, half in a subtitle, and an ellipsis in the face it ends.
@Suite(.backstop)
struct MenuCutTests {
    private static let cut = MenuCut(title: 20, subtitle: 10) { text, face in
        Double(text.count) * (face == .mono ? 2 : face == .subtitle ? 0.5 : 1)
    }

    @Test func aTitleThatFitsIsLeftWhole() {
        let title = MenuTitle(words: "Allow Bash: ", mono: "ls", more: nil, isFaint: false)

        #expect(title.cut(by: Self.cut) == title)
    }

    @Test func aTitlePastTheWidthIsCutAtItsTailWithAnEllipsis() {
        let title = MenuTitle(words: "Choose which page the guide opens", mono: nil, more: nil, isFaint: true)

        #expect(title.cut(by: Self.cut) == MenuTitle(words: "Choose which page t…", mono: nil, more: nil, isFaint: true))
    }

    @Test func aLineAsWideAsItsRoomIsLeftWhole() {
        #expect(Self.cut.fit("Choose which page th", in: .words) == "Choose which page th")
    }

    @Test func aLineAPointWiderThanItsRoomIsCut() {
        #expect(Self.cut.fit("Choose which page the", in: .words) == "Choose which page t…")
    }

    @Test func theCutDropsTheSpaceBeforeTheEllipsis() {
        #expect(Self.cut.fit("Choose which pages  more", in: .words) == "Choose which pages…")
    }

    @Test func aSubjectIsMeasuredInMonoAndCutInIt() {
        let title = MenuTitle(words: "Allow Bash: ", mono: "gh pr create", more: nil, isFaint: false)

        #expect(title.cut(by: Self.cut) == MenuTitle(words: "Allow Bash: ", mono: "gh…", more: nil, isFaint: false))
    }

    @Test func aCutInTheWordsDropsTheSubjectAfterThem() {
        let title = MenuTitle(words: "Allow the long running thing: ", mono: "ls", more: nil, isFaint: false)

        #expect(title.cut(by: Self.cut) == MenuTitle(words: "Allow the long runn…", mono: nil, more: nil, isFaint: false))
    }

    @Test func aQuestionsCountIsKeptWholeAfterTheCut() {
        let title = MenuTitle(words: "Which page does the guide open?", mono: nil, more: " +2", isFaint: false)

        #expect(title.cut(by: Self.cut) == MenuTitle(words: "Which page does…", mono: nil, more: " +2", isFaint: false))
    }

    @Test func theBriefingsCountIsKeptWholeAfterTheCutWithTheAsks() {
        let title = MenuTitle(words: "Help desk redesign again", mono: nil, more: " 2", landed: " 3", isFaint: false)
        let cut = title.cut(by: Self.cut)

        #expect(cut == MenuTitle(words: "Help desk redes…", mono: nil, more: " 2", landed: " 3", isFaint: false))
        #expect(cut.plain == "Help desk redes… 2 3")
    }

    /// Where nothing tells a row's counts apart by colour, a count of briefings has each said in words, a permission
    /// prompt's line no ask; a row counting none reads as ever, its one number after its name.
    @Test func aRowCountingBriefingsSaysItsCountsInWords() {
        let row = { (kind: Session.Kind, asks: [String?], beside: Int) in
            Session(
                id: "sr-nw0001", project: "Northwind", name: "Help desk redesign", kind: kind,
                lines: asks.map { Session.Line(ask: $0, title: "Load test landed", since: 0) }, briefingsBeside: beside,
                sub: "Northwind"
            ).menuTitle(at: 0)
        }

        #expect(row(.needs, ["k1", "k2"], 3) == "Help desk redesign: 2 asks, 3 briefings")
        #expect(row(.needs, ["k1", nil], 1) == "Help desk redesign: 1 ask, 1 prompt, 1 briefing")
        #expect(row(.briefing, [nil, nil], 0) == "Load test landed: 2 briefings")
        #expect(row(.briefing, [nil], 0) == "Load test landed")
        #expect(row(.needs, ["k1", "k2"], 0) == "Help desk redesign 2")
    }

    @Test func everyCutFitsTheWidth() {
        for length in 0 ... 60 {
            let line = String(repeating: "ab ", count: length)

            #expect(Self.cut.fit(line, in: .words).count <= 20)
        }
    }

    @Test func aLineUnderTheTitleIsCutInItsOwnFaceToItsOwnWidth() {
        #expect(Self.cut.fit("Trey Research · Build the desktop app", in: .subtitle) == "Trey Research · Bui…")
        #expect(Self.cut.fit("Trey Research · Build the desktop app and more", in: .words) == "Trey Research · Bui…")
    }
}
