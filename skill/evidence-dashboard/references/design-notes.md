# Design notes: what makes a ledger dashboard work

## The page tells one story
1. **Claim.** One sentence, a short paragraph, two actions.
2. **System map.** Who writes, then the record, then why it matters. Selecting a reason shows how the record does it.
3. **Live proof.** A table built by replaying events, with play, pause and replay.
4. **Guarantees.** Each pairs a promise with its mechanism, including one the reader can break to watch the check fail.
5. **Specs.** The notes and sources, embedded.

## The data model
- State is a fold over events, so the status column and the story cannot disagree.
- One synthetic record per property to prove: the happy path, a person's decision that survives, a hard stop, a duplicate, missing data, an early stop, a failure that escalates.
- Every status belongs to exactly one bucket, and the footer shows the invariant.

## Provenance
Each writer has one colour, used in the legend, the row flash, the last-writer chip and the event feed. Show the rule and version beside each decision, and mark values a person set.

## What to keep
1. One claim, proven live, with the mechanism one click away.
2. Derived state from an ordered event log.
3. Fixtures designed as a scenario matrix, each labelled with what it proves.
4. Definitions for every header, status and event, in plain words.
5. Colours and words borrowed from whatever the audience already trusts.
6. A single file that opens offline.

## Mistakes to avoid
- Tooltips that only work with a mouse.
- Motion that ignores reduced-motion settings.
- A check that cannot fail because its numbers are typed in.
- Claims and bucket lists kept in two places that drift apart.
- Network fonts or hosted assets in a file meant to open offline.
- No dark mode, identifiers that wrap mid-word, raw status codes as the only label.
- Text faded with opacity until it fails contrast.
- Embedded notes that carry names, local paths or meeting notes to everyone who gets the file.
