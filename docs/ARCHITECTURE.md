# GeoZiptag architecture

A guide for the next person who has to change this app. It says where things are, how the pieces talk to each
other, and what is risky to touch. It does not repeat the root `README.md` (versions, branches, building) or
`tools/ota/README.md` (wireless updates); read those first.

Status of this document: **written from reading the code, not from running it, then fact-checked once by a second reader (2026-12).** Line numbers are
approximate and drift as the file changes; search for the function name instead. Anything marked *(not checked)*
was not looked at.

## Words used here

- **Shell**: the native Android or iPhone app that wraps the web app. It is a thin program that shows `web/` in a
  web view and adds phone features a web page cannot have.
- **Bridge**: the object the shell gives the page (`AndroidHost` on Android) so the page can call native code.
- **Wireless update (OTA)**: signed new copies of `web/` that installed apps download in the background.
- **Fix**: a GPS position (latitude, longitude, accuracy, time).
- **Style / template**: the look of a stamp (Satellite, Attendance, Week Off, Group, QR). The code calls it
  `template` (`preferences.template`); the screens call it a style.
- **Pro / entitlement**: a signed statement that an install has Pro (it removes the ad banner). `verifyEnvelope`
  checks the signature.

## 1. The shape of the app

```
 browser / Android WebView / iPhone WebView
        |
        |  loads web/index.html  ->  web/camera.js (ES module)  +  web/style.css
        |
        +-- the phone shell (android/, ios/) adds what a web page cannot do:
        |   camera hardware, saving to the gallery, sharing, ads, haptics, launch video.
        |   The page calls it through a bridge object (section 4).
        |
        +-- online services the page calls directly (section 5):
            satellite map tiles, address lookups, the Team register (Supabase).
```

- There is **one copy of the app**, `web/`. Android bundles it into the APK, iPhone adds it as a folder, and the
  browser site and the wireless update are published from it. Never edit a copy.
- `web/camera.js` is about 6,400 lines and holds almost all the app logic. It is a single ES module (it is loaded
  with `<script type="module">` and imports `vendor/qrcode.mjs`), but it has no other imports or exports: every
  function and variable lives in one shared scope. There is no build step, no framework and no package install.
- `web/index.html` holds all the screens and sheets as markup. `camera.js` finds them by id (`$('id')`) and shows,
  hides and fills them. There is no framework and no build step.

## 2. Where things are in `camera.js`

Search for the function name. Ranges are approximate; the file has no section markers for the first 1,800 lines,
so the names below are the ones to look for.

