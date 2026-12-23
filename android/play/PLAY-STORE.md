# Publishing GeoZiptag on Google Play

Everything to copy into Play Console. The app is published by **SoHum Digital Services**.

| | |
|---|---|
| Package name (permanent) | `cc.sohum.geoziptag` |
| Upload file | `GeoZipTag.aab`, built with `android/build-aab.sh` |
| Version | 1.31 (version code 32, built with the real AdMob IDs) |
| Privacy policy URL | https://sohum-digital-services.github.io/GeoZipTag/privacy.html |
| Website | https://geoziptag.com |
| Icon (512 × 512) | `play-icon-512.png` |
| Feature graphic (1024 × 500) | `feature-graphic.png` |

## 1. Create the developer account (one time)

1. Go to https://play.google.com/console/signup and sign in with the Google account SoHum will own the app with.
2. Choose the account type:
   - **Organization** (recommended for SoHum Digital Services): needs a free D-U-N-S number for the company
     (request it at https://www.dnb.com/duns/get-a-duns.html; it takes a few days). Organization accounts
     can publish to everyone straight away.
   - **Personal**: faster to open, but Google requires a **closed test with at least 12 testers for
     14 days in a row** before the app can go to production.
3. Developer name: **SoHum Digital Services**. Website: **https://geoziptag.com** (the account was set up with the old address, `https://geoziptag.sohum.cc`, and may still show it: see `docs/DOMAINS_AND_EMAIL.md`, Store listings).
4. Pay the one-time US$25 fee and finish identity verification (ID card, and for Organization the D-U-N-S
   details). Google also asks you to verify a contact phone and email, and to sign in to the Play Console
   app on an Android phone.

### Where the developer account stands (30 Nov 2026)

- **D-U-N-S: created** for SOHUM DIGITAL SERVICES by Dun & Bradstreet (verified through the national registry).
  The number is **not written in this repository** (it is public); the owner keeps it with the D&B email
  sent to info@sohum.cc, and types it into the Apple and Google forms.
- **Open: wrong state in D&B's record.** D&B shows the village in "Andhra Pradesh"; the address is in
  Telangana (Nalgonda 508254). Ask D&B to correct it before applying as an Organization, because the stores
  compare the address with the D-U-N-S record. Apple also needs a few days before it can look the number up.
- **For now:** the app goes to Play internal testing from a **Personal** account, developer name **SoHum**,
  contact email info@sohum.cc. Moving the app to an Organization account later is a separate step
  (Google's app transfer), and the developer name can then change to the full company name.

## 2. Create the app

Play Console → **Create app**:

- App name: **GeoZiptag by SoHum**
- Default language: **English (India) – en-IN**
- App or game: **App** · Free or paid: **Free**
- Tick the declarations and **Create app**.

## 3. Upload the bundle

Testing → **Internal testing** (or **Closed testing** for a Personal account) → Create new release:

- Play App Signing: keep **"Use Google-generated key"** (Google keeps the real signing key; ours is only the
  *upload key*, and Google can reset it if it is ever lost).
- Upload `GeoZipTag.aab`. Release name: `1.31`. Release notes (the Production release before this was 1.29, code 30, so they cover 1.30 and 1.31):
  ```
  <en-IN>
  • Sections are now yours: a new install starts with none, so add and name your own. Unused sample sections from earlier versions are removed; any you renamed or used stay.
  • Satellite photos no longer wait long for GPS. Attendance, Group and QR photos still need a fresh, precise location.
  </en-IN>
  ```
  (Earlier release, 1.27: `Faster photo stamping on Android, group photos, sections and sub-sections, a choice of when attendance is sent to the team, photos taken live only, and a tour with demo people in Settings.`)
  (For the very first release use: `First release: GPS map stamps, photo attendance with employee IDs, video, and a shared team register.`)
- Add testers (email list), save, **Review release → Start rollout**.

A phone that already has a test APK installed (signed with a different key) cannot be updated from Play: Android refuses the
install, and uninstalling first deletes the employees and registers stored inside the app. Use other phones for the Play build,
or export what you need before switching.

When testing is done: **Production → Create new release → Add from library** (pick the same bundle) and roll out.

## 4. Store listing

Grow → Store presence → **Main store listing**

**App name** (30 max)
```
GeoZiptag by SoHum
```

**Short description** (80 max)
```
GPS map stamp camera with photo attendance log in and log out for teams
```

**Full description**
```
GeoZiptag stamps every photo with where and when it was taken: the place, full address, GPS coordinates, a satellite map, date and time. Made for field work, site visits, inspections and staff attendance.

GPS MAP STAMP
• Place name, address, latitude and longitude, and a satellite map on every photo
• Indian date format, your time zone, and an optional note
• Three stamp styles: Satellite (general), Attendance, and QR code
• Photo sizes 16:9, 4:3 and 1:1

PHOTO ATTENDANCE
• Log in and log out with a photo: the Attendance stamp shows the employee ID, name, LOG IN or LOG OUT, time and place
• Your own employee ID is stamped by default; pick any colleague in one touch from a rolling ID wheel
• Add employee IDs by typing, or import them in bulk from a text, CSV or PDF file
• Attendance register on the phone, exported as a CSV file for Excel or Google Sheets

SHARED TEAM REGISTER (optional)
• Create a team and share its code; every phone that joins sends its log in and log out entries to one register
• The owner and each manager open the register with their own PIN to see who logged in, when, where, with a small proof photo

CAMERA
• Native camera with good low-light quality
• Zoom lenses, flash Auto/On/Off, brightness, focus, timer, grid and level
• Photo and video modes; videos carry the stamp too
• Volume button shutter

PRIVATE BY DESIGN
• No account needed, and we don't track you
• Only one small banner ad, in the photo view, never on the camera
• Photos stay on your phone until you share them
• Location is used only while the app is open

GeoZiptag is made by SoHum Digital Services.
```

**Graphics**
- App icon: `play-icon-512.png`
- Feature graphic: `feature-graphic.png`
- Phone screenshots: 4 to 8 screenshots taken on the phone (portrait). Good ones:
  1. Live camera with the Attendance stamp
  2. A finished photo with the Satellite stamp
  3. The employee ID wheel (Log in / Log out)
  4. The attendance register
  5. Settings
  6. A video with the stamp

**Category**: Photography · **Tags**: Camera, Photography, Productivity
**Contact details**: email (required; shown publicly) support@geoziptag.com, website https://geoziptag.com

## 5. App content (Policy → App content)

| Section | Answer |
|---|---|
| Privacy policy | https://sohum-digital-services.github.io/GeoZipTag/privacy.html |
| Ads | **Yes**, the app contains ads (one AdMob banner in the photo view) |
| App access | All functionality is available without special access |
| Content rating | Questionnaire category **Utility, Productivity, Communication or other**; answer **No** to everything. Expected rating: Everyone / 3+ |
| Target audience | **18 and over** only |
| News app | No |
| Government app | No |
| Financial features | None |
| Health | None |
| Data safety | See below |

### Data safety

**Does your app collect or share any of the required user data types?** Yes
**Is all of the user data encrypted in transit?** Yes
**Do you provide a way for users to request that their data is deleted?** Yes (privacy policy, "Deleting your data")

Data types to declare as **Collected** (not shared). For each one: *Processed ephemerally: No*,
*Collection is optional* (users choose to join a team or to make a property link), *Purpose: App functionality*.
Only the shared team register and property links send these to our server; everything else stays on the phone and is not
"collected" in Google's sense.

| Category | Data type | Why |
|---|---|---|
| Location | Precise location | Coordinates of attendance entries in the team register; the place of a property link |
| Personal info | Name | Employee name in the team register |
| Personal info | User IDs | Employee ID in the team register |
| Photos and videos | Photos | Small proof photo in the team register; the photos chosen for a property link |

Property links (not live yet, see STATUS.md): before they go live, check these answers in Play Console, and redo the content
rating questions, since people can now show photos to others through a page we host.

Manager PINs (not live yet, see STATUS.md): when they go live, *Name* and *User IDs* also cover the name and manager ID of
each manager, and *App activity, App interactions* is also **Collected** for *App functionality* and *Fraud prevention,
security and compliance*: the record of who opened or exported a team register. Check these in Play Console before launch.

**Ads (Google AdMob):** also declare, as **Collected and Shared**, purpose *Advertising or marketing*,
*not optional*:

| Category | Data type | Why |
|---|---|---|
| Device or other IDs | Device or other IDs | The advertising ID, used by AdMob to show and measure the banner |
| App activity | App interactions | Ad views and taps, measured by AdMob |

Location coordinates are also sent to address and map services (Photon, Nominatim, Esri) to look up the
address. Google treats this as data sent to a service provider on your behalf, which is not "sharing", so
nothing goes under **Shared**.

## Ads after the stores

Until the apps are live in the stores, every build shows Google's **test** banner (safe to tap, earns nothing).
Once the Play Store and App Store listings exist:

1. In AdMob (Babitha's account) add the app **linked to its store listing**, and create one banner ad unit per app.
2. Android: build with `ADMOB_APP_ID` and `ADMOB_BANNER_ID` set to the real IDs (see "Building a new version").
3. iPhone: put the real IDs in `ios/project.yml` (`GADApplicationIdentifier` and `GeoZipTagBannerAdUnit`).
4. Register your own phones as AdMob test devices, and never tap your own live ads.

The banner stays in the photo view only. Nothing is shown on the splash screen or the camera screen.

## 6. Building a new version

1. Raise `versionCode` (and `versionName`) in `android/app/build.gradle`.
   Play rejects a bundle whose version code it has already seen.
2. Build (standard Gradle; the wrapper downloads Gradle itself):
   ```
   export ANDROID_HOME=.../android-sdk                 # or sdk.dir in android/local.properties
   export GEOSTAMP_UPLOAD_KEYSTORE=.../sohum-upload-key.p12
   export GEOSTAMP_UPLOAD_PASSWORD_FILE=.../upload-password.txt
   export ADMOB_APP_ID=ca-app-pub-XXXXXXXXXXXXXXXX~XXXXXXXXXX     # real AdMob IDs; without these the
   export ADMOB_BANNER_ID=ca-app-pub-XXXXXXXXXXXXXXXX/XXXXXXXXXX  # build shows Google's test ads
   bash android/build-aab.sh
   ```
3. Upload the new `GeoZipTag.aab` as a new release.

Changes to the app's screens (camera.js, style.css, index.html) still reach phones through the built-in
signed web update, also for the Play Store version. Google allows this because it is JavaScript running in a
WebView, not new native code.

**Keep the upload key (`sohum-upload-key.p12`) and its password safe and out of git.** If it is lost, ask
Google for an upload key reset in Play Console → Setup → App signing.
