# Build brief: the 9-minute YouTube video

Read [README.md](./README.md) first (rules, tools, how the pipeline works). This file is **what to build**.

## Goal

One full-length YouTube video, **about 9 minutes (target 8:30 to 9:30, never over 10)**, that teaches GeoZiptag from the first
tap to the Excel file, in the order of a real working day. It extends the existing 4:32 video (`capture-day.js` and
`caps.js` already build it) with the features that video does not show. Make **an English-caption version and a Telugu
version with the Sarvam voice-over**, both with chapters.

Audience: owners and managers of small teams (schools, temples, trusts, shops, field teams) in India, most of them Telugu
readers. Plain words. Show, do not explain.

## Chapters (these become the YouTube chapter list)

Times are targets. `node chapters.js` prints the real ones; the rules (first at 0:00, at least 3, each at least 10 s) must hold.

| Target | Chapter title | In the 4:32 video? | What to record |
|---|---|---|---|
| 0:00 | What GeoZiptag does | new | A 15 to 20 s preview: a finished stamped photo, the register, the CSV in a spreadsheet, then the title. Reuse frames you already capture, cut short. |
| 0:20 | Open the app | yes | Home screen tap, real splash. |
| 0:50 | Set up: sections | yes | Fresh install, Settings, Employees, pencil, Add, name two sections. |
| 1:30 | Set up: shifts, and rotating shifts | shifts yes, rotation **new** | Add the 9 to 6 shift. Then in an employee: switch on **Rotate shifts**, set the interval (`#eeEvery`, a week), add two shifts as steps (`#eeAddStep`). Show the "Works Mon to Sat" line. |
| 2:30 | Add your people | add: yes; passport and bulk **new** | Add Anita and Ravi (next ID fills in). Show **Passport photo** ("Take or choose photo"). Then the quick way for a big team: **Import file**, and **Edit** then select several people and move them to a section (`#hubEdit`, `#hubBulk`, `#hubBulkSection`). |
| 3:40 | Morning: log in and share | yes | Pick Anita on the card, ON TIME, shutter, Share, WhatsApp. |
| 4:20 | The field team: group photo | yes | Group, tick two people, one photo and two entries. |
| 4:50 | Late, week off, fix by hand | yes (shorten) | Ravi LATE 24 MIN. Lakshmi's Week Off. The LOG tile flip and menu. Keep it tight. |
| 5:40 | Site visit: Satellite, QR code and video | Satellite and video yes, **QR new** | Satellite note and Maps, then swipe the card sideways to **QR Location** and take one (the code opens the spot in a map). Video, and hold-to-record, shortened. |
| 6:40 | Team register: every phone, one list | **new** | See "Team register" below. |
| 7:30 | Evening: log out | yes | Ravi EARLY 20 MIN, Anita ON TIME, the field team together. |
| 8:00 | The register, reports and Excel | register yes, **reports new** | Register, filter by section, Export CSV, the spreadsheet. Then **Create report** (`[data-open="reports"]`): company logo (optional), Single photo, and Before and after. One short clip. |
| 8:45 | Settings worth knowing | **new** | A fast tour of Settings: photo size and quality, stamp position, tap on screen, flash. Only what you can show in 25 s. |
| 9:10 | Wrap-up | new | The end card (Google Play, geoziptag.sohum.cc). |

Cut or shorten to make room: the repeated "Back to the camera / Tap Camera" steps, the 9:24 to 10:02 stretch, the video and
hold-to-record steps. **Leave out Pro and redeem codes** (not live). **Do not claim anything the app does not do**; if you
are unsure whether a screen can be shown (for example the app in Telugu), check the app first, and omit it if it is not so.

## What to record that does not exist yet

All of it is driven the same way as `capture-day.js`: real taps, real swipes, one screenshot after each step, one entry in
`steps-capture.json`, captions in `caps.js`. Add new steps to `capture-day.js` (or split it into several capture scripts
that write into one `steps-capture.json` in story order). Selectors: read `web/index.html`; for working examples of
driving each screen read the matching test in `tools/browser-tests/` (`rotui.js` and `rotation.js` for rotating shifts,
`teamcheck.js`, `teamsend.js` and `teamsections.js` for the Team register, `settings.js`, `cardswipe.js`, `groupphoto.js`).

### Team register (the one hard chapter)

The Team register sends entries to an online service. **Never use the real one.** Intercept the calls with a stand-in:

```js
await ctx.route('**/rest/v1/rpc/geoziptag_create_team', r => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ code: 'DEMO-4821' }) }))
await ctx.route('**/rest/v1/rpc/geoziptag_submit',     r => r.fulfill({ status: 200, contentType: 'application/json', body: '1' }))
await ctx.route('**/rest/v1/rpc/geoziptag_list',       r => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ team: 'Demo Team', code: 'DEMO-4821', rows: [/* demo rows */] }) }))
```

