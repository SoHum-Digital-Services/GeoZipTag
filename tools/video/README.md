# GeoZiptag video pipeline: handout for Codex (or any AI or person)

Read this first, then [BRIEF-youtube-9min.md](./BRIEF-youtube-9min.md), which says **what to build**. This file says **how it
is built and how to build it exactly the same way, or better**.

## What this makes

Videos of GeoZiptag that look like someone filmed a phone, but every screen is the **real app** (`web/`), driven by real
taps and swipes, with a drawn hand, captions in English and Telugu, original music, optional Telugu voice-over, and the
same footage cut into Reels. Nothing is mocked up in a design tool.

Already made with this pipeline (2026-12-08), for reference:

| Video | Length | What |
|---|---|---|
| Full video in working-day order | 4:32 | open, set up, morning, group, late, week off, site visit, video, fix by hand, evening, register, Excel |
| 5 Reels cut from it | 30 to 71 s | each with a title card and the end card |
| Telugu captions, and Telugu voice-over versions of all of them | same | Sarvam Bulbul v3 voice |

[`example/`](./example) holds a 16-second example clip of exactly this look (English, and Telugu with voice-over), four real
screens the capture step produces, and the exported CSV. Watch the clip before you start. **Match it or improve on it.**

## Rules (do not break these)

1. **Demo people and demo places only.** "Demo · Anita Rao", IDs DEMO001 to DEMO005, "Demo Office". The photos are the
   AI-generated `web/assets/demo-anita.jpg`, `demo-ravi.jpg` and `demo-team.jpg` (say so in any listing that uses them).
   Never a real person, phone number, team code, or real data.
2. **Do not change the app to make a video.** The app already has a demo mode, `window.geoziptagDemo` in `web/camera.js`.
   If the app itself needs a change, that is a normal pull request, separate from the video work.
3. **Never touch live services.** The demo keeps everything in memory and writes nothing to storage; it sends nothing to a
   team register. The Team register chapter uses a **stand-in server** (Playwright `route`), never the real Supabase project.
4. **No secrets in the repository or in chat.** The Sarvam key goes in the environment variable `SARVAM_API_KEY` only.
5. **Do not merge to `main`, deploy, or upload to YouTube or Play** without the owner's instruction in the current
   conversation. Work on a branch.
6. **Telugu written by an AI is a proposal until a native reader approves it.** Say so in what you hand back.
7. **Say plainly what you ran and what you did not.** Frame checks are not the same as watching it; a voice you have not
   listened to is unchecked.
8. Do not copy a real app's branding. The phone home screen, the share sheet and the spreadsheet in the video are
   generic, drawn in `home.html`, `capture-day.js` (fake share sheet) and `sheet.js`.

## What you need installed

- Node 22 and Playwright with Chromium: `npm i playwright && npx playwright install chromium` (in `tools/video`).
- Python 3 with `numpy` (the music is synthesised in code, original, no samples).
- `ffmpeg` and `ffprobe`.
- The font **Inter** installed on the machine (the scene falls back to the 48 KB subset in `assets/fonts`, which is fine
  for a test but may weigh slightly differently). Telugu uses the bundled Noto Sans Telugu.
- For the voice-over only: a Sarvam AI key in `SARVAM_API_KEY` (`api.sarvam.ai`, header `api-subscription-key`, model
  `bulbul:v3`, language `te-IN`). Without it everything else still works; skip the voice step.

## Quick start

```bash
# 0. serve the app (port 8791 is what the scripts expect; override with APP_URL)
python3 -m http.server 8791 --directory web &

# 1. a working folder (scripts, fonts, background, app icon, the real splash frames)
bash tools/video/new-video.sh day
cd tools/video/work/day

# 2. the phone home screen and the splash-icon frame
node snap.js

# 3. drive the real app and take a screenshot after every step (about 5 minutes)
node capture-day.js shots          # writes shots/*.png, shots/steps-capture.json, shots/export.csv

# 4. the spreadsheet views of the exported CSV
node sheet.js

# 5. check the story before spending an hour rendering (see "Verify" below)
node assemble.js && node chapters.js && node render.js test 1,60,200

# 6. music, English and Telugu frames, encode (about 40 minutes for 4.5 minutes of video)
bash build.sh geoziptag-day        # -> geoziptag-day.mp4 and geoziptag-day-telugu.mp4

# 7. Reels (edit the clips list at the top of clips.js), then the Telugu voice-over
node clips.js en & node clips.js te
node vo-timeline.js .              # writes te-timeline.json from the Telugu captions
SARVAM_API_KEY=... python3 reel-vo.py   # edit REELS at the top; writes *-telugu-voice.mp4
```

`work/` is git-ignored. A full run was proved from a clean folder on 2026-12-08 (see the last section).

