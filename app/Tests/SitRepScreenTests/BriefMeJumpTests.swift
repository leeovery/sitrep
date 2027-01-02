import SitRepCore
@testable import SitRepScreen
import SitRepTestSupport
import Testing

/// What a real jump opening nothing leaves a Brief me's banner to say (`JumpAnswer.banner(briefMeTo:isHeld:)`): by
/// whether it found the session's Claude on its device, each over a board saying otherwise, as a window just gone still
/// reads as live and one whose heartbeat went stale doesn't; by the board where it didn't look, its window giving no
/// device among them, or couldn't tell; and never asking for the press again. A click's own banner, and so Explain's,
/// says only why nothing opened, in full.
@Suite(.backstop)
struct BriefMeJumpTests {
    private static let inChat = "Claude will brief you in that session's chat."
    private static let carriedOn = "Claude will brief you once that session is carried on."
    private static let named = JumpWorld.named
    /// A command Lee wrote, which runs whatever the jump found.
    private static let lees = "attach {claude}"

    /// A window on Litware's Ghostty window's device, and one on a device no terminal here shows.
    private static let inGhostty = Where(device: JumpWorld.litwareTerminal.device, terminal: "ghostty")
    private static let hidden = Where(device: "/dev/ttys080", terminal: "ghostty")

    private static func last(_ where: Where, ownsDevice: Bool? = true) -> Board.LastWindow {
        Board.LastWindow(
            writer: "b1c2d3e4-0000-4000-8000-000000000001", where: `where`, ownsDevice: ownsDevice,
            directory: "/Users/me/Code/litware"
        )
    }

    /// A Mac with a Claude on the window's device, stopped, running, or none, a terminal here showing it or not.
    private static func table(_ there: ClaudeThere, on window: Where, isShown: Bool = false) -> FakeTable {
        var mac = Mac()
        let device = window.device ?? ""

        if there == .stopped || there == .running {
            mac.claude(on: device, isStopped: there == .stopped)
        }
        if isShown {
            _ = mac.tree.window(of: mac.ghostty, on: device)
        }
        return FakeTable(mac.tree)
    }

    /// The two banners of a jump carried on from the window given: a Brief me's, over a board saying `isHeld`, and a
    /// click's own.
    private static func expect(
        _ answer: JumpAnswer, isHeld: Bool, briefMe: String, click: String,
        sourceLocation: SourceLocation = #_sourceLocation
    ) {
        #expect(answer.banner(briefMeTo: nil, isHeld: isHeld)?.body == briefMe, sourceLocation: sourceLocation)
        #expect(answer.banner?.body == click, sourceLocation: sourceLocation)
    }

    // MARK: A Claude suspended

    @Test func aClaudeSuspendedWhereATerminalHereShowsItBriefsOnceCarriedOn() async {
        let jumping = Jumping(FakeTmux(), Self.table(.stopped, on: Self.inGhostty, isShown: true))
        let why = "\(Self.named) is suspended in this window: type fg to bring it back."

        Self.expect(
            await jumping.carryOn(from: Self.last(Self.inGhostty)), isHeld: true,
            briefMe: "\(Self.carriedOn) \(why)", click: why
        )
    }

    @Test func aClaudeSuspendedWhoseWindowDoesNotComeForwardBriefsOnceCarriedOn() async {
        let jumping = Jumping(FakeTmux(), Self.table(.stopped, on: Self.hidden, isShown: true), terminals: [])
        let why = "\(Self.named) is suspended in its window, which SitRep could not bring forward: type fg there to "
            + "bring it back."

        Self.expect(
            await jumping.carryOn(from: Self.last(Self.hidden)), isHeld: true,
            briefMe: "\(Self.carriedOn) \(why)", click: why
        )
    }

    @Test func aClaudeSuspendedWhereNoTerminalHereShowsItBriefsOnceCarriedOn() async {
        let jumping = Jumping(FakeTmux(), Self.table(.stopped, on: Self.hidden))
        let why = "\(Self.named)'s Claude is suspended where this Mac doesn't show it: type fg there to bring it back."

        Self.expect(
            await jumping.open([Self.hidden], from: Self.last(Self.hidden), isHeld: true), isHeld: true,
            briefMe: "\(Self.carriedOn) \(why)", click: why
        )
    }

    // MARK: A tab just closed

    /// Lee's own command runs past the guard, so the opening is what fails, with Ghostty not running.
    @Test func aTabJustClosedBriefsOnceCarriedOnThoughLeesCommandRan() async {
        let jumping = Jumping(
            FakeTmux(), Self.table(.none, on: Self.hidden), workspace: FakeWorkspace(running: []), resume: Self.lees
        )
        let why = "SitRep opens a window only in a Ghostty already running."

        Self.expect(
            await jumping.open([Self.hidden], from: Self.last(Self.hidden), isHeld: true), isHeld: true,
            briefMe: "\(Self.carriedOn) \(why)", click: "\(why) Open Ghostty, then click \(Self.named) again."
        )
    }

