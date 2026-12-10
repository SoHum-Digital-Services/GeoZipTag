import React, { useState } from 'react';
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { EmployeeProfile, ShiftRule } from '../types';
import { getInitials } from '../utils/attendance';
import { COLORS } from '../utils/theme';

interface RosterScreenProps {
  roster: EmployeeProfile[];
  shifts: ShiftRule[];
  sections: string[];
  onAddEmployee: (emp: EmployeeProfile) => void;
  onDeleteEmployee: (id: string) => void;
  onResetRoster: () => void;
  onAddShift: (shift: ShiftRule) => void;
  onDeleteShift: (id: string) => void;
  onAddSection: (name: string) => void;
  onDeleteSection: (name: string) => void;
}

const DAY_LABELS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export const RosterScreen: React.FC<RosterScreenProps> = ({
  roster,
  shifts,
  sections,
  onAddEmployee,
  onDeleteEmployee,
  onResetRoster,
  onAddShift,
  onDeleteShift,
  onAddSection,
  onDeleteSection,
}) => {
  const [subTab, setSubTab] = useState<'employees' | 'shifts'>('employees');
  const [addOpen, setAddOpen] = useState(false);

  const [id, setId] = useState('');
  const [name, setName] = useState('');
  const [teamSection, setTeamSection] = useState(sections[0] || 'Field Team');
  const [selectedShiftId, setSelectedShiftId] = useState(shifts[0]?.id || '');
  const [weekOffDays, setWeekOffDays] = useState<number[]>([0]);
  const [error, setError] = useState('');

  const [shiftName, setShiftName] = useState('');
  const [shiftStart, setShiftStart] = useState('09:00');
  const [shiftEnd, setShiftEnd] = useState('17:00');
  const [shiftDays, setShiftDays] = useState<number[]>([1, 2, 3, 4, 5, 6]);
  const [newSection, setNewSection] = useState('');

  const toggleDay = (list: number[], setList: (next: number[]) => void, day: number) => {
    setList(list.includes(day) ? list.filter((d) => d !== day) : [...list, day].sort());
  };

  const handleAddEmployee = () => {
    setError('');
    const cleanId = id.trim().toUpperCase();
    const cleanName = name.trim();
    if (!cleanId || !cleanName) {
      setError('Employee ID and Name are required.');
      return;
    }
    if (roster.some((e) => e.id.toUpperCase() === cleanId)) {
      setError(`Employee ID "${cleanId}" already exists.`);
      return;
    }

    const chosenShift = shifts.find((s) => s.id === selectedShiftId) ?? shifts[0];
    const start = chosenShift?.start ?? '09:00';
    const end = chosenShift?.end ?? '17:00';

    onAddEmployee({
      id: cleanId,
      name: cleanName,
      teamSection: teamSection || 'Field Team',
      shiftId: chosenShift?.id,
      shiftLabel: `${chosenShift?.name ?? 'General'} (${start}–${end})`,
      shiftStart: start,
      shiftEnd: end,
      weekOffDays,
    });

    setId('');
    setName('');
    setAddOpen(false);
  };

  const handleAddShift = () => {
    const clean = shiftName.trim();
    if (!clean) return;
    onAddShift({
      id: `shift-${Date.now()}`,
      name: clean,
      start: shiftStart,
      end: shiftEnd,
      days: shiftDays.length > 0 ? shiftDays : [1, 2, 3, 4, 5],
    });
    setShiftName('');
  };

  const handleAddSection = () => {
    const clean = newSection.trim();
    if (!clean) return;
    onAddSection(clean);
    setNewSection('');
  };

  return (
    <ScrollView contentContainerStyle={styles.container} showsVerticalScrollIndicator={false}>
      <View style={styles.card}>
        <View style={styles.headerRow}>
          <View>
            <Text style={styles.title}>Employees &amp; Shifts</Text>
            <Text style={styles.subtitle}>
              {subTab === 'employees'
                ? `${roster.length} people`
                : `${shifts.length} shifts · ${sections.length} sections`}
            </Text>
          </View>
        </View>

        <View style={styles.segRow}>
          <TouchableOpacity
            style={[styles.segItem, subTab === 'employees' && styles.segItemActive]}
            onPress={() => setSubTab('employees')}
          >
            <Text style={[styles.segText, subTab === 'employees' && styles.segTextActive]}>
              Employees ({roster.length})
            </Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.segItem, subTab === 'shifts' && styles.segItemActive]}
            onPress={() => setSubTab('shifts')}
          >
            <Text style={[styles.segText, subTab === 'shifts' && styles.segTextActive]}>
              Shifts
            </Text>
          </TouchableOpacity>
        </View>

        {subTab === 'employees' ? (
          <>
            <View style={styles.actionBar}>
              <TouchableOpacity style={styles.btnSecondary} onPress={onResetRoster}>
                <Text style={styles.btnSecondaryText}>Reset</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.btnPrimary} onPress={() => setAddOpen(true)}>
                <Text style={styles.btnPrimaryText}>+ Add person</Text>
              </TouchableOpacity>
            </View>

            {roster.map((emp) => (
              <View key={emp.id} style={styles.rowCard}>
                <View style={styles.avatar}>
                  <Text style={styles.avatarText}>{getInitials(emp.name)}</Text>
                </View>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text style={styles.empName}>
                    {emp.id} · {emp.name}
                  </Text>
                  <Text style={styles.metaText} numberOfLines={1}>
                    {emp.teamSection} · {emp.shiftLabel}
                  </Text>
                </View>
                <TouchableOpacity
                  style={styles.trashBtn}
                  disabled={roster.length <= 1}
                  onPress={() => onDeleteEmployee(emp.id)}
                >
                  <Ionicons name="trash-outline" size={16} color={COLORS.text3} />
                </TouchableOpacity>
              </View>
            ))}
          </>
        ) : (
          <View style={{ gap: 12 }}>
            <View style={styles.subBox}>
              <Text style={styles.subBoxTitle}>Shifts</Text>
              {shifts.map((shift) => (
                <View key={shift.id} style={styles.rowCard}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.empName}>{shift.name}</Text>
                    <Text style={styles.metaText}>
                      {shift.start}–{shift.end} · {shift.days.map((d) => DAY_LABELS[d]).join(', ')}
                    </Text>
                  </View>
                  <TouchableOpacity
                    disabled={shifts.length <= 1}
                    onPress={() => onDeleteShift(shift.id)}
                  >
                    <Ionicons name="trash-outline" size={15} color={COLORS.text3} />
                  </TouchableOpacity>
                </View>
              ))}

              <TextInput
                style={styles.input}
                placeholder="Shift name (e.g. Night)"
                placeholderTextColor={COLORS.text3}
                value={shiftName}
                onChangeText={setShiftName}
              />
              <View style={styles.inlineRow}>
                <TextInput
                  style={[styles.input, { flex: 1 }]}
                  placeholder="Start (09:00)"
                  placeholderTextColor={COLORS.text3}
                  value={shiftStart}
                  onChangeText={setShiftStart}
                />
                <TextInput
                  style={[styles.input, { flex: 1 }]}
                  placeholder="End (17:00)"
                  placeholderTextColor={COLORS.text3}
                  value={shiftEnd}
                  onChangeText={setShiftEnd}
                />
              </View>
              <View style={styles.dayRow}>
                {DAY_LABELS.map((label, idx) => (
                  <TouchableOpacity
                    key={label}
                    style={[styles.chip, shiftDays.includes(idx) && styles.chipActive]}
                    onPress={() => toggleDay(shiftDays, setShiftDays, idx)}
                  >
                    <Text
                      style={[
                        styles.chipText,
                        shiftDays.includes(idx) && styles.chipTextActive,
                      ]}
                    >
                      {label}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>
              <TouchableOpacity style={styles.btnPrimary} onPress={handleAddShift}>
                <Text style={styles.btnPrimaryText}>Add shift</Text>
              </TouchableOpacity>
            </View>

            <View style={styles.subBox}>
              <Text style={styles.subBoxTitle}>Sections</Text>
              {sections.map((sec) => (
                <View key={sec} style={styles.rowCard}>
                  <Text style={[styles.empName, { flex: 1 }]}>{sec}</Text>
                  <TouchableOpacity
                    disabled={sections.length <= 1}
                    onPress={() => onDeleteSection(sec)}
                  >
                    <Ionicons name="trash-outline" size={15} color={COLORS.text3} />
                  </TouchableOpacity>
                </View>
              ))}
              <View style={styles.inlineRow}>
                <TextInput
                  style={[styles.input, { flex: 1 }]}
                  placeholder="New section"
                  placeholderTextColor={COLORS.text3}
                  value={newSection}
                  onChangeText={setNewSection}
                />
                <TouchableOpacity style={styles.btnPrimary} onPress={handleAddSection}>
                  <Text style={styles.btnPrimaryText}>Add</Text>
                </TouchableOpacity>
              </View>
            </View>
          </View>
        )}
      </View>

      <Modal visible={addOpen} transparent animationType="slide">
        <Pressable style={styles.modalBackdrop} onPress={() => setAddOpen(false)}>
          <Pressable style={styles.sheetCard} onPress={() => {}}>
            <View style={styles.headerRow}>
              <Text style={styles.title}>Edit employee</Text>
              <TouchableOpacity style={styles.btnSecondary} onPress={() => setAddOpen(false)}>
                <Text style={styles.btnSecondaryText}>Cancel</Text>
              </TouchableOpacity>
            </View>

            <TextInput
              style={styles.input}
              placeholder="Employee ID (e.g. EMP007)"
              placeholderTextColor={COLORS.text3}
              value={id}
              onChangeText={setId}
            />
            <TextInput
              style={styles.input}
              placeholder="Name"
              placeholderTextColor={COLORS.text3}
              value={name}
              onChangeText={setName}
            />

            <Text style={styles.fieldLabel}>Section</Text>
            <View style={styles.dayRow}>
              {sections.map((sec) => (
                <TouchableOpacity
                  key={sec}
                  style={[styles.chip, teamSection === sec && styles.chipActive]}
                  onPress={() => setTeamSection(sec)}
                >
                  <Text
                    style={[styles.chipText, teamSection === sec && styles.chipTextActive]}
                  >
                    {sec}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>

            <Text style={styles.fieldLabel}>Shift</Text>
            <View style={styles.dayRow}>
              {shifts.map((s) => (
                <TouchableOpacity
                  key={s.id}
                  style={[styles.chip, selectedShiftId === s.id && styles.chipActive]}
                  onPress={() => setSelectedShiftId(s.id)}
                >
                  <Text
                    style={[
                      styles.chipText,
                      selectedShiftId === s.id && styles.chipTextActive,
                    ]}
                  >
                    {s.name} ({s.start}–{s.end})
                  </Text>
                </TouchableOpacity>
              ))}
            </View>

            <Text style={styles.fieldLabel}>Week off</Text>
            <View style={styles.dayRow}>
              {DAY_LABELS.map((label, idx) => (
                <TouchableOpacity
                  key={label}
                  style={[styles.chip, weekOffDays.includes(idx) && styles.chipActive]}
                  onPress={() => toggleDay(weekOffDays, setWeekOffDays, idx)}
                >
                  <Text
                    style={[
                      styles.chipText,
                      weekOffDays.includes(idx) && styles.chipTextActive,
                    ]}
                  >
                    {label}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>

            {!!error && <Text style={styles.errorText}>{error}</Text>}

            <TouchableOpacity style={styles.saveFullBtn} onPress={handleAddEmployee}>
              <Text style={styles.btnPrimaryText}>Save</Text>
            </TouchableOpacity>
          </Pressable>
        </Pressable>
      </Modal>
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  container: {
    padding: 14,
    paddingBottom: 28,
  },
  card: {
    backgroundColor: COLORS.surface,
    borderRadius: 18,
    padding: 16,
    borderWidth: 1,
    borderColor: COLORS.line,
    gap: 12,
  },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  title: {
    color: COLORS.text,
    fontSize: 17,
    fontWeight: '700',
  },
  subtitle: {
    color: COLORS.text3,
    fontSize: 12,
    marginTop: 2,
  },
  segRow: {
    flexDirection: 'row',
    backgroundColor: COLORS.surface2,
    borderRadius: 999,
    padding: 3,
  },
  segItem: {
    flex: 1,
    paddingVertical: 8,
    alignItems: 'center',
    borderRadius: 999,
  },
  segItemActive: {
    backgroundColor: COLORS.accent,
  },
  segText: {
    color: COLORS.text2,
    fontSize: 12,
    fontWeight: '600',
  },
  segTextActive: {
    color: COLORS.accentInk,
    fontWeight: '700',
  },
  actionBar: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 8,
  },
  btnPrimary: {
    backgroundColor: COLORS.accent,
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 999,
    alignItems: 'center',
  },
  btnPrimaryText: {
    color: COLORS.accentInk,
    fontSize: 12,
    fontWeight: '700',
  },
  btnSecondary: {
    backgroundColor: COLORS.surface3,
    paddingHorizontal: 13,
    paddingVertical: 9,
    borderRadius: 999,
  },
  btnSecondaryText: {
    color: COLORS.text,
    fontSize: 12,
    fontWeight: '600',
  },
  rowCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 11,
    borderRadius: 12,
    backgroundColor: COLORS.surface2,
  },
  avatar: {
    width: 34,
    height: 34,
    borderRadius: 10,
    backgroundColor: COLORS.teal,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: {
    color: COLORS.tealBright,
    fontSize: 12,
    fontWeight: '800',
  },
  empName: {
    color: COLORS.text,
    fontSize: 13,
    fontWeight: '700',
  },
  metaText: {
    color: COLORS.text2,
    fontSize: 11,
    marginTop: 2,
  },
  trashBtn: {
    padding: 4,
  },
  subBox: {
    padding: 13,
    borderRadius: 12,
    backgroundColor: COLORS.surface2,
    gap: 10,
  },
  subBoxTitle: {
    color: COLORS.text,
    fontSize: 14,
    fontWeight: '700',
  },
  input: {
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.line,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 9,
    color: COLORS.text,
    fontSize: 13,
  },
  inlineRow: {
    flexDirection: 'row',
    gap: 8,
    alignItems: 'center',
  },
  dayRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  chip: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.line,
  },
  chipActive: {
    backgroundColor: COLORS.accentSoft,
    borderColor: COLORS.accent,
  },
  chipText: {
    color: COLORS.text2,
    fontSize: 11,
    fontWeight: '600',
  },
  chipTextActive: {
    color: COLORS.accentHover,
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.78)',
    justifyContent: 'center',
    padding: 16,
  },
  sheetCard: {
    backgroundColor: COLORS.surface,
    borderRadius: 18,
    padding: 16,
    borderWidth: 1,
    borderColor: COLORS.lineStrong,
    gap: 10,
  },
  fieldLabel: {
    color: COLORS.text2,
    fontSize: 12,
    fontWeight: '600',
  },
  errorText: {
    color: COLORS.lateEarly,
    fontSize: 12,
  },
  saveFullBtn: {
    backgroundColor: COLORS.accent,
    borderRadius: 999,
    paddingVertical: 11,
    alignItems: 'center',
    marginTop: 4,
  },
});
