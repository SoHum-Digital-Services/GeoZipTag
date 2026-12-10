import React from 'react';
import { Modal, Pressable, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { SafeAreaView } from 'react-native-safe-area-context';
import {
  AttendanceRecord,
  EmployeeProfile,
  ShiftRule,
  TeamCloudState,
} from '../types';
import { COLORS } from '../utils/theme';
import { RosterScreen } from '../screens/RosterScreen';
import { RegisterScreen } from '../screens/RegisterScreen';

export type HubPage = 'employees' | 'shifts' | 'register' | 'team';

interface AttendanceHubModalProps {
  visible: boolean;
  initialPage: HubPage;
  onChangePage: (page: HubPage) => void;
  onClose: () => void;
  roster: EmployeeProfile[];
  shifts: ShiftRule[];
  sections: string[];
  records: AttendanceRecord[];
  teamCloud: TeamCloudState;
  onAddEmployee: (emp: EmployeeProfile) => void;
  onDeleteEmployee: (id: string) => void;
  onResetRoster: () => void;
  onAddShift: (shift: ShiftRule) => void;
  onDeleteShift: (id: string) => void;
  onAddSection: (name: string) => void;
  onDeleteSection: (name: string) => void;
  onUpdateCloud: (next: TeamCloudState) => void;
  onDeleteRecord: (id: string) => void;
  onResetDemo: () => void;
}

export const AttendanceHubModal: React.FC<AttendanceHubModalProps> = ({
  visible,
  initialPage,
  onChangePage,
  onClose,
  roster,
  shifts,
  sections,
  records,
  teamCloud,
  onAddEmployee,
  onDeleteEmployee,
  onResetRoster,
  onAddShift,
  onDeleteShift,
  onAddSection,
  onDeleteSection,
  onUpdateCloud,
  onDeleteRecord,
  onResetDemo,
}) => {
  const titleMap: Record<HubPage, string> = {
    employees: 'Employees',
    shifts: 'Shifts',
    register: 'Register',
    team: 'Team',
  };

  return (
    <Modal visible={visible} animationType="slide" presentationStyle="fullScreen">
      <SafeAreaView style={styles.root} edges={['top', 'bottom']}>
        <View style={styles.hubHead}>
          <TouchableOpacity style={styles.roundBtn} onPress={onClose}>
            <Ionicons name="close" size={20} color={COLORS.text} />
          </TouchableOpacity>
          <Text style={styles.hubTitle}>{titleMap[initialPage]}</Text>
          <View style={styles.roundPlaceholder} />
        </View>

        <View style={styles.body}>
          {(initialPage === 'employees' || initialPage === 'shifts') && (
            <RosterScreen
              roster={roster}
              shifts={shifts}
              sections={sections}
              onAddEmployee={onAddEmployee}
              onDeleteEmployee={onDeleteEmployee}
              onResetRoster={onResetRoster}
              onAddShift={onAddShift}
              onDeleteShift={onDeleteShift}
              onAddSection={onAddSection}
              onDeleteSection={onDeleteSection}
            />
          )}
          {(initialPage === 'register' || initialPage === 'team') && (
            <RegisterScreen
              records={records}
              teamCloud={teamCloud}
              onUpdateCloud={onUpdateCloud}
              onDeleteRecord={onDeleteRecord}
              onResetDemo={onResetDemo}
            />
          )}
        </View>

        {/* Original #attendanceHub bottom 4-tab bar */}
        <View style={styles.hubTabs}>
          {(
            [
              { id: 'employees', label: 'Employees', icon: 'person' as const },
              { id: 'shifts', label: 'Shifts', icon: 'time' as const },
              { id: 'register', label: 'Register', icon: 'list' as const },
              { id: 'team', label: 'Team', icon: 'cloud' as const },
            ] as const
          ).map((tab) => {
            const active = initialPage === tab.id;
            return (
              <Pressable
                key={tab.id}
                style={[styles.hubTab, active && styles.hubTabActive]}
                onPress={() => onChangePage(tab.id)}
              >
                <Ionicons
                  name={active ? tab.icon : (`${tab.icon}-outline` as any)}
                  size={18}
                  color={active ? COLORS.accentInk : COLORS.text2}
                />
                <Text style={[styles.hubTabText, active && styles.hubTabTextActive]}>
                  {tab.label}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </SafeAreaView>
    </Modal>
  );
};

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: COLORS.bg,
  },
  hubHead: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.line,
  },
  roundBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: COLORS.surface2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  roundPlaceholder: {
    width: 38,
  },
  hubTitle: {
    color: COLORS.text,
    fontSize: 16,
    fontWeight: '700',
  },
  body: {
    flex: 1,
  },
  hubTabs: {
    flexDirection: 'row',
    paddingHorizontal: 12,
    paddingVertical: 8,
    gap: 6,
    borderTopWidth: 1,
    borderTopColor: COLORS.line,
    backgroundColor: COLORS.surface,
  },
  hubTab: {
    flex: 1,
    flexDirection: 'column',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 7,
    borderRadius: 999,
    gap: 2,
  },
  hubTabActive: {
    backgroundColor: COLORS.accent,
  },
  hubTabText: {
    color: COLORS.text2,
    fontSize: 10,
    fontWeight: '600',
  },
  hubTabTextActive: {
    color: COLORS.accentInk,
    fontWeight: '700',
  },
});
