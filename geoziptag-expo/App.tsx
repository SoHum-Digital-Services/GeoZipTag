import React, { useEffect, useState } from 'react';
import { Modal, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import {
  AppPreferences,
  AttendanceRecord,
  EmployeeProfile,
  ShiftRule,
  TeamCloudState,
} from './src/types';
import {
  DEFAULT_SECTIONS,
  DEFAULT_SHIFTS,
  INITIAL_RECORDS,
  TEAM_ROSTER,
} from './src/sampleData';
import {
  DEFAULT_PREFERENCES,
  DEFAULT_TEAM_CLOUD,
  loadAllState,
  persistPreferences,
  persistRecords,
  persistRoster,
  persistSections,
  persistShifts,
  persistTeamCloud,
} from './src/utils/storage';
import { COLORS } from './src/utils/theme';
import { CameraScreen } from './src/screens/CameraScreen';
import { ReportsScreen } from './src/screens/ReportsScreen';
import { SettingsModal } from './src/components/SettingsModal';
import { AttendanceHubModal, HubPage } from './src/components/AttendanceHubModal';

export default function App() {
  const [hydrated, setHydrated] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [reportsOpen, setReportsOpen] = useState(false);
  const [hubOpen, setHubOpen] = useState(false);
  const [hubPage, setHubPage] = useState<HubPage>('employees');

  const [records, setRecords] = useState<AttendanceRecord[]>(INITIAL_RECORDS);
  const [roster, setRoster] = useState<EmployeeProfile[]>(TEAM_ROSTER);
  const [shifts, setShifts] = useState<ShiftRule[]>(DEFAULT_SHIFTS);
  const [sections, setSections] = useState<string[]>(DEFAULT_SECTIONS);
  const [preferences, setPreferences] = useState<AppPreferences>(DEFAULT_PREFERENCES);
  const [teamCloud, setTeamCloud] = useState<TeamCloudState>(DEFAULT_TEAM_CLOUD);

  useEffect(() => {
    (async () => {
      const loaded = await loadAllState();
      setRecords(loaded.records);
      setRoster(loaded.roster);
      setShifts(loaded.shifts);
      setSections(loaded.sections);
      setPreferences(loaded.preferences);
      setTeamCloud(loaded.teamCloud);
      setHydrated(true);
    })();
  }, []);

  useEffect(() => {
    if (hydrated) void persistRecords(records);
  }, [records, hydrated]);
  useEffect(() => {
    if (hydrated) void persistRoster(roster);
  }, [roster, hydrated]);
  useEffect(() => {
    if (hydrated) void persistShifts(shifts);
  }, [shifts, hydrated]);
  useEffect(() => {
    if (hydrated) void persistSections(sections);
  }, [sections, hydrated]);
  useEffect(() => {
    if (hydrated) void persistPreferences(preferences);
  }, [preferences, hydrated]);
  useEffect(() => {
    if (hydrated) void persistTeamCloud(teamCloud);
  }, [teamCloud, hydrated]);

  const handleRecordCreated = (created: AttendanceRecord[]) => {
    setRecords((prev) => [...created, ...prev]);
  };

  const handleDeleteRecord = (id: string) => {
    setRecords((prev) => prev.filter((r) => r.id !== id));
  };

  const handleResetDemo = () => setRecords(INITIAL_RECORDS);

  const handleAddEmployee = (emp: EmployeeProfile) => {
    setRoster((prev) => [...prev, emp]);
  };

  const handleDeleteEmployee = (id: string) => {
    setRoster((prev) => (prev.length > 1 ? prev.filter((e) => e.id !== id) : prev));
  };

  const handleResetRoster = () => {
    setRoster(TEAM_ROSTER);
    setShifts(DEFAULT_SHIFTS);
    setSections(DEFAULT_SECTIONS);
  };

  const handleAddShift = (shift: ShiftRule) => {
    setShifts((prev) => [...prev, shift]);
  };

  const handleDeleteShift = (id: string) => {
    setShifts((prev) => (prev.length > 1 ? prev.filter((s) => s.id !== id) : prev));
  };

  const handleAddSection = (name: string) => {
    setSections((prev) => (prev.includes(name) ? prev : [...prev, name]));
  };

  const handleDeleteSection = (name: string) => {
    setSections((prev) => (prev.length > 1 ? prev.filter((s) => s !== name) : prev));
  };

  const openHubOn = (page: HubPage) => {
    setHubPage(page);
    setHubOpen(true);
  };

  return (
    <SafeAreaProvider>
      <SafeAreaView style={styles.safeArea} edges={[]}>
        <StatusBar style="light" />

        <CameraScreen
          roster={roster}
          sections={sections}
          preferences={preferences}
          latestRecord={records[0]}
          onUpdatePreferences={setPreferences}
          onRecordCreated={handleRecordCreated}
          onOpenSettings={() => setSettingsOpen(true)}
          onOpenReports={() => setReportsOpen(true)}
          onOpenHub={openHubOn}
        />

        <SettingsModal
          visible={settingsOpen}
          preferences={preferences}
          employeeCount={roster.length}
          recordCount={records.length}
          teamSummary={
            teamCloud.joined
              ? `${teamCloud.teamName} (${teamCloud.teamCode})`
              : 'Send attendance to your team online'
          }
          onUpdate={setPreferences}
          onOpenHub={openHubOn}
          onClose={() => setSettingsOpen(false)}
        />

        <AttendanceHubModal
          visible={hubOpen}
          initialPage={hubPage}
          onChangePage={setHubPage}
          onClose={() => setHubOpen(false)}
          roster={roster}
          shifts={shifts}
          sections={sections}
          records={records}
          teamCloud={teamCloud}
          onAddEmployee={handleAddEmployee}
          onDeleteEmployee={handleDeleteEmployee}
          onResetRoster={handleResetRoster}
          onAddShift={handleAddShift}
          onDeleteShift={handleDeleteShift}
          onAddSection={handleAddSection}
          onDeleteSection={handleDeleteSection}
          onUpdateCloud={setTeamCloud}
          onDeleteRecord={handleDeleteRecord}
          onResetDemo={handleResetDemo}
        />

        <Modal visible={reportsOpen} animationType="slide" presentationStyle="fullScreen">
          <SafeAreaView style={styles.reportsRoot} edges={['top', 'bottom']}>
            <View style={styles.reportsHeader}>
              <Text style={styles.reportsTitle}>Create report</Text>
              <TouchableOpacity style={styles.roundBtn} onPress={() => setReportsOpen(false)}>
                <Ionicons name="close" size={20} color={COLORS.text} />
              </TouchableOpacity>
            </View>
            <ReportsScreen latestRecord={records[0]} />
          </SafeAreaView>
        </Modal>
      </SafeAreaView>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: COLORS.bg,
  },
  reportsRoot: {
    flex: 1,
    backgroundColor: COLORS.bg,
  },
  reportsHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.line,
  },
  reportsTitle: {
    color: COLORS.text,
    fontSize: 17,
    fontWeight: '700',
  },
  roundBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: COLORS.surface2,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
