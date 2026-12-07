# GeoZiptag for iOS

A native iPhone app (Swift, WKWebView) around the same web app the Android build uses. It bundles the web
files straight from the repository's `web/` folder, so there is one copy to maintain.

What the app adds over the Safari version: every photo is saved automatically into an album named **GeoZipTag** in
Photos, the Delete button removes the photo from Photos too (iOS asks you to confirm), Share opens the iOS
share sheet, addresses also come from Apple's geocoder, and reports print or save as PDF.

## How it works
- `LocalServer.swift` serves the bundled files on `http://127.0.0.1:47653` (loopback only). iOS only allows the
  camera and location on secure origins, and 127.0.0.1 counts as one.
- `WebViewController.swift` injects a `window.AndroidHost` object (the page's existing host interface) and
  implements it natively.
- `project.yml` is an [XcodeGen](https://github.com/yonaskolb/XcodeGen) spec; the `.xcodeproj` is generated.

## Building
The workflow `.github/workflows/ios.yml` builds on a Mac runner on every change, starts the app in the
simulator and checks it serves its files. It produces an **unsigned** `GeoZipTag-unsigned.ipa`, published at
https://github.com/SoHum-Digital-Services/GeoZipTag/releases/download/ios-latest/GeoZipTag-unsigned.ipa On a Mac: `brew install xcodegen && cd ios && xcodegen generate && open GeoZipTag.xcodeproj`.

## Installing on an iPhone
Apple only runs signed apps, so the unsigned .ipa must be signed with an Apple ID:
- **Free Apple ID:** sideload with AltStore or Sideloadly (needs a computer; the app expires after 7 days and
  must be re-signed).
- **Apple Developer Program (99 USD/year):** sign in Xcode or add signing to the workflow, then distribute
  through TestFlight (installs over the air, valid 90 days per build) or the App Store.

## Not verified on a real device
Camera, location, saving to Photos and deleting have only been compiled and smoke-tested in the simulator
(which has no camera). Try them on a phone before relying on them.

## Launch video

See `ios/splash/README.md`: the app opens with a short native video (`LaunchSplashView.swift`) that the page dismisses when startup is done.

## Real AdMob ads on the iPhone

The build shows Google's test ads until the real IDs are set. They are not secrets (they sit inside the shipped app), but they stay out of the repository, like on Android.

1. In AdMob: **Apps → Add app → iOS**. If it is not on the App Store yet, answer "No" and name it "GeoZiptag (iPhone)". Copy the **App ID** (`ca-app-pub-…~…`).
2. In that app: **Ad units → Add ad unit → Banner**. Copy the **Ad unit ID** (`ca-app-pub-…/…`).
3. In GitHub: repository **Settings → Secrets and variables → Actions → Variables**, add `ADMOB_IOS_APP_ID` and `ADMOB_IOS_BANNER_ID`.
4. Run the "Build iOS app" workflow. Its log says "AdMob in this build: real IDs" (or "Google TEST IDs").
5. Before the app is on the App Store, AdMob serves few or no ads, and only after the account is approved. Link the App Store listing in AdMob once it exists. Do not tap your own live ads; use a test device instead.
6. App Store privacy answers must say the app uses advertising (see `docs/` or `android/play/PLAY-STORE.md` for the Android Data safety answers as a guide). The app does not ask for tracking permission, so iPhone ads are not personalised.
