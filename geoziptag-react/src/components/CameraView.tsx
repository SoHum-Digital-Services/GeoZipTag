import React from 'react';

export const CameraView: React.FC = () => (
  <main className="camera">
    <header className="camera-header">
      <h1 className="wordmark">
        <img className="brand-mark" src="/assets/app-icon.png" alt="" width={30} height={30} />
        <img
          className="brand-name"
          src="/assets/geoziptag-wordmark.svg"
          alt="GeoZiptag"
          width={1920}
          height={400}
        />
      </h1>
      <nav aria-label="App tools">
        <button className="icon-button" type="button" data-open="templates" aria-label="Stamp style">
          <svg className="icon">
            <use href="#i-layers" />
          </svg>
          <span className="visually-hidden" id="chosenTemplate">
            Satellite
          </span>
        </button>
        <button
          id="locationButton"
          className="icon-button location-button"
          type="button"
          aria-label="Location"
          data-open="locationTools"
          data-state="off"
        >
          <svg className="icon">
            <use href="#i-pin" />
          </svg>
        </button>
        <button
          id="employeeButton"
          className="icon-button employee-button"
          type="button"
          aria-label="Employee"
          data-open="employeePicker"
        >
          <svg className="icon">
            <use href="#i-person" />
          </svg>
        </button>
        <button className="icon-button" type="button" aria-label="Reports" data-open="reports">
          <svg className="icon">
            <use href="#i-report" />
          </svg>
        </button>
        <button className="icon-button" type="button" aria-label="Settings" data-open="settings">
          <svg className="icon">
            <use href="#i-settings" />
          </svg>
        </button>
      </nav>

      <div id="cameraPanel" className="camera-panel" role="group" aria-label="Camera settings" hidden>
        <button id="ratioTile" className="panel-tile" type="button">
          <svg className="icon" aria-hidden="true">
            <use href="#i-frame" />
          </svg>
          <span>Ratio</span>
          <small id="ratioValue">16:9</small>
        </button>
        <button id="gridToggle" className="panel-tile" type="button" aria-pressed="false">
          <svg className="icon" aria-hidden="true">
            <use href="#i-grid" />
          </svg>
          <span>Grid</span>
        </button>
        <button id="timerToggle" className="panel-tile" type="button" aria-label="Timer off">
          <svg className="icon" aria-hidden="true">
            <use href="#i-timer" />
          </svg>
          <span>Timer</span>
          <small id="timerLabel">Off</small>
        </button>
        <button id="tapTile" className="panel-tile" type="button">
          <svg className="icon" aria-hidden="true">
            <use href="#i-crosshair" />
          </svg>
          <span>Focus</span>
          <small id="tapValue">Tap to focus</small>
        </button>
        <button id="mirrorTile" className="panel-tile" type="button" aria-pressed="false">
          <svg className="icon" aria-hidden="true">
            <use href="#i-mirror" />
          </svg>
          <span>Mirror</span>
          <small>Front camera</small>
        </button>
        <button id="levelTile" className="panel-tile" type="button" aria-pressed="false">
          <svg className="icon" aria-hidden="true">
            <use href="#i-level" />
          </svg>
          <span>Level</span>
        </button>
        <button id="noteTile" className="panel-tile" type="button">
          <svg className="icon" aria-hidden="true">
            <use href="#i-text" />
          </svg>
          <span>Add text</span>
          <small id="noteValue">On the stamp</small>
        </button>
      </div>
    </header>

    <section className="viewfinder" aria-label="Photo viewfinder">
      <div id="idGuide" className="id-guide" aria-hidden="true" hidden>
        <span>Fit the ID card inside</span>
      </div>
      <video id="video" autoPlay muted playsInline hidden />
      <img id="result" alt="Photo with the stamp embedded" hidden />
      <video id="resultVideo" className="result-video" controls playsInline hidden />
      <canvas id="switchFrame" className="switch-frame" aria-hidden="true" hidden />
      <div id="start" className="start">
        <div className="start-mark" aria-hidden="true">
          <svg className="icon">
            <use href="#i-camera" />
          </svg>
        </div>
        <div className="start-copy">
          <h2>Proof-of-site photos</h2>
          <p>
            Every shot is stamped with the time, and with GPS on, the address and a satellite map.
          </p>
        </div>
        <div className="start-actions">
          <button id="startCamera" className="primary" type="button">
            Start camera with location
          </button>
          <button id="startWithoutLocation" className="text-button" type="button">
            Start without location
          </button>
        </div>
      </div>
      <div id="cameraGrid" className="camera-grid" aria-hidden="true" hidden />
      <div id="focusPoint" className="focus-point" aria-hidden="true" hidden />
      <div id="zoomControl" className="camera-zoom" role="group" aria-label="Zoom" hidden>
        <input id="zoomSlider" type="range" aria-label="Camera zoom" hidden disabled />
        <div id="zoomLenses" className="zoom-lenses" />
        <button id="zoomToggle" className="zoom-toggle" type="button" aria-label="Wider" hidden>
          <svg className="icon" aria-hidden="true">
            <use href="#i-zoom-in" />
          </svg>
        </button>
      </div>
      <div id="levelLine" className="level-line" aria-hidden="true" hidden />
      <div id="recordTime" className="record-time" role="timer" hidden>
        <span className="rec-dot" aria-hidden="true" />
        <span id="recordClock">00:00</span>
      </div>
      <div id="exposureControl" className="exposure-control" hidden>
        <span className="exposure-track" aria-hidden="true" />
        <span id="exposureKnob" className="exposure-knob">
          <svg className="icon" aria-hidden="true">
            <use href="#i-sun" />
          </svg>
        </span>
      </div>
      <div id="cameraCountdown" className="camera-countdown" role="status" hidden />
      <div className="swipe-handle" aria-hidden="true" />
      <div id="shutterFlash" className="shutter-flash" aria-hidden="true" />
      <div id="screenFlash" className="screen-flash" aria-hidden="true" hidden />
      <p id="status" role="status" hidden />
    </section>

    <canvas id="liveStamp" className="live-stamp" aria-hidden="true" hidden />
    <button
      id="logTap"
      className="log-tap"
      type="button"
      aria-label="Change Log in or Log out"
      aria-haspopup="true"
      hidden
    />
    <button
      id="idTap"
      className="log-tap"
      type="button"
      aria-label="Choose employee"
      aria-haspopup="dialog"
      hidden
    />
    <button
      id="mapTap"
      className="log-tap"
      type="button"
      aria-label="Open this place in Maps"
      hidden
    />
    <button
      id="noteTap"
      className="log-tap"
      type="button"
      aria-label="Edit the note on the stamp"
      hidden
    />
    <div id="sendBar" className="undo-toast send-bar" role="status" hidden>
      <span id="sendText" />
      <button id="sendNotNow" className="quiet" type="button">
        Not now
      </button>
      <button id="sendYes" type="button">
        Send
      </button>
    </div>
    <div id="undoToast" className="undo-toast" role="status" hidden>
      <span id="undoText" />
      <button id="undoButton" type="button">
        Undo
      </button>
    </div>
    <div id="sourceChoice" className="log-choice" role="group" aria-label="Photo for Week Off" hidden>
      <button type="button" data-source="live">
        Live photo
      </button>
      <button type="button" data-source="id">
        ID card
      </button>
      <button type="button" data-source="passport">
        Passport photo
      </button>
      <small>For the next photo</small>
    </div>
    <div id="logChoice" className="log-choice" role="group" aria-label="Log in or Log out" hidden>
      <button type="button" data-choose="in">
        Log in
      </button>
      <button type="button" data-choose="out">
        Log out
      </button>
      <small>For the next photo</small>
    </div>

    <div id="controls" className="controls">
      <div className="location-bar">
        <button
          type="button"
          className="location-row"
          data-open="locationTools"
          aria-label="Location"
          aria-describedby="placeLabelPreview locationStatus"
        >
          <svg className="icon" aria-hidden="true">
            <use href="#i-pin" />
          </svg>
          <span className="location-text">
            <span id="locationStatus" role="status">
              Timestamp only
            </span>
            <small id="placeLabelPreview" hidden />
          </span>
          <svg className="icon chevron" aria-hidden="true">
            <use href="#i-chevron" />
          </svg>
        </button>
        <button id="addLocationMap" className="map-location-action" type="button">
          <svg className="icon" aria-hidden="true">
            <use href="#i-plus" />
          </svg>
          Add location &amp; map
        </button>
      </div>
      <div id="gpsChoice" className="gps-choice" hidden>
        <p id="gpsHint" role="status" />
        <div className="sheet-actions">
          <button id="captureWithoutLocation" type="button">
            Timestamp only
          </button>
          <button id="captureWithLocation" className="primary" type="button">
            Enable location
          </button>
        </div>
      </div>
      <div id="styleStrip" className="style-strip" role="group" aria-label="Stamp style">
        <div id="styleTrack" className="style-track">
          <button type="button" className="style-pill" data-template="satellite" aria-pressed="true">
            Satellite
          </button>
          <button type="button" className="style-pill" data-template="attendance" aria-pressed="false">
            Attendance
          </button>
          <button type="button" className="style-pill" data-template="weekoff" aria-pressed="false">
            Week Off
          </button>
          <button type="button" className="style-pill" data-template="group" aria-pressed="false">
            Group
          </button>
          <button type="button" className="style-pill" data-template="qr" aria-pressed="false">
            QR Location
          </button>
        </div>
      </div>
      <div className="shutter-tray">
        <div className="capture-dock" aria-label="Capture controls">
          <div className="thumb-slot">
            <button
              id="lastPhotoButton"
              className="last-photo"
              type="button"
              aria-label="Last photo. None yet"
              disabled
            >
              <svg className="icon" aria-hidden="true">
                <use href="#i-image" />
              </svg>
              <img id="lastPhotoImage" alt="" hidden />
            </button>
          </div>
          <div className="dock-slot">
            <button
              id="torchToggle"
              className="dock-tool flash-button"
              type="button"
              aria-label="Flash off"
              data-flash="off"
              hidden
            >
              <svg className="icon" aria-hidden="true">
                <use href="#i-flash-off" />
              </svg>
              <span className="flash-badge" aria-hidden="true">
                A
              </span>
            </button>
          </div>
          <div className="shutter-slot">
            <button id="shutter" className="shutter" type="button" aria-label="Take photo" hidden />
          </div>
          <div className="dock-slot">
            <button
              id="cameraPanelButton"
              className="dock-tool"
              type="button"
              aria-label="Camera settings"
              aria-expanded="false"
              aria-controls="cameraPanel"
            >
              <svg className="icon" aria-hidden="true">
                <use href="#i-aperture" />
              </svg>
            </button>
          </div>
          <div className="camera-switch-slot">
            <button id="switchCamera" className="dock-tool" type="button" aria-label="Flip camera" hidden>
              <svg className="icon" aria-hidden="true">
                <use href="#i-flip" />
              </svg>
            </button>
            <button id="fallback" className="dock-tool" type="button" aria-label="Phone camera">
              <svg className="icon" aria-hidden="true">
                <use href="#i-camera" />
              </svg>
            </button>
          </div>
        </div>
        <div id="modeSwitch" className="mode-switch" role="group" aria-label="Camera mode">
          <div id="modeTrack" className="mode-track">
            <button type="button" data-mode="photo" aria-pressed="true">
              Photo
            </button>
            <button type="button" data-mode="video" aria-pressed="false">
              Video
            </button>
          </div>
        </div>
      </div>
      <input id="file" type="file" accept="image/*" capture="environment" hidden />
    </div>

    <div id="review" className="review" aria-label="Photo actions" hidden>
      <div id="adSlot" className="ad-slot" aria-hidden="true" hidden />
      <button id="retake" type="button">
        <svg className="icon" aria-hidden="true">
          <use href="#i-camera" />
        </svg>
        <span id="retakeLabel">Camera</span>
      </button>
      <a id="save" className="primary" download>
        <svg className="icon" aria-hidden="true">
          <use href="#i-download" />
        </svg>
        Save photo
      </a>
      <button id="share" type="button" hidden>
        <svg className="icon" aria-hidden="true">
          <use href="#i-share" />
        </svg>
        Share
      </button>
      <button id="deletePhoto" className="delete-photo" type="button" aria-label="Delete photo" hidden>
        <svg className="icon" aria-hidden="true">
          <use href="#i-trash" />
        </svg>
      </button>
      <a id="saveOriginal" className="secondary" download hidden>
        Also save the original, without stamp
      </a>
      <label id="sendTeamRow" className="send-team-row" hidden>
        <input id="sendTeamCheck" type="checkbox" />
        <span id="sendTeamText" />
      </label>
    </div>
    <button id="updateReady" className="update-pill" type="button" hidden>
      Update ready · tap to restart
    </button>
  </main>
);
