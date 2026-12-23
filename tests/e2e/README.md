# Browser tests

These load the real extension in Chromium against made-up ConnectCarolina pages. Nothing reaches UNC or RateMyProfessors.

```bash
npm install
npm run test:unit      # tracker parsing and schedule conflicts, no browser
npm run test:e2e       # current files
npm run test:matrix    # main, the open PR and current files side by side
npm run test:rmp-live  # two real RateMyProfessors lookups
```

Add `-- --only cart` to run matching tests, or `-- --headed` to watch. Failure screenshots go to `dist/e2e/`.

The mock pages follow the live site as seen on 2026-12-22, but a pass here still needs a check on the real site.
Keep real student data out of `mock-pages.mjs`.
