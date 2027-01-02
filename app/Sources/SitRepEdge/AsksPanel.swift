import CoreGraphics
import SitRepCore
import SitRepPanel

/// The asks panel as the notch's run holds it beside a panel row (DESIGN, "Answering from the panel"): beside which
/// row it is open, and the ask it shows; the answer held, as the answers tell it; the asks whose answers went, which it
/// shows no more until the board leaves them out; and how its words are set, the asks it last laid out kept. It shows
/// one session's asks, one at a time, in its row's order, then its briefings (`AsksBriefings.swift`), a page each,
/// while the panel is out; it closes as that goes in, as its row goes, or as its last page does. What is said of an ask
/// here is a briefing's too, but where a briefing's own is said.
struct AsksPanel {
    /// Open beside a row, by its key, at an ask or a briefing, by its id and its page, among its session's as last kept,
    /// by their ids, which tell the one beside as it slides by its page.
    private struct Open {
        let row: String
        var item: String
        var page: Int
        var items: [String]
        /// What its page waits for, an ask or a briefing.
        let need: Need

        /// Open beside the row at this page of its session's.
        init(_ row: String, at page: Int, of items: [PanelItem]) {
            self.row = row
            self.page = page
            item = items[page].id
            self.items = items.map(\.id)
            need = items[page].need
        }

        /// The page to go to as the one shown has left these: the ask, or the briefing, of its own kind that took its
        /// page, or the nearest of them; with none left, from an ask the first briefing, and from a briefing the last
        /// ask.
        func next(in items: [PanelItem]) -> Int {
            let alike = items.indices.filter { items[$0].need == need }

            guard let first = alike.first, let last = alike.last else {
                return need == .ask ? 0 : items.count - 1
            }

            return min(max(page, first), last)
        }
    }

    /// What it shows, for a press to tell a change of meaning by: beside which row, which holds its session, where on
    /// the stage and when, on the display's clock, its ask as it reads, whether an answer to it is held, and whether
    /// its foot has Snooze ▾.
    private struct Look {
        let row: String
        let place: CGPoint
        let time: Double
        let item: PanelItem
        let isSending: Bool
        let offersSnooze: Bool

        init(_ shown: AsksShown, at time: Double) {
            row = shown.row
            place = shown.frame.origin
            self.time = time
            item = shown.item
            isSending = shown.sending != nil
            offersSnooze = shown.layout.snooze != nil
        }

        /// Whether, shown after `was`, what sits under the pointer means something else: another ask, or the same one
        /// changed, in the same place; the sending line gone, its Undo's place another part's; its foot laid out again,
        /// Snooze ▾ gone or back, Explain moving into its place or out of it; or, with the pointer on it, it moved
        /// under the pointer, as a row landing above its own slides it down. Not opening, nor moving to another row,
        /// where nothing of it sat under the pointer; nor a hold, the sending line coming where the foot was, whose Undo
        /// a fast press is meant for.
        func meansOther(than was: Look?, pointerOn: Bool) -> Bool {
            guard let was, was.row == row else {
                return false
            }

            let moved = hypot(place.x - was.place.x, place.y - was.place.y)
                > max(Self.snap, Self.settling * (time - was.time) / 1000)

            return readsOther(than: was) || was.offersSnooze != offersSnooze || (pointerOn && moved)
        }

        /// Whether, shown after `was` beside the same row, it reads otherwise, wherever it stands: another ask, or
        /// the same one changed; or the sending line gone. What a key, which presses no point, tells a change by.
        func readsOther(than was: Look?) -> Bool {
            guard let was, was.row == row else {
                return false
            }

            return was.item != item || lostSending(since: was)
        }

        /// Whether, shown after `was` beside the same row, its sending line went.
        func lostSending(since was: Look?) -> Bool {
            guard let was, was.row == row else {
                return false
            }

            return was.isSending && !isSending
        }

        /// How fast, pt/s, it moves as the panel's springs settle, which is no move: half a point a frame at 60Hz,
        /// where a row landing above slides it at up to 300.
        private static let settling = 30.0
        /// How far, pt, a spring snaps as it comes to rest, which is no move, though two placings share a time.
        private static let snap = 0.01
    }