Check the exact request and response shapes in `web/camera.js` (`teamCall`, `joinedTeam`) and in the tests above, and match
them. Note `geoziptagDemo.load()` sets `team = null`, so create the team inside the video. Show: Settings, **Team** tab,
team name, **Create team**, the code and PIN, a second phone **joining** with the code (a second browser context, shown as a
small second phone or a cut), then entries from the morning appearing in the shared list. The team code, PIN and rows are
all made up. Say in the voice: it is for teams that want one list, optional.

### Rotating shifts

Show one person, "Demo · Meena Iyer", who works the early shift one week and the late shift the next: Rotate shifts on,
interval a week, two steps, and the card showing that week's hours. Use `#eeRotate`, `#eeEvery`, `#eeFrom`,
`#eeAddStep` (see `rotui.js`). Keep it under 45 s.

### QR Location

Swipe the card sideways until the style is **QR Location**, take the photo, and show the stamp with the QR code. Do not scan
it on screen.

## Layout, music, voice

- **Landscape 1920x1080** for the long video (YouTube long-form): the phone in the centre, the caption and chapter title
  in the side space, a quiet background, no black bars. The existing `scene.html` is portrait 1080x1920 and stays as is for
  Reels. Add `scene-landscape.html` and a `render.js` option rather than changing the portrait scene.
- Music: `music.py` (original, ducks under the voice). Keep it quiet; the voice is the main sound.
- Voice: Telugu, Sarvam Bulbul v3 (`te-IN`), via `reel-vo.py`. One spoken line per caption, fitted to its slot. Make the
  English-caption version **without** voice unless the owner says otherwise (see decisions).
- Captions: short. Big enough to read on a phone screen playing the video. Every on-screen English term the app shows
  (Log in, ON TIME, Week Off) stays in English inside Telugu captions, as the app shows it.

## Deliver

In `tools/video/work/<name>/` (not committed; the owner takes the files): 

1. `youtube-en.mp4` (English captions, music) and `youtube-te-voice.mp4` (Telugu captions, Sarvam voice-over, music).
2. `chapters.txt` from `chapters.js` (the real times).
3. A **YouTube title, description and tags** (English first, Telugu chapter names in the description), as text for the owner
   to paste. No claims the app does not support.
4. English and Telugu **subtitle files** (SRT or VTT) generated from `caps.js`.
5. A **thumbnail** (1280x720 PNG) from a real frame.
6. A short report: what you ran, frame counts and durations, what you did not run (for example: not listened to the
   voice; not checked on a phone), and that **the Telugu is a draft for a native reader**.

Commit to the branch only the pipeline changes (scripts, `caps.js`, docs), never videos or frames, and do not merge to
`main` without the owner's instruction.

## Decisions the owner has not answered yet (defaults assumed)

| # | Question | Assumed default |
|---|---|---|
| 1 | Voice-over: Telugu only, or an English voice too? | Telugu voice on the Telugu version; the English version has captions and music only. |
| 2 | Should the YouTube title, description and tags be written for the owner? | Yes. |
| 3 | Team register: stand-in server, or a real test team? | Stand-in server (never the live one). |
| 4 | Reports: a 30 s clip, or skip? | A short clip. |
| 5 | Does the app have a Telugu screen language? | Not checked. Leave it out unless you confirm it in the app. |

If the owner changes any of these, follow the owner.

## Acceptance (the video is done when)

- The README "Verify" list passes, and `chapters.js` prints "chapter rules satisfied".
- Length 8:30 to 9:30, both versions, same frame count for the same story.
- Every feature in the chapter table is shown with the real app, nothing invented.
- No real person, team, code or key anywhere in any frame or file.
- The report is honest about what was not run.

## Proof run (2026-12-08, clean folder)

From an empty `work/proof/` made by `new-video.sh`: `snap.js`, `capture-day.js` (89 screens, the register CSV with 9 rows
and the right statuses), `sheet.js`, `assemble.js` (92 steps), `chapters.js` ("chapter rules satisfied", 10 chapters in
4:31), then `build.sh`. Result: `proof-day.mp4` and `proof-day-telugu.mp4`, each **271.75 s, 8,153 frames, no PAGEERROR
lines**, the same as the video made earlier by hand. Not run in the proof: `clips.js`, `vo-timeline.js` and `reel-vo.py`
(they ran earlier from the same scripts, before these were moved into this folder and given relative paths); the voice
has not been listened to; nothing was checked on a phone.
