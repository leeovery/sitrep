import SitRepCore
import SitRepRelay

/// A new ask's banner's ask, in the relay's words, which the helper reads without linking core.
extension NoticeAsk {
    init(_ ask: ItemOf) {
        self.init(id: ask.item, session: ask.session)
    }
}
