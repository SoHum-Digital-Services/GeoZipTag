import React from 'react';

export const LaunchCover: React.FC = () => {
  if (typeof window !== 'undefined' && !(window as unknown as { AndroidHost?: unknown }).AndroidHost) {
    return null;
  }

  return (
    <div id="launchCover" className="launch-cover" aria-hidden="true">
      <div className="launch-mark">
        <img src="/assets/app-icon-ios.png" alt="" width={120} height={120} />
        <p className="launch-by">
          <span>by</span> SoHum
        </p>
      </div>
      <div id="launchProblem" className="launch-problem" role="alert" hidden>
        <h2 id="launchProblemTitle" />
        <p id="launchProblemText" />
        <div className="launch-problem-actions">
          <button id="launchSettings" type="button" hidden>
            Open Settings
          </button>
          <button id="launchRetry" type="button">
            Try again
          </button>
        </div>
      </div>
    </div>
  );
};
