import React, { useEffect } from 'react';
import { IconSprite } from './components/IconSprite';
import { LaunchCover } from './components/LaunchCover';
import { CameraView } from './components/CameraView';
import { LocationAndTemplateDialogs } from './components/LocationAndTemplateDialogs';
import { SettingsDialog } from './components/SettingsDialog';
import { AttendanceHubDialogs } from './components/AttendanceHubDialogs';
import { ReportsAndInfoDialogs } from './components/ReportsAndInfoDialogs';
import { mountGeoZiptagApp } from './engine/mountGeoZiptagApp';

export const App: React.FC = () => {
  useEffect(() => {
    mountGeoZiptagApp();
  }, []);

  return (
    <>
      <LaunchCover />
      <IconSprite />
      <CameraView />
      <LocationAndTemplateDialogs />
      <SettingsDialog />
      <AttendanceHubDialogs />
      <ReportsAndInfoDialogs />
    </>
  );
};

export default App;