| Area | About lines | Start here | What it does |
|---|---|---|---|
| Setup and shared state | 1-250 | `$`, `preferences`, `formatsFor`, `placeTimeZone`, `rememberPlace` | The `$` helper, the ~75 top-level `let` variables that everything shares, time-zone lookup, the remembered last place, the early preview. |
| Camera: native and live | 250-520 | `openNativeCamera`, `startCamera`, `startLiveCamera`, `stopCamera` | Starting and stopping the phone camera (the iPhone shell draws its own preview behind the page) and the browser camera stream. |
| Location | 500-800 | `currentFix`, `captureFix`, `freshFix`, `enableLocation`, `loadSatelliteMap` | Getting the position (phone GPS, see section 6) and loading the satellite map tile. |
| Address and place name | 800-1120 | `lookup`, `nominatimAddress`, `photonAddress`, `mergeAddresses`, `localAreaName`, `placeHeading`, `fullAddress`, `addressLines` | Turning coordinates into the address text on the stamp, with fallbacks between services. `addressLines` and `placeHeading` decide which lines and heading appear; `fullAddress` builds the whole string. |
| Drawing the stamp | 1120-1510 | `drawStamp` | Paints the stamp (map, address, time, style) onto the photo canvas. Each style has its own branch inside it. It calls `addressLines` and `placeHeading` for the text. |
| Live camera controls | 1510-1900 | `setZoom`, `applyHardwareSetting`, `setFlashButton`, `showExposureControl` | Zoom, flash, exposure, grid, the bottom bar. |
| Photo history and review | 1900-2120 | `rememberPhoto`, `restorePhotos`, `showThumbnail`, `showReview` | The last photos, the thumbnail, the review screen. |
| Pro (entitlement) | 2121-2410 | `loadEntitlement`, `verifyEnvelope`, `redeemEntitlementCode`, `adFree`, `syncAd` | Whether this install is Pro, the signed entitlement it checks, the Redeem code sheet, and the banner ad (apps only). |
| Photo view gestures | 2410-2770 | `deleteEntry`, `closePhotoView`, `takeLivePhoto`, `capture` | Delete, swipe down to close, swipe sideways to browse, and the capture itself (countdown, shutter). |
| Attendance: logging in and out | 2770-3190 | `recordAttendance`, `renderPickerLists`, `prepareEmployeePicker`, `showLogChoice` | Employee IDs, Log in / Log out on the stamp, the single and group pickers, undo. |
| Employees, shifts, rotation | 3190-3720 | `GRACE_MINUTES`, `shiftInstance`, `effective`, `rosterStep`, `attendanceStatus`, `openEmpEdit`, `openShiftEdit`, `fillRotation` | The shift rules (LATE or EARLY beyond `GRACE_MINUTES`, WEEK OFF), rotating shifts, the employee and shift editors. `shiftInstance` picks which day's shift a time belongs to (it looks at yesterday, today and tomorrow, within 4 hours of the shift's hours, and handles overnight shifts). |
| The Attendance area (hub) | 3720-4320 | `renderHub`, `openHub`, `renderHubEmployees`, `renameSection`, `toCsv`, `exportCsv` | Employees, Shifts, Register and Team screens, sections and sub-sections, CSV export, the local register. |
| Team register (online) | 4320-4640 | `teamCall`, `queueForTeam`, `syncTeam`, `loadTeamRegister`, `renderTeamRegister` | Joining a team with a code, a manager PIN, sending entries, the offline queue. Talks to Supabase. |
| Photo / Video modes | 4640-4830 | `setMode`, `toggleRecording`, `startRecording`, `sendVideo` | Switching mode and recording video through the phone shell. |
| Camera settings and export | 4830-5430 | `setCameraPanel`, `exportJpeg`, `sharePhoto`, `savePreferences`, `startTour`; the Settings `change` handler (search `$('settings').addEventListener`) | The settings tray, saving and sharing a JPEG, preferences, and the demo tour. `window.geoziptagDemo` (about line 5086) is the test and video hook. |
| Stamp style pills, manual location | 5430-5660 | `centerStylePill`, `readManualFix`, `paintPin` | The style pills above the shutter and the manual pin. |
| PDF report | 5660-5990 | `loadReportAssets`, `mapsQrDataUrl`, `reportElement` | Building the photo report. |
| Startup gate | 5990-6350 | `startupStatus`, `releaseLaunch`, `renderLiveStamp`, `cardGesture`, `layoutFrame` | Checks before the launch cover lifts, the live stamp card, its swipes and the log tile flip, screen layout. |
| App updates | 6350-end | search `checkForUpdates` | The Settings rows for wireless updates (Android and iPhone), and `otaConfirm` at the end. |

The only section markers in the file are `// ----` comment lines; `grep -n "^// ----" web/camera.js` lists them.

## 3. State and storage

State is plain top-level variables in `camera.js`. The ones that matter: `preferences` (all user settings, one
object), `lastPhoto`, `pendingCapture`, `captureMode`, `facing`, and the employee, shift, section and attendance
lists (loaded with `loadJson`, saved with `saveEmployees` / `persistEmployees`).

Saved on the phone (`localStorage`). Keys beginning `geoziptag` are listed by their ending; the one exception is the
settings key `geostampPreferences`, which keeps an older prefix:

