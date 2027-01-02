@testable import SitRepCore
@testable import SitRepScreen
import SitRepTestSupport
import Testing

/// Whether a real jump that opened nothing says it found the session's Claude (`JumpReason.hasClaude`), which a Brief
/// me's banner goes by (`BriefingAnswersTests` has its table): running there, or not; and unsaid where it didn't look
/// or couldn't tell.
@Suite(.backstop)
struct BriefMeJumpTests {
    /// A command Lee wrote, which runs whatever the jump found.
    private static let lees = "attach {claude}"

    /// A window on Litware's Ghostty window's device, one on a device no terminal here shows, and one that gave none.
    private static let inGhostty = Where(device: JumpWorld.litwareTerminal.device, terminal: "ghostty")
    private static let hidden = Where(device: "/dev/ttys080", terminal: "ghostty")
    private static let nowhere = Where(device: nil, terminal: "ghostty")

    /// Where a session's window was and what runs on its device, as a jump to it finds them, and whether that is its
    /// Claude running.
    struct Found: Sendable, CustomTestStringConvertible {
        let testDescription: String
        let window: Where
        let there: ClaudeThere
        var isShown = false
        var ownsDevice = true
        var isHeld = false
        let hasClaude: Bool?
    }

    private static let found = [
        Found(
            testDescription: "suspended where a terminal here shows it", window: inGhostty, there: .stopped,
            isShown: true, hasClaude: false
        ),
        Found(testDescription: "suspended where none does", window: hidden, there: .stopped, hasClaude: false),
        Found(testDescription: "a tab just closed", window: hidden, there: .none, isHeld: true, hasClaude: false),
        Found(testDescription: "running, no window holding it", window: hidden, there: .running, hasClaude: true),
        Found(
            testDescription: "a later conversation's running", window: hidden, there: .running, ownsDevice: false,
            isHeld: true, hasClaude: false
        ),
        Found(testDescription: "the table giving no answer", window: hidden, there: .unknown, hasClaude: nil),
        Found(
            testDescription: "a live window that gave no device", window: nowhere, there: .none, isHeld: true,
            hasClaude: nil
        ),
        Found(
            testDescription: "here, its window not coming forward", window: hidden, there: .none, isShown: true,
            isHeld: true, hasClaude: nil
        ),
    ]

    /// By the default command, which the guard refuses, and by Lee's, which runs past it to a Ghostty not running.
    @Test(arguments: found, [OpenSettings.defaultResumeCommand, lees])
    func aJumpSaysWhetherItFoundTheSessionsClaude(_ found: Found, command: String) async throws {
        let answer = await Self.jump(found, by: command)
        let reason = try #require(answer.reason, "it opened something")

        #expect(reason.hasClaude == found.hasClaude)
    }

    /// The jump's finding and its words without the click asked for again, over a board saying otherwise.
    @Test func aBriefMesBannerGoesByARealJumpsFinding() async throws {
        let closed = try #require(Self.found.first { $0.testDescription == "a tab just closed" })
        let answer = await Self.jump(closed, by: OpenSettings.defaultResumeCommand)
        let why = "\(JumpWorld.named)'s window has just stopped answering"

        #expect(
            answer.banner(briefMeTo: nil, isHeld: true)?.body
                == "Claude will brief you once that session is carried on. \(why)."
        )
        #expect(answer.banner?.body == "\(why): try again in a moment.")
    }

    private static func jump(_ found: Found, by command: String) async -> JumpAnswer {
        let jumping = Jumping(
            FakeTmux(), table(found), terminals: [], workspace: FakeWorkspace(running: []), resume: command
        )
        let last = Board.LastWindow(
            writer: "b1c2d3e4-0000-4000-8000-000000000001", where: found.window, ownsDevice: found.ownsDevice,
            directory: "/Users/me/Code/litware"
        )

        return found.isHeld
            ? await jumping.open([found.window], from: last, isHeld: true) : await jumping.carryOn(from: last)
    }

    /// A Mac with a Claude on the window's device, stopped, running, or none, a terminal here showing it or not; or one
    /// whose table gives no answer.
    private static func table(_ found: Found) -> FakeTable {
        var mac = Mac()
        let device = found.window.device ?? ""

        switch found.there {
        case .stopped: mac.claude(on: device, isStopped: true)
        case .running: mac.claude(on: device)
        case .none: break
        case .unknown: return FakeTable(nil)
        }
        if found.isShown {
            _ = mac.tree.window(of: mac.ghostty, on: device)
        }
        return FakeTable(mac.tree)
    }
}