    private var open: Open?
    private var held: HeldAnswer?
    private var gone: Set<ItemOf> = []
    /// Its multi-choice asks' ticks, and the keys' focus on the ask shown, which a press ticks and sends from.
    var choosing = AsksChoosing()
    /// Where the pointer was as it was last placed, which a focus following it moves from.
    private var pointed: CGPoint?
    /// As the last frame placed it; nil while it is closed.
    private(set) var shown: AsksShown?
    /// Where the notch was last told it stands, with the pointer then (`beside`).
    private var told: (room: CGRect, pointer: CGPoint?)?
    /// The way to it from the list.
    private var way = SafeTriangle()
    /// A horizontal swipe on it, which pages it, and its asks as they slide.
    private var swipe = AsksSwipe()
    private var slide = AsksSlide()
    /// Whether the rest of a drag is no swipe, until its fingers lift: its ask left under it, and the ask that took its
    /// place stands still.
    private var isDragHeld = false
    private var look: Look?
    private var lookedAt = -Double.infinity
    /// When it last read otherwise (`Look.readsOther`), which a key waits out the beat after; whether the keys' own
    /// paging made that change, which a key waits on no beat after; and whether they paged it since it was last
    /// placed, and from what had stood its beat.
    private var readAt = -Double.infinity
    private var readByKeys = false
    private var keysPaged = false
    private var keysPagedSettled = false
    /// Whether the keys moved it beside another row since it was last placed (`move`), which `Look` tells no change by.
    private var keysMoved = false
    /// When its sending line last went, other than as the keys paged away from it, which `⌘Z` is its through the beat
    /// after (`takesUndo`).
    private var sentAt = -Double.infinity
    /// The row it opened beside, and how far the list was scrolled then.
    private var opened: (row: String, scroll: Double)?
    /// How the drawing sets its words, and the asks it last laid out.
    private let measure: AsksMeasure
    private var laidOut: [(item: PanelItem, offersSnooze: Bool, layout: AsksLayout)] = []

    /// Its words set as `measure` sets them.
    init(measure: AsksMeasure = .estimated) {
        self.measure = measure
    }

    /// The row it is open beside, by its key; nil while it is closed.
    var row: String? { open?.row }

    /// Whether an answer is held, when it takes no other.
    var isHolding: Bool { held != nil }

    /// Whether its asks slide, under the fingers or settling, when nothing on it takes a press but a dot.
    var isSliding: Bool { slide.isMoving || slide.isFollowing }

    /// Whether frames must keep coming at this time though the pointer is still: the way to it holds the pointer, which
    /// must be judged frame by frame until it ends (`SafeTriangle`); its asks move, under the fingers or settling, not
    /// under fingers that move nothing, under Reduce motion; or it takes `⌘Z` through a beat that has yet to end.
    func needsFrames(at time: Double) -> Bool {
        way.holds || slide.isMoving || isInUndoBeat(at: time)
    }

    /// Whether `⌘Z` is its at this time (DESIGN, "Keys"): while it is open, its sending line showing, or within the
    /// beat after the line went from the ask shown, as the answer went or was taken back, though not as the keys paged
    /// away from it. In the beat `⌘Z` does nothing, as a digit on nothing does, so an Undo pressed a moment late never
    /// reaches the window in front.
    func takesUndo(at time: Double) -> Bool {
        shown?.sending != nil || isInUndoBeat(at: time)
    }

    private func isInUndoBeat(at time: Double) -> Bool {
        shown != nil && time - sentAt < Self.settle
    }

    /// Whether fingers on the trackpad carry its asks, when not even a dot takes a press.
    var isFollowing: Bool { slide.isFollowing }

    /// Whether a trackpad's swipe across it is under way, whose every scroll is its until it ends.
    var isSwiping: Bool { swipe.isAcross }

    /// What it shows of a row's session, a page each, its asks then its briefings, those whose answers went aside: none
    /// but a Needs you row's, as its session's row in Snoozed has none.
    func items(of session: Session, on board: PanelBoard) -> [PanelItem] {
        guard session.section == .needsYou else {
            return []
        }

        return board.items(of: session.id).filter { !gone.contains(ItemOf(session: session.id, item: $0.id)) }
    }

    /// Opened beside the row `key`, at its session's first ask, or moved there; open beside it already, closed.
    mutating func toggle(_ key: String, _ session: Session, on board: PanelBoard) {
        guard open?.row != key else {
            return close()
        }

        opening(key, session, on: board)
    }

