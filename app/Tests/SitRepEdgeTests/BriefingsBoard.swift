import Foundation
@testable import SitRepCore
import SitRepEdge
import SitRepTestSupport

/// The board the briefings' pages are tested on, as the CLI prints one: in Needs you, Help desk redesign of Northwind
/// with a choice, a yes and two briefings; Invoice ledger of Fabrikam stopped at a permission prompt and a question,
/// with one briefing; Data import of Litware stopped at a prompt alone; and Shift schedules of Contoso with a briefing
/// alone, and another whose Brief me is on its way.
enum BriefingsBoard {
    static let helpDesk = AsksBoard.helpDesk, ledger = AsksBoard.ledger, shifts = AsksBoard.shifts
    static let dataImport = AsksBoard.dataImport

    /// The board with those named in `without`, a session and its item's id each, gone from it, and every row but Help
    /// desk redesign's where it is `alone`; Invoice ledger stopped at neither unless it `isStopped`, its briefing
    /// titled `audit`.
    static func line(
        without: Set<ItemOf> = [], alone: Bool = false, isStopped: Bool = true, audit: String = "The audit is done"
    ) -> WatchLine {
        let choice = AsksBoard.choice, yes = AsksBoard.yes
        let sessions = [
            item(helpDesk, "Help desk redesign", asks: [choice, yes], briefings: [
                WatchLine.Briefing(
                    id: "b2", title: "Two rewrites need your eye", ref: "docs/rewrites.md", at: AsksBoard.ago(4)
                ),
                WatchLine.Briefing(
                    id: "b1", title: "Load test landed", ref: "docs/load-test.md", at: AsksBoard.ago(30)
                ),
            ]),
            item(ledger, "Invoice ledger", briefings: [
                WatchLine.Briefing(title: audit, ref: "docs/audit.md", at: AsksBoard.ago(6)),
            ]),
            item(dataImport, "Data import"),
            item(shifts, "Shift schedules", briefings: [
                WatchLine.Briefing(title: "Three rotas compared", ref: "docs/rotas.md", at: AsksBoard.ago(9)),
                WatchLine.Briefing(id: "b2", at: AsksBoard.ago(3), reply: .init(.onItsWay)),
            ]),
        ].map { session in
            var left = session

            left.asks.removeAll { without.contains(ItemOf(session: session.id, item: $0.id)) }
            left.briefingItems.removeAll { without.contains(ItemOf(session: session.id, item: $0.id)) }
            return left
        }.filter { !alone || $0.id == helpDesk }
        let rows = sessions.compactMap { row(of: $0, stops: isStopped || $0.id != ledger ? stops[$0.id] ?? [] : []) }

        return WatchLine(at: AsksBoard.at, rows: rows, projects: [WatchLine.Project(sessions: sessions)])
    }

    /// The board as the panel has it.
    static func board(
        without: Set<ItemOf> = [], alone: Bool = false, isStopped: Bool = true, audit: String = "The audit is done"
    ) -> PanelBoard {
        var last = LastBoard()

        _ = last.hear(
            .line(line(without: without, alone: alone, isStopped: isStopped, audit: audit).text),
            at: Date(timeIntervalSince1970: Double(AsksBoard.at) / 1000)
        )
        return PanelBoard(last)
    }

    private static let stops: [String: [WatchLine.Row.Line]] = [
        ledger: [
            .init(
                "stop:w1", .permission, writer: "w1", first: .init(lead: "Allow", mono: "rm -r exports"),
                since: AsksBoard.ago(2)
            ),
            .init("stop:w2", .question, writer: "w2", first: "Which ledger first?", since: AsksBoard.ago(3)),
        ],
        dataImport: [
            .init(
                "stop:w3", .permission, writer: "w3", first: .init(lead: "Allow", mono: "ls"), since: AsksBoard.ago(2)
            ),
        ],
    ]

    private static func item(
        _ id: String, _ name: String, asks: [WatchLine.Ask] = [], briefings: [WatchLine.Briefing] = []
    ) -> WatchLine.Session {
        WatchLine.Session(id: id, name: name, state: .needsYou, asks: asks, briefingItems: briefings)
    }

    /// A session's row as core makes it: its asks and its stops, its briefings counted beside them; else its briefings;
    /// none with neither.
    private static func row(of session: WatchLine.Session, stops: [WatchLine.Row.Line]) -> WatchLine.Row? {
        let waiting = session.briefingItems.filter { $0.reply?.is != .onItsWay }
        let asks = session.asks.map { ask in
            WatchLine.Row.Line(
                "ask:\(session.id):\(ask.id)", .ask, ask: ask.id, first: .init(lead: ask.title),
                since: AsksBoard.ago(ask.id == AsksBoard.choice.id ? 4 : 12)
            )
        }
        let briefings = waiting.map { briefing in
            WatchLine.Row.Line(
                "briefing:\(session.id):\(briefing.id)", .briefing, briefing: briefing.id,
                first: .init(lead: briefing.title), since: briefing.at
            )
        }
        let blocking = asks + stops, lines = blocking.isEmpty ? briefings : blocking

        return lines.isEmpty ? nil : WatchLine.Row(
            session: session.id, name: session.name, lines: lines, briefings: waiting.count
        )
    }
}
