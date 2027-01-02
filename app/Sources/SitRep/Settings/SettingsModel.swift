import AppKit
import Observation
import SitRepCore
import SitRepMenu
import SitRepPanel
import SitRepRelay
import SwiftUI

/// What Settings reads of the Mac and does for Lee, apart from what he sets: given whole, so its panes can be drawn
/// over a world of their own.
@MainActor
struct SettingsServices {
    /// The displays connected, for Display.
    var displays: () -> [DisplayChoice.Connected]
    var jump: (String) -> Void
    var sendTest: () -> Void
    /// Words put on the pasteboard, as Copy puts `/reload-plugins` there.
    var copy: (String) -> Void
    /// The sounds a new ask can play, for Sound, which plays the one chosen.
    var sounds: AlertSounds
    /// Nil when the notices helper does not answer.
    var noticeLeave: () async -> NoticeLeave?
    /// macOS asked for leave to notify, as the switch goes on, unless Lee answered already.
    var askForNotices: () async -> Void
    var login: () -> LoginItem
    var chooseLogin: () -> Void
    var ghostty: () async -> GhosttyLeave
    /// macOS's own prompt for the leave to control Ghostty, and what Lee chose.
    var allowGhostty: () async -> GhosttyLeave
    var open: (Leaves.Place) -> Void
    /// Whether macOS gives the Accessibility leave the notch's panel takes keys with.
    var keys: () -> Bool
    /// macOS's own prompt for the Accessibility leave, and whether it is given now: macOS answers before Lee does.
    var allowKeys: () -> Bool
    /// The shortcut's hot key let go while the recorder records, and registered again as it stops.
    var suspendShortcut: (Bool) -> Void = { _ in }
    /// Whether macOS refused the shortcut set.
    var shortcutRefused: () -> Bool = { false }
}

/// What macOS says of SitRep's leaves, nil until it is read.
struct MacSays: Equatable {
    var notices: NoticeLeave?
    var login: LoginItem?
    var ghostty: GhosttyLeave?
    var keys: Bool?
}

/// Settings as its window keeps it from one visit to the next: what Lee sets, the pane shown and the panes shown before
/// it, the board and the plugin Claude Code reads, and what the Mac last said of SitRep's leaves and of its displays,
/// so a visit opens on what was last known and its reads then bring it up to date. Whether SitRep starts at login is
/// read as it is made, macOS answering at once. It is the window's one input.
@MainActor
@Observable
final class SettingsModel {
    let preferences: Preferences
    let live: LiveBoard
    let services: SettingsServices
    private(set) var said: MacSays
    private(set) var displays: [DisplayChoice.Connected] = []
    /// The pane shown, and those back and forward step through.
    private(set) var history: PaneHistory
    /// Allow… under way, while macOS's prompt is up.
    private(set) var isAllowing = false
    /// The Shortcut row's recorder: while it records, the hot key is let go, so the shortcut set records rather than
    /// opening the panel.
    private(set) var recorder = ShortcutRecorder() {
        didSet {
            if recorder.isRecording != oldValue.isRecording {
                services.suspendShortcut(recorder.isRecording)
                readShortcut()
            }
        }
    }
    /// Whether macOS refused the shortcut set, read as it is registered.
    private(set) var macOSRefusesShortcut = false
    /// The read of what macOS says begun last, as a pane came into sight.
    @ObservationIgnored private(set) var reading: Task<Void, Never>?
    @ObservationIgnored private var isReading = false
    @ObservationIgnored private var isKey = false

    init(preferences: Preferences, live: LiveBoard, services: SettingsServices) {
        self.preferences = preferences
        self.live = live
        self.services = services
        said = MacSays(login: services.login())
        history = PaneHistory(preferences.settingsPane)
    }

    /// The pane shown.
    var pane: SettingsPane { history.shown }

    /// The sidebar's rows, Claude Code's counting the windows behind on the plugin as the board stands.
    var sidebar: [SettingsSidebarRow] {
        SettingsSidebarRow.rows(WindowsBehind(live.last.board))
    }

    /// The displays connected, as Edge appears and as the Mac's screens change.
    func readDisplays() {
        displays = services.displays()
    }

    /// The window keyed, or no longer. What macOS says is read as a pane comes into sight while the window is key: each
    /// time the window comes forward, Lee perhaps having changed it in System Settings, and as he turns to a pane.
    func keys(_ isKey: Bool) {
        let wasKey = self.isKey

        self.isKey = isKey
        if isKey, !wasKey {
            readInSight()
        }
    }

    /// The sidebar's selection: a pane picked turns to it; a click on its empty space, which picks none, leaves the
    /// pane shown.
    func select(_ pane: SettingsPane?) {
        if let pane {
            turn(to: pane)
        }
    }

    func turn(to pane: SettingsPane) {
        step { $0.show(pane) }
    }

