/// The board the briefings' pages are tested and drawn on, as the CLI prints one: in Needs you, Help desk redesign of
/// Northwind with a choice, a yes and two briefings; Invoice ledger of Fabrikam stopped at a permission prompt, with
/// one briefing; Mobile app of Woodgrove stopped at a long one and a question, with one; Data import of Litware stopped
/// at a prompt alone; and Shift schedules of Contoso with a briefing alone, and another whose Brief me is on its way.
public enum BriefingsLine {
    public static let helpDesk = "sr-nw0001", ledger = "sr-fb0003", mobile = "sr-wg0004", dataImport = "sr-lw0006"
    public static let shifts = "sr-ct0002"

    public static let audit = "The tax rates audit is done"

    /// The board at this time, ms, with the asks and briefings `gone` from each session, by their ids, left out; and
    /// Invoice ledger stopped at nothing unless it `isStopped`, its briefing titled `audit`.
    public static func line(
        at now: Int, gone: [String: Set<String>] = [:], isStopped: Bool = true, audit: String = audit
    ) -> WatchLine {
        let sessions = sessions(at: now, audit: audit).map { session in
            var left = session
            let gone = gone[session.id] ?? []

            left.asks.removeAll { gone.contains($0.id) }
            left.briefingItems.removeAll { gone.contains($0.id) }
            return left
        }
        let stops = stops(at: now).filter { isStopped || $0.key != ledger }
        let rows = sessions.compactMap { row(of: $0, stops: stops[$0.id] ?? []) }

        return WatchLine(at: now, rows: rows, projects: [WatchLine.Project(sessions: sessions)])
    }

    private static func ago(_ minutes: Int, from now: Int) -> Int { now - minutes * 60_000 }

    private static func sessions(at now: Int, audit: String) -> [WatchLine.Session] {
        let ago = { (minutes: Int) in ago(minutes, from: now) }

        return [
            WatchLine.Session(
                id: helpDesk, name: "Help desk redesign", state: .needsYou,
                asks: [
                    WatchLine.Ask(
                        id: "k1", wants: .single, yes: nil, title: "Thread replies, or keep them flat?",
                        options: ["Threaded", "Flat"], recommended: ["Threaded"], at: ago(4)
                    ),
                    WatchLine.Ask(
                        id: "k2", wants: .yes, yes: "Approve", title: "Review Tickets & Replies", at: ago(12)
                    ),
                ],
                briefingItems: [
                    WatchLine.Briefing(
                        id: "b2", title: "Two reply templates rewritten, and one needs your eye",
                        ref: "docs/reply-templates.md", at: ago(6)
                    ),
                    WatchLine.Briefing(id: "b1", title: "Load test landed", ref: "docs/load-test.md", at: ago(40)),
                ]
            ),
            WatchLine.Session(id: ledger, name: "Invoice ledger", state: .needsYou, briefingItems: [
                WatchLine.Briefing(title: audit, ref: "docs/audits/tax-rates.md", at: ago(9)),
            ]),
            WatchLine.Session(id: mobile, name: "Mobile app", state: .needsYou, briefingItems: [
                WatchLine.Briefing(
                    title: "Crash reports compared across the last three releases",
                    ref: "research/mobile/crash-reports/2026-11-comparison-of-three-releases.md", at: ago(15)
                ),
            ]),
            WatchLine.Session(id: dataImport, name: "Data import", state: .needsYou),
            WatchLine.Session(id: shifts, name: "Shift schedules", state: .needsYou, briefingItems: [
                WatchLine.Briefing(title: "Three ways to plan a rota, compared", ref: "docs/rota-study.md", at: ago(4)),
                WatchLine.Briefing(id: "b2", at: ago(3), reply: .init(.onItsWay)),
            ]),
        ]
    }

    private static let projects = [
        helpDesk: "Northwind", ledger: "Fabrikam", mobile: "Woodgrove", dataImport: "Litware", shifts: "Contoso",
    ]

    /// What each session's windows are stopped on.
    private static func stops(at now: Int) -> [String: [WatchLine.Row.Line]] {
        let sync = "rsync -av --delete build/reports/ exports/nightly/ --exclude '*.tmp' --exclude '*.log' "
            + "--log-file=sync.log"
        let prompt = { (writer: String, command: String, minutes: Int) in
            WatchLine.Row.Line(
                "stop:\(writer)", .permission, writer: writer, first: .init(lead: "Allow", mono: command),
                since: ago(minutes, from: now)
            )
        }

        return [
            ledger: [prompt("w3", "rm -r exports/2025", 2)],
            mobile: [
                prompt("w4", sync, 3),
                .init(
                    "stop:w5", .question, writer: "w5",
                    first: .init(lead: "Which release should the crash fix go out in?", more: "+2"),
                    since: ago(5, from: now)
                ),
            ],
            dataImport: [prompt("w6", "ls", 2)],
        ]
    }

    /// A session's row as core makes it: its asks and its stops, its briefings counted beside them; else its briefings;
    /// none with neither.
    private static func row(of session: WatchLine.Session, stops: [WatchLine.Row.Line]) -> WatchLine.Row? {
        let waiting = session.briefingItems.filter(\.waitsOnLee)
        let asks = session.asks.map { ask in
            WatchLine.Row.Line(
                "ask:\(session.id):\(ask.id)", .ask, ask: ask.id, first: .init(lead: ask.title), since: ask.at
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
            session: session.id, name: session.name, projectName: projects[session.id] ?? "", lines: lines,
            briefings: waiting.count
        )
    }
}
