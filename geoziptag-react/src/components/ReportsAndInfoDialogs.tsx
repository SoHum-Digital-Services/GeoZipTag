import React from 'react';

export const ReportsAndInfoDialogs: React.FC = () => (
  <>
    <dialog id="helpSheet" className="info-sheet" aria-labelledby="helpTitle" autoFocus>
      <div className="sheet-head">
        <h2 id="helpTitle">How to use</h2>
        <form method="dialog">
          <button className="sheet-done">Done</button>
        </form>
      </div>
      <div className="info-text">
        <h3>Take a stamped photo</h3>
        <p>
          Point the camera and press the shutter. The photo is stamped with the place, address,
          satellite map, coordinates, date and time, and saved straight away.
        </p>
        <h3>Choose a stamp</h3>
        <p>
          <strong>Satellite</strong> adds the map, address and GPS. <strong>Date &amp; time</strong>{' '}
          stamps only the time, with no location. <strong>QR code</strong> adds a code that opens
          the spot in a map.
        </p>
        <h3>Location</h3>
        <p>
          The pin button at the top shows the GPS status. Wait for the green dot for the most
          accurate address, or set a location by hand.
        </p>
        <h3>Camera</h3>
        <p>
          Tap the screen to focus, pinch or use .5 / 1 / 2 to zoom, and use the buttons at the top
          for the grid, timer and torch. Photo size and quality are in Settings.
        </p>
        <h3>Your photos</h3>
        <p>
          Tap the thumbnail beside the shutter to open the last photo, share it, or delete it.
          Swipe down to go back to the camera.
        </p>
        <h3>Attendance</h3>
        <p>
          Add your employee ID (and your team&apos;s) in Settings &gt; Employee IDs, by typing them
          or importing a text, CSV or PDF list. Every photo then shows the ID with Log in or Log
          out. Tap the ID button at the top to roll to someone else&apos;s ID or switch between Log
          in and Log out. Settings &gt; Attendance register lists every entry and exports a CSV for
          Excel.
        </p>
        <h3>Shared register</h3>
        <p>
          In Settings &gt; Shared register a manager starts a team (a name and a 6-digit PIN) and
          gets a team code. Everyone else enters that code on their phone. Attendance photos are
          then sent to the team&apos;s online register, with a small copy of the photo, and wait on
          the phone while it is offline. The manager opens the register with the PIN to see
          everyone&apos;s entries and export them.
        </p>
        <h3>Reports</h3>
        <p>
          The report button at the top turns a photo, or a before-and-after pair, into a PDF with
          your company logo and notes.
        </p>
      </div>
    </dialog>

    <dialog id="redeemSheet" aria-labelledby="redeemTitle" autoFocus>
      <div className="sheet-head">
        <h2 id="redeemTitle">Redeem code</h2>
        <form method="dialog">
          <button className="sheet-done">Done</button>
        </form>
      </div>
      <form id="redeemForm" className="settings-group" autoComplete="off">
        <p className="hint">
          Have a Pro code or trial code from SoHum? Enter it to turn off the banner ad. The camera
          and everything else work the same with or without it.
        </p>
        <label className="field">
          <span>Code</span>
          <input
            id="redeemCode"
            type="text"
            maxLength={40}
            autoCapitalize="characters"
            autoComplete="off"
            spellCheck={false}
            placeholder="e.g. HQ7K-M2WD"
          />
        </label>
        <div className="sheet-actions stacked">
          <button id="redeemButton" className="primary" type="submit">
            Redeem
          </button>
        </div>
        <p id="redeemStatus" className="hint" role="status" />
      </form>
    </dialog>

    <dialog id="privacySheet" className="info-sheet" aria-labelledby="privacyTitle" autoFocus>
      <div className="sheet-head">
        <h2 id="privacyTitle">Privacy policy</h2>
        <form method="dialog">
          <button className="sheet-done">Done</button>
        </form>
      </div>
      <div className="info-text">
        <p>
          GeoZiptag by SoHum Digital Services has no accounts and does not track you. Your photos
          stay on your phone.
        </p>
        <h3>Camera, microphone and photos</h3>
        <p>
          The camera is used only to take your photos and videos, and the microphone only for the
          sound of videos you record. They are saved on your phone, in the app&apos;s own album or
          folder (named GeoZipTag), and are shared only when you choose to share them.
        </p>
        <h3>Location</h3>
        <p>
          Your location is used, only while the app is open, to write the place, address and
          coordinates on your photos. To find the address and satellite map, the coordinates are
          sent to these services: Photon (komoot), Nominatim (OpenStreetMap), Esri satellite
          imagery, and your phone&apos;s own address lookup (Apple or Google). They receive only the
          coordinates, never your photos.
        </p>
        <h3>Attendance</h3>
        <p>
          Employee IDs and the attendance register stay on your phone. Only if you join a team, each
          entry (ID, name, log in or out, time, place and a small copy of the photo) is also sent to
          that team&apos;s shared register, which only the manager PIN can open. Leave the team to
          stop.
        </p>
        <h3>Ads</h3>
        <p>
          The Android and iPhone apps show a small banner ad from Google AdMob in the photo view,
          never on the camera screen. Google may use your phone&apos;s advertising ID to show it.
          Your photos, location and attendance are never shared with the ad network.
        </p>
        <h3>Pro codes</h3>
        <p>
          If you redeem a Pro or trial code, the app makes a random install ID (not your name,
          phone, location, advertising ID or contact detail) and sends it to SoHum with the code
          you typed, and about once a day to check that your Pro is still on. SoHum keeps the code
          you redeemed and when, nothing else. A valid code or Pro plan only turns the banner ad
          off.
        </p>
        <h3>Reports</h3>
        <p>Reports, logos and notes are made on your phone and are not uploaded anywhere.</p>
        <h3>Updates</h3>
        <p>The app checks GitHub Pages for signed updates. This request contains no personal information.</p>
        <p>
          <a
            href="https://sohum-digital-services.github.io/GeoZipTag/privacy.html"
            target="_blank"
            rel="noopener"
          >
            Full privacy policy
          </a>
        </p>
      </div>
    </dialog>

    <dialog id="reports" aria-labelledby="reportsTitle" autoFocus>
      <div className="sheet-head">
        <h2 id="reportsTitle">Create report</h2>
        <form method="dialog">
          <button className="sheet-done">Done</button>
        </form>
      </div>
      <form id="reportForm">
        <label className="file-drop logo-drop" htmlFor="reportLogo">
          <svg className="icon" aria-hidden="true">
            <use href="#i-image" />
          </svg>
          <span>
            <strong>Company logo</strong>
            <small id="reportLogoHint">Optional · PNG, JPG or SVG</small>
          </span>
          <img id="reportLogoPreview" alt="Company logo preview" hidden />
        </label>
        <input
          id="reportLogo"
          className="logo-input"
          type="file"
          accept="image/png,image/jpeg,image/webp,image/svg+xml"
        />
        <button id="removeReportLogo" className="text-button remove-logo" type="button" hidden>
          Remove logo
        </button>
        <label htmlFor="reportType">Report type</label>
        <select id="reportType" defaultValue="photo">
          <option value="photo">Single photo</option>
          <option value="comparison">Before and after</option>
        </select>
        <div id="reportPhotoFields">
          <p id="reportSource" className="hint" />
          <label className="file-drop" htmlFor="reportPhoto">
            <svg className="icon" aria-hidden="true">
              <use href="#i-image" />
            </svg>
            <span>
              <strong>Choose a different photo</strong>
              <small>Optional</small>
            </span>
          </label>
          <input id="reportPhoto" className="file-input" type="file" accept="image/*" />
        </div>
        <div id="reportCompareFields" hidden>
          <div className="field-pair">
            <div>
              <label className="file-drop" htmlFor="beforePhoto">
                <svg className="icon" aria-hidden="true">
                  <use href="#i-image" />
                </svg>
                <span>
                  <strong>Before</strong>
                  <small>Choose photo</small>
                </span>
              </label>
              <input id="beforePhoto" className="file-input" type="file" accept="image/*" />
            </div>
            <div>
              <label className="file-drop" htmlFor="afterPhoto">
                <svg className="icon" aria-hidden="true">
                  <use href="#i-image" />
                </svg>
                <span>
                  <strong>After</strong>
                  <small>Choose photo</small>
                </span>
              </label>
              <input id="afterPhoto" className="file-input" type="file" accept="image/*" />
            </div>
          </div>
        </div>
        <details className="disclosure report-details">
          <summary>
            <svg className="icon" aria-hidden="true">
              <use href="#i-report" />
            </svg>
            Project details and notes
          </summary>
          <div className="field-pair">
            <div>
              <label htmlFor="reportCompany">Company</label>
              <input id="reportCompany" maxLength={120} />
            </div>
            <div>
              <label htmlFor="reportProject">Project</label>
              <input id="reportProject" maxLength={120} />
            </div>
          </div>
          <label htmlFor="reportLocation">Location</label>
          <input id="reportLocation" maxLength={180} />
          <label htmlFor="reportNote">Notes</label>
          <textarea id="reportNote" rows={3} />
        </details>
        <p id="reportStatus" role="status" className="hint" />
        <div className="sheet-actions stacked">
          <button id="printReport" type="submit" className="primary">
            Print or save as PDF
          </button>
        </div>
      </form>
    </dialog>

    <dialog id="deleteConfirm" aria-labelledby="deleteTitle" autoFocus>
      <div className="sheet-head">
        <h2 id="deleteTitle">Delete this photo?</h2>
      </div>
      <p id="deleteText" className="hint" />
      <div className="sheet-actions stacked">
        <button id="confirmDelete" className="danger" type="button">
          Delete photo
        </button>
        <button id="cancelDelete" className="text-button" type="button">
          Cancel
        </button>
      </div>
    </dialog>

    <article id="reportDocument" aria-hidden="true" />
  </>
);
