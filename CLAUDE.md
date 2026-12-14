## The design record

The design record is kept with Ledger, in `.ledger/`.

- `ledger agent` prints how to keep it; the session-start hook prints the same at each start and after each compaction.
- Only `ledger add` writes the record. Never edit `.ledger/record.jsonl`.
