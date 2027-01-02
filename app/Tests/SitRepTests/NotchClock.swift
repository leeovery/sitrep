/// The one clock of a notch a test steps: its controller reads it for whatever comes between frames, a board, a key, a
/// press or an answer's news, and the test moves it a frame at a time, so the two never part however long the Mac takes
/// over the test.
@MainActor
final class NotchClock {
    static let frameMS = 1000.0 / 60

    /// The time now, ms.
    private(set) var now: Double

    init(at now: Double = 1000) {
        self.now = now
    }

    /// The clock moved a frame on: its time then, for the frame at it.
    func frame() -> Double {
        now += Self.frameMS
        return now
    }

    /// Frames stepped for so long, or until it is done.
    func frames(for ms: Double, until done: () -> Bool = { false }, _ step: (Double) -> Void) {
        let end = now + ms

        while now < end, !done() {
            step(frame())
        }
    }
}
