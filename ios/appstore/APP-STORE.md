# Publishing GeoZiptag on the App Store

Everything to copy into App Store Connect. Written 2026-12-07 as a **draft**: nothing here has been entered
into App Store Connect yet, and nothing was checked against Apple's current forms (the pages need a login).
The app is published by **SoHum Digital Services**. Wording follows `android/play/PLAY-STORE.md`.

| | |
|---|---|
| Bundle ID (permanent) | `cc.sohum.geoziptag` |
| SKU (your own label, never shown) | `geoziptag-ios` |
| Version in the project | 1.25 (build 26) in `ios/project.yml`; raise the build number for every upload |
| Privacy policy URL | https://sohum-digital-services.github.io/GeoZipTag/privacy.html |
| Support URL (required) | https://geoziptag.sohum.cc/contact/ |
| Marketing URL | https://geoziptag.sohum.cc |
| Copyright | 2026 SoHum Digital Services |
| Price | Free, with one banner ad (Google AdMob) |

## 0. What has to exist first

1. **Apple Developer Program** (99 USD a year), enrolled as an **Organization** (SoHum Digital Services). Apple looks
   up the D-U-N-S number and compares the legal name and address. D&B still shows the village in the wrong state
   (see PLAY-STORE.md, "Where the developer account stands"); fix that first or enrolment can stall.
   Only the **Account Holder** can accept the agreements. Free Apple IDs cannot use App Store Connect.
2. **Paid Applications Agreement** is not needed for a free app.
3. A **signed build**. CI only produces an unsigned `.ipa` (see `ios/README.md`). Uploading needs a distribution
   certificate and provisioning profile, or Xcode "Automatically manage signing" with the team. Not set up yet.

## 1. Register the bundle ID

developer.apple.com → Certificates, Identifiers & Profiles → **Identifiers → +** → App IDs → App →
Description `GeoZiptag`, **Explicit** bundle ID `cc.sohum.geoziptag`. No extra capabilities are needed.

## 2. Create the app record

appstoreconnect.apple.com → Apps → **+ → New App**

- Platforms: **iOS** · Name: **GeoZiptag by SoHum** (must be unique on the whole App Store; if taken, try
  `GeoZiptag: GPS Photo Stamp`) · Primary language: **English (U.K.)** or **English (U.S.)** (check the list; there is
  no guarantee it has an India variant) · Bundle ID: `cc.sohum.geoziptag` · SKU: `geoziptag-ios` · User access: **Full access**.

## 3. App Information

| Field | Value |
|---|---|
| Subtitle (30 max, 28 used) | `GPS photo stamp & attendance` |
| Category | Primary **Photo & Video**, secondary **Productivity** (or Business) |
| Content rights | Does not contain third-party content that needs rights |
| Age rating | Answer **No / None** to every question. Expected: **4+** |

## 4. Version page (1.25 or later)

**Promotional text** (170 max, 117 used; can be changed any time without a new build)
```
Every photo shows where and when it was taken. Click. Tag. Share. Photo attendance for teams, with no account needed.
```

**Keywords** (100 max, 94 used, comma separated, no spaces)
```
gps camera,photo stamp,geotag,attendance,timestamp,location,map,field work,inspection,register
```

