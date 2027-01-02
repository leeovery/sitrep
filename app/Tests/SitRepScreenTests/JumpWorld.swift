import Darwin
import Foundation
import SitRepCore
@testable import SitRepScreen
import SitRepTestSupport

/// The world the jumps are tried in: the session a refusal names, the devices, tmux windows and terminals Claude's
/// window and the others are on, and the words a refusal is put in.
enum JumpWorld {
    /// The session a refusal names.
    static let named = "Dashboard redesign"

    /// The device of the Ghostty window showing Claude's tmux window, and of Lee's phone.
    static let window = "/dev/ttys000"
    static let phone = "/dev/ttys067"

    /// Claude's tmux window, another of its tmux session, and one of another session.
    static let claudes = "@45"
    static let beside = "@46"
    static let litware = "@52"

    /// Ghostty's terminals: one in the window Claude runs in outside tmux, one in the window showing its tmux window,
    /// and another.
    static let litwareTerminal = FakeTerminal(id: "LITWARE-TERMINAL", device: "/dev/ttys041")
    static let woodgroveTerminal = FakeTerminal(id: "WOODGROVE-TERMINAL", device: window)
    static let terminals = ownWindows(
        litwareTerminal, woodgroveTerminal, FakeTerminal(id: "HOME-TERMINAL", device: "/dev/ttys090")
    )

    /// Terminal's bundle, as its clients' ancestry finds it.
    static let terminalApp = "/System/Applications/Utilities/Terminal.app"

    /// The words of a session no terminal shows.
    static let offScreen = JumpAnswer.refused("\(named) is not on screen: no terminal window on this Mac shows it.")

    /// The default resume command's refusal of a session whose Claude is still alive where this Mac doesn't show it.
    /// `hasClaude` as the jump found it, none where whose the one running there is is not said.
    static func stillRunning(hasClaude: Bool?) -> JumpAnswer {
        .unopened(JumpReason(
            "\(named)'s Claude is still running where this Mac doesn't show it: set a resume command that can reach it, in "
                + "Settings."
        )).finding(claude: hasClaude)
    }

    /// The default's refusal of a session whose Claude is suspended where this Mac doesn't show it, no Claude of its
    /// found running.
    static let suspendedElsewhere = JumpAnswer.unopened(JumpReason(
        "\(named)'s Claude is suspended where this Mac doesn't show it: type fg there to bring it back."
    )).finding(claude: false)

    /// The default's refusal of a session a window still holds with no Claude seen on its device, as a tab just
    /// closed. `hasClaude` as the jump found it, none where the window gave no device to look on.
    static func justStopped(hasClaude: Bool?) -> JumpAnswer {
        .unopened(JumpReason(
            "\(named)'s window has just stopped answering: try again in a moment.",
            once: "\(named)'s window has just stopped answering."
        )).finding(claude: hasClaude)
    }

    /// An opening's refusal with its terminal not running, the jump having found no Claude.
    static func notRunning(_ terminal: String = "Ghostty") -> JumpAnswer {
        .unopened(JumpReason(
            "SitRep opens a window only in a \(terminal) already running. Open \(terminal), then click \(named) again.",
            once: "SitRep opens a window only in a \(terminal) already running."
        )).finding(claude: false)
    }
}

extension Jump {
    /// The jump to the session on the board, in the words it answers in: `.openable` where a window would be opened.
    func answer(to session: String, on board: some JumpBoardSource) async -> JumpAnswer {
        await run(to: session, on: board).answer
    }
}

extension JumpOutcome {
    /// Its answer: `.openable` for a window to open.
    var answer: JumpAnswer {
        switch self {
        case let .answered(answer): answer
        case .openable: .openable
        }
    }

    var opening: Opening? {
        if case let .openable(opening) = self { opening } else { nil }
    }
}

/// The words of a jump no place answered, naming the devices and apps tried.
func noneAnswered(_ devices: String, _ apps: String = "Ghostty") -> JumpAnswer {
    .refused("\(JumpWorld.named) shows on \(devices), but no \(apps) window there answered.")
}

extension Mac {
    /// A Mac whose Ghostty shows the windows' terminals: a shell on each one's device, `zsh < login < ghostty`, as
    /// every Ghostty terminal has.
    init(showing windows: [FakeWindow]) {
        self.init()
        for terminal in windows.flatMap(\.tabs).flatMap(\.self) {
            _ = tree.window(of: ghostty, on: terminal.device)
        }
    }

    /// A tmux client in a Ghostty window on the device, showing the tmux window, attached to the tmux session given,
    /// else the one named for its window.
    mutating func ghosttyClient(_ device: String, showing window: String, in session: String? = nil) -> FakeClient {
        FakeClient(device: device, pid: inGhostty(device), window: window, session: session)
    }

    /// A tmux client in a Terminal window on the device.
    mutating func terminalClient(_ device: String, showing window: String, in session: String? = nil) -> FakeClient {
        FakeClient(device: device, pid: inTerminal(device), window: window, session: session)
    }

    mutating func phoneClient(_ device: String, showing window: String, in session: String? = nil) -> FakeClient {
        FakeClient(device: device, pid: onPhone(device), window: window, session: session)
    }

    mutating func sshClient(_ device: String, showing window: String) -> FakeClient {
        FakeClient(device: device, pid: overSsh(device), window: window)
    }