    /// Moved by the keys beside the row `key`, at its session's first ask, whichever ask it showed (DESIGN, "Keys"), as
    /// `toggle` opens it there, the focus on a multi-choice coming onto it at its first stop, or at its last going
    /// `up`. The move is the keys' change: where what it showed had `settled`, a key after it waits on no beat
    /// (`isSettled(forKeysAt:)`), but a click waits out the beat on what it redrew (`isSettled(at:)`); and it ends any
    /// beat `⌘Z` was its through, as closing it does.
    mutating func move(to key: String, _ session: Session, on board: PanelBoard, settled: Bool, up: Bool) {
        opening(key, session, on: board)
        items(of: session, on: board).first?.ask.map { choosing.arrive(on: $0, of: session.id, last: up) }
        sentAt = -.infinity
        keysMoved = true
        keysPaged = true
        keysPagedSettled = settled
    }

    private mutating func opening(_ key: String, _ session: Session, on board: PanelBoard) {
        let items = items(of: session, on: board)

        open = items.isEmpty ? nil : Open(key, at: 0, of: items)
        slide.rest()
    }

    /// Closed, any swipe on it ended, any beat `⌘Z` was its through, so it opens again taking none, and every tick let
    /// go but those of an ask whose answer is held or on its way, which Undo or a refusal finds as they were.
    mutating func close() {
        open = nil
        slide.rest()
        swipe = AsksSwipe()
        isDragHeld = false
        sentAt = -.infinity
        choosing.forget()
    }

    /// The list scrolled this far: closed once that moves it more than `scrollMost` from where it was as it opened, as
    /// a Mac menu's scroll closes its submenu.
    mutating func scrolled(to scroll: Double) {
        if let opened, abs(scroll - opened.scroll) > Self.scrollMost {
            close()
        }
    }

    /// The list's scroll moved by this much with no scroll, kept within the list as it shrank: how far a scroll has
    /// moved it since it opened stays as it was.
    mutating func listShifted(by shift: Double) {
        opened?.scroll += shift
    }

    /// How far, pt, the list scrolls under it before it closes: the few points of a sideways swipe's drift or a
    /// brush on a Magic Mouse leave it open; a third of a row's height is a scroll meant.
    static let scrollMost = 10.0

    /// Kept to what shows: closed while the panel is not out, its row gone or none of its asks left; else at its
    /// ask, or, where that left, the next (`Open.next`). Its slide is its two asks', the one shown
    /// and the one beside: as other asks leave or come, it slides on with them; as either of them leaves, it stands
    /// still, under fingers still on the trackpad until they lift.
    private mutating func keep(isOut: Bool, _ rows: some AsksRows, _ board: PanelBoard) {
        guard let open else {
            return
        }
        guard isOut, let items = items(of: open.row, in: rows, board), !items.isEmpty else {
            return close()
        }

        let ids = items.map(\.id), kept = ids.firstIndex(of: open.item)
        let beside = slide.beside.flatMap { open.items.indices.contains($0) ? open.items[$0] : nil }
        let besideKept = beside.flatMap { ids.firstIndex(of: $0) }

        if kept == nil || (beside != nil && besideKept == nil) {
            isDragHeld = isDragHeld || slide.isFollowing
            slide.rest()
        } else if let besideKept {
            slide.move(beside: besideKept)
        }
        self.open = Open(open.row, at: kept ?? open.next(in: items), of: items)
    }

    /// At the ask on this page of its row's session's, where it has one, sliding there (DESIGN, "Paging"), the focus on
    /// a multi-choice coming onto its first option; paged `byKeys`, never starting `⌘Z`'s beat as it pages away from
    /// the sending line (`takesUndo`), and where what they paged had `settled`, a key after it waits on no beat
    /// (`isSettled(forKeysAt:)`).
    mutating func page(
        to page: Int, _ rows: some AsksRows, _ board: PanelBoard, reducesMotion: Bool, byKeys: Bool = false,
        settled: Bool = false
    ) {
        guard let open, let session = rows.session(ofRow: open.row) else {
            return
        }

        let items = items(of: session, on: board)

        guard items.indices.contains(page) else {
            return
        }

        items[page].ask.map { choosing.arrive(on: $0, of: session.id, last: false) }
        slide.slide(from: open.page, to: page, reducesMotion: reducesMotion)
        self.open = Open(open.row, at: page, of: items)
        keysPaged = byKeys
        keysPagedSettled = byKeys && settled
    }