## How it works

```
real app (web/) in Chromium, 390x844 phone, touch, demo mode
   |  capture-day.js: real taps, real swipes (CDP touch events), one screenshot after every step
   v
shots/*.png + steps-capture.json   (each step: name, file, and the gesture that LEADS to the next screen)
   |  assemble.js: home screen + real splash frames first, spreadsheet views last
   v
shots/steps.json
   |  scene.html: puts each screenshot in a phone in a hand, draws the finger, ripple, swipe trail, captions, cards
   |  render.js : 30 frames a second, 1080x1920 JPEGs (frames/ English, frames-te/ Telugu)
   |  music.py  : original music with a tap sound on every press and a shutter on every photo, timed to the gestures
   |  build.sh  : ffmpeg -> mp4 (H.264, yuv420p, AAC, faststart)
   v
geoziptag-day.mp4, geoziptag-day-telugu.mp4
   |  clips.js        : cuts Reels (title card + a range + end card, each with its own music)
   |  vo-timeline.js  : the Telugu caption of every segment and its time
   |  reel-vo.py      : Sarvam speaks each caption, fitted into its slot; music ducks under the voice
   v
*-telugu-voice.mp4
```

### The demo mode of the app (already in `web/camera.js`)

```js
window.geoziptagDemo.begin({ start: Date, sections: [], shifts: [], employees: { me: '', list: [] }, register: [] })
window.geoziptagDemo.setClock(date)          // the app's clock; stamps and ON TIME / LATE / EARLY follow it
await window.geoziptagDemo.photo(url, date)  // takes a "photo" from an image, exactly like a shutter press
window.geoziptagDemo.settle()                // close everything between chapters
window.geoziptagDemo.end()                   // restore and reload
```

`begin` freezes storage writes and network (no gallery export, no team call). `capture-day.js` starts from a fresh install
(no sections, no shifts, no people, no register) and builds the whole story by pressing the app's own buttons.

### `steps.json`: the unit of the whole pipeline

```json
{ "name": "anita-in", "file": "shots/21-anita-in.png", "tap": { "x": 195, "y": 771 } }
{ "name": "cam-859",  "file": "...", "swipe": { "from": { "x": 239, "y": 639 }, "to": { "x": 149, "y": 639 } } }
{ "name": "photo-mode-again", "file": "...", "hold": { "at": { "x": 195, "y": 771 }, "ms": 3000 } }
{ "name": "splash", "file": "", "seq": { "dir": "splash", "count": 105, "fps": 30 } }
```

- Coordinates are CSS pixels in the 390x844 phone. A step's screenshot is the screen **before** the gesture; the gesture
  is what the finger does next, and the next step's screenshot is the result.
- **Swipes work only on the stamp card** in the app (that is how the app behaves), so every swipe stays inside the card:
  vertical up to 36 px, horizontal up to 70 px of finger travel on screen. Do not invent swipes elsewhere.
- Captions, hold times, chapter cards and the YouTube chapter names live in **one file, `caps.js`**: `CAP[step name] =
  [seconds, English title, English line, Telugu title, Telugu line]`, `CHAPTER` (a card before a step), `SHUTTER` (which
  steps play a shutter sound), `YT` (YouTube chapter titles). To change the story, change the capture order and `caps.js`;
  `scene.html` does not need touching.

### The gesture map of the app (what the real swipes and taps do)

| Where | Tap | Swipe |
|---|---|---|
| Name on the card (`#idTap`) | opens the employee list | up: next person, down: previous |
| LOG tile (`#logTap`) | choose Log in or Log out (Week Off: photo type) | up or down: flip Log in / Log out |
| Anywhere on the card | | left or right: next or previous style: Satellite, Attendance, Week Off, Group, QR Location |
| Address text (`#noteTap`, Satellite) | add a note | |
| Map tile (`#mapTap`, Satellite) | open Maps | |
| Shutter (`#shutter`) | photo (VIDEO mode: start and stop) | hold 450 ms in Photo mode: record while held |

## Things learned the hard way

- **Mouse drags do not trigger the card swipes** (no implicit pointer capture). Use CDP `Input.dispatchTouchEvent`
  (`touchStart`, ten `touchMove`s, `touchEnd`), as `doSwipe` in `capture-day.js` does.
- **Wait for the card to re-render** after a style change before measuring a tap zone (`boundingBox()` returns null
  otherwise). The script sleeps after every swipe for this reason.
- The phone's **share sheet is not part of the page**, so a generic one is drawn (no real app logos) as a `popover`
  (`showPopover()`), which is the only thing that stays above the app's modal dialogs. It hides the Undo toast while open.
