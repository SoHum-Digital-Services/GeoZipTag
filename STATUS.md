# GeoZipTag status            updated 2026-11-28 by Desk · GeoZipTag (actions service live, app side not built)

Covers this repository (`SoHum-Digital-Services/GeoZipTag`, folder `GeoZipTag`; iOS and Android camera app, bundle `cc.sohum.geoziptag`). How this ledger works: `sohum-contracts` docs/OPERATING_MODEL.md. Facts below were read from the repository on 2026-11-28; nothing was run or deployed in this turn. "Not verified" means exactly that.

## Now
- **Live (owner ran every step, 2026-11-28, per HQ):** the actions service is deployed and the console talks to it. See "Actions service: live" and "Live" below. **Not built:** the app side (redeem screen, entitlement check, banner hiding), real phone redemption, paid store billing, team joining from the app.



- **Roles (HQ, 2026-11-28):** the cloud GeoZipTag session does all app work (iOS/Android code, in-app UI, AdMob). This desk keeps this ledger, the contract work (entitlement and redeem-code shapes, as a draft for a sohum-contracts PR) and console integration with Desk · Console, and reports to HQ. This desk edits no app code and nothing on the cloud session's branches; it cannot be messaged from HQ, so anything it needs is written here or in `docs/` and HQ relays it.
- **Owner decisions (relayed by HQ 2026-11-28, "yes, those defaults are fine"):** Pro removes the AdMob banner only. Codes and free offers are built first; individual paid Pro through Apple/Google billing is later and not in the first build (`source: paid` stays in the shape). A code can be used by several people up to a per-code limit (1 = single use), every redemption recorded. Device-based by default; SoHum sign-in only for team plans and memberships (members inherit the team's plan; removing a member removes their entitlement). Kept: signed entitlement, public-key check, daily re-check, ~7-day grace, propose then confirm, owner/operator only. Recorded in contracts#118 (updated).


## What exists (from the code)

- Main is at a9c4d9b (PRs #2 to #6 merged). New in the web app: Attendance area (Employees / Shifts / Register / Team), per-employee shifts, week offs and rotation, ON TIME / LATE / EARLY / WEEK OFF marks, Week Off style, flash button always visible, Android front-camera display flash (native 1.25). Employees, shifts and passport photos live in localStorage.
- Added 2026-11-29 (cloud session, on the owner's instruction): sections and sub-sections (Regular / Temple / Outsourcing, editable) with a register and CSV per section; the employee picker on the camera screen filters by section; **group photo** (several people in one photo: card without IDs plus a No / ID / Name box under it, one register row per person, CSV column "People in photo"); the card icon is the new gold pin. Tests are Playwright scripts kept outside the repo; flag-off Pro code unchanged.
- Added 2026-11-30 (cloud session, on the owner's instruction, **on the preview branch until merged**): (1) **photos must be taken live** in every style; a photo from a file or the gallery is refused (no stamp, no register row), except a Week Off photo, which may come from a file and logs the week off; on the apps a phone-camera photo counts only when the app reports it was just taken (within 2 minutes). Browser suite `liveonly`. (2) **Tour with demo people** (Settings > Help & about): plays through every style with a moving finger and real button presses, using made-up people ("Demo · Anita Rao", IDs DEMO001 to DEMO005, "Demo ·" sections and shifts) and AI-generated demo photos (`web/assets/demo-*.jpg`, plus the existing `stamp-example.jpg`). While it runs nothing is written to the phone's storage, the gallery or a team register, and the clock is the tour's; when it ends (or is skipped) the page reloads with the user's own data untouched. Browser suite `tour` (data identical before and after, no gallery export, no team call). Not checked: real phones, real WebKit, and how long the tour feels at normal speed on a slow phone. The demo photos are AI-generated; the Play and App Store listings should say so if they use them.
- Team register sections (2026-11-29, **applied to the live `sohum` project on the owner's instruction**, checked read-only afterwards): migration `supabase/migrations/0002_geoziptag_team_sections.sql` (two nullable columns plus `geoziptag_submit` / `geoziptag_list` extended; rollback in `supabase/rollbacks/`) and the app side (uploads section and sub-section names; Team register shows, filters and exports them). Tried on a local Postgres 16 copy first; the register had 0 rows when it was applied. The Group stamp style (pill beside Week Off) is the group photo.
- Team register sending (2026-11-29): nothing goes to the shared team register until the user decides: "Ask me after each photo" (default; a Send / Not now card), "Send automatically", or "Only when I tap Send now" (Team page, with Discard). The browser regression suites are now kept in `tools/browser-tests/` (run with `run.sh`; Chromium only, nothing there writes to a live server).
- Android 1.27 (code 28, 2026-12-02, **not released**; it carries the 1.26 native stamping plus the newest web files; the Play upload bundle is built from it; the 1.26 test APK was a test build only; not on Play): the Android app puts the stamp on the camera photo itself (`composePhoto` in `MainActivity.java`, geometry in `PhotoMath.java`, checked by `android/tools/PhotoMathCheck.java`) instead of the web view encoding a 12 MP JPEG (13 s on one test phone). The page sends only the stamp as a strip of pixels and falls back to the old method if the phone cannot, so older apps and failures behave as before; `android/ota-min-apk.txt` is unchanged (the page feature-detects). Verified: compiles and signs here, geometry on a desktop JVM, the page side against a fake bridge. **Not verified on a real phone.**
- Web app in `web/` (one copy, bundled into both phone apps and published to GitHub Pages): GPS photo/video stamp, satellite map, photo attendance with employee IDs and shifts, Week Off mode, reports.
- Android 1.25 (code 26) and iPhone 1.25 (build 26): native shells around `web/`. Signed wireless updates of `web/` (ECDSA P-256, public key bundled in the app; `tools/ota/`).
- Optional shared team register on the **`sohum` Supabase project** (`ziebgspujtdzkiwyybsa`): the app calls `rpc/geoziptag_*` functions and bucket `geoziptag-photos` with the publishable key; a team is a code plus a 6-digit manager PIN. **No user accounts, no device identity, no sign-in anywhere in the app.** Per the cloud session's handover (not re-verified by this desk): tables `geoziptag_teams` and `geoziptag_attendance` and functions `geoziptag_create_team / join / submit / list / team_folder` are in the **public** schema; that session applied a migration on 2026-11-28 (action `weekoff` allowed; nullable `shift`, `status`, `photo_kind`; `submit` and `list` updated; Week Off rows have GPS/place stripped server-side; verified with a rolled-back test). The migration files are not in this repository (not verified where they live); they should be committed here or to the console repo.
- Ads: one Google AdMob banner in the photo view on Android and iPhone, **Google test ad IDs only** until store listings exist (`android/app/build.gradle`, `ios/project.yml`). Always shown; there is no Pro, trial, coupon or entitlement concept in the code today.
- Privacy policy in `web/privacy.html` (says what the register stores; says nothing about entitlements).

## Actions service: live (2026-11-28, owner ran each step; facts from HQ, re-checked by none of this desk's own calls)

- Migration `supabase/migrations/0001_geoziptag_entitlements.sql` applied to project `sohum`: schema `geoziptag`, 9 tables, RLS on, no policies. Rollback: `supabase/rollbacks/0001_geoziptag_entitlements.down.sql`.
- Function `geoziptag-actions` deployed from GeoZipTag#7 (merged, `ec1e419`); `GET /health` returns `ok`, version 0.1.0. Base `https://ziebgspujtdzkiwyybsa.supabase.co/functions/v1`. 17 actions, manifest at `/geoziptag-actions/manifest`.
- Function secrets set: `GEOZIPTAG_SIGNING_KEY`, `GEOZIPTAG_SIGNING_KEY_ID` (`key-2026-11`), `GEOZIPTAG_PUBLIC_KEYS`, `GEOZIPTAG_CONSOLE_SECRET`, `GEOZIPTAG_CODE_PEPPER`. Private copies are in the owner's password manager; the public keys file is in `~/geoziptag-keys` on the owner's machine (the app needs the public half; it is not in this repo yet).
- `sohum-console-api` revision 00007 has the shared secret and `CONSOLE_ROLES` (owner only). Console screens are live (console-web #14, Worker `30c8e5b6`).
- Checked by HQ: the registry shows GeoZipTag up with 17 actions. The owner created a test code through the console (propose, confirm); it appeared in the code list and the audit log, then was disabled. DB afterwards: 1 code (enabled = false), 16 audit rows, 0 entitlements.
- Also settled by HQ: `public.geoziptag_teams` has `id` (uuid), `name`, `code`; the `sohum` project publishes an ES256 JWKS.

### Not built, not verified

- **App side not built:** nothing in `web/` knows about entitlements. No redeem screen, no signed-entitlement check, no daily re-check or grace, banner still always shown. The public key is not in the app. Brief: [docs/briefs/GEOZIPTAG_APP_frontend.md](docs/briefs/GEOZIPTAG_APP_frontend.md), behind a flag, not started.
- **No real phone redemption yet:** `redeem_code` and `check_entitlement` have not been called from a phone; 0 entitlements exist. Only the console's create-code path was exercised live.
- **Paid billing not built** (Apple/Google); `source: paid`/`store` stay in the shape.
- **Team joining not built:** `join_team` exists in the function but the app has no SoHum sign-in, so no team member has ever joined. How the app signs in to SoHum is undecided.
- **Not verified live:** that signed entitlements verify in a phone web view (WebCrypto ECDSA r||s); that `redeem_code`, `check_entitlement`, `get_public_keys`, `join_team` work against the deployed function; that the SoHum token check works through the JWKS (HQ confirmed the JWKS is published, not that a real token verifies); rate limits and replay rejection against the deployed function (tested only locally: 32 tests pass on real Postgres 15 and the fake store, per the step report in `docs/geoziptag-service/REPORT.md`).
- **Known gap:** role and actor headers are not under the console HMAC (contract 0.1.1), so anyone holding the secret can claim any role. The secret lives only on the console API. A later contract version should sign them (`docs/geoziptag-service/QUESTIONS.md` item 6).

## Step briefs

- Service brief: [docs/briefs/GEOZIPTAG_SERVICE_backend.md](docs/briefs/GEOZIPTAG_SERVICE_backend.md): **done** (GeoZipTag#7, merged and live). Report: [docs/geoziptag-service/REPORT.md](docs/geoziptag-service/REPORT.md); questions with answers: [docs/geoziptag-service/QUESTIONS.md](docs/geoziptag-service/QUESTIONS.md).
- App brief: [docs/briefs/GEOZIPTAG_APP_frontend.md](docs/briefs/GEOZIPTAG_APP_frontend.md): for the cloud GeoZipTag session or a step session, **not started**. Part 2 (team sign-in) waits on how the app signs in to SoHum.
- Both pinned to `sohum-contracts` `0a2a17c`.

## Website (geoziptag.sohum.cc)

Recorded 2026-11-29 from the cloud GeoZipTag session's summary, pasted by the owner via HQ. Nothing here was checked by this desk: no site visit, no Cloudflare call, no deploy.

**Where it stands**
- Live: `geoziptag.sohum.cc`, Cloudflare Pages project `geoziptag-website`. v2 was published by the owner with wrangler through a helper session; that session's API token was revoked afterwards (see owner item 1).
- v3 (adds Features and FAQ pages, new menu and footer): built, tested locally, pushed, **not deployed**. Branch `claude/app-ui-design-feedback-rkqqej`, commit `e50f674`, not on `main`; merge only when the owner says "merge it". Zip `geoziptag-site-v3.zip` is with the owner (made on the cloud session's machine).
- Source is `site/` in the repo: five pages (home, features, faq, contact, delete-data), `style.css` (dark/light by browser setting, system fonts, no scripts), `_headers` (CSP: own images and styles only, no outside requests), `robots.txt`, `assets/` (icon, feature graphic, six `shot-*.jpg`). `vercel.json` is left out of the zip.
- Screenshots were made from `web/` in Chromium with a mocked camera, location and phone bridge. Nothing was run on a real iPhone or in the iOS simulator.

**Open items**
- [ ] **(owner)** Redeploy v3 to Cloudflare Pages, then check all five pages load, the contact email reads correctly on every page, and the headers are present.
- [ ] Replace the sample screenshots: the six `shot-*.jpg` use made-up names and the licensed mountain photo from `web/assets/stamp-example.jpg`, and the map tile is a placeholder. Real phone screenshots (Android and iPhone) preferred; the owner supplies them. Remove the home page line saying the map is a placeholder when swapped.
- [ ] **(owner)** Play Console details: website `https://geoziptag.sohum.cc`, Data safety deletion URL `https://geoziptag.sohum.cc/delete-data/`, developer email `info@sohum.cc`.
- [ ] **(owner)** Housekeeping: delete the empty Netlify site `geoziptag-website` (id `7e61444e-db71-4f5a-b218-72d14dae30b1`).
- [ ] **(owner)** Confirm the leftover Cloudflare API token from the v2 publish is gone (check the Cloudflare dashboard; the cloud session says it was revoked, nobody here has seen that).
- [ ] The FAQ "offline" answer is **unverified**: it is the cloud session's reading of the app, not tested offline. Check on a phone before publishing v3.
- [ ] When the Play Store listing goes live, update the site (it says the app is in testing, not on the public stores).

**Decisions to keep**
- Privacy policy link: `https://sohum-digital-services.github.io/GeoZipTag/privacy.html`. Contact: `info@sohum.cc`.
- Every email link is wrapped in `<!--email_off-->...<!--/email_off-->`; otherwise Cloudflare rewrites the address to "[email protected]" and the CSP blocks its decoding script (v2 already has this).
- The Delete my data page promises deletion "within 30 days", matching the privacy policy.
- The site says: app in testing, English only, one small banner ad in the photo view. If Pro hides the banner (entitlement work), the ads wording needs updating when that ships.

## Next

1. App part 1 (redeem row, verify, daily check, grace, banner off, flag `ENTITLEMENTS_LIVE=false`): start from the app brief once HQ relays it to the cloud GeoZipTag session. First: put the public keys from `~/geoziptag-keys` into the app (key id `key-2026-11`); the owner provides the file, never the private key.
2. Then a real-phone test with an owner-created code; only after that flip the flag by wireless update (preview channel first).
3. Update `web/privacy.html` for what the redeem call sends before any app change ships.
4. Decide how the app signs in to SoHum (blocks team joining), then app part 2.
5. Later: store billing (step 3 of the build order).

## Blocked

- Team joining: the app has no SoHum sign-in; method undecided (blocks app part 2).
- App part 1 can start now: it needs nothing more from the service or the console.

## Waiting on the owner

- Decide how the app signs in to SoHum (for team plans only).
- Later: store subscription products, price points, store server credentials.
- Confirm the build order assumed: step 1 codes (done in the service), step 2 team plans and sign-in membership, step 3 store billing.
- Not yet decided: how signed-in joining reuses the register's team code.

## Open pull requests

- This ledger update: draft PR from `desk/geoziptag-status-live-2026-11-28` (not merged).
- Merged: [sohum-contracts#118](https://github.com/SoHum-Digital-Services/sohum-contracts/pull/118), [#119](https://github.com/SoHum-Digital-Services/sohum-contracts/pull/119) (per HQ), [GeoZipTag#7](https://github.com/SoHum-Digital-Services/GeoZipTag/pull/7) (service), sohum-console-api #9 and #11, sohum-console-web #14. The master document row is being updated by HQ (sohum-contracts#120).

## Live

Browser app at https://sohum-digital-services.github.io/GeoZipTag/ and the wireless update channel (from `main`). Android and iPhone builds: store release state not verified here (README says test ads "until the store listings exist").

**Actions service (new, 2026-11-28):** migration applied and function `geoziptag-actions` deployed to project `sohum`, secrets set, console wired and its screens live (details above, as reported by HQ). **Not live:** anything in the app: no entitlement, redeem or banner change reaches users. Master document row: HQ updating via sohum-contracts#120.