    /// Whether a scroll with the pointer here is its: on it, or in a swipe across it under way, which keeps every scroll
    /// of its gesture. A gesture's first scroll, or a wheel's, is the asks panel's only on it, and ends a swipe whose
    /// lift never came, as when the rest of its gesture went to another window: its ask springs back, and a drag held
    /// still is let go.
    mutating func takes(_ scroll: Scroll, at pointer: CGPoint?, reducesMotion: Bool) -> Bool {
        guard scroll.phase == .began || scroll.phase == .wheel else {
            return isOn(pointer) || isSwiping
        }

        if slide.isFollowing {
            slide.cancel(reducesMotion: reducesMotion)
        }
        if scroll.phase == .began || isSwiping || isDragHeld {
            swipe = AsksSwipe()
        }
        isDragHeld = false
        return isOn(pointer)
    }

    /// A scroll on it at this time (`AsksSwipe`), taken (`takes`): a trackpad's swipe across slides its asks with the
    /// fingers, and on their lift completes to the ask beside, or springs back; a wheel's steps to the next ask or the
    /// previous one, sliding there; either way along its asks as they lie through the edge's mirror. A drag held still
    /// (`keep`) waits for its lift.
    mutating func swiped(
        _ scroll: Scroll, at time: Double, _ rows: some AsksRows, _ board: PanelBoard, mirror: CGAffineTransform,
        reducesMotion: Bool
    ) {
        guard let move = swipe.move(scroll, at: time, pointsLeft: mirror.a < 0), let open,
              let pages = items(of: open.row, in: rows, board)?.count
        else {
            return
        }
        guard !isDragHeld else {
            isDragHeld = move != .lift && move != .cancel
            return
        }

        switch move {
        case let .follow(travel):
            slide.follow(travel, at: time, page: open.page, of: pages, reducesMotion: reducesMotion)
        case .lift:
            if let to = slide.lift(at: time, page: open.page, of: pages, reducesMotion: reducesMotion) {
                page(to: to, rows, board, reducesMotion: reducesMotion)
            }
        case .cancel:
            slide.cancel(reducesMotion: reducesMotion)
        case let .step(step):
            page(to: open.page + step, rows, board, reducesMotion: reducesMotion)
        }
    }

    /// What it shows of the session of the row `key`, while that shows.
    private func items(of key: String, in rows: some AsksRows, _ board: PanelBoard) -> [PanelItem]? {
        rows.session(ofRow: key).map { items(of: $0, on: board) }
    }

    /// An answer's news: held, it shows sending until it is taken back or goes; gone, its ask leaves the asks panel,
    /// unless the CLI refuses it, when it is back; its ticks the answer's from its hold until it ends, Lee's again as
    /// it is taken back or refused, gone as it is written.
    mutating func heard(_ news: AnswerNews) {
        switch news {
        case let .held(answer):
            held = answer
            choosing.send(ItemOf(answer.answering))
        case let .undone(answering):
            release(answering)
            choosing.unsend(ItemOf(answering))
        case let .went(answering):
            release(answering)
            gone.insert(ItemOf(answering))
        case let .ended(answering, .refused):
            gone.remove(ItemOf(answering))
            choosing.unsend(ItemOf(answering))
        case let .ended(answering, .written):
            choosing.forget(ItemOf(answering))
        }
    }

    /// A new board: an ask gone that it no longer lists is forgotten, and the ticks kept to it.
    mutating func take(_ board: PanelBoard) {
        gone = gone.filter { gone in board.items(of: gone.session).contains { $0.id == gone.item } }
        choosing.keep(to: board)
    }

    /// Whether the ask it shows is a multi-choice, whose options space and `⏎` tick and `⌘⏎` sends.
    var showsMulti: Bool { open != nil && shown?.item.isMulti == true }

    /// Whether it shows an ask, which Explain explains, as it does no briefing.
    var explains: Bool { open?.need == .ask }

    /// The option of the ask shown, or its Send, the keys act on: a multi-choice's, while no answer is held.
    var focus: AsksPart? {
        guard let shown, let ask = shown.item.ask, !isHolding else {
            return nil
        }

        return choosing.focus(on: ask, of: shown.session.id)
    }

    /// The keys' focus walked a stop down or up the multi-choice shown, while no answer is held; whether it moved,
    /// which it doesn't past its first stop or its last, nor on any other ask.
    mutating func walk(_ step: Int) -> Bool {
        guard let shown, let ask = shown.item.ask, !isHolding else {
            return false
        }

        return choosing.walk(step, on: ask, of: shown.session.id)
    }