| Key | Holds |
|---|---|
| `geostampPreferences` | All user settings (the `preferences` object). |
| `geoziptagEmployees`, `Shifts`, `Sections`, `Passports` | The people, shift definitions, sections, ID photos. |
| `Attendance` | The local register. |
| `Team`, `TeamQueue` | The joined team and entries waiting to send. |
| `Entitlement`, `Redeemed`, `InstallId` | Pro state and the anonymous install id. |
| `LastPlace`, `ReportLogo`, `WheelSection`, `EncodeSpeed`, `PhoneSpeed` | Small conveniences and speed measurements. |

Personal and attendance data is sensitive. The rules in `docs/` (privacy) apply: do not add new personal-data
collection or upload without the owner deciding.

## 4. The phone-shell bridge

On Android the shell registers a JavaScript object named `AndroidHost` (`MainActivity.java`); `camera.js` aliases it
as `const android = window.AndroidHost` and calls `android.<method>(...)`. Two more aliases, `nativeHost` (live
camera) and `adHost` (banner ad), point at parts of the same host. Methods used today on `android`: `cameraStart`, `preparePhoneCamera`, `composePhoto`, `exportPhoto`, `exportText`, `deletePhoto`,
`videoBegin`, `videoChunk`, `videoEnd`, `reverseGeocode`, `hasLocationAccess`, `haptic`, `setVolumeShutter`,
`openSettings`, `adShow`, `launchReady`, `launchProblem`, `updateInfo`, `setUpdateChannel`, `checkForUpdates`,
`applyUpdate`, `otaConfirm`; on `nativeHost`: `cameraStart`, `cameraStop`, `cameraSet`, `cameraFocus`,
`cameraCapture`, `setScreenBrightness`; on `adHost`: `adShow`, `adHide`. The Android side is in `android/app/src/main/java/com/geostampcam/mobile/`
(`MainActivity.java`). The iPhone shell does the same in Swift under `ios/`; its bridge was *(not checked)*.

Rule: **a new bridge method is native code.** Old installed apps do not have it, so the web code should check for it
first (`typeof android.x === 'function'` or `android?.x?.()`; the existing code is not consistent about this, and some
calls such as `android.checkForUpdates()` assume a recent app) and `android/ota-min-apk.txt` must be raised so older apps stay on the previous
web version (see `tools/ota/README.md`).

## 5. Outside services

| Service | Used for | Where |
|---|---|---|
| Esri (ArcGIS) tiles | The satellite map on stamps | `loadSatelliteMap` |
| OpenStreetMap Nominatim, Photon | Address from coordinates | `nominatimAddress`, `photonAddress` |
| Google Maps links only | "Open in Maps" and the QR location | plain URLs, no API key |
| Supabase database calls | The Team register: Postgres RPCs `geoziptag_create_team`, `geoziptag_join`, `geoziptag_list`, `geoziptag_submit`, called at `/rest/v1/rpc/...` with the project's publishable key (in `teamServer`, `camera.js`) | `teamCall`; `supabase/migrations/` |
| Supabase edge function `geoziptag-actions` | Pro entitlement check and redeem codes (`ENTITLEMENT_BASE`) | `entitlementCall`; source in `supabase/functions/geoziptag-actions/` |

**Source of the shared-register backend:** `geoziptag_submit` and `geoziptag_list` are defined in migration 0002, but
`geoziptag_create_team`, `geoziptag_join` and `geoziptag_team_folder` (plus the `geoziptag_teams` and
`geoziptag_attendance` tables, and the `geoziptag-photos` bucket with its upload policy) were created only through
migrations applied directly to the live project. They were read out on 2026-12-13 into
`supabase/reference/live-team-register-2026-12-13.sql`. That file is a read-only snapshot for documentation and
for writing a proper migration; it is not in `supabase/migrations/` on purpose, and it must not be run on the live project.

Without internet the coordinates and time are still stamped, but the address and map may be missing *(not
re-tested offline)*. Android's Content-Security-Policy in `MainActivity.java` lists the hosts the page may call:
a new service must be added there too (native change).

## 6. Location

The position itself comes from the phone: Android's `LocationManager` (GPS and network providers) in the shell,
and the browser's `navigator.geolocation` in the web page. It is not sent to a third party to be located.

## 7. How to change things safely

