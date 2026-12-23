# Browser tests for the shared web app

Playwright scripts (Chromium) that drive `web/` with a faked camera, location and phone bridge. They are the checks
that were run before each merge in the 2026-11 work (sections, group photo, employee picker, Team register choices,
shifts, week off, style pills, sheet widths, live-only photos, the demo tour).

- `run.sh` runs them all (or the ones you name). Install Playwright first: `npm i playwright && npx playwright install chromium`.
- Each `*.js` is one suite. It prints `PASS` / `FAIL` lines and takes the fixtures folder as its first argument.
- `managerpins.js` also needs Postgres 15 or later on the computer: it runs the app against the real SQL in a throwaway local database
  (`supabase/tests/manager-pins/`), never the live one.
- `mocks.js` fakes the map tiles and address lookup; `fixtures/` holds the two small images they use.
- `scratch/` holds one-off scripts used to take screenshots or look at a single problem. They are kept for reference and are not part of the regression run.

Not here on purpose: a script that created a real team on the live Supabase project. Nothing in this folder writes to a live server.

Not covered: real Android and iPhone web views (WebKit could not be installed where these were written), real phones, real stamping times.
