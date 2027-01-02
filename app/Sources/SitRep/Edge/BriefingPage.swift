import AppKit
import SitRepEdge
import SitRepPanel

/// What a briefing's page draws of its own on the asks panel (`.ledger/specs/built/briefings.md`, "The Mac app"), the
/// rest as an ask's (`AsksPanelLayer`): over its title, each permission prompt or question its session is stopped on,
/// an ask's dot and its words, a command in mono as a row sets one; and under its age, where its detail is, after a
/// "see" in the briefing's colour, as the pane has it.
@MainActor
enum BriefingPage {
    /// Its layers; none on an ask's page.
    static func layers(_ asks: AsksShown) -> [CALayer] {
        guard let briefing = asks.item.briefing, let layout = asks.layout.briefing else {
            return []
        }

        return zip(briefing.stops, layout.stops).flatMap { stop($0, in: $1) } + see(briefing, in: layout)
    }

    /// What its session is stopped on: an ask's dot on its first line, lit, and its words past it.
    private static func stop(_ stop: Session.Line, in room: BriefingLayout.Stop) -> [CALayer] {
        let side = BriefingLayout.stopDot, line = BriefingLayout.stopLine
        let dot = SessionRow.lit(
            at: CGPoint(x: room.box.minX + side / 2, y: room.box.minY + line / 2), EdgeStyle.colour(of: .ask)
        )

        return [dot] + lines(ofStop: stop, most: room.lines).enumerated().map { index, words in
            TextLine(words, in: CGRect(
                x: room.box.minX + BriefingLayout.stopIndent, y: room.box.minY + Double(index) * line,
                width: stopWidth, height: line
            ))
        }
    }

    private static func see(_ briefing: PanelBriefing, in layout: BriefingLayout) -> [CALayer] {
        lines(ofRef: briefing.ref, most: layout.seeLines).enumerated().map { index, words in
            TextLine(words, in: CGRect(
                x: layout.see.minX, y: layout.see.minY + Double(index) * BriefingLayout.seeLine,
                width: layout.see.width, height: BriefingLayout.seeLine
            ))
        }
    }

    private static let textWidth = AsksLayout.inner - 2 * AsksLayout.textSide
    private static let stopWidth = textWidth - BriefingLayout.stopIndent

    /// A stop's words, its command in mono or its subject plain after them, and a question's "+2", on `most` lines at
    /// most, broken at their spaces: a flag cut in two reads as another command.
    static func lines(ofStop stop: Session.Line, most: Int) -> [NSAttributedString] {
        let font = EdgeStyle.lineMedium
        let words = TextLine.text(stop.title, font, EdgeStyle.ink, kern: EdgeStyle.tightKern(font))

        if let after = stop.code.map({ TextLine.text($0, EdgeStyle.lineCode, EdgeStyle.ink2) })
            ?? stop.subject.map({ TextLine.text($0, EdgeStyle.line, EdgeStyle.ink2) }) {
            widenLastSpace(of: words)
            words.append(after)
        }
        stop.more.map { words.append(TextLine.text(" \($0)", EdgeStyle.count, EdgeStyle.ink2)) }
        return TextLine.wrapped(words, width: stopWidth, most: most, atSpaces: true)
    }

    /// The space a stop's words end with before what follows them as wide as a row sets it (`LineTitle.gap`), still a
    /// space, for the line to break at.
    private static func widenLastSpace(of words: NSMutableAttributedString) {
        let space = TextLine.width(TextLine.text(" ", EdgeStyle.lineMedium, EdgeStyle.ink))

        guard words.length > 0 else {
            return
        }

        words.addAttribute(
            .kern, value: LineTitle.gap - space, range: NSRange(location: words.length - 1, length: 1)
        )
    }

    /// "see" and where a briefing's detail is, on `most` lines at most.
    static func lines(ofRef ref: String, most: Int) -> [NSAttributedString] {
        let words = TextLine.text("\(PanelBriefing.see) ", EdgeStyle.sub, EdgeStyle.colour(of: .briefing))

        words.append(TextLine.text(ref, EdgeStyle.sub, EdgeStyle.ink2))
        return TextLine.wrapped(words, width: textWidth, most: most)
    }
}
