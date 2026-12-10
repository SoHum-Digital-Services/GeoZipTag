import React from 'react';

export const AttendanceHubDialogs: React.FC = () => (
  <>
    <dialog id="attendanceHub" className="hub" aria-label="Attendance">
      <header className="hub-head">
        <button id="hubClose" className="round-btn" type="button" aria-label="Close">
          <svg className="icon" aria-hidden="true">
            <use href="#i-x" />
          </svg>
        </button>
        <span id="hubSmallTitle" className="hub-small" aria-hidden="true">
          Employees
        </span>
        <div className="hub-actions">
          <button id="hubEdit" className="pill-btn" type="button">
            Edit
          </button>
          <button id="hubAdd" className="round-btn" type="button" aria-label="Add">
            <svg className="icon" aria-hidden="true">
              <use href="#i-plus-sm" />
            </svg>
          </button>
        </div>
      </header>
      <div id="hubScroll" className="hub-scroll">
        <div className="hub-hero">
          <h1 id="hubTitle" className="hub-title">
            Employees
          </h1>
          <p id="hubSubtitle" className="hub-subtitle" />
          <div id="hubStats" className="hub-stats" />
        </div>
        <div id="hubSections" className="section-chips" role="group" aria-label="Sections" hidden />
        <section id="hubEmployees" className="hub-page">
          <label id="hubSearchRow" className="hub-search" hidden>
            <svg className="icon" aria-hidden="true">
              <use href="#i-search" />
            </svg>
            <input
              id="hubSearch"
              type="search"
              placeholder="Search ID or name"
              autoComplete="off"
              autoCapitalize="characters"
              spellCheck={false}
              aria-label="Search employees"
            />
          </label>
          <div id="hubEmpList" />
          <div className="sheet-actions emp-actions">
            <label className="file-button" htmlFor="employeeFile">
              Import file
            </label>
            <input
              id="employeeFile"
              className="logo-input"
              type="file"
              accept=".txt,.csv,.pdf,text/plain,text/csv,application/pdf"
            />
          </div>
          <p className="hint">
            Tap a person to edit their ID, name, week off and shift. Swipe a row left to delete it.
            The switch turns an employee on or off in the wheels.
          </p>
          <p id="employeeStatus" className="hint" role="status" />
        </section>
        <section id="hubShifts" className="hub-page" hidden>
          <div id="hubShiftList" />
          <p className="hint">
            A shift is a start and an end time. Give one to each employee; a shift that ends before
            it starts runs past midnight. A Log in more than 10 minutes after the start is marked
            Late, and a Log out more than 10 minutes before the end is marked Early.
          </p>
        </section>
        <section id="hubRegister" className="hub-page" hidden>
          <p id="registerSummary" className="hint" />
          <div id="registerList" className="register-list" />
          <div className="sheet-actions">
            <button id="exportRegister" className="primary" type="button">
              Export CSV
            </button>
            <button id="clearRegister" className="text-button" type="button">
              Clear
            </button>
          </div>
        </section>
        <section id="hubTeam" className="hub-page" hidden>
          <div id="teamJoined" hidden>
            <div className="status-card">
              <span className="status-icon" aria-hidden="true">
                <svg className="icon">
                  <use href="#i-cloud" />
                </svg>
              </span>
              <div>
                <strong id="teamName">Team</strong>
                <p className="sheet-status">
                  Team code <b id="teamCode">—</b>
                </p>
              </div>
            </div>
            <p id="syncStatus" className="hint" role="status" />
            <div className="sheet-actions">
              <button id="shareTeamCode" type="button">
                Share code
              </button>
              <button id="syncNow" type="button">
                Send now
              </button>
            </div>
            <button id="discardHeld" className="text-button danger-text" type="button" hidden>
              Discard unsent entries
            </button>
            <label htmlFor="teamSendMode" className="field-label">
              Sending to the team
            </label>
            <select id="teamSendMode" defaultValue="ask">
              <option value="ask">Ask me after each photo</option>
              <option value="auto">Send automatically</option>
              <option value="hold">Only when I tap Send now</option>
            </select>
            <p className="hint">Nothing is sent until you choose. Entries wait on this phone.</p>
            <label className="setting-row toggle-row">
              <span className="row-text">
                <strong>Send small photos</strong>
                <small>A small copy of each attendance photo as proof (about 150 KB)</small>
              </span>
              <input id="sharePhotos" className="switch" type="checkbox" />
            </label>
            <h3 className="sheet-subtitle">Manager</h3>
            <label htmlFor="managerPin">Manager PIN</label>
            <div className="pin-row">
              <input
                id="managerPin"
                type="password"
                inputMode="numeric"
                maxLength={6}
                autoComplete="off"
                placeholder="6 digits"
              />
              <button id="openTeamRegister" className="primary" type="button">
                Open register
              </button>
            </div>
            <p id="managerStatus" className="hint" role="status" />
            <button id="leaveTeam" className="text-button danger-text" type="button">
              Leave this team
            </button>
          </div>
          <div id="teamNotJoined">
            <p className="hint">
              Everyone&apos;s attendance photos go to one online register. Phones join with the
              team&apos;s code; only the manager&apos;s PIN opens the register.
            </p>
            <h3 className="sheet-subtitle">Join a team</h3>
            <div className="pin-row">
              <input
                id="joinCode"
                type="text"
                maxLength={12}
                autoCapitalize="characters"
                autoComplete="off"
                spellCheck={false}
                placeholder="e.g. ENDW-4821"
              />
              <button id="joinTeam" className="primary" type="button">
                Join
              </button>
            </div>
            <h3 className="sheet-subtitle">Start a team (manager)</h3>
            <label htmlFor="newTeamName">Team name</label>
            <input id="newTeamName" type="text" maxLength={60} placeholder="e.g. Endowments, Nalgonda" />
            <label htmlFor="newTeamPin">
              Manager PIN <small>6 digits, keep it to yourself</small>
            </label>
            <input
              id="newTeamPin"
              type="password"
              inputMode="numeric"
              maxLength={6}
              autoComplete="new-password"
              placeholder="6 digits"
            />
            <button id="createTeam" type="button">
              Create team
            </button>
            <p id="teamStatus" className="hint" role="status" />
          </div>
        </section>
      </div>
      <div id="hubBulk" className="hub-bulk" hidden>
        <span id="hubBulkCount">Select people</span>
        <button id="hubBulkAll" type="button">
          All
        </button>
        <select id="hubBulkSection" aria-label="Move the selected people to a section" />
        <button id="hubBulkDelete" type="button" className="danger">
          Delete
        </button>
      </div>
      <nav className="hub-tabs" aria-label="Attendance pages">
        <span id="hubHighlight" aria-hidden="true" />
        <button type="button" data-tab="employees" aria-selected="true">
          <svg className="icon" aria-hidden="true">
            <use href="#i-person" />
          </svg>
          <span>Employees</span>
        </button>
        <button type="button" data-tab="shifts" aria-selected="false">
          <svg className="icon" aria-hidden="true">
            <use href="#i-clock" />
          </svg>
          <span>Shifts</span>
        </button>
        <button type="button" data-tab="register" aria-selected="false">
          <svg className="icon" aria-hidden="true">
            <use href="#i-list" />
          </svg>
          <span>Register</span>
        </button>
        <button type="button" data-tab="team" aria-selected="false">
          <svg className="icon" aria-hidden="true">
            <use href="#i-cloud" />
          </svg>
          <span>Team</span>
        </button>
      </nav>
    </dialog>

    <dialog id="empEdit" className="hub hub-edit" aria-labelledby="empEditTitle">
      <header className="hub-bar">
        <button id="eeCancel" className="round-btn" type="button" aria-label="Cancel">
          <svg className="icon" aria-hidden="true">
            <use href="#i-x" />
          </svg>
        </button>
        <h2 id="empEditTitle">Edit Employee</h2>
        <button id="eeSave" className="round-btn ok" type="button" aria-label="Save">
          <svg className="icon" aria-hidden="true">
            <use href="#i-check" />
          </svg>
        </button>
      </header>
      <div className="hub-body">
        <div className="card">
          <label className="row">
            <span>Employee ID</span>
            <input
              id="eeId"
              type="text"
              maxLength={40}
              autoCapitalize="characters"
              autoComplete="off"
              spellCheck={false}
              placeholder="ID"
            />
          </label>
          <label className="row">
            <span>Name</span>
            <input id="eeName" type="text" maxLength={60} autoComplete="off" placeholder="Add name" />
          </label>
          <label className="row">
            <span>Section</span>
            <select id="eeSection" aria-label="Section" />
          </label>
          <label className="row" id="eeSubRow" hidden>
            <span>Sub-section</span>
            <select id="eeSub" aria-label="Sub-section" />
          </label>
        </div>
        <div className="card" id="eePassportCard">
          <div className="row stack">
            <span>Passport photo</span>
            <div className="passport-row">
              <img id="eePassportImg" alt="Passport photo" hidden />
              <div className="passport-buttons">
                <button id="eePassportPick" type="button">
                  Take or choose photo
                </button>
                <button id="eePassportClear" type="button" hidden>
                  Remove
                </button>
              </div>
            </div>
            <input id="eePassportFile" type="file" accept="image/*" hidden />
          </div>
          <p className="hint">Used by Week Off mode. Kept on this phone only; it is never uploaded.</p>
        </div>
        <div className="card" id="eeOffCard">
          <div className="row stack">
            <span>Week off</span>
            <div id="eeDays" className="days" role="group" aria-label="Week off days" />
          </div>
        </div>
        <div className="card" id="eeShiftCard">
          <label className="row">
            <span>Shift</span>
            <select id="eeShift" aria-label="Shift" />
          </label>
          <div id="eeCustom" hidden>
            <button id="eeStartRow" className="row time-row" type="button" aria-expanded="false">
              <span>Starts</span>
              <b id="eeStartText">9:00 AM</b>
            </button>
            <div id="eeStartWheel" hidden />
            <button id="eeEndRow" className="row time-row last" type="button" aria-expanded="false">
              <span>Ends</span>
              <b id="eeEndText">6:00 PM</b>
            </button>
            <div id="eeEndWheel" hidden />
          </div>
        </div>
        <div className="card" id="eeRotateCard">
          <label className="row">
            <span>Rotate shifts</span>
            <input id="eeRotate" className="switch" type="checkbox" />
          </label>
          <div id="eeRotation" hidden>
            <label className="row">
              <span>Changes every</span>
              <select id="eeEvery" aria-label="Shift changes every" defaultValue="7">
                <option value="7">Week</option>
                <option value="15">15 days</option>
                <option value="month">Month</option>
                <option value="30">30 days</option>
                <option value="custom">Custom…</option>
              </select>
            </label>
            <label className="row" id="eeEveryRow" hidden>
              <span>Number of days</span>
              <input id="eeEveryDays" type="number" inputMode="numeric" min={1} max={365} defaultValue={10} />
            </label>
            <label className="row">
              <span>First turn starts</span>
              <input id="eeFrom" type="date" />
            </label>
            <p id="eeRunHint" className="hint" />
            <div id="eeSteps" />
            <label className="row last">
              <span>Add a shift</span>
              <select id="eeAddStep" aria-label="Add a shift to the rotation" />
            </label>
          </div>
        </div>
        <div className="card">
          <label className="row">
            <span>Active</span>
            <input id="eeActive" className="switch" type="checkbox" />
          </label>
          <label className="row">
            <span>This is my ID</span>
            <input id="eeMine" className="switch" type="checkbox" />
          </label>
        </div>
        <button id="eeDelete" className="delete-button" type="button">
          Delete employee
        </button>
      </div>
    </dialog>

    <dialog id="shiftEdit" className="hub hub-edit" aria-labelledby="shiftEditTitle">
      <header className="hub-bar">
        <button id="seCancel" className="round-btn" type="button" aria-label="Cancel">
          <svg className="icon" aria-hidden="true">
            <use href="#i-x" />
          </svg>
        </button>
        <h2 id="shiftEditTitle">Edit Shift</h2>
        <button id="seSave" className="round-btn ok" type="button" aria-label="Save">
          <svg className="icon" aria-hidden="true">
            <use href="#i-check" />
          </svg>
        </button>
      </header>
      <div className="hub-body">
        <div className="card">
          <label className="row">
            <span>Name</span>
            <input id="seName" type="text" maxLength={30} autoComplete="off" placeholder="e.g. Morning" />
          </label>
        </div>
        <div className="card">
          <button id="seStartRow" className="row time-row" type="button" aria-expanded="false">
            <span>Starts</span>
            <b id="seStartText">9:00 AM</b>
          </button>
          <div id="seStartWheel" hidden />
          <button id="seEndRow" className="row time-row last" type="button" aria-expanded="false">
            <span>Ends</span>
            <b id="seEndText">6:00 PM</b>
          </button>
          <div id="seEndWheel" hidden />
        </div>
        <div className="card">
          <div className="row stack">
            <span>Shift days</span>
            <div id="seDays" className="days" role="group" aria-label="Days this shift works" />
          </div>
        </div>
        <button id="seDelete" className="delete-button" type="button">
          Delete shift
        </button>
      </div>
    </dialog>

    <dialog id="employeePicker" className="wheel-sheet" aria-labelledby="employeeTitle">
      <header className="hub-bar picker-bar">
        <button id="wheelClose" className="round-btn" type="button" aria-label="Close">
          <svg className="icon" aria-hidden="true">
            <use href="#i-x" />
          </svg>
        </button>
        <h2 id="employeeTitle">Employee</h2>
        <div className="hub-actions">
          <button id="wheelSearchToggle" className="round-btn" type="button" aria-label="Search employees">
            <svg className="icon" aria-hidden="true">
              <use href="#i-search" />
            </svg>
          </button>
          <button id="wheelEditButton" className="pill-btn" type="button">
            Edit
          </button>
        </div>
      </header>
      <div id="wheelSearchRow" className="emp-search" hidden>
        <svg className="icon" aria-hidden="true">
          <use href="#i-search" />
        </svg>
        <input
          id="wheelSearch"
          type="search"
          placeholder="Search ID or name"
          autoComplete="off"
          autoCapitalize="characters"
          spellCheck={false}
          enterKeyHint="search"
        />
      </div>
      <div id="wheelSections" className="wheel-sections" role="group" aria-label="Section" hidden />
      <label id="groupRow" className="group-row">
        <span className="row-text">
          <b>Group photo</b>
          <small>One photo, several people</small>
        </span>
        <input id="groupToggle" className="switch" type="checkbox" />
      </label>
      <div id="groupPanel" className="group-panel" hidden>
        <div className="group-bar">
          <span id="groupCount">0 selected</span>
          <span className="group-actions">
            <button id="groupClear" type="button" className="text-button">
              Clear all
            </button>
            <button id="groupAll" type="button" className="text-button">
              Select all shown
            </button>
          </span>
        </div>
        <div id="groupList" className="group-list" role="group" aria-label="People in the photo" />
      </div>
      <div id="singlePanel" className="group-panel">
        <div className="wheel-heads" aria-hidden="true">
          <span>ID</span>
          <span>Name</span>
          <span>Status</span>
        </div>
        <div id="singleList" className="group-list single-list" role="listbox" aria-label="Employee" />
      </div>
      <div id="groupLog" className="segmented three" role="group" aria-label="Log in or Log out">
        <button type="button" data-glog="">
          Automatic
        </button>
        <button type="button" data-glog="in">
          Log in
        </button>
        <button type="button" data-glog="out">
          Log out
        </button>
      </div>
      <p id="logHint" className="hint wheel-hint" />
      <button type="button" className="text-button wheel-manage" data-open="employeesSheet">
        Add or import IDs
      </button>
    </dialog>

    <dialog id="teamRegisterSheet" aria-labelledby="teamRegisterTitle">
      <div className="sheet-head">
        <h2 id="teamRegisterTitle">Team register</h2>
        <form method="dialog">
          <button className="sheet-done">Done</button>
        </form>
      </div>
      <div className="segmented four" role="group" aria-label="Period">
        <button type="button" data-period="1" aria-pressed="true">
          Today
        </button>
        <button type="button" data-period="7" aria-pressed="false">
          7 days
        </button>
        <button type="button" data-period="31" aria-pressed="false">
          31 days
        </button>
        <button type="button" data-period="0" aria-pressed="false">
          All
        </button>
      </div>
      <select id="teamSectionFilter" aria-label="Section" hidden />
      <input
        id="teamEmployeeFilter"
        type="search"
        autoCapitalize="characters"
        placeholder="All employees (type an ID to filter)"
        list="teamEmployees"
      />
      <datalist id="teamEmployees" />
      <p id="teamRegisterSummary" className="hint" role="status" />
      <div id="teamRegisterList" className="register-list" />
      <div className="sheet-actions">
        <button id="exportTeamRegister" className="primary" type="button">
          Export CSV
        </button>
      </div>
    </dialog>
  </>
);