    /// Kept to what shows (`keep`), the panel it opens beside out or not, and placed as a frame shows it (`shown`):
    /// beside its row as the ground stands it on the stage, laid out with Snooze ▾ in its foot where Snooze
    /// `offersSnooze`, kept on the screen, the answer held to its ask sending, and the part of it under `pointer` lit;
    /// and, where what sits under the pointer changed meaning (`Look.meansOther`), when, on the display's clock.
    mutating func place(
        isOut: Bool, on ground: AsksGround, pointer: CGPoint?, at time: Double, offersSnooze: Bool
    ) {
        keep(isOut: isOut, ground.rows, ground.board)
        slide.run(to: time)
        shown = placed(on: ground, pointer: pointer) { self.layout($0, offersSnooze: offersSnooze) }
        focus(following: pointer)
        if opened?.row != shown?.row || keysMoved {
            opened = shown.map { ($0.row, ground.scroll) }
        }

        let look = shown.map { Look($0, at: time) }, pointerOn = isOn(pointer)
        let movedRow = keysMoved && look != nil && look?.row != self.look?.row

        if movedRow || look?.meansOther(than: self.look, pointerOn: pointerOn) == true {
            lookedAt = time
        }
        if movedRow || look?.readsOther(than: self.look) == true {
            readAt = time
            readByKeys = keysPagedSettled
        }
        if look?.lostSending(since: self.look) == true, !keysPaged {
            sentAt = time
        }
        self.look = look
        keysPaged = false
        keysPagedSettled = false
        keysMoved = false
    }

    /// The keys' focus on the multi-choice shown, which follows the pointer (DESIGN, "The keys of a multi-choice
    /// ask"): moving onto an option or Send, the pointer puts it there; resting, it leaves it where the keys put it.
    private mutating func focus(following pointer: CGPoint?) {
        defer { pointed = pointer }

        guard let placed = shown else {
            return
        }
        if pointer != pointed, let hover = placed.hover, let ask = placed.item.ask {
            choosing.focus(hover, on: ask, of: placed.session.id)
        }

        let focused = focus

        shown?.focus = focused
    }

    /// Its asks at rest at once, wherever their slide had come to, for the next placing to stand it as it rests: as
    /// a menu opens from its foot.
    mutating func rest() {
        slide.rest()
    }

    /// Whether a point on the stage is on it, as last placed.
    func isOn(_ point: CGPoint?) -> Bool {
        point.map { shown?.contains($0) == true } ?? false
    }

    /// The room the run's model is told the pointer is on (`Input.beside`): the asks panel, or, where it went from
    /// under a pointer that has not moved since, as it closed or shrank, the room it had, so that is no leave until the
    /// pointer moves; and the way to it from the list while that holds the pointer (`SafeTriangle`).
    mutating func beside(_ pointer: CGPoint?, onList: Bool, at time: Double) -> CGPath? {
        let room = kept(pointer), triangle = way.holding(pointer, onList: onList, toward: shown?.frame, at: time)

        guard let room else {
            return triangle
        }

        let beside = CGMutablePath()

        beside.addRect(room)
        triangle.map { beside.addPath($0) }
        return beside
    }

    private mutating func kept(_ pointer: CGPoint?) -> CGRect? {
        let room = shown?.frame

        if let told, let pointer, told.pointer == pointer, told.room.contains(pointer),
           room?.contains(pointer) != true {
            return told.room
        }

        told = room.map { (room: $0, pointer: pointer) }
        return room
    }

    /// What a press, or the pointer, at a point on the stage is on, on the asks panel as shown: while an answer is
    /// held, no answer's row, Ignore, Explain nor Send, as it takes no other.
    func part(at point: CGPoint, mirror: CGAffineTransform) -> AsksPart? {
        shown.flatMap { Self.part(of: $0, at: point, mirror: mirror, holding: isHolding) }
    }

    private static func part(
        of shown: AsksShown, at point: CGPoint, mirror: CGAffineTransform, holding: Bool
    ) -> AsksPart? {
        guard shown.contains(point) else {
            return nil
        }

        return part(of: shown, own: shown.ownPoint(point, mirror: mirror), holding: holding)
    }

    /// What a point in its own frame is on, as shown, however tall it stands as its asks slide.
    static func part(of shown: AsksShown, own point: CGPoint, holding: Bool) -> AsksPart? {
        let part = shown.layout.part(
            at: point, sending: shown.sending != nil, progress: shown.progress, of: shown.pages,
            pointsLeft: shown.pointsLeft, ticked: shown.ticked.count
        )

        switch part {
        case .answer?, .ignore?, .explain?, .send?:
            return holding ? nil : part
        case .page?, .snooze?, .open?, .undo?, nil:
            return part
        }
    }

