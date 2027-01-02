@testable import SitRepEdge
import SitRepPanel

/// The ask the asks panel shows, for the tests of an ask's page: on a briefing's, one no test's ask is.
extension AsksShown {
    var ask: PanelAsk { item.ask ?? .none(on: item) }
}

extension AsksShown.Beside {
    var ask: PanelAsk { item.ask ?? .none(on: item) }
}

private extension PanelAsk {
    static func none(on item: PanelItem) -> PanelAsk {
        PanelAsk(id: "no ask, \(item.id)", title: item.title, wants: .words, since: 0)
    }
}
