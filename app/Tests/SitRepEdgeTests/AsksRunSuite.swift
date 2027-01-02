import CoreGraphics
import Foundation
@testable import SitRepCore
@testable import SitRepEdge
import SitRepPanel
import SitRepTestSupport
import Testing

/// What the suites of the asks panel on the notch's run share: the stage and its edges; a run stepped frame by frame
/// under a pointer, its panel opened, its asks panel opened from a row by the keys; and where a row's words and a part
/// of the asks panel stand on the stage.
protocol AsksRunSuite {
    /// The board a run is over unless a test gives its own.
    static var board: PanelBoard { get }
    /// Whether the panel may take keys, unless a test says otherwise.
    static var takesKeys: Bool { get }
}

extension AsksRunSuite {
    static var board: PanelBoard { AsksBoard.board() }
    static var takesKeys: Bool { true }

    static var stage: Stage { Stage(height: 982, visibleTop: 24, visibleBottom: 982, notchY: 491) }
    static var frameMS: Double { 1000 / 60 }

    /// The rows' keys, by their sessions.
    static var helpDesk: String { "needs:\(AsksBoard.helpDesk)" }
    static var shifts: String { "needs:\(AsksBoard.shifts)" }
    static var ledger: String { "needs:\(AsksBoard.ledger)" }
    static var dataImport: String { "needs:\(AsksBoard.dataImport)" }

    // MARK: The run

    static func setting(
        right: Bool = false, style: NotchStyle = .meniscus, stage: Stage = stage, reducesMotion: Bool = false,
        offersSnooze: Bool = true, takesKeys: Bool = takesKeys
    ) -> NotchRun.Setting {
        NotchRun.Setting(
            stage: stage, mirror: right ? CGAffineTransform(a: -1, b: 0, c: 0, d: 1, tx: 800, ty: 0) : .identity,
            style: style, reducesMotion: reducesMotion, offersSnooze: offersSnooze, takesKeys: takesKeys
        )
    }

    /// The run's next frame.
    static func at(_ run: NotchRun, _ pointer: CGPoint?, _ setting: NotchRun.Setting) -> NotchRun.Moment {
        NotchRun.Moment(time: run.time + frameMS, pointer: pointer, setting: setting)
    }

    static func frames(
        _ run: NotchRun, for ms: Double, _ pointer: CGPoint?, _ setting: NotchRun.Setting,
        until done: () -> Bool = { false }
    ) {
        let end = run.time + ms

        while run.time < end, !done() {
            run.step(at(run, pointer, setting))
        }
    }

    /// A run over the board, Snoozed unfolded, its panel opened by the pointer held on the notch, and at rest.
    static func opened(_ setting: NotchRun.Setting = setting(), board: PanelBoard = board) -> NotchRun {
        let folding = Folding()

        folding.set(.snoozed, folded: false)

        let run = NotchRun(at: 1000, in: setting, folding: folding)

        _ = run.show(board, at(run, nil, setting))
        frames(run, for: 3000, CGPoint(x: 3, y: run.notchY), setting) {
            run.phase == .open && !run.frame.isMoving
        }
        return run
    }

    /// The run holding the keys, the pointer moved onto the row `key`'s words, its asks panel opened by the arrow
    /// pointing away from the notch and turned by it to this page; the pointer still on the row.
    static func asksOpenByKey(
        _ key: String = helpDesk, page: Int = 0, _ setting: NotchRun.Setting = setting(), board: PanelBoard = board
    ) throws -> (run: NotchRun, pointer: CGPoint) {
        let run = opened(setting, board: board), pointer = try words(key, run, setting)

        for _ in 0 ... page {
            run.step(at(run, pointer, setting))
            try #require(run.holdsKeys)
            try #require(press(outward(setting), run, pointer, setting) == .asks)
        }
        try #require(run.asksShown?.row == key && run.asksShown?.page == page)
        return (run, pointer)
    }

    // MARK: Where things stand

    /// A point on the content, on the stage: through the edge's mirror, the content reading left to right on either.
    static func onStage(_ x: Double, _ y: Double, _ run: NotchRun, _ setting: NotchRun.Setting) throws -> CGPoint {
        let panel = try #require(run.frame.panel)

        return CGPoint(
            x: setting.mirror.a < 0 ? panel.frame.maxX - x : panel.frame.minX + x,
            y: panel.frame.minY + y - run.scroll
        )
    }

    /// Where a row lays out what it draws, at its own height, in the content's own frame.
    static func row(_ key: String, _ run: NotchRun) throws -> CGRect {
        let index = try #require(run.list.index(of: key), "no row \(key)")

        return run.list.content.laidFrame(index)
    }

    /// A row's words, near its left.
    static func words(_ key: String, _ run: NotchRun, _ setting: NotchRun.Setting = setting()) throws -> CGPoint {
        let row = try row(key, run)

        return try onStage(row.minX + 60, row.midY, run, setting)
    }

    /// The middle of a part of the asks panel as it shows, on the stage, through the edge's mirror: where its click
    /// lands.
    static func part(_ part: AsksPart, _ run: NotchRun, _ setting: NotchRun.Setting = setting()) throws -> CGPoint {
        let asks = try #require(run.asksShown)
        let own = try #require(
            asks.layout.box(
                of: part, progress: asks.progress, of: asks.pages, pointsLeft: asks.pointsLeft,
                ticked: asks.ticked.count
            ),
            "no \(part)"
        )

        return CGPoint(
            x: setting.mirror.a < 0 ? asks.frame.maxX - own.midX : asks.frame.minX + own.midX,
            y: asks.frame.minY + own.midY
        )
    }

    /// A point on the asks panel as it shows, this far in from its far side and down from its top.
    static func onAsks(_ run: NotchRun, in x: Double = 40, down y: Double? = nil) throws -> CGPoint {
        let asks = try #require(run.asksShown)

        return CGPoint(x: asks.frame.maxX - x, y: y.map { asks.frame.minY + $0 } ?? asks.frame.midY)
    }

    // MARK: What Lee does, and the answers' news

    static func click(
        _ part: AsksPart, _ run: NotchRun, _ setting: NotchRun.Setting = setting()
    ) throws -> NotchRun.Press? {
        run.press(at(run, try Self.part(part, run, setting), setting))
    }

    /// The arrow pointing away from the notch, `→` on the left edge and `←` on the right, and the one pointing back.
    static func outward(_ setting: NotchRun.Setting) -> PanelKey {
        setting.mirror.a < 0 ? .left : .right
    }

    static func back(_ setting: NotchRun.Setting) -> PanelKey {
        setting.mirror.a < 0 ? .right : .left
    }

    /// A key pressed, the pointer where it was, the hold the tap ended with it `ending`, as it ends one with `o`; or,
    /// `again`, its repeat as it is held.
    @discardableResult
    static func press(
        _ key: PanelKey, _ run: NotchRun, _ pointer: CGPoint, _ setting: NotchRun.Setting = setting(),
        ending: Int? = nil, again: Bool = false
    ) -> NotchRun.Press? {
        run.key(key, ending: ending, again: again, at(run, pointer, setting))
    }

    static func held(_ answering: Answering) -> AnswerNews {
        let now = Date(timeIntervalSince1970: Double(AsksBoard.at) / 1000)

        return .held(HeldAnswer(answering: answering, heldAt: now, goesAt: now.addingTimeInterval(2)))
    }
}
