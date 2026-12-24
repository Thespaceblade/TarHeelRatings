# Tracker fixtures

Offline snapshots of Tar Heel Tracker page text so we can test parse → program match → Class Search actions without re-syncing in ConnectCarolina.

## Capture once

1. Open Tar Heel Tracker in ConnectCarolina
2. **View All** → **Expand All / Expand Lines**
3. DevTools → Console → context = `TargetContent`
4. Paste `scripts/capture-tracker-fixture.js`
5. Save clipboard to `fixtures/tracker/latest.txt`

PDF text dumps also work (paste the printable report text into a `.txt` file here).

## Run pipeline

```bash
node scripts/test-tracker-pipeline.mjs fixtures/tracker/latest.txt
```

Writes `fixtures/tracker/latest.report.json` next to the input (or `--out path`).

## Shape regression gate

`fixtures/tracker/cases/*.txt` are tiny synthetic fixtures — one requirement shape
each (gen ed, course code, OR choice, level rule, program group, constraint, noise) —
so the resolver is exercised across many majors, not just one captured student. Expected
action kinds live in `fixtures/tracker/cases/expected.json`.

```bash
node scripts/test-tracker-cases.mjs
```

Both scripts run the same shared modules the extension uses:
`extension/tracker-parser.mjs`, `extension/tracker-classify.mjs`, `extension/tracker-resolve.mjs`.