    /// A control-mode client started from a Ghostty window's shell: tmux gives it no device, and it is on none.
    mutating func controlClient(showing window: String, in session: String? = nil) -> FakeClient {
        FakeClient(device: "", pid: inGhostty("/dev/ttys070", own: ""), window: window, session: session)
    }
}

/// Claude's tmux server: its pane `%12` on Claude's tmux window, in the tmux sessions given, and a pane of another
/// session; its clients as given.
func server(_ clients: [FakeClient], sessions: [String] = ["$45"], select: Ran? = Ran(status: 0, stdout: "", stderr: ""))
    -> FakeTmux
{
    let panes = sessions.flatMap { session in
        [FakePane(pane: "%12", window: JumpWorld.claudes, session: session), FakePane(pane: "%13", window: JumpWorld.beside, session: session)]
    }

    return FakeTmux([socket: FakeServer(panes: panes + [FakePane(pane: "%54", window: JumpWorld.litware, session: "$52")], clients: clients)], select: select)
}

/// Claude's tmux window shown by a Ghostty window, and another tmux window by another Ghostty window.
func shown() -> (FakeTmux, FakeTable) {
    var mac = Mac()
    let clients = [mac.ghosttyClient(JumpWorld.litwareTerminal.device, showing: JumpWorld.litware), mac.ghosttyClient(JumpWorld.window, showing: JumpWorld.claudes)]

    return (server(clients), FakeTable(mac.tree))
}

/// A jump on a Mac of doubles: tmux, the process table, Ghostty, the apps and the clock, Ghostty telling the apps of
/// what it is told; a window opened typing the resume command given, the default unless said, and remembered among the
/// openings given. The table, unless given, holds a shell on each of Ghostty's terminals.
struct Jumping {
    let tmux: FakeTmux
    let table: FakeTable
    let ghostty: FakeGhostty
    let workspace: FakeWorkspace
    let clock: TestClock
    let opening: OpenSettings
    let openings: RecentOpenings
    private let program: any TmuxProgram

    init(
        _ tmux: FakeTmux = FakeTmux(), _ table: FakeTable? = nil, terminals: [FakeWindow] = JumpWorld.terminals,
        running: Bool = true, failing: GhosttyFailure? = nil, windowFailing: GhosttyFailure? = nil,
        windowHeld: Gate? = nil, ghosttyHeld: Gate? = nil,
        workspace: FakeWorkspace = FakeWorkspace(), clock: TestClock = TestClock(passing: .jumpsPauses),
        tmuxHeld: Gate? = nil,
        resume: String = OpenSettings.defaultResumeCommand, openings: RecentOpenings = RecentOpenings()
    ) {
        self.tmux = tmux
        self.table = table ?? FakeTable(Mac(showing: terminals).tree)
        self.workspace = workspace
        self.clock = clock
        opening = OpenSettings(resumeCommand: resume)
        self.openings = openings
        ghostty = FakeGhostty(
            terminals, running: running, failing: failing, held: ghosttyHeld, windowFailing: windowFailing,
            windowHeld: windowHeld, onTold: workspace.told
        )
        program = tmuxHeld.map { HeldTmux(tmux, at: $0) } ?? tmux
    }

    var driver: GhosttyDriver {
        GhosttyDriver(scripting: ghostty, workspace: workspace, clock: clock)
    }

    var jump: Jump {
        Jump(
            reader: ScreenReader(tmux: program, table: table), tmux: program, drivers: [.ghostty: driver],
            workspace: workspace, clock: clock, opening: opening, openings: openings
        )
    }

    /// The jump to the windows, in the words it answers in.
    func run(_ windows: [Where]) async -> JumpAnswer {
        (try? await jump.jump(to: windows))?.answer(named: JumpWorld.named) ?? .stopped
    }

    /// A click on `sr-a`, its live windows those given, carried on from the window given where none shows: an answer,
    /// or the window to open for it.
    func outcome(_ windows: [Where], from window: Board.LastWindow? = nil, isHeld: Bool = false) async -> JumpOutcome {
        await jump.click("sr-a", named: JumpWorld.named, at: windows, from: window, isHeld: isHeld)
    }

    /// A click on `sr-a`, as `outcome`, then the window it finds can be opened opened, as SitRep opens one once the
    /// jump has answered.
    func open(_ windows: [Where], from window: Board.LastWindow? = nil, isHeld: Bool = false) async -> JumpAnswer {
        switch await outcome(windows, from: window, isHeld: isHeld) {
        case let .answered(answer): answer
        case let .openable(opening): await opening.open()
        }
    }

    /// A click on `sr-a`, away, carried on from its last window, then the window it finds can be opened opened.
    func carryOn(from last: Board.LastWindow) async -> JumpAnswer {
        await open([], from: last)
    }

    /// The opening of a window for `sr-a` typing the line, through Ghostty's driver unless another is given.
    func opening(_ line: String, wasHeld: Bool = false, through driver: (any TerminalDriver)? = nil) -> Opening {
        Opening(
            session: "sr-a", name: JumpWorld.named, line: line, terminal: .ghostty, wasHeld: wasHeld,
            driver: driver ?? self.driver, workspace: workspace, clock: clock, openings: openings
        )
    }

    /// The selects tmux was asked for, each by the tmux session and window it names.
    var selects: [String] {
        tmux.selects.map { $0.last ?? "" }
    }
}