    /// Whether what it shows has stood long enough to take a press (`settle`) since what sits under the pointer last
    /// changed meaning (`Look.meansOther`): a press meant for the ask, or the sending line's Undo, it showed a moment
    /// before never lands on what took its place.
    func isSettled(at time: Double) -> Bool {
        time - lookedAt >= Self.settle
    }

    /// Whether a key takes now (DESIGN, "Keys"): it last read otherwise by the keys' own paging, which a key acts at
    /// once after; else it has read as it does for `settle`. A key presses no point, so it moving under the pointer is
    /// no change to it.
    func isSettled(forKeysAt time: Double) -> Bool {
        readByKeys || time - readAt >= Self.settle
    }

    /// How long, ms, what it shows stands before it takes a press.
    static let settle = 300.0

    private func placed(
        on ground: AsksGround, pointer: CGPoint?, layout: (PanelItem) -> AsksLayout
    ) -> AsksShown? {
        guard let open, let page = page(in: ground.rows, ground.board),
              let standing = ground.rows.standing(ofRow: open.row)
        else {
            return nil
        }

        let item = page.items[open.page], session = page.session.id
        let ticked = { (item: PanelItem) in item.ask.map { choosing.rows(of: $0, of: session) } ?? [] }
        var shown = AsksShown(
            row: open.row, session: page.session, item: item, page: open.page, needs: page.items.map(\.need),
            layout: layout(item), frame: .zero,
            sending: held.flatMap { Sending($0, to: item, of: session) }, hover: nil, ticked: ticked(item),
            slid: slide.offset, pointsLeft: ground.mirror.a < 0
        )

        if let beside = slide.beside, page.items.indices.contains(beside) {
            let item = page.items[beside]

            shown.beside = AsksShown.Beside(
                page: beside, item: item, layout: layout(item),
                sending: held.flatMap { Sending($0, to: item, of: session) }, ticked: ticked(item)
            )
        }
        shown.stand(besideRowAt: standing.top, front: standing.front, within: ground.visible)
        if !isSliding {
            shown.hover = pointer.flatMap { Self.part(of: shown, at: $0, mirror: ground.mirror, holding: isHolding) }
        }
        return shown
    }

    /// Its row's session and what it shows of it, while it is open at a page they hold.
    private func page(in rows: some AsksRows, _ board: PanelBoard) -> (session: Session, items: [PanelItem])? {
        guard let open, let session = rows.session(ofRow: open.row) else {
            return nil
        }

        let items = items(of: session, on: board)

        return items.indices.contains(open.page) && items[open.page].id == open.item ? (session, items) : nil
    }

    /// An ask laid out as `measure` sets its words, Snooze ▾ in its foot where Snooze offers a time, the last two
    /// kept, as a frame lays out the ask shown and the ask beside it as they slide, each more than once.
    private mutating func layout(_ item: PanelItem, offersSnooze: Bool) -> AsksLayout {
        if let kept = laidOut.first(where: { $0.item == item && $0.offersSnooze == offersSnooze }) {
            return kept.layout
        }

        let layout = AsksLayout(item, measure: measure, offersSnooze: offersSnooze)

        laidOut = (laidOut + [(item, offersSnooze, layout)]).suffix(2)
        return layout
    }

    private mutating func release(_ answering: Answering) {
        if held?.answering == answering {
            held = nil
        }
    }
}

/// Where the asks panel stands at a frame: the rows it opens beside and the board it shows their asks from, how far the
/// list is scrolled, what of the screen it keeps within, and the edge's mirror.
struct AsksGround {
    let rows: any AsksRows
    let board: PanelBoard
    /// How far the list is scrolled, which a scroll of the list since it opened closes it by (`scrolled`).
    let scroll: Double
    /// The highest and the lowest it may stand on the stage.
    let visible: ClosedRange<Double>
    let mirror: CGAffineTransform
}

/// The rows a run lists, as the asks panel opens beside them: the notch's panel rows.
protocol AsksRows {
    /// The session of the row `key`, while it shows.
    func session(ofRow key: String) -> Session?
    /// Where the row `key` stands on the stage while it shows: how far down its top is, and how far from the edge the
    /// front of what it stands in is, which the asks panel overlaps.
    func standing(ofRow key: String) -> (top: Double, front: Double)?
}