- **Run the tests before and after.** `tools/browser-tests/run.sh` drives `web/` in Chromium with a faked camera,
  location and bridge (24 named suites, plus the same stamping check in four modes, a speed check in two, three screen widths and a Java photo-geometry check; see `run.sh`). Needs Node, Playwright and Python 3. Last full run: 24 suites, 0 fails
  (2026-11). `bash tools/ota/test/run.sh` tests the update path.
- **No test covers** real phones, the real Android and iPhone web views, or real stamping times.
- **Never run a test against the live Supabase project.** The Team register calls are mocked in the browser tests
  and in `tools/video`.
- **Web-only change** (anything in `web/`): merging to `main` publishes it as a wireless update; phones apply it on
  the next start. **Native change** (`android/`, `ios/`): needs a new store build.
- **Demo and video hooks:** `window.geoziptagDemo` (`begin`, `load`, `setClock`, `photo`, `settle`, `end`) keeps
  everything in memory. Do not remove it: the browser tests and `tools/video` use it.

## 8. Recipes for common changes

**Change the address text on a stamp.** Open `addressLines` and `placeHeading` (they choose which lines and heading are
shown) and `fullAddress` (builds the whole string); `drawStamp` calls them, with a branch per style. Address data
comes from `lookup` (Nominatim, Photon, the phone's own geocoder). Then run the `ux`, `phonestamp` and `tour` suites.

**Add a Settings option.** Everything in Settings is one `preferences` object, saved under `geostampPreferences`.
1. Add the control to `web/index.html` inside the Settings sheet and give it an id.
2. Add a default to the `preferences` object near the top of `camera.js`.
3. Add a load line in the `try` block that reads the saved value (search `JSON.parse(localStorage.getItem('geostampPreferences')`). Values that fail the check are silently ignored, so the default is used.
4. Set the control's initial value from `preferences` (the `$('...').value = preferences...` lines just above the Settings `change` handler).
5. Read the control in the `$('settings').addEventListener('change', ...)` handler, then it saves through `savePreferences()`.
6. Run the `settings` suite.

**Fix a shift status (ON TIME, LATE, EARLY, WEEK OFF).** `attendanceStatus` decides the label from `shiftInstance` and
`GRACE_MINUTES` (10). Rotating shifts go through `effective` and `rosterStep`. Tests: `shifts`, `rotation`, `rotui`,
`weekoff`, `weekoffteam`.

## 9. Splitting `camera.js`: what blocks it today

Splitting the file into one file per area would make it much easier to read. Two things must be solved first.

1. **The update allow-list (change prepared, not released).** Phones only accept a fixed list of web files. The list
   is repeated in four places that must match: `tools/ota/publish.mjs` (`allowed`),
   `android/app/src/main/java/com/geostampcam/mobile/OtaUpdater.java` (`WEB_PATH`),
   `ios/GeoZipTag/OtaUpdater.swift` (`webPath`), and the `bundleWebApp` task in `android/app/build.gradle`
   (`include`). On branch `claude/app-ui-design-feedback-rkqqej` all four now also allow `js/<name>.js` (lowercase
   letters, digits and hyphens; one folder level; `.js` only). **Installed apps (1.31 and older) do not have this
   change.** From reading their code (not tested), an update that lists a `js/` file is rejected as invalid and the
   phone stays on its old version.
2. **Shared state.** The ~75 top-level `let` variables are used across areas. Pieces cannot simply be cut out;
   shared values need one small `state` module that the others import. The cleanest first cut is the code that
   uses little shared state: the PDF report, the Pro/entitlement code, the outside-service lookups, and the shift
   rules.

**Order of work.** (a) Merge the allow-list change. (b) Build and release Android 1.32 and iPhone 1.32. (c) Wait
until enough installs have them. (d) In the same change that first adds a `js/` file, set `android/ota-min-apk.txt`
to 33 so apps older than 1.32 keep their last working version instead of receiving files they reject. (e) Split one
area at a time, running every suite after each move. Do (d) not earlier: raising it before any `js/` file exists
would stop all older apps from getting any web update.
