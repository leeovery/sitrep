import AppKit
import SitRepMenu
import SitRepPanel

/// The words of the menu's items, as the status menu sets them: a session's row, a warning, a reload. Each title and
/// line under it is cut to what the menu's width leaves it (`MenuChrome`), its whole words its tooltip where either
/// was cut, or where a colour alone tells its counts apart; and a row says all of it to VoiceOver, its mark's colour and
/// its counts' in words.
@MainActor
enum MenuWords {
    static let cut = MenuCut(title: MenuChrome.title, subtitle: MenuChrome.subtitle) { text, face in
        MainActor.assumeIsolated { MenuFonts.measure(text, face) }
    }

    /// A session's row: its mark, a working one's arc at this frame of its turn, its time as its badge, and its words
    /// at this time on the wall clock, ms.
    static func row(
        _ item: NSMenuItem, _ session: Session, age: String, now: Double, isHighlighted: Bool, turn frame: Int = 0
    ) {
        item.show(inLane: MenuImages.mark(session, turn: frame))
        item.badge = NSMenuItemBadge(string: age)
        describe(item, session, now: now, isHighlighted: isHighlighted)
    }

    /// A row's time as its badge, where it reads differently.
    static func time(_ item: NSMenuItem, _ session: Session, age: String, now: Double) {
        guard item.badge?.stringValue != age else {
            return
        }

        item.badge = NSMenuItemBadge(string: age)
        speak(item, session, now: now)
    }

    /// A row as VoiceOver reads it: its line in words, its time and the line under it, in the order macOS reads a menu
    /// item's own. Set as the item's accessibility title, which is what it reads: macOS keeps its own there, bare counts
    /// and all, beside a label.
    private static func speak(_ item: NSMenuItem, _ session: Session, now: Double) {
        let words = [session.spokenLine(at: now), item.badge?.stringValue, session.sub].compactMap(\.self)

        item.setAccessibilityTitle(words.joined(separator: ", "))
    }

    /// A row's words at this time on the wall clock, ms: its first line, its subject in mono, a working row's fainter
    /// and an away row's in the disabled ink, as macOS draws a disabled item's, its briefings' count last, in their
    /// colour, dimmed with an away row; but under the pointer, where the highlight's ink takes over.
    static func describe(_ item: NSMenuItem, _ session: Session, now: Double, isHighlighted: Bool) {
        let line = session.menuLine(at: now).cut(by: cut)
        let ink: NSColor? = isHighlighted ? nil
            : session.away ? .disabledControlTextColor : line.isFaint ? .secondaryLabelColor : nil
        let title = NSMutableAttributedString(string: line.words, attributes: [.font: MenuFonts.words])

        if let mono = line.mono {
            title.append(NSAttributedString(string: mono, attributes: [.font: MenuFonts.mono]))
        }
        if let more = line.more {
            // The count in the secondary ink, so a name ending in a figure ("Node 20") doesn't run into it.
            var attributes: [NSAttributedString.Key: Any] = [.font: MenuFonts.words]

            if !isHighlighted {
                attributes[.foregroundColor] = NSColor.secondaryLabelColor
            }
            title.append(NSAttributedString(string: more, attributes: attributes))
        }
        if let ink {
            title.addAttribute(.foregroundColor, value: ink, range: NSRange(location: 0, length: title.length))
        }
        if let landed = line.landed {
            title.append(NSAttributedString(
                string: landed, attributes: briefings(isAway: session.away, isHighlighted: isHighlighted)
            ))
        }
        describe(
            item, title, plain: session.wordedLine(at: now).cut(by: cut).plain, of: session.menuTitle(at: now),
            subtitle: session.sub
        )
        speak(item, session, now: now)
    }

    private static func briefings(isAway: Bool, isHighlighted: Bool) -> [NSAttributedString.Key: Any] {
        let colour = MenuImages.colour(of: .briefing).withAlphaComponent(Away.dimming(isAway))

        return [.font: MenuFonts.words].merging(isHighlighted ? [:] : [.foregroundColor: colour]) { $1 }
    }

    /// What is wrong, and why, in bold and the label's ink.
    static func warn(_ item: NSMenuItem, _ words: String, subtitle: String) {
        let shown = cut.fit(words, in: .bold)
        let title = NSAttributedString(string: shown, attributes: [.font: MenuFonts.bold, .foregroundColor: NSColor.labelColor])

        item.show(inLane: MenuImages.symbol("exclamationmark.triangle"))
        describe(item, title, plain: shown, of: words, subtitle: subtitle)
    }

    /// A command's, or a choice of Show's: its title, with its image, a symbol or a tick, in the lane.
    static func command(_ item: NSMenuItem, _ title: String, _ image: NSImage) {
        item.title = title
        item.show(inLane: image)
    }

    /// A plain title, cut, its whole words its tooltip where it was.
    static func plain(_ item: NSMenuItem, _ words: String) {
        item.title = cut.fit(words, in: .words)
        item.toolTip = item.title == words ? nil : words
    }

