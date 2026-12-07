# Brief: Android "Update ready" pill after a fresh install, and the crash after tapping it

Written 2026-12-06 by Desk · GeoZipTag for the cloud GeoZipTag session (via HQ). App code is yours; the desk
edits none of it. Cause 1 is read from the code and the published update file. Cause 2 is a hypothesis, not
reproduced on a phone.

## What the owner saw

1. Installed the public Play build (1.28, code 29) from a second Google account on a fresh install: the camera
   screen shows **"Update ready · tap to restart"** within seconds.
2. Earlier report: tapping that pill right after opening the app sometimes leaves the Android app not opening
   or showing an error.

## Cause 1: the Play build is older than the live web update (read from code)

- `build.gradle` `stampOtaVersion` stamps `ota-version.txt` with the build time in minutes.
- Live channel `https://sohum-digital-services.github.io/GeoZipTag/ota/manifest.txt` is version `29937040`,
  label `26.12.02-1440` (main at `cb2e27c`, PR #18 merged 2026-12-02). The Play 1.28 build was made before that.
- 3 s after launch `checkForUpdates` sees a newer signed version, stages it, and `onOtaStatus('ready')` shows
  the pill. Every fresh install of an older build does this. It is the design working, but it looks like a fault.

## Cause 2 (hypothesis): reload under a running native camera

- The pill calls `android.applyUpdate()` which runs `cameraView.loadUrl(HOME)` while `NativeCamera` is already
  open. `openWebFile` promotes the staged update on `/index.html`.
- The reloaded page runs the startup gate again and calls `cameraStart` again. The first-frame callback
  (`firstFrameSent` reset in `onConfigured`) may not fire as the gate expects, so the gate can stall into the
  recovery panel (15 s) or the launch failsafe (30 s). Unverified.

## Asks, in order

1. **New app bundle.** Build and sign a new AAB (next version code, 30) from current main so the bundled web
   files are newer than the live update. Fresh installs then show no pill until the next web change. Owner
   uploads it to Play; no deploy by the desk or the cloud session without the owner's words via HQ.
2. **Silent apply.** Do not show a mid-session pill on the camera screen in the first seconds after launch.
   Prefer applying a staged update on the next cold start (or when the app goes to the background).
3. **Safe reload.** If `applyUpdate()` stays: stop the native camera, wait until it has closed, reset the
   gate state (`nativeFrameSeen`), then reload. Never reload while the startup gate is unfinished.
4. **Reproduce first.** On a phone or emulator: fresh install of a build older than the live update, tap the
   pill within 5 s of opening, 20 times. Record the result before and after the fix, with logcat.

## Done looks like

- A fresh install of the new build shows no "Update ready" pill on first launch.
- Tapping the pill (when it does appear) 20 times at different moments never lands on an error panel or a blank
  screen.
- `android/ota-min-apk.txt` is unchanged unless a native change requires it.
- Not claimed verified until run on a real phone.

## Still needed from the owner (helps the reproduction)

The exact error text or a screenshot, the phone model and Android version, and whether the prompt was the in-app
pill or a Play Store update.
