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

        #expect(title.cut(by: Self.cut) == MenuTitle(
            words: "Help desk redes…", mono: nil, more: " 2", landed: " 3", isFaint: false
        ))
    }

    private static func row(_ kind: Session.Kind, _ lines: [Session.Line], beside: Int = 0) -> Session {
        Session(
            id: "sr-nw0001", project: "Northwind", name: "Help desk redesign", kind: kind, lines: lines,
            briefingsBeside: beside, sub: "Northwind"
        )
    }

    private static let ask = Session.Line(ask: "k1", title: "Approve the layout", since: 0)
    private static let prompt = Session.Line(stop: .permission, title: "Allow ", code: "ls", since: 0)
    private static let question = Session.Line(stop: .question, title: "Which page?", more: "+2", since: 0)
    private static let words = Session.Line(title: "Load test landed", since: 0)

    /// Where nothing tells a row's counts apart by colour, a count of briefings has each said in words, a permission
    /// prompt and a question each as what it is; a row counting none reads as ever, its one number after its name.
    @Test func aRowCountingBriefingsSaysItsCountsInWords() {
        let title = { (kind: Session.Kind, lines: [Session.Line], beside: Int) in
            Self.row(kind, lines, beside: beside).menuTitle(at: 0)
        }

        #expect(title(.needs, [Self.ask, Self.ask], 3) == "Help desk redesign: 2 asks, 3 briefings")
        #expect(title(.needs, [Self.ask, Self.prompt], 1) == "Help desk redesign: 1 ask, 1 permission prompt, 1 briefing")
        #expect(title(.needs, [Self.question, Self.question], 1) == "Help desk redesign: 2 questions, 1 briefing")
        #expect(title(.briefing, [Self.words, Self.words], 0) == "Load test landed: 2 briefings")
        #expect(title(.briefing, [Self.words], 0) == "Load test landed")
        #expect(title(.needs, [Self.ask, Self.ask], 0) == "Help desk redesign 2")
    }

    /// Read aloud, with no mark to see, every row waiting on Lee says what for; one at work says what it does.
    @Test func aRowReadAloudSaysWhatItWaitsFor() {
        let spoken = { (kind: Session.Kind, lines: [Session.Line], beside: Int) in
            Self.row(kind, lines, beside: beside).spokenLine(at: 0)
        }

        #expect(spoken(.needs, [Self.ask], 0) == "Help desk redesign: 1 ask")
        #expect(spoken(.needs, [Self.ask, Self.ask], 3) == "Help desk redesign: 2 asks, 3 briefings")
        #expect(spoken(.needs, [Self.prompt, Self.question], 0) == "Help desk redesign: 1 permission prompt, 1 question")
        #expect(spoken(.briefing, [Self.words], 0) == "Load test landed: 1 briefing")
        #expect(spoken(.turn, [Self.words], 0) == "Load test landed: your turn")
        #expect(spoken(.working, [Self.prompt], 0) == "Allow ls")
        #expect(spoken(.onItsWork, [Self.words], 0) == "Load test landed")
    }

    /// A title as plain words leaves out nothing it shows.
    @Test func aTitleAsPlainWordsSaysAllOfIt() {
        let title = MenuTitle(words: "Help desk redesign ", mono: "ls", more: " 2", landed: " 3", isFaint: false)

        #expect(title.plain == "Help desk redesign ls 2 3")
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
