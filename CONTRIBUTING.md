# Contributing to GeoZiptag

For anyone changing this app, whether or not you have worked on it before. Read `docs/ARCHITECTURE.md` for where
things are, and the root `README.md` for versions, branches and releases. This page is the working routine.

## 1. Run the app on your computer

```
python3 -m http.server 8080 --directory web
```

Open http://localhost:8080. Camera and location need a secure context, and `localhost` counts. There is no
install step and no build step: the app is plain HTML, CSS and JavaScript in `web/`.

## 2. Make a change

1. Make a branch from `main`. Never work on `main` directly.
2. Edit `web/` (screens and logic) or, for phone-only features, `android/` or `ios/`.
3. Run the tests (section 3).
4. Push the branch. Any branch other than `main` is published as a **preview**: the site at `/preview/` and a wireless
   update that only phones with Settings → App updates → Preview versions switched on will take. This is the safe
   way to try a change on a real phone. Merging to `main` makes it live for everyone (see the README).

Edit `web/` only. Android and the iPhone bundle that same folder when they are built; do not copy files by hand.

### Is my change web-only or native?

| You changed | Reaches installed apps by | Extra step |
|---|---|---|
| Only files in `web/` | Wireless update after merge to `main` (applies on the next app start) | none |
| `web/` that calls a **new** phone-bridge method, or anything in `android/` or `ios/` | A new store build | Bump the version in both apps if you release them; raise `android/ota-min-apk.txt` so older apps keep their old screens until updated |
| The list of files the apps accept (a new `.js` file, new asset type) | A new store build for both phones | See `docs/ARCHITECTURE.md` section 9: the list is in four places |

When the web code calls a bridge method that older apps do not have, check for it first
(`typeof android.x === 'function'`) so the page still works on an older install.

## 3. Tests

Two groups of tests. **Only the second group runs automatically** (in `.github/workflows/pages.yml`); the browser
tests do not, so run them yourself before you merge.

| Command | Checks | Needs |
|---|---|---|
| `tools/browser-tests/run.sh` | The whole app in Chromium with a fake camera, location and phone bridge: stamping, attendance, shifts, Team register, settings, widths 375 / 390 / 430 px. 24 suites. Pass a name to run one: `tools/browser-tests/run.sh shifts`. | Node, `npm i playwright && npx playwright install chromium`, Python 3 |
| `bash tools/ota/test/run.sh` | The signed wireless-update logic. | Node, a JDK |

`run.sh` prints `suite: pass=N fail=N` per suite and exits non-zero on any failure. A change is ready to merge
when every suite shows `fail=0`. A full run takes a few minutes, so run only the suites for the area you touched
while working and the whole set before merging.

**Not tested by anything here:** real Android and iPhone web views, real phones, real GPS. For changes that touch
those, try the preview on a phone.

### Adding a test

Copy the nearest suite in `tools/browser-tests/` (for example `shifts.js`), change what it drives and checks, and add
its name to the `suites=(...)` list in `run.sh`. Use `mocks.js` for map tiles and address lookups. A test must never
call the live Supabase project: the Team register calls are mocked in the browser tests, and a test that creates
real teams or rows is not accepted.

## 4. Style used in the existing code

- Plain JavaScript, 2-space indent, single quotes, no semicolons, no framework, no build tool. Keep it that way unless
  the project owner decides otherwise.
- Screens and sheets are markup in `web/index.html`; code finds them with `$('id')` and builds list rows with `el(tag,
  className, text)`. Use `textContent`, not `innerHTML`, for anything that came from a user or the network.
- Colours: the palette is the `--` variables at the top of `web/style.css`. Use them for new rules (the file still has
  some hard-coded colours from older work; do not add more).
- Comments explain **why** (the existing code does this well). A short comment on a non-obvious rule is better than
  none; a comment that repeats the code is noise.
- Keep user-facing text short and plain. The app is English today.

## 5. Privacy and safety rules

These are not optional.

- Attendance, employee and photo data is personal. Do not add new collection, upload, analytics or tracking of it
  without the project owner's decision. Photos stay on the phone; only coordinates go to map and address services.
- Never commit secrets: signing keys, keystores, passwords, API tokens, real ad-unit IDs, or personal data. Release
  keys and the real AdMob IDs are kept outside the repository and passed in as environment variables when a build is
  made (see `android/README.md`). `*.pem` is git-ignored; keep it that way.
- Do not write to the live Supabase project from a test or script. Database changes go in `supabase/migrations/`
  (with a rollback in `supabase/rollbacks/`) and are applied only on the owner's explicit instruction.
- Do not merge to `main` or publish a store release without the owner's say-so; both reach real users.

## 6. When you finish

- If you changed what exists or what is live, update `STATUS.md` and, for a new version, the version table in the
  README, in the same pull request. State what you ran and what you did not.
- If you moved code or changed how the app is built, update `docs/ARCHITECTURE.md` (it lists where things are).

## 7. Where to look

| Question | File |
|---|---|
| Where is X in the code? How do the pieces talk? | `docs/ARCHITECTURE.md` (it has recipes for common changes) |
| How do updates reach phones? | `tools/ota/README.md` |
| How do I build or publish Android? | `android/README.md`, `android/play/PLAY-STORE.md` |
| How do I build or sign the iPhone app? | `ios/README.md` |
| How were the demo videos made? | `tools/video/README.md` |
| What is live right now? | `STATUS.md` |