- The picker list is detached while it re-renders; sleep before you locate "+ Add".
- Android shows **Share**, not Save (the app saves every photo itself), so the capture stubs `navigator.canShare`, sets
  `preferShare` and hides `#save`. That is how the Android app looks.
- The test camera records a green pattern; for the video step the thumbnail is swapped for a demo image by CSS.
- `window.open` is stubbed for the Maps tap (nothing to film there).
- Group photo: the person on the card is ticked already; untick them if they already logged in separately.
- The register CSV comes from the app's own Export CSV (`window.__shared` captures the shared file in the stub), so the
  spreadsheet frames show the real export.
- A **killed render leaves a partial mp4**. Always check the frame count (4:32 at 30 fps = 8,153 frames) and the duration.
- Frame-by-frame rendering is the slow part (about 40 minutes for 4:32, English and Telugu in parallel). Always run
  `render.js test` first and look at the frames.
- The Sarvam API returns base64 WAV; some Telugu lines are longer than their caption slot. `reel-vo.py` speeds a line up to
  1.45x at most, tries a shorter wording, and prints `WARN over by ...` if it still does not fit. Fix the wording in
  `SAY` or the caption, do not let lines overlap.
- Say numbers and times in words for the voice (`SAY` in `reel-vo.py`): "ఉదయం ఎనిమిది యాభై ఆరు", "LATE, ఇరవై నాలుగు నిమిషాలు".

## Verify before you hand anything back

1. `node chapters.js` prints "chapter rules satisfied" (first at 0:00, 3 or more, each at least 10 s).
2. Contact sheet of the captured screens, and look at it:
   `ffmpeg -pattern_type glob -i 'shots/*.png' -vf "scale=130:-1,tile=12x8:padding=3" -frames:v 1 sheet-all.jpg`
3. `shots/export.csv` reads as a believable day (right statuses: ON TIME, LATE n MIN, EARLY n MIN, WEEK OFF).
4. `build.sh` ends with the same frame count for English and Telugu and no `PAGEERROR` lines.
5. Test frames at the start of each chapter in both languages: captions fit, Telugu is not clipped.
6. Voice: no `WARN`; then **listen**. If you cannot listen, say so.
7. Report what you ran and what you did not, and that the Telugu is a draft for a native reader.

## Ways to improve on this (you are welcome to)

- A **landscape 1920x1080 layout** for YouTube long-form (see the brief): phone centred, chapter title and caption in the
  side space, no black bars.
- Generate the **YouTube description** from `YT` and the real times (`chapters.js` already prints the list).
- One **`config.json`** for clips and REELS instead of editing arrays in two scripts.
- Cache rendered frames by content hash so a caption change only re-renders the affected seconds.
- Burn-free **SRT/VTT subtitle files** (English and Telugu) from `caps.js` for YouTube, in addition to the burned-in captions.
- A **thumbnail** from a real frame with a big title.
- Detect lines that run into the next in `reel-vo.py` and rewrite them automatically.

## What is in this folder

| Path | What |
|---|---|
| `README.md`, `BRIEF-youtube-9min.md` | this handout, and the build brief |
| `new-video.sh` | makes `work/<name>/` |
| `src/capture-day.js` | drives the real app (fresh install to register and CSV) |
| `src/scene.html`, `render.js`, `build.sh` | compositor, frame renderer, encode |
| `src/caps.js` | every caption, chapter card and YouTube chapter title (English and Telugu) |
| `src/assemble.js`, `snap.js`, `home.html`, `splash-icon.html`, `extract-splash.sh`, `sheet.js` | the parts around the capture |
| `src/music.py`, `times.js`, `segtimes.js` | music timed to the gestures |
| `src/clips.js` | Reels |
| `src/vo-timeline.js`, `reel-vo.py` | Telugu voice-over |
| `src/chapters.js` | YouTube chapter list |
| `assets/` | background photo, Inter and Noto Sans Telugu fonts (SIL OFL) |
| `example/` | a 16 s example clip (English, and Telugu with voice), four real screens, the exported CSV, a sample `steps.json` |

Real app assets the pipeline reads from the repository: `web/` (the app), `web/assets/demo-*.jpg` (demo photos),
`android/app/src/main/res/mipmap-xxxhdpi/geoziptag_launcher.png` (icon), and
`android/app/src/main/res/raw/geoziptag_splash.mp4` (the real launch video).

## Proof it runs from a clean folder

On 2026-12-08 this folder was used from scratch (`new-video.sh proof`, `snap.js`, `capture-day.js`, `sheet.js`,
`assemble.js`, `chapters.js`, `render.js test`) and then the full `build.sh`. Results are in the last section of
[BRIEF-youtube-9min.md](./BRIEF-youtube-9min.md) when the build finished. If something here does not work for you, fix
this handout in the same change.
