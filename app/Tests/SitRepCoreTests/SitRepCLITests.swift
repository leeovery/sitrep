import Foundation
@testable import SitRepCore
import os
import SitRepTestSupport
import Testing

@Suite(.backstop)
struct SitRepCLITests {
    private static let plugin = URL(fileURLWithPath: "/Users/me/Code/sitrep")
    private static let path = "/Users/me/.bun/bin:/opt/homebrew/bin:/usr/bin:/bin"

    /// The CLI with every run answered as given, the programs it ran kept.
    private static func cli(_ answer: @escaping @Sendable (Program) throws -> Ran) -> (SitRepCLI, Asked) {
        let programs = Asked()
        let cli = SitRepCLI(plugin: plugin, path: { path }, environment: ["HOME": "/Users/me", "PATH": "/usr/bin:/bin"]) { program in
            programs.add(program)

            return try answer(program)
        }

        return (cli, programs)
    }

    private static func exited(_ status: Int32, stdout: String = "", stderr: String = "") -> @Sendable (Program) -> Ran {
        { _ in Ran(status: status, stdout: stdout, stderr: stderr) }
    }

    @Test func aRunIsThePluginsCLIWithLeesPathAndTheAppsEnvironment() async {
        let (cli, programs) = Self.cli(Self.exited(0))

        _ = await cli.wake("sr-g2r8mw")

        #expect(programs.all == [
            Program(
                executable: URL(fileURLWithPath: "/Users/me/Code/sitrep/bin/sitrep"),
                arguments: ["wake", "--session", "sr-g2r8mw"],
                environment: ["HOME": "/Users/me", "PATH": Self.path],
                limit: SitRepCLI.sessionLimit,
                stopping: .group
            ),
        ])
    }

    @Test func aRunThatFailsSayingNothingGivesItsStatus() async {
        let (cli, _) = Self.cli(Self.exited(127, stderr: "  \n"))

        #expect(await cli.wake("sr-g2r8mw") == .refused("sitrep wake ended with status 127."))
    }

    @Test func aFailureNotFromTheCLIIsGivenWhole() async {
        let (cli, _) = Self.cli(Self.exited(127, stderr: "env: bun: No such file or directory\n"))

        #expect(await cli.wake("sr-g2r8mw") == .refused("env: bun: No such file or directory"))
    }

    @Test func ofAManyLinedFailureTheCLIsOwnLineIsGiven() async {
        let stderr = """
        (node:4242) Warning: something Bun said first
        sitrep: There is no session sr-zzzzzz on the board, in any project.
            at main (/Users/me/Code/sitrep/cli/main.ts:190:12)
        """
        let (cli, _) = Self.cli(Self.exited(2, stderr: stderr))

        #expect(await cli.wake("sr-zzzzzz") == .refused("There is no session sr-zzzzzz on the board, in any project."))
    }

    @Test func ofAManyLinedFailureNotTheCLIsTheFirstLineWithAnythingOnItIsGiven() async {
        let stderr = """

          error: Cannot find module "../cli/shell" from "/Users/me/Code/sitrep/bin/sitrep"
            at resolve (native:1:1)
            at /Users/me/Code/sitrep/bin/sitrep:2:1
        """
        let (cli, _) = Self.cli(Self.exited(1, stderr: stderr))

        #expect(await cli.wake("sr-g2r8mw") == .refused(#"error: Cannot find module "../cli/shell" from "/Users/me/Code/sitrep/bin/sitrep""#))
    }

    @Test func thePathIsAskedForAtEachRun() async {
        let paths = OSAllocatedUnfairLock(initialState: ["/usr/bin:/bin", Self.path])
        let programs = Asked()
        let cli = SitRepCLI(plugin: Self.plugin, path: { paths.withLock { $0.removeFirst() } }, environment: [:]) { program in
            programs.add(program)

            return Ran(status: 0, stdout: "", stderr: "")
        }

        _ = await cli.wake("sr-g2r8mw")
        _ = await cli.wake("sr-g2r8mw")

        #expect(programs.all.map { $0.environment["PATH"] } == ["/usr/bin:/bin", Self.path])
    }

    @Test func aCLIThatCannotStartSaysSo() async {
        let (cli, _) = Self.cli { _ in throw RunError.unstartable("no such file") }

        #expect(await cli.wake("sr-g2r8mw") == .refused("sitrep wake could not start: no such file."))
    }

    @Test func aWriteThatNeverEndsSaysSo() async {
        let (cli, _) = Self.cli { program in throw RunError.timedOut(program.limit) }

        #expect(await cli.wake("sr-g2r8mw") == .refused("sitrep wake did not answer within 10 seconds."))
    }

    /// A snooze puts off the session, its time in whole milliseconds since the epoch, naming after `--` the asks its
    /// row showed, so the CLI refuses one landed since.
    @Test func snoozeRunsSnoozeWithItsTimeAndTheAsksShownAfterTheirDashes() async {
        let (cli, programs) = Self.cli(Self.exited(0))
        let until = Date(timeIntervalSince1970: 1_792_745_127)

        #expect(await cli.snooze("sr-4t2kq8", showing: ["k1", "k3"], until: until) == .written)
        #expect(programs.all.map(\.arguments) == [
            ["snooze", "--until", "1792745127000", "--session", "sr-4t2kq8", "--", "k1", "k3"],
        ])
        #expect(programs.all.map(\.limit) == [10])
    }

    /// A turn's row shows no ask: its snooze names none. Until it moves, it gives no time.
    @Test func aTurnsRowIsSnoozedNamingNoAskAndUntilItMovesWithNoTime() async {
        let (cli, programs) = Self.cli(Self.exited(0))
        let until = Date(timeIntervalSince1970: 1_792_745_127)

        #expect(await cli.snooze("sr-4t2kq8", showing: [], until: until) == .written)
        #expect(await cli.snooze("sr-4t2kq8", showing: ["k1"], until: nil) == .written)
        #expect(programs.all.map(\.arguments) == [
            ["snooze", "--until", "1792745127000", "--session", "sr-4t2kq8", "--"],
            ["snooze", "--session", "sr-4t2kq8", "--", "k1"],
        ])
    }

    /// One ask snoozed alone, as the asks panel's Snooze ▾ snoozes the ask it shows: by its id, with its time.
    @Test func anAsksSnoozeRunsSnoozeOfThatAskWithItsTime() async {
        let (cli, programs) = Self.cli(Self.exited(0))
        let until = Date(timeIntervalSince1970: 1_792_745_127)

        #expect(await cli.snooze("sr-4t2kq8", ask: "k2", until: until) == .written)
        #expect(programs.all.map(\.arguments) == [
            ["snooze", "--ask", "k2", "--until", "1792745127000", "--session", "sr-4t2kq8"],
        ])
        #expect(programs.all.map(\.limit) == [10])
    }

    @Test func wakeRunsWakeOfTheSession() async {
        let (cli, programs) = Self.cli(Self.exited(0))

        #expect(await cli.wake("sr-4t2kq8") == .written)
        #expect(programs.all.map(\.arguments) == [["wake", "--session", "sr-4t2kq8"]])
    }

    /// With what the ask wanted as Lee saw it, which the CLI refuses should the ask want something else by then.
    @Test func answerRunsAnswerOfTheAskOfTheSessionWithItsWords() async {
        let (cli, programs) = Self.cli(Self.exited(0))
        let answering = Answering(.words("By change"), to: "k2", of: "sr-4t2kq8", wanting: .single)

        #expect(await cli.answer(answering) == .written)
        #expect(programs.all.map(\.arguments) == [
            ["answer", "--session", "sr-4t2kq8", "--wants", "single", "--", "k2", "By change"],
        ])
        #expect(programs.all.map(\.limit) == [10])
    }

    /// The CLI reads `-h` or `--help` before `--` as a call for its help, writing nothing, and any other `--word` as a
    /// flag: the answer's words come after `--`, each answer one word, whole.
    @Test(arguments: ["--force", "-h", "run ls -h", "--help me", "--"])
    func anAnswersWordsComeWholeAfterTheDashes(words: String) async {
        let (cli, programs) = Self.cli(Self.exited(0))

        _ = await cli.answer(Answering(.words(words), to: "k3", of: "sr-4t2kq8", wanting: .words))

        #expect(programs.all.map(\.arguments) == [
            ["answer", "--session", "sr-4t2kq8", "--wants", "words", "--", "k3", words],
        ])
    }

    /// A multi-choice's options ticked go each as `--tick=<option>`, one word, before `--` and the ask, wanting multi:
    /// an option reading as a flag, or as a call for help, arrives whole.
    @Test func ticksRunAnswerOfTheAskWithEachOptionTicked() async {
        let (cli, programs) = Self.cli(Self.exited(0))
        let ticked = Answering(
            .ticked(["Open tickets by queue", "-h", "--force"]), to: "k4", of: "sr-4t2kq8", wanting: .multi
        )

        #expect(await cli.answer(ticked) == .written)
        #expect(programs.all.map(\.arguments) == [
            [
                "answer", "--session", "sr-4t2kq8", "--wants", "multi", "--tick=Open tickets by queue", "--tick=-h",
                "--tick=--force", "--", "k4",
            ],
        ])
        #expect(programs.all.map(\.limit) == [10])
    }

    @Test func anIgnoreRunsAnswerOfTheAskWithIgnoreAndNoWords() async {
        let (cli, programs) = Self.cli(Self.exited(0))

        #expect(await cli.answer(Answering(.ignore, to: "k1", of: "sr-4t2kq8", wanting: .yes)) == .written)
        #expect(programs.all.map(\.arguments) == [
            ["answer", "--session", "sr-4t2kq8", "--wants", "yes", "--ignore", "--", "k1"],
        ])
    }

    /// A briefing's answer is its flag alone, before `--` and the briefing, with no `--wants`, which it takes none of.
    @Test(arguments: [(BriefingAnswer.brief, "--brief"), (.putAway(.seen), "--seen"), (.putAway(.ignore), "--ignore")])
    func aBriefingsAnswerRunsAnswerWithItsFlagAndNoWants(_ answer: BriefingAnswer, flag: String) async {
        let (cli, programs) = Self.cli(Self.exited(0))

        #expect(await cli.answer(Answering(answer, briefing: "b1", of: "sr-4t2kq8")) == .written)
        #expect(programs.all.map(\.arguments) == [["answer", "--session", "sr-4t2kq8", flag, "--", "b1"]])
        #expect(programs.all.map(\.limit) == [10])
    }

    /// An explain is no answer: no words, and no `--wants`, as every ask takes one whatever it wants.
    @Test func anExplainRunsAnswerOfTheAskWithExplainAndNoWords() async {
        let (cli, programs) = Self.cli(Self.exited(0))

        #expect(await cli.explain(ItemOf(session: "sr-4t2kq8", item: "k1")) == .written)
        #expect(programs.all.map(\.arguments) == [["answer", "--session", "sr-4t2kq8", "--explain", "--", "k1"]])
        #expect(programs.all.map(\.limit) == [10])
    }

    @Test func anExplainRefusedGivesTheCLIsWords() async {
        let (cli, _) = Self.cli(Self.exited(1, stderr: "sitrep: That ask is closed already.\n"))

        #expect(await cli.explain(ItemOf(session: "sr-4t2kq8", item: "k1")) == .refused("That ask is closed already."))
    }

    @Test func anAnswerRefusedGivesTheCLIsWords() async {
        let (cli, _) = Self.cli(Self.exited(1, stderr: "sitrep: k1 is answered already: its answer is on its way.\n"))

        #expect(await cli.answer(Answering(.words("Approve"), to: "k1", of: "sr-4t2kq8", wanting: .yes)) == .refused(
            "k1 is answered already: its answer is on its way."
        ))
        #expect(await cli.answer(Answering(.ignore, to: "k1", of: "sr-4t2kq8", wanting: .yes)) == .refused(
            "k1 is answered already: its answer is on its way."
        ))
    }

    @Test(arguments: [
        "Tailspin is not snoozed.", "An ask waits on you that the snooze did not name: look at it, then snooze again.",
        "That ask is closed already.",
    ])
    func aSnoozeOrAWakeRefusedGivesTheCLIsWords(words: String) async {
        let (cli, _) = Self.cli(Self.exited(1, stderr: "sitrep: \(words)\n"))

        #expect(await cli.wake("sr-4t2kq8") == .refused(words))
        #expect(await cli.snooze("sr-4t2kq8", showing: ["k1"], until: Date()) == .refused(words))
        #expect(await cli.snooze("sr-4t2kq8", ask: "k1", until: Date()) == .refused(words))
    }
}

/// The programs a fake runner was asked to run, in order.
private final class Asked: Sendable {
    private let kept = OSAllocatedUnfairLock<[Program]>(initialState: [])

    func add(_ program: Program) {
        kept.withLock { $0.append(program) }
    }

    var all: [Program] { kept.withLock { $0 } }
}