**Description** (4000 max)
```
GeoZiptag stamps every photo with where and when it was taken: the place, full address, GPS coordinates, a satellite map, date and time. Made for field work, site visits, inspections and staff attendance.

GPS MAP STAMP
• Place name, address, latitude and longitude, and a satellite map on every photo
• Indian date format, your time zone, and an optional note
• Stamp styles for general use, attendance, group photos and QR codes
• Photo sizes 16:9, 4:3 and 1:1

PHOTO ATTENDANCE
• Log in and log out with a photo: the Attendance stamp shows the employee ID, name, LOG IN or LOG OUT, time and place
• Your own employee ID is stamped by default; pick any colleague with one touch
• Group photos: one photo for several people, each with their own register row
• Add employee IDs by typing, or import them from a text, CSV or PDF file
• Attendance photos are taken live with the camera. They cannot be picked from the gallery
• Attendance register on the phone, exported as a CSV file for Excel or Google Sheets

SHARED TEAM REGISTER (optional)
• Create a team and share its code; phones that join send their log in and log out entries to one register
• The manager opens the register with a PIN to see who logged in, when, where, with a small proof photo

CAMERA
• Photo and video modes; videos carry the stamp too
• Zoom, flash, brightness, focus, timer, grid and level

PRIVATE BY DESIGN
• No account needed. We run no analytics of our own and we do not track you
• One small banner ad (Google AdMob) appears in the photo view, never on the camera
• Photos stay on your phone until you share them
• Location is used only while the app is open

GeoZiptag is made by SoHum Digital Services.
```

**What's new (first version)**
```
First release of GeoZiptag for iPhone.
```

## 5. App Privacy ("nutrition label") and tracking

App Store Connect → App Privacy. These answers follow the Android Data safety answers. **Owner decision: check each row
against Google's current AdMob data disclosure page for iOS before saving** (it could not be opened from the cloud
session), and re-check them whenever an SDK is added.

**Do you or third-party partners collect data from this app?** Yes.

| Data type | Where from | Linked to the user | Used to track you | Purpose |
|---|---|---|---|---|
| Contact Info: Name | Team register (optional) | Yes | No | App Functionality |
| Identifiers: User ID | Employee ID in the team register (optional) | Yes | No | App Functionality |
| Photos or Videos | Small proof photo in the team register (optional) | Yes | No | App Functionality |
| Location: Precise Location | Entry place in the team register (optional) | Yes | No | App Functionality |
| Identifiers: Device ID | Google AdMob | No | No | Third-Party Advertising |
| Usage Data: Product Interaction, Advertising Data | Google AdMob | No | No | Third-Party Advertising |

Add Google's recommended extras (for example Diagnostics and coarse location) only if its disclosure page says the
SDK collects them. **Tracking**: the app has no App Tracking Transparency prompt and never reads the advertising
identifier for tracking, so answer **No** to tracking. If a prompt is added later, this changes
(`NSUserTrackingUsageDescription` and a new label).

## 6. App Review Information

- Sign-in required: **No**. Nothing needs a demo account.
- Contact: name, phone and info@sohum.cc (the reviewer may call).
- Notes:
```
GeoZiptag has no accounts. All features work without signing in.
Allow the camera and While Using location. For a quick look at the attendance features without moving around, open Settings and turn on "Tour with demo people". The tour uses demo employees and a demo location and turns itself off afterwards.
The team register is optional and needs a team code and PIN, which a reviewer does not need.
One Google AdMob banner appears in the photo view only.
```

Export compliance: `ITSAppUsesNonExemptEncryption` is already `false` in the project (only standard HTTPS).

## 7. Screenshots

Apple needs at least one set for a **6.9-inch iPhone**: 1320 × 2868 px (or 1290 × 2796), 3 to 10 images,
PNG or JPEG, no transparency. The five marketing cards in `design/marketing` and the Play shots (1080 × 1920)
**do not fit**; they must be re-rendered at 1320 × 2868. iPad is not needed (`TARGETED_DEVICE_FAMILY: "1"`, iPhone only).

## 8. Upload and submit

1. Set up signing, raise `CURRENT_PROJECT_VERSION`, and build an archive (Xcode, or CI with a certificate stored as
   repository secrets). Upload with Xcode Organizer or `xcrun altool` / Transporter.
2. In App Store Connect → TestFlight, test the build on a real iPhone first.
3. On the version page choose the build, answer the export question, then **Add for Review → Submit**.
4. After approval: in AdMob, link the app to its App Store listing (AdMob → Apps → the iPhone app → Add store).
