import AppKit

/// A row of a menu in the view the menu shows it in, made offscreen as the menu makes it as it opens, through
/// AppKit's own private calls, which this macOS has (`isReachable`); each change to the row passed on to the view
/// as an open menu passes it.
@MainActor
struct ShownItem {
    let view: NSView
    /// Never ordered in: the view's only for it to lay out in, offscreen.
    private let window: NSWindow

    nonisolated static var isReachable: Bool {
        NSMenu.instancesRespond(to: NSSelectorFromString("_menuImpl"))
    }

    init?(_ menu: NSMenu, at index: Int) {
        typealias Make = @convention(c) (AnyObject, Selector, Int, AnyObject?) -> NSView?
        let make = NSSelectorFromString("makeViewForMenuItemAtIndex:withFilterQuery:")

        menu.update()
        guard let impl = menu.perform(NSSelectorFromString("_menuImpl"))?.takeUnretainedValue() as? NSObject,
              impl.responds(to: make),
              let view = unsafeBitCast(impl.method(for: make), to: Make.self)(impl, make, index, nil)
        else {
            return nil
        }

        let window = NSWindow(
            contentRect: NSRect(x: -5000, y: -5000, width: 340, height: 44), styleMask: [.borderless],
            backing: .buffered, defer: true
        )

        window.contentView = NSView(frame: NSRect(x: 0, y: 0, width: 340, height: 44))
        view.frame = NSRect(x: 0, y: 0, width: 340, height: 44)
        window.contentView?.addSubview(view)
        self.view = view
        self.window = window
    }

    /// The title and the line under it as the view shows them.
    var words: String {
        view.layoutSubtreeIfNeeded()
        return (view.value(forKey: "_titleTextField") as? NSTextField)?.stringValue ?? ""
    }

    /// Whether the view shows the item's image.
    var showsImage: Bool {
        view.layoutSubtreeIfNeeded()
        return (view.value(forKey: "_imageView") as? NSView).map { !$0.isHidden && !$0.frame.isEmpty } ?? false
    }

    /// Under the pointer or not, as the menu shows it.
    func highlight(_ isHighlighted: Bool) {
        typealias Set = @convention(c) (AnyObject, Selector, Bool) -> Void
        let selector = NSSelectorFromString("setHighlighted:")

        unsafeBitCast(view.method(for: selector), to: Set.self)(view, selector, isHighlighted)
    }

    func set(_ item: NSMenuItem, badge: NSMenuItemBadge) {
        let was = item.badge

        item.badge = badge
        changed("Badge", from: was, to: badge)
    }

    func set(_ item: NSMenuItem, image: NSImage) {
        let was = item.image

        item.image = image
        changed("Image", from: was, to: image)
    }

    func set(_ item: NSMenuItem, title: NSAttributedString) {
        let was = item.attributedTitle

        item.attributedTitle = title
        changed("AttributedTitle", from: was, to: title)
    }

    private func changed(_ what: String, from was: AnyObject?, to now: AnyObject?) {
        typealias Change = @convention(c) (AnyObject, Selector, AnyObject?, AnyObject?) -> Void
        let selector = NSSelectorFromString("_didChange\(what)From:to:")

        unsafeBitCast(view.method(for: selector), to: Change.self)(view, selector, was, now)
    }
}
