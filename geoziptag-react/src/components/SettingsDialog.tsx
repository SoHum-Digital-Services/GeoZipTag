import React from 'react';

export const SettingsDialog: React.FC = () => (
  <dialog id="settings" aria-labelledby="settingsTitle" autoFocus>
    <div className="sheet-head">
      <h2 id="settingsTitle">Settings</h2>
      <form method="dialog">
        <button className="sheet-done">Done</button>
      </form>
    </div>

    <section className="settings-group" aria-labelledby="settingsAttendance">
      <h3 id="settingsAttendance">Attendance</h3>
      <div className="settings-list">
        <button className="setting-row setting-link" type="button" data-open="employeesSheet">
          <svg className="icon row-icon" aria-hidden="true">
            <use href="#i-person" />
          </svg>
          <span className="row-text">
            <strong>Employee IDs</strong>
            <small id="employeeSummary">Add your ID and your team&apos;s</small>
          </span>
          <svg className="icon" aria-hidden="true">
            <use href="#i-chevron" />
          </svg>
        </button>
        <button className="setting-row setting-link" type="button" data-open="registerSheet">
          <svg className="icon row-icon" aria-hidden="true">
            <use href="#i-list" />
          </svg>
          <span className="row-text">
            <strong>Attendance register</strong>
            <small id="registerCount">Log in / log out records</small>
          </span>
          <svg className="icon" aria-hidden="true">
            <use href="#i-chevron" />
          </svg>
        </button>
        <button className="setting-row setting-link" type="button" data-open="teamSheet">
          <svg className="icon row-icon" aria-hidden="true">
            <use href="#i-cloud" />
          </svg>
          <span className="row-text">
            <strong>Shared register</strong>
            <small id="teamSummary">Send attendance to your team online</small>
          </span>
          <svg className="icon" aria-hidden="true">
            <use href="#i-chevron" />
          </svg>
        </button>
      </div>
    </section>

    <section className="settings-group" aria-labelledby="settingsCamera">
      <h3 id="settingsCamera">Camera</h3>
      <div className="settings-list">
        <div className="setting-row">
          <svg className="icon row-icon" aria-hidden="true">
            <use href="#i-frame" />
          </svg>
          <label className="row-text" htmlFor="photoShape">
            <strong>Photo size</strong>
            <small>16:9 full screen · 4:3 full sensor · 1:1 square</small>
          </label>
          <select id="photoShape" defaultValue="16:9">
            <option value="16:9">16:9</option>
            <option value="4:3">4:3</option>
            <option value="1:1">1:1</option>
          </select>
        </div>
        <div className="setting-row">
          <svg className="icon row-icon" aria-hidden="true">
            <use href="#i-sparkle" />
          </svg>
          <label className="row-text" htmlFor="photoQuality">
            <strong>Photo quality</strong>
            <small>Standard makes smaller files for sharing</small>
          </label>
          <select id="photoQuality" defaultValue="high">
            <option value="high">High (fits this phone)</option>
            <option value="full">Full size</option>
            <option value="standard">Standard</option>
          </select>
        </div>
        <p id="qualityHint" className="hint quality-hint" hidden />
        <div className="setting-row">
          <svg className="icon row-icon" aria-hidden="true">
            <use href="#i-tap" />
          </svg>
          <label className="row-text" htmlFor="tapAction">
            <strong>Tap on screen</strong>
            <small>What tapping the camera view does</small>
          </label>
          <select id="tapAction" defaultValue="focus">
            <option value="focus">Focus</option>
            <option value="capture">Take photo</option>
          </select>
        </div>
        <label id="volumeShutterRow" className="setting-row" hidden>
          <svg className="icon row-icon" aria-hidden="true">
            <use href="#i-volume" />
          </svg>
          <span className="row-text">
            <strong>Volume buttons</strong>
            <small>Press volume up or down to take a photo</small>
          </span>
          <input id="volumeShutter" className="switch" type="checkbox" />
        </label>
        <button id="settingsPhoneCamera" className="setting-row setting-link" type="button">
          <svg className="icon row-icon" aria-hidden="true">
            <use href="#i-camera" />
          </svg>
          <span className="row-text">
            <strong>Use phone camera</strong>
            <small>Open the built-in camera app instead</small>
          </span>
          <svg className="icon" aria-hidden="true">
            <use href="#i-chevron" />
          </svg>
        </button>
      </div>
    </section>

    <section className="settings-group" aria-labelledby="settingsStamp">
      <h3 id="settingsStamp">Stamp</h3>
      <div className="settings-list">
        <div className="setting-row">
          <svg className="icon row-icon" aria-hidden="true">
            <use href="#i-position" />
          </svg>
          <label className="row-text" htmlFor="stampPosition">
            <strong>Position</strong>
            <small>Where the stamp sits on the photo</small>
          </label>
          <select id="stampPosition" defaultValue="bottom">
            <option value="bottom">Bottom</option>
            <option value="top">Top</option>
          </select>
        </div>
      </div>
    </section>

    <section className="settings-group" aria-labelledby="settingsCapture">
      <h3 id="settingsCapture">After capture</h3>
      <div className="settings-list">
        <label className="setting-row">
          <svg className="icon row-icon" aria-hidden="true">
            <use href="#i-image" />
          </svg>
          <span className="row-text">
            <strong>Keep original</strong>
            <small>Also save a copy without the stamp</small>
          </span>
          <input id="keepOriginal" className="switch" type="checkbox" />
        </label>
        <label className="setting-row">
          <svg className="icon row-icon" aria-hidden="true">
            <use href="#i-image" />
          </svg>
          <span className="row-text">
            <strong>Keep photo on screen</strong>
            <small>Show each photo after you take it, until you swipe down for the next one</small>
          </span>
          <input id="reviewAfter" className="switch" type="checkbox" />
        </label>
        <label className="setting-row">
          <svg className="icon row-icon" aria-hidden="true">
            <use href="#i-share" />
          </svg>
          <span className="row-text">
            <strong>Share after each photo</strong>
            <small>Open the share sheet as soon as a photo is taken</small>
          </span>
          <input id="shareAfter" className="switch" type="checkbox" />
        </label>
        <label className="setting-row">
          <svg className="icon row-icon" aria-hidden="true">
            <use href="#i-layers" />
          </svg>
          <span className="row-text">
            <strong>Share button first</strong>
            <small>Make Share the main button in the photo view</small>
          </span>
          <input id="preferShare" className="switch" type="checkbox" />
        </label>
      </div>
    </section>

    <section className="settings-group" aria-labelledby="settingsHelp">
      <h3 id="settingsHelp">Help &amp; about</h3>
      <div className="settings-list">
        <button id="settingsTour" className="setting-row setting-link" type="button">
          <svg className="icon row-icon" aria-hidden="true">
            <use href="#i-person" />
          </svg>
          <span className="row-text">
            <strong>Tour with demo people</strong>
            <small>A 2-minute demo. Your own data stays safe</small>
          </span>
          <svg className="icon" aria-hidden="true">
            <use href="#i-chevron" />
          </svg>
        </button>
        <button className="setting-row setting-link" type="button" data-open="helpSheet">
          <svg className="icon row-icon" aria-hidden="true">
            <use href="#i-help" />
          </svg>
          <span className="row-text">
            <strong>How to use</strong>
            <small>Taking, stamping and sharing photos</small>
          </span>
          <svg className="icon" aria-hidden="true">
            <use href="#i-chevron" />
          </svg>
        </button>
        <button className="setting-row setting-link" type="button" data-open="privacySheet">
          <svg className="icon row-icon" aria-hidden="true">
            <use href="#i-shield" />
          </svg>
          <span className="row-text">
            <strong>Privacy policy</strong>
            <small>What the app uses and sends</small>
          </span>
          <svg className="icon" aria-hidden="true">
            <use href="#i-chevron" />
          </svg>
        </button>
      </div>
    </section>

    <section id="proGroup" className="settings-group" aria-labelledby="settingsPro" hidden>
      <h3 id="settingsPro">Pro</h3>
      <div className="settings-list">
        <button id="proRow" className="setting-row setting-link" type="button" data-open="redeemSheet">
          <svg className="icon row-icon" aria-hidden="true">
            <use href="#i-star" />
          </svg>
          <span className="row-text">
            <strong>Redeem code</strong>
            <small id="proSummary">Enter a code to turn ads off</small>
          </span>
          <svg className="icon" aria-hidden="true">
            <use href="#i-chevron" />
          </svg>
        </button>
      </div>
    </section>

    <section id="updatesGroup" className="settings-group" aria-labelledby="settingsUpdates" hidden>
      <h3 id="settingsUpdates">App updates</h3>
      <div className="settings-list">
        <button id="checkUpdates" className="setting-row setting-link" type="button">
          <svg className="icon row-icon" aria-hidden="true">
            <use href="#i-download" />
          </svg>
          <span className="row-text">
            <strong>Check for updates</strong>
            <small id="updateStatus">Updates download in the background.</small>
          </span>
          <svg className="icon" aria-hidden="true">
            <use href="#i-retake" />
          </svg>
        </button>
        <label id="previewRow" className="setting-row" hidden>
          <svg className="icon row-icon" aria-hidden="true">
            <use href="#i-download" />
          </svg>
          <span className="row-text">
            <strong>Preview versions</strong>
            <small id="previewHint">Try the newest changes before they go live</small>
          </span>
          <input id="previewChannel" className="switch" type="checkbox" />
        </label>
      </div>
    </section>

    <p id="appVersion" className="app-version">
      GeoZiptag
    </p>
    <p className="app-version built-by">
      <a href="https://geoziptag.sohum.cc" target="_blank" rel="noopener">
        Built by SoHum Digital Services
      </a>
    </p>
    <p id="photoTimings" className="app-version" hidden />
  </dialog>
);
