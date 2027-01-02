import Foundation
import SitRepCore
import SitRepMenu
import SitRepScreen

/// The jump to a session's window, SitRep's own (`Jump`), from the watch's last line, or a window opened for a session
/// no terminal on this Mac shows, held or away: one at a time, the latest click winning (`Clicks`). Between clicks, the
/// read of whether each held session is here (`HereWatch`), for the rows.
@MainActor
final class Works {
    private let board: JumpBoard
    private let openings: RecentOpenings
    private let clicks: Clicks
    private let here: HereWatch

    /// Every jump's news, once a jump, whichever surface asked for it, after each click's own `answered`: the edge's
    /// caption.
    var heard: (JumpNews) -> Void = { _ in }

    /// The sessions a window holds that this Mac does not show, at each change, for the rows to dim.
    var notHereChanged: (Set<String>) -> Void {
        get { here.changed }
        set { here.changed = newValue }
    }

    /// A jump that fails is told in a banner (`JumpAnswer.banner`); tmux is found on Lee's PATH, as `path` gives it,
    /// the login shell's found once and kept, asked for at each jump, and each read of here, within its limit; a window
    /// is opened as `opening` gives Lee's settings at the click; the read of here is kept in `hereFile`.
    init(
        banners: Banners, path: @escaping @Sendable () async -> String, hereFile: HereFile,
        opening: @escaping () -> OpenSettings
    ) {
        let board = JumpBoard()
        let openings = RecentOpenings()

        self.board = board
        self.openings = openings
        here = HereWatch.live(path: path, openings: openings)
        here.writes(to: hereFile)
        clicks = Clicks(jump: { session in
            let opening = opening()

            return {
                switch await Jump.live(to: session, on: board, path: path, opening: opening, openings: openings) {
                case let .answered(answer):
                    .answered(answer)
                case let .openable(window):
                    .openable(window.open)
                }
            }
        }, post: banners.post)
        clicks.heard = { [weak self] news in self?.heard(news) }
    }

    /// Each look of the watch, the board a jump goes from, which tells a session resumed back, and whose held sessions
    /// are read for whether they are here.
    func show(_ last: LastBoard) {
        board.heard(last)
        last.board.map(openings.heard)
        last.board.map(here.heard)
    }

    /// No plugin to run the watch, so no board to jump from, for the reason given.
    func unrun(_ why: String) {
        board.unrun(why)
    }

    /// The watch starts on the plugin found: a jump waits for its first line.
    func watchStarted() {
        board.watchStarted()
    }

    /// Jumps to the work's window, or opens one where none shows it (`Clicks`). Tells `answered` how it ended, and
    /// `handBack` where the front is to be given back, as nothing of SitRep's comes forward; a failure's banner says
    /// what `telling` gives it, where it gives any.
    func jump(
        to work: String, telling: Clicks.Telling? = nil, answered: @escaping (JumpAnswer) -> Void = { _ in },
        handBack: @escaping () -> Void = {}
    ) {
        clicks.click(work, telling: telling, answered: answered, handBack: handBack)
    }
}

extension AppSettings {
    /// How a window is opened for a session no terminal on this Mac shows, as Lee set it: a terminal SitRep no longer
    /// has a driver for read as Ghostty, and a resume command never set as the default.
    var openSettings: OpenSettings {
        OpenSettings(
            terminal: Driver.all.first { $0.program == terminal } ?? .ghostty,
            resumeCommand: resumeCommand ?? OpenSettings.defaultResumeCommand
        )
    }
}