    /// Back, in the toolbar, to the pane shown before.
    func goBack() {
        step { $0.goBack() }
    }

    func goForward() {
        step { $0.goForward() }
    }

    /// A step through the panes: one turned to is saved, for the window to open on next, and read while the window is
    /// key.
    private func step(_ move: (inout PaneHistory) -> Void) {
        let shown = pane

        move(&history)
        guard pane != shown else {
            return
        }

        preferences.settingsPane = pane
        if isKey {
            readInSight()
        }
    }

    /// A read, unless one is under way: it reads every leaf, whichever pane is in sight, so a click on a row of the
    /// window not key, which keys it and then turns it, reads once.
    private func readInSight() {
        guard !isReading else {
            return
        }

        isReading = true
        reading = Task {
            await read()
            isReading = false
        }
    }

    /// What macOS says of SitRep's leaves, each row as its answer comes: the notices helper may take its time.
    func read() async {
        readShortcut()
        said.login = services.login()
        said.keys = services.keys()

        async let notices: Void = readNotices()
        async let ghostty: Void = readGhostty()

        _ = await (notices, ghostty)
    }

    private func readNotices() async {
        said.notices = await services.noticeLeave()
    }

    private func readGhostty() async {
        said.ghostty = await services.ghostty()
    }

    /// Notify me of a new ask, or when Claude stops, turned on or off: on, macOS is asked for leave, unless Lee
    /// answered already.
    func notify(_ isOn: Bool, for news: Announced = .ask) {
        switch news {
        case .ask: preferences.app.notifiesNewAsks = isOn
        case .turn: preferences.app.notifiesTurns = isOn
        }
        if isOn {
            Task {
                await services.askForNotices()
                await read()
            }
        }
    }

    /// A sound chosen for a new ask, or for Lee's turn, saved and played once, as System Settings › Sound plays an
    /// alert sound chosen.
    func choose(sound: String, for news: Announced = .ask) {
        switch news {
        case .ask: preferences.app.sound = sound
        case .turn: preferences.app.turnSound = sound
        }
        services.sounds.play(sound)
    }

    /// Open at login, flipped, and its real status read again.
    func chooseLogin() {
        services.chooseLogin()
        said.login = services.login()
    }

    /// Show, on a window behind on the plugin: a jump to its session, as the menu's item for it jumps.
    func show(_ reload: ClaudeCodePane.Reload) {
        services.jump(reload.session)
    }

    /// Copy, under the windows behind: the command each needs, on the pasteboard, as SitRep cannot reload a window.
    func copyReloadCommand() {
        services.copy(ClaudeCodePane.command)
    }

    /// A row's button pressed. Ghostty's Allow… is pressed once while its prompt is up.
    func fix(_ fix: SettingsRow.Fix) {
        switch fix {
        case .notifications: services.open(.notifications)
        case .automation: services.open(.automation)
        case .loginItems: services.open(.loginItems)
        case .accessibility: services.open(.accessibility)
        case .allowGhostty: allowGhostty()
        case .allowKeys: allowKeys()
        }
    }

    /// A click on the Shortcut row's field: it records.
    func recordShortcut() {
        recorder.record()
    }

    /// The modifiers held while it records.
    func holdForShortcut(_ modifiers: ChordModifiers) {
        recorder.hold(modifiers)
    }

    /// A key pressed while it records: the shortcut it takes saved, before the hot key is registered again, so the one
    /// registered is the new one. Whether it records still, as after a key it refused.
    func pressForShortcut(_ chord: KeyChord) -> Bool {
        var recorder = recorder

        if let taken = recorder.press(chord) {
            preferences.app.shortcut = Shortcut(taken)
        }
        self.recorder = recorder
        return recorder.isRecording
    }

    /// `esc`, or a click away: the shortcut kept as it was.
    func cancelShortcut() {
        recorder.stop()
    }

    /// The clear button: no shortcut, saved as cleared.
    func clearShortcut() {
        preferences.app.shortcut = .cleared
        recorder.stop()
        readShortcut()
    }

    private func readShortcut() {
        macOSRefusesShortcut = services.shortcutRefused()
    }

    /// Keys' Allow…: macOS's prompt, kept as asked, so the row offers System Settings from now on.
    private func allowKeys() {
        preferences.app.askedForKeys = true
        said.keys = services.allowKeys()
    }

    private func allowGhostty() {
        guard !isAllowing else {
            return
        }

        isAllowing = true
        Task {
            said.ghostty = await services.allowGhostty()
            isAllowing = false
        }
    }
}

extension Preferences {
    /// One of the edge's settings, for a control: a change goes through `edit`, saved, and the edge takes it.
    func binding<Value>(_ setting: WritableKeyPath<EdgeSettings, Value>) -> Binding<Value> {
        Binding(get: { self.edge[keyPath: setting] }, set: { value in self.edit { $0[keyPath: setting] = value } })
    }
}