    /// Its title and the line under it. An item with an attributed title shows no subtitle before macOS 15, so before
    /// it the title is plain, and before 14.4, which has no subtitles, the line is its tooltip. Its tooltip says what
    /// the title shown does not: words cut, or what its counts are of.
    private static func describe(_ item: NSMenuItem, _ title: NSAttributedString, plain: String, of whole: String, subtitle line: String) {
        let subtitle = cut.fit(line, in: .subtitle)
        let all = "\(whole)\n\(line)"
        let isWhole = { (shown: String) in shown == whole && subtitle == line }

        if #available(macOS 15, *) {
            retitle(item, subtitle: subtitle, isSame: item.attributedTitle == title) { $0.attributedTitle = title }
            item.toolTip = isWhole(title.string) ? nil : all
        } else if #available(macOS 14.4, *) {
            retitle(item, subtitle: subtitle, isSame: item.attributedTitle == nil && item.title == plain) {
                $0.attributedTitle = nil
                $0.title = plain
            }
            item.toolTip = isWhole(plain) ? nil : all
        } else {
            item.attributedTitle = nil
            item.title = plain
            item.toolTip = all
        }
    }

    /// Its title set by `set` where it reads differently, and the line under it after. On macOS 26 the menu as it
    /// shows draws the line again only as the line itself changes: a title set, even to the one it has, leaves the row
    /// its two lines' height with the second blank, and the same line set again puts nothing back. So the title is
    /// set only where it changed, and then the line is taken off and put back (measured on the menu's own item views).
    @available(macOS 14.4, *)
    private static func retitle(_ item: NSMenuItem, subtitle: String, isSame: Bool, _ set: (NSMenuItem) -> Void) {
        if !isSame {
            set(item)
            item.subtitle = nil
        }
        item.subtitle = subtitle
    }
}

/// The fonts the menu draws its words in, by face, which the cut measures them in.
@MainActor
enum MenuFonts {
    static let words = NSFont.menuFont(ofSize: 0)
    static let mono = NSFont.monospacedSystemFont(ofSize: words.pointSize, weight: .regular)
    static let bold = NSFontManager.shared.convert(words, toHaveTrait: .boldFontMask)
    /// A subtitle's, which macOS sets at the small size (`MenuWidthTests` pins it).
    static let subtitle = NSFont.menuFont(ofSize: NSFont.smallSystemFontSize)

    static func font(_ face: MenuFace) -> NSFont {
        switch face {
        case .words: words
        case .mono: mono
        case .bold: bold
        case .subtitle: subtitle
        }
    }

    /// How wide the words are, drawn in the face's font.
    static func measure(_ text: String, _ face: MenuFace) -> Double {
        (text as NSString).size(withAttributes: [.font: font(face)]).width
    }
}

/// What AppKit adds round a session row's words, measured once on an offscreen menu laid out as the status menu's,
/// so the menu's longest rows come to `MenuCut.menuWidth`: the title gets the width less the mark's lane, the badge and
/// the insets; the line under it the same, but no more than AppKit sets on one line before it wraps, which grows the
/// row.
@MainActor
enum MenuChrome {
    static let title = MenuCut.menuWidth - around(MenuFonts.words, repeats: 3) { item, words in
        item.attributedTitle = NSAttributedString(string: words, attributes: [.font: MenuFonts.words])
        subtitled(item, "x")
    }

    static let subtitle = min(
        MenuCut.menuWidth - around(MenuFonts.subtitle, repeats: 3) { item, words in
            item.title = "x"
            subtitled(item, words)
        },
        longestOneLineSubtitle
    )

    /// A menu of one session's row, set by `words`, beside the commands with keys, as the status menu has them.
    static func menu(_ words: (NSMenuItem) -> Void) -> NSMenu {
        let menu = NSMenu()
        let row = NSMenuItem(title: "", action: #selector(NSApplication.terminate(_:)), keyEquivalent: "")

        menu.showsStateColumn = false
        row.show(inLane: MenuImages.tick(false))
        row.badge = NSMenuItemBadge(string: widestAge)
        words(row)
        menu.addItem(row)
        menu.addItem(NSMenuItem(title: "Settings…", action: #selector(NSApplication.terminate(_:)), keyEquivalent: ","))
        menu.addItem(NSMenuItem(title: "Quit SitRep", action: #selector(NSApplication.terminate(_:)), keyEquivalent: "q"))
        return menu
    }

    /// The widest time a row's badge shows: "now", or each count `Session.ageText` gives in its widest digit, minutes
    /// and hours to two, days to three, past two years.
    static let widestAge: String = {
        let digit = (0 ... 9).map(String.init).max { MenuFonts.measure($0, .words) < MenuFonts.measure($1, .words) }!
        let two = digit + digit

        return ["now", two + "m", two + "h", two + digit + "d"].max { MenuFonts.measure($0, .words) < MenuFonts.measure($1, .words) }!
    }()

    /// How much wider the menu is than words that set its width, drawn in this font, rounded up: long enough to be
    /// wider than the commands, short enough to stay on one line and within any screen, and with no space at their
    /// end, which AppKit drops.
    private static func around(_ font: NSFont, repeats: Int, _ set: (NSMenuItem, String) -> Void) -> Double {
        let words = Array(repeating: "abcdefghij", count: repeats).joined(separator: " ")
        let width = (words as NSString).size(withAttributes: [.font: font]).width

        return (menu { set($0, words) }.size.width - width).rounded(.up) + 1
    }

    /// Before macOS 14.4 an item has no line under its title.
    private static func subtitled(_ item: NSMenuItem, _ line: String) {
        if #available(macOS 14.4, *) {
            item.subtitle = line
        }
    }

    /// The widest line under a title that AppKit keeps on one line, found by halving.
    private static var longestOneLineSubtitle: Double {
        let oneLine = menu { $0.title = "x"; subtitled($0, "a") }.size.height
        var fits = 1, wraps = 200

        while wraps - fits > 1 {
            let middle = (fits + wraps) / 2

            if menu({ $0.title = "x"; subtitled($0, String(repeating: "a", count: middle)) }).size.height > oneLine {
                wraps = middle
            } else {
                fits = middle
            }
        }
        return MenuFonts.measure(String(repeating: "a", count: fits), .subtitle).rounded(.down) - 1
    }
}
