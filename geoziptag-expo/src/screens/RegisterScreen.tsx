import React, { useMemo, useState } from 'react';
import {
  Image,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { Ionicons } from '@expo/vector-icons';
import {
  AttendanceRecord,
  ShiftStatus,
  TeamCloudState,
  TeamSendMode,
} from '../types';
import { COLORS } from '../utils/theme';

interface RegisterScreenProps {
  records: AttendanceRecord[];
  teamCloud: TeamCloudState;
  onUpdateCloud: (next: TeamCloudState) => void;
  onDeleteRecord: (id: string) => void;
  onResetDemo: () => void;
}

function badgeColors(status: ShiftStatus) {
  if (status === 'ON TIME') return { bg: 'rgba(95, 211, 145, 0.16)', fg: COLORS.onTime };
  if (status === 'LATE' || status === 'EARLY')
    return { bg: 'rgba(240, 161, 94, 0.16)', fg: COLORS.lateEarly };
  return { bg: 'rgba(127, 182, 255, 0.16)', fg: COLORS.weekOffText };
}

function csvCell(value: string | number): string {
  return `"${String(value).replace(/"/g, '""')}"`;
}

export const RegisterScreen: React.FC<RegisterScreenProps> = ({
  records,
  teamCloud,
  onUpdateCloud,
  onDeleteRecord,
  onResetDemo,
}) => {
  const [viewMode, setViewMode] = useState<'local' | 'cloud'>('local');
  const [sectionFilter, setSectionFilter] = useState('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [previewRecord, setPreviewRecord] = useState<AttendanceRecord | null>(null);

  const [joinCode, setJoinCode] = useState('');
  const [newTeamName, setNewTeamName] = useState('');
  const [newTeamPin, setNewTeamPin] = useState('');
  const [managerPin, setManagerPin] = useState('');
  const [cloudUnlocked, setCloudUnlocked] = useState(false);
  const [cloudStatus, setCloudStatus] = useState('');

  const sections = useMemo(
    () => [
      'ALL',
      ...Array.from(
        new Set(['Office Staff', 'Field Team', 'Site Crew', ...records.map((r) => r.teamSection)])
      ),
    ],
    [records]
  );

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return records.filter((item) => {
      if (sectionFilter !== 'ALL' && item.teamSection !== sectionFilter) return false;
      if (q) {
        const hay =
          `${item.employeeId} ${item.employeeName} ${item.teamSection} ${item.locationLabel} ${item.action} ${item.status}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [records, sectionFilter, searchQuery]);

  const exportCsv = async () => {
    const header =
      'ID,Employee ID,Employee Name,Team Section,Action,Status,People In Photo,Timestamp,Location,Coordinates,Note';
    const rows = filtered.map((r) =>
      [
        csvCell(r.id),
        csvCell(r.employeeId),
        csvCell(r.employeeName),
        csvCell(r.teamSection),
        csvCell(r.action),
        csvCell(r.status),
        csvCell(r.peopleInPhoto ?? 1),
        csvCell(r.timestamp),
        csvCell(r.locationLabel),
        csvCell(r.coordinates),
        csvCell(r.photoNote),
      ].join(',')
    );
    const file = new File(Paths.cache, 'geoziptag-attendance-register.csv');
    await file.write([header, ...rows].join('\n'));
    if (await Sharing.isAvailableAsync()) {
      await Sharing.shareAsync(file.uri, { mimeType: 'text/csv' });
    }
  };

  const sharePhoto = async (uri: string) => {
    if (await Sharing.isAvailableAsync()) {
      await Sharing.shareAsync(uri, { mimeType: 'image/jpeg' });
    }
  };

  const handleJoinTeam = () => {
    const code = joinCode.trim().toUpperCase();
    if (!code) {
      setCloudStatus('Enter a team code to join.');
      return;
    }
    onUpdateCloud({
      ...teamCloud,
      joined: true,
      teamCode: code,
      teamName: `Team ${code}`,
    });
    setCloudStatus(`Connected to ${code} (local preview).`);
    setJoinCode('');
  };

  const handleCreateTeam = () => {
    const name = newTeamName.trim();
    const pin = newTeamPin.trim();
    if (!name || !/^\d{6}$/.test(pin)) {
      setCloudStatus('Enter a team name and a 6-digit manager PIN.');
      return;
    }
    const generatedCode = `${name.replace(/[^A-Za-z]/g, '').slice(0, 4).toUpperCase() || 'TEAM'}-${Math.floor(1000 + Math.random() * 9000)}`;
    onUpdateCloud({
      ...teamCloud,
      joined: true,
      teamName: name,
      teamCode: generatedCode,
    });
    setCloudStatus(`Created ${name} (${generatedCode}).`);
    setNewTeamName('');
    setNewTeamPin('');
  };

  return (
    <ScrollView contentContainerStyle={styles.container} showsVerticalScrollIndicator={false}>
      <View style={styles.card}>
        <View style={styles.headerRow}>
          <View style={{ flex: 1 }}>
            <Text style={styles.title}>Attendance register</Text>
            <Text style={styles.subtitle}>
              {viewMode === 'local'
                ? `${filtered.length} entries on this device`
                : teamCloud.joined
                  ? `${teamCloud.teamName} (${teamCloud.teamCode})`
                  : 'Shared online register'}
            </Text>
          </View>
        </View>

        <View style={styles.segRow}>
          <TouchableOpacity
            style={[styles.segItem, viewMode === 'local' && styles.segItemActive]}
            onPress={() => setViewMode('local')}
          >
            <Text style={[styles.segText, viewMode === 'local' && styles.segTextActive]}>
              Register ({records.length})
            </Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.segItem, viewMode === 'cloud' && styles.segItemActive]}
            onPress={() => setViewMode('cloud')}
          >
            <Text style={[styles.segText, viewMode === 'cloud' && styles.segTextActive]}>
              Team
            </Text>
          </TouchableOpacity>
        </View>

        {viewMode === 'local' ? (
          <>
            <TextInput
              style={styles.input}
              placeholder="Search ID, name or place"
              placeholderTextColor={COLORS.text3}
              value={searchQuery}
              onChangeText={setSearchQuery}
            />

            <ScrollView horizontal showsHorizontalScrollIndicator={false}>
              <View style={styles.chipRow}>
                {sections.map((sec) => (
                  <TouchableOpacity
                    key={sec}
                    style={[styles.chip, sectionFilter === sec && styles.chipActive]}
                    onPress={() => setSectionFilter(sec)}
                  >
                    <Text
                      style={[
                        styles.chipText,
                        sectionFilter === sec && styles.chipTextActive,
                      ]}
                    >
                      {sec}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>
            </ScrollView>

            <View style={styles.actionBar}>
              <TouchableOpacity style={styles.btnSecondary} onPress={onResetDemo}>
                <Text style={styles.btnSecondaryText}>Reset</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.btnPrimary} onPress={() => void exportCsv()}>
                <Ionicons name="download-outline" size={15} color={COLORS.accentInk} />
                <Text style={styles.btnPrimaryText}>Export CSV</Text>
              </TouchableOpacity>
            </View>

            {filtered.length === 0 ? (
              <Text style={styles.empty}>No attendance records match your search.</Text>
            ) : (
              filtered.map((item) => {
                const badge = badgeColors(item.status);
                return (
                  <View key={item.id} style={styles.rowCard}>
                    {item.photoUri ? (
                      <TouchableOpacity onPress={() => setPreviewRecord(item)}>
                        <Image source={{ uri: item.photoUri }} style={styles.thumb} />
                      </TouchableOpacity>
                    ) : (
                      <View style={styles.thumbPlaceholder}>
                        <Text style={styles.thumbPlaceholderText}>{item.employeeId}</Text>
                      </View>
                    )}

                    <View style={{ flex: 1, minWidth: 0 }}>
                      <View style={styles.rowTop}>
                        <Text style={styles.empName} numberOfLines={1}>
                          {item.employeeId} · {item.employeeName}
                        </Text>
                        <Text style={styles.actionTag}>{item.action}</Text>
                      </View>
                      <Text style={styles.metaText} numberOfLines={1}>
                        {item.teamSection} · {item.timestamp}
                      </Text>
                      <Text style={styles.metaText} numberOfLines={1}>
                        {item.locationLabel}
                      </Text>
                      <View style={styles.rowBottom}>
                        <View style={[styles.badge, { backgroundColor: badge.bg }]}>
                          <Text style={[styles.badgeText, { color: badge.fg }]}>
                            {item.status}
                          </Text>
                        </View>
                        <TouchableOpacity
                          style={styles.trashBtn}
                          onPress={() => onDeleteRecord(item.id)}
                        >
                          <Ionicons name="trash-outline" size={14} color={COLORS.text3} />
                        </TouchableOpacity>
                      </View>
                    </View>
                  </View>
                );
              })
            )}
          </>
        ) : (
          <View style={{ gap: 12 }}>
            {!teamCloud.joined ? (
              <>
                <View style={styles.subBox}>
                  <Text style={styles.subBoxTitle}>Join a team</Text>
                  <Text style={styles.subtitle}>
                    Everyone&apos;s attendance photos go to one online register.
                  </Text>
                  <View style={styles.inlineRow}>
                    <TextInput
                      style={[styles.input, { flex: 1 }]}
                      placeholder="e.g. ENDW-4821"
                      placeholderTextColor={COLORS.text3}
                      value={joinCode}
                      onChangeText={setJoinCode}
                    />
                    <TouchableOpacity style={styles.btnPrimary} onPress={handleJoinTeam}>
                      <Text style={styles.btnPrimaryText}>Join</Text>
                    </TouchableOpacity>
                  </View>
                </View>

                <View style={styles.subBox}>
                  <Text style={styles.subBoxTitle}>Start a team (manager)</Text>
                  <TextInput
                    style={styles.input}
                    placeholder="Team name"
                    placeholderTextColor={COLORS.text3}
                    value={newTeamName}
                    onChangeText={setNewTeamName}
                  />
                  <View style={styles.inlineRow}>
                    <TextInput
                      style={[styles.input, { flex: 1 }]}
                      placeholder="6-digit Manager PIN"
                      placeholderTextColor={COLORS.text3}
                      keyboardType="number-pad"
                      secureTextEntry
                      maxLength={6}
                      value={newTeamPin}
                      onChangeText={setNewTeamPin}
                    />
                    <TouchableOpacity style={styles.btnSecondary} onPress={handleCreateTeam}>
                      <Text style={styles.btnSecondaryText}>Create</Text>
                    </TouchableOpacity>
                  </View>
                </View>
              </>
            ) : (
              <>
                <View style={styles.subBox}>
                  <View style={styles.headerRow}>
                    <View>
                      <Text style={styles.subBoxTitle}>{teamCloud.teamName}</Text>
                      <Text style={[styles.subtitle, { color: COLORS.tealBright }]}>
                        Team code {teamCloud.teamCode}
                      </Text>
                    </View>
                    <TouchableOpacity
                      style={styles.btnSecondary}
                      onPress={() => {
                        onUpdateCloud({
                          ...teamCloud,
                          joined: false,
                          teamCode: '',
                          teamName: '',
                        });
                        setCloudUnlocked(false);
                      }}
                    >
                      <Text style={styles.btnSecondaryText}>Leave</Text>
                    </TouchableOpacity>
                  </View>

                  <Text style={styles.fieldLabel}>Sending to the team</Text>
                  <View style={styles.chipRow}>
                    {(['ask', 'auto', 'hold'] as TeamSendMode[]).map((mode) => (
                      <TouchableOpacity
                        key={mode}
                        style={[styles.chip, teamCloud.sendMode === mode && styles.chipActive]}
                        onPress={() => onUpdateCloud({ ...teamCloud, sendMode: mode })}
                      >
                        <Text
                          style={[
                            styles.chipText,
                            teamCloud.sendMode === mode && styles.chipTextActive,
                          ]}
                        >
                          {mode === 'ask' ? 'Ask' : mode === 'auto' ? 'Auto' : 'Send now'}
                        </Text>
                      </TouchableOpacity>
                    ))}
                  </View>

                  <View style={styles.toggleRow}>
                    <Text style={styles.toggleText}>Send small photos (~150 KB)</Text>
                    <Switch
                      value={teamCloud.sendSmallPhotos}
                      onValueChange={(v) =>
                        onUpdateCloud({ ...teamCloud, sendSmallPhotos: v })
                      }
                      trackColor={{ false: COLORS.surface3, true: COLORS.accent }}
                    />
                  </View>
                </View>

                <View style={styles.subBox}>
                  <Text style={styles.subBoxTitle}>Manager</Text>
                  <View style={styles.inlineRow}>
                    <TextInput
                      style={[styles.input, { flex: 1 }]}
                      placeholder="6-digit PIN"
                      placeholderTextColor={COLORS.text3}
                      keyboardType="number-pad"
                      secureTextEntry
                      maxLength={6}
                      value={managerPin}
                      onChangeText={setManagerPin}
                    />
                    <TouchableOpacity
                      style={styles.btnPrimary}
                      onPress={() => {
                        if (/^\d{6}$/.test(managerPin.trim())) {
                          setCloudUnlocked(true);
                          setCloudStatus('Manager register unlocked (preview).');
                        } else {
                          setCloudStatus('Enter a valid 6-digit PIN.');
                        }
                      }}
                    >
                      <Text style={styles.btnPrimaryText}>Open</Text>
                    </TouchableOpacity>
                  </View>
                  {cloudUnlocked && (
                    <Text style={[styles.subtitle, { color: COLORS.ok }]}>
                      Showing {records.length} synced preview rows for {teamCloud.teamCode}.
                    </Text>
                  )}
                </View>
              </>
            )}
            {!!cloudStatus && <Text style={styles.subtitle}>{cloudStatus}</Text>}
          </View>
        )}
      </View>

      <Modal visible={!!previewRecord} transparent animationType="fade">
        <Pressable style={styles.modalBackdrop} onPress={() => setPreviewRecord(null)}>
          <Pressable style={styles.modalCard} onPress={() => {}}>
            <View style={styles.headerRow}>
              <View style={{ flex: 1 }}>
                <Text style={styles.title}>
                  {previewRecord?.employeeId} · {previewRecord?.employeeName}
                </Text>
                <Text style={styles.subtitle}>
                  {previewRecord?.action} · {previewRecord?.status}
                </Text>
              </View>
              {previewRecord?.photoUri && (
                <TouchableOpacity
                  style={styles.btnPrimary}
                  onPress={() => void sharePhoto(previewRecord.photoUri!)}
                >
                  <Text style={styles.btnPrimaryText}>Share</Text>
                </TouchableOpacity>
              )}
            </View>
            {previewRecord?.photoUri && (
              <Image
                source={{ uri: previewRecord.photoUri }}
                style={styles.previewImg}
                resizeMode="contain"
              />
            )}
            <TouchableOpacity
              style={[styles.btnSecondary, { alignSelf: 'flex-end' }]}
              onPress={() => setPreviewRecord(null)}
            >
              <Text style={styles.btnSecondaryText}>Close</Text>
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
    gap: 10,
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
  input: {
    backgroundColor: COLORS.surface2,
    borderWidth: 1,
    borderColor: COLORS.line,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 9,
    color: COLORS.text,
    fontSize: 13,
  },
  chipRow: {
    flexDirection: 'row',
    gap: 6,
  },
  chip: {
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: 999,
    backgroundColor: COLORS.surface2,
    borderWidth: 1,
    borderColor: COLORS.line,
  },
  chipActive: {
    backgroundColor: COLORS.accentSoft,
    borderColor: COLORS.accent,
  },
  chipText: {
    color: COLORS.text2,
    fontSize: 12,
    fontWeight: '600',
  },
  chipTextActive: {
    color: COLORS.accentHover,
  },
  actionBar: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 8,
  },
  btnPrimary: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: COLORS.accent,
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 999,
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
  empty: {
    color: COLORS.text3,
    textAlign: 'center',
    paddingVertical: 24,
    fontSize: 13,
  },
  rowCard: {
    flexDirection: 'row',
    gap: 12,
    padding: 11,
    borderRadius: 12,
    backgroundColor: COLORS.surface2,
    alignItems: 'center',
  },
  thumb: {
    width: 62,
    height: 48,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: COLORS.lineStrong,
  },
  thumbPlaceholder: {
    width: 62,
    height: 48,
    borderRadius: 8,
    backgroundColor: COLORS.surface3,
    alignItems: 'center',
    justifyContent: 'center',
  },
  thumbPlaceholderText: {
    color: COLORS.text2,
    fontSize: 10,
    fontWeight: '700',
  },
  rowTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  empName: {
    color: COLORS.text,
    fontSize: 13,
    fontWeight: '700',
    flexShrink: 1,
  },
  actionTag: {
    color: COLORS.accentHover,
    fontSize: 10,
    fontWeight: '700',
    backgroundColor: COLORS.accentSoft,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 5,
  },
  metaText: {
    color: COLORS.text2,
    fontSize: 11,
    marginTop: 2,
  },
  rowBottom: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 6,
  },
  badge: {
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: 999,
  },
  badgeText: {
    fontSize: 10,
    fontWeight: '700',
  },
  trashBtn: {
    padding: 5,
  },
  subBox: {
    padding: 13,
    borderRadius: 12,
    backgroundColor: COLORS.surface2,
    gap: 8,
  },
  subBoxTitle: {
    color: COLORS.text,
    fontSize: 14,
    fontWeight: '700',
  },
  inlineRow: {
    flexDirection: 'row',
    gap: 8,
    alignItems: 'center',
  },
  fieldLabel: {
    color: COLORS.text2,
    fontSize: 12,
    fontWeight: '600',
  },
  toggleRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 4,
  },
  toggleText: {
    color: COLORS.text,
    fontSize: 12,
    fontWeight: '600',
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.78)',
    justifyContent: 'center',
    padding: 16,
  },
  modalCard: {
    backgroundColor: COLORS.surface,
    borderRadius: 18,
    padding: 16,
    borderWidth: 1,
    borderColor: COLORS.lineStrong,
    gap: 12,
  },
  previewImg: {
    width: '100%',
    height: 300,
    borderRadius: 12,
  },
});
