import React from 'react';

export const LocationAndTemplateDialogs: React.FC = () => (
  <>
    <dialog id="locationTools" aria-labelledby="locationTitle" autoFocus>
      <div className="sheet-head">
        <h2 id="locationTitle">Location</h2>
        <form method="dialog">
          <button className="sheet-done">Done</button>
        </form>
      </div>
      <div className="status-card">
        <span className="status-icon" aria-hidden="true">
          <svg className="icon">
            <use href="#i-crosshair" />
          </svg>
        </span>
        <div>
          <strong>Current source</strong>
          <p id="locationSheetStatus" className="sheet-status" role="status">
            Timestamp only
          </p>
        </div>
      </div>
      <div className="location-actions">
        <button id="location" className="primary" type="button" aria-pressed="false">
          Enable location
        </button>
        <button type="button" data-open="manual">
          Set pin manually
        </button>
      </div>
      <label htmlFor="placeLabel">
        Place label <small>Optional</small>
      </label>
      <input id="placeLabel" type="text" maxLength={90} placeholder="e.g. Site entrance, Block B" />
      <p className="hint">
        Shown as the heading on photos taken in this session. GPS coordinates are still recorded.
      </p>
      <label htmlFor="stampNote">
        Note <small>Optional</small>
      </label>
      <input id="stampNote" type="text" maxLength={80} placeholder="e.g. Foundation inspection, Block B" />
      <p className="hint">Added as the last line of the stamp on photos taken in this session.</p>
      <details className="disclosure">
        <summary>
          <svg className="icon" aria-hidden="true">
            <use href="#i-shield" />
          </svg>
          How location is used
        </summary>
        <p className="privacy">
          Your coordinates are sent to Photon and OpenStreetMap&apos;s Nominatim to look up the
          address, and to Esri for satellite imagery. In the Android app, the phone&apos;s built-in
          address service is also asked. Photos stay on this device until you save or share them.
          Address data ©{' '}
          <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">
            OpenStreetMap contributors
          </a>
          .
        </p>
      </details>
    </dialog>

    <dialog id="templates" aria-labelledby="templateTitle" autoFocus>
      <div className="sheet-head">
        <h2 id="templateTitle">Stamp style</h2>
        <form method="dialog">
          <button className="sheet-done">Done</button>
        </form>
      </div>
      <canvas id="templatePreview" width={460} height={238} aria-label="Example photo stamp" />
      <fieldset className="template-options" aria-label="Choose a stamp">
        <label>
          <input type="radio" name="template" value="satellite" />
          <svg className="icon" aria-hidden="true">
            <use href="#i-globe" />
          </svg>
          <span>
            <strong>Satellite</strong>
            <small>Map, address, GPS</small>
          </span>
        </label>
        <label>
          <input type="radio" name="template" value="attendance" />
          <svg className="icon" aria-hidden="true">
            <use href="#i-person" />
          </svg>
          <span>
            <strong>Attendance</strong>
            <small>Employee ID, log in/out, time and place</small>
          </span>
        </label>
        <label>
          <input type="radio" name="template" value="weekoff" />
          <svg className="icon" aria-hidden="true">
            <use href="#i-person" />
          </svg>
          <span>
            <strong>Week Off</strong>
            <small>Employee ID, WEEK OFF badge, no GPS</small>
          </span>
        </label>
        <label>
          <input type="radio" name="template" value="group" />
          <svg className="icon" aria-hidden="true">
            <use href="#i-person" />
          </svg>
          <span>
            <strong>Group</strong>
            <small>Several people in one photo, with a list under the card</small>
          </span>
        </label>
        <label>
          <input type="radio" name="template" value="qr" />
          <svg className="icon" aria-hidden="true">
            <use href="#i-qr" />
          </svg>
          <span>
            <strong>QR location</strong>
            <small>Scannable map link</small>
          </span>
        </label>
      </fieldset>
      <p className="hint">Preview uses sample data. Stamp position is in Settings.</p>
    </dialog>

    <dialog id="manual" aria-labelledby="manualTitle" autoFocus>
      <div className="sheet-head">
        <button
          type="button"
          className="sheet-back"
          data-open="locationTools"
          aria-label="Back to location"
        >
          <svg className="icon" aria-hidden="true">
            <use href="#i-back" />
          </svg>
        </button>
        <h2 id="manualTitle">Set pin manually</h2>
      </div>
      <form id="manualForm">
        <label htmlFor="manualName">
          Place name <small>Optional</small>
        </label>
        <input id="manualName" type="text" maxLength={100} placeholder="e.g. Project site" />
        <div className="field-pair">
          <div>
            <label htmlFor="manualLat">Latitude</label>
            <input
              id="manualLat"
              type="number"
              inputMode="decimal"
              min={-90}
              max={90}
              step="any"
              placeholder="17.385044"
              required
            />
          </div>
          <div>
            <label htmlFor="manualLon">Longitude</label>
            <input
              id="manualLon"
              type="number"
              inputMode="decimal"
              min={-180}
              max={180}
              step="any"
              placeholder="78.486671"
              required
            />
          </div>
        </div>
        <div className="button-pair">
          <button id="copyGps" type="button">
            <svg className="icon" aria-hidden="true">
              <use href="#i-crosshair" />
            </svg>
            Use my GPS
          </button>
          <button id="loadPinMap" type="button">
            <svg className="icon" aria-hidden="true">
              <use href="#i-globe" />
            </svg>
            Preview on map
          </button>
        </div>
        <div id="pinView" className="pin-view" hidden>
          <canvas
            id="pinMap"
            width={256}
            height={256}
            aria-label="Map preview. Tap to adjust the pin. You can also edit the coordinates above."
          />
          <p>Imagery: Esri, Vantor, Earthstar Geographics, and the GIS User Community</p>
        </div>
        <p id="pinStatus" className="hint" role="status">
          Enter coordinates or use a GPS fix, then preview the pin.
        </p>
        <div className="sheet-actions stacked">
          <button className="primary" type="submit">
            Use this location
          </button>
          <button id="clearManual" className="text-button" type="button">
            Switch back to device GPS
          </button>
        </div>
      </form>
    </dialog>
  </>
);