    @Test func aTabJustClosedByTheDefaultNeverAsksToTryAgain() async {
        let jumping = Jumping(FakeTmux(), Self.table(.none, on: Self.hidden))
        let why = "\(Self.named)'s window has just stopped answering"

        Self.expect(
            await jumping.open([Self.hidden], from: Self.last(Self.hidden), isHeld: true), isHeld: true,
            briefMe: "\(Self.carriedOn) \(why).", click: "\(why): try again in a moment."
        )
    }

    // MARK: A Claude seen running

    /// Its heartbeat stale, no window on the board holds it, by the default and by Lee's command alike.
    @Test func aClaudeSeenRunningBriefsInItsChatThoughNoWindowHoldsIt() async {
        let table = Self.table(.running, on: Self.hidden)
        let byDefault = Jumping(FakeTmux(), table)
        let lees = Jumping(FakeTmux(), table, workspace: FakeWorkspace(running: []), resume: Self.lees)
        let running = "\(Self.named)'s Claude is still running where this Mac doesn't show it: set a resume command "
            + "that can reach it, in Settings."
        let ghostty = "SitRep opens a window only in a Ghostty already running."

        Self.expect(
            await byDefault.carryOn(from: Self.last(Self.hidden)), isHeld: false, briefMe: "\(Self.inChat) \(running)",
            click: running
        )
        Self.expect(
            await lees.carryOn(from: Self.last(Self.hidden)), isHeld: false, briefMe: "\(Self.inChat) \(ghostty)",
            click: "\(ghostty) Open Ghostty, then click \(Self.named) again."
        )
    }

    /// A later conversation's Claude on the device is not the session's; one whose is not said, the board tells.
    @Test(arguments: [(false, false), (nil, true)] as [(Bool?, Bool)])
    func aClaudeThereThatMayNotBeTheSessionsIsTakenForItsOnlyOnTheBoardsWord(ownsDevice: Bool?, inChat: Bool) async throws {
        let jumping = Jumping(
            FakeTmux(), Self.table(.running, on: Self.hidden), workspace: FakeWorkspace(running: []), resume: Self.lees
        )
        let answer = await jumping.carryOn(from: Self.last(Self.hidden, ownsDevice: ownsDevice))

        let body = try #require(answer.banner(briefMeTo: nil, isHeld: true)?.body)

        #expect(body.hasPrefix(inChat ? Self.inChat : Self.carriedOn))
    }

    // MARK: Where it didn't find out

    /// A live window that gave no device, nowhere to look, by the default and by Lee's command alike.
    @Test func aLiveWindowThatGaveNoDeviceIsTakenAtTheBoardsWord() async {
        let nowhere = Where(device: nil, terminal: "ghostty"), table = Self.table(.none, on: nowhere)
        let byDefault = Jumping(FakeTmux(), table)
        let lees = Jumping(FakeTmux(), table, workspace: FakeWorkspace(running: []), resume: Self.lees)
        let stopped = "\(Self.named)'s window has just stopped answering"
        let ghostty = "SitRep opens a window only in a Ghostty already running."

        Self.expect(
            await byDefault.open([nowhere], from: Self.last(nowhere), isHeld: true), isHeld: true,
            briefMe: "\(Self.inChat) \(stopped).", click: "\(stopped): try again in a moment."
        )
        Self.expect(
            await lees.open([nowhere], from: Self.last(nowhere), isHeld: true), isHeld: true,
            briefMe: "\(Self.inChat) \(ghostty)", click: "\(ghostty) Open Ghostty, then click \(Self.named) again."
        )
    }

    /// The table giving no answer couldn't tell; a session here whose window didn't come forward wasn't looked for.
    @Test(arguments: [true, false])
    func whereTheJumpDidNotFindOutTheBoardSays(isHeld: Bool) async {
        let unknown = await Jumping(FakeTmux(), FakeTable(nil)).carryOn(from: Self.last(Self.hidden))
        let here = await Jumping(FakeTmux(), Self.table(.none, on: Self.hidden, isShown: true), terminals: [])
            .open([Self.hidden], from: Self.last(Self.hidden), isHeld: true)
        let untold = "Could not tell whether \(Self.named)'s Claude is still running: the process table gave no answer."
        let unanswered = "\(Self.named) shows on /dev/ttys080, but no Ghostty window there answered."
        let becomes = isHeld ? Self.inChat : Self.carriedOn

        Self.expect(unknown, isHeld: isHeld, briefMe: "\(becomes) \(untold)", click: untold)
        Self.expect(here, isHeld: isHeld, briefMe: "\(becomes) \(unanswered)", click: unanswered)
    }
}
