import React, { useState } from 'react';
import {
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
import { Ionicons } from '@expo/vector-icons';
import {
  AppPreferences,
  MapLayerType,
  MapZoomLevel,
  PhotoRatio,
  StampPosition,
} from '../types';
import { COLORS } from '../utils/theme';
import { HubPage } from './AttendanceHubModal';

interface SettingsModalProps {
  visible: boolean;
  preferences: AppPreferences;
  employeeCount: number;
  recordCount: number;
  teamSummary: string;
  onUpdate: (next: AppPreferences) => void;
  onOpenHub: (page: HubPage) => void;
  onClose: () => void;
}

export const SettingsModal: React.FC<SettingsModalProps> = ({
  visible,
  preferences,
  employeeCount,
  recordCount,
  teamSummary,
  onUpdate,
  onOpenHub,
  onClose,
}) => {
  const [codeInput, setCodeInput] = useState(preferences.proCode);
  const [codeNotice, setCodeNotice] = useState('');

  const applyCode = () => {
    const clean = codeInput.trim().toUpperCase();
    onUpdate({ ...preferences, proCode: clean });
    setCodeNotice(clean ? `Code ${clean} saved locally.` : 'Pro code cleared.');
  };

  return (
    <Modal visible={visible} transparent animationType="slide">
      <Pressable style={styles.backdrop} onPress={onClose}>
        <Pressable style={styles.card} onPress={() => {}}>
          <View style={styles.headerRow}>
            <Text style={styles.title}>Settings</Text>
            <TouchableOpacity style={styles.doneBtn} onPress={onClose}>
              <Ionicons name="close" size={18} color={COLORS.text} />
            </TouchableOpacity>
          </View>

          <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.scrollBody}>
            {/* Attendance Group (matches web/index.html) */}
            <Text style={styles.groupHeading}>ATTENDANCE</Text>
            <View style={styles.groupList}>
              <TouchableOpacity
                style={styles.linkRow}
                onPress={() => {
                  onClose();
                  onOpenHub('employees');
                }}
              >
                <Ionicons name="person-outline" size={18} color={COLORS.text2} />
                <View style={styles.linkText}>
                  <Text style={styles.linkTitle}>Employee IDs</Text>
                  <Text style={styles.linkSub}>{employeeCount} configured</Text>
                </View>
                <Ionicons name="chevron-forward" size={16} color={COLORS.text3} />
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.linkRow}
                onPress={() => {
                  onClose();
                  onOpenHub('register');
                }}
              >
                <Ionicons name="list-outline" size={18} color={COLORS.text2} />
                <View style={styles.linkText}>
                  <Text style={styles.linkTitle}>Attendance register</Text>
                  <Text style={styles.linkSub}>{recordCount} log in / log out records</Text>
                </View>
                <Ionicons name="chevron-forward" size={16} color={COLORS.text3} />
              </TouchableOpacity>

              <TouchableOpacity
                style={[styles.linkRow, { borderBottomWidth: 0 }]}
                onPress={() => {
                  onClose();
                  onOpenHub('team');
                }}
              >
                <Ionicons name="cloud-outline" size={18} color={COLORS.text2} />
                <View style={styles.linkText}>
                  <Text style={styles.linkTitle}>Shared register</Text>
                  <Text style={styles.linkSub}>{teamSummary}</Text>
                </View>
                <Ionicons name="chevron-forward" size={16} color={COLORS.text3} />
              </TouchableOpacity>
            </View>

            <Text style={styles.groupHeading}>CAMERA &amp; STAMP</Text>
            <View style={styles.box}>
              <Text style={styles.label}>Stamp position</Text>
              <View style={styles.segRow}>
                {(['bottom', 'top'] as StampPosition[]).map((pos) => (
                  <TouchableOpacity
                    key={pos}
                    style={[
                      styles.segItem,
                      preferences.stampPosition === pos && styles.segItemActive,
                    ]}
                    onPress={() => onUpdate({ ...preferences, stampPosition: pos })}
                  >
                    <Text
                      style={[
                        styles.segText,
                        preferences.stampPosition === pos && styles.segTextActive,
                      ]}
                    >
                      {pos === 'bottom' ? 'Bottom' : 'Top'}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>
            </View>

            <View style={styles.box}>
              <Text style={styles.label}>Map layer</Text>
              <View style={styles.segRow}>
                {(['satellite', 'street'] as MapLayerType[]).map((layer) => (
                  <TouchableOpacity
                    key={layer}
                    style={[
                      styles.segItem,
                      preferences.mapLayer === layer && styles.segItemActive,
                    ]}
                    onPress={() => onUpdate({ ...preferences, mapLayer: layer })}
                  >
                    <Text
                      style={[
                        styles.segText,
                        preferences.mapLayer === layer && styles.segTextActive,
                      ]}
                    >
                      {layer === 'satellite' ? 'Satellite' : 'Street Map'}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>
            </View>

            <View style={styles.box}>
              <Text style={styles.label}>Map zoom</Text>
              <View style={styles.segRow}>
                {([15, 16, 17] as MapZoomLevel[]).map((z) => (
                  <TouchableOpacity
                    key={z}
                    style={[styles.segItem, preferences.mapZoom === z && styles.segItemActive]}
                    onPress={() => onUpdate({ ...preferences, mapZoom: z })}
                  >
                    <Text
                      style={[
                        styles.segText,
                        preferences.mapZoom === z && styles.segTextActive,
                      ]}
                    >
                      {z === 15 ? '15 (~400m)' : z === 16 ? '16 (~200m)' : '17 (~100m)'}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>
            </View>

            <View style={styles.box}>
              <Text style={styles.label}>Photo size</Text>
              <View style={styles.segRow}>
                {(['16:9', '4:3', '1:1'] as PhotoRatio[]).map((ratio) => (
                  <TouchableOpacity
                    key={ratio}
                    style={[
                      styles.segItem,
                      preferences.photoRatio === ratio && styles.segItemActive,
                    ]}
                    onPress={() => onUpdate({ ...preferences, photoRatio: ratio })}
                  >
                    <Text
                      style={[
                        styles.segText,
                        preferences.photoRatio === ratio && styles.segTextActive,
                      ]}
                    >
                      {ratio}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>
            </View>

            <View style={styles.toggleBox}>
              <View style={{ flex: 1 }}>
                <Text style={styles.toggleTitle}>Camera grid</Text>
                <Text style={styles.subtitle}>Rule-of-thirds lines on viewfinder</Text>
              </View>
              <Switch
                value={preferences.showGrid}
                onValueChange={(val) => onUpdate({ ...preferences, showGrid: val })}
                trackColor={{ false: COLORS.surface3, true: COLORS.accent }}
              />
            </View>

            <Text style={styles.groupHeading}>PRO</Text>
            <View style={styles.box}>
              <Text style={styles.label}>Redeem code</Text>
              <View style={styles.inlineRow}>
                <TextInput
                  style={[styles.input, { flex: 1 }]}
                  placeholder="e.g. HQ7K-M2WD"
                  placeholderTextColor={COLORS.text3}
                  value={codeInput}
                  onChangeText={setCodeInput}
                />
                <TouchableOpacity style={styles.applyBtn} onPress={applyCode}>
                  <Text style={styles.applyText}>Apply</Text>
                </TouchableOpacity>
              </View>
              {!!codeNotice && <Text style={styles.subtitle}>{codeNotice}</Text>}
            </View>

            <Text style={styles.versionFoot}>GeoZiptag · Built by SoHum Digital Services</Text>
          </ScrollView>
        </Pressable>
      </Pressable>
    </Modal>
  );
};

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.72)',
    justifyContent: 'flex-end',
  },
  card: {
    backgroundColor: COLORS.surface,
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
    padding: 16,
    borderWidth: 1,
    borderColor: COLORS.lineStrong,
    maxHeight: '88%',
    gap: 10,
  },
  scrollBody: {
    gap: 10,
    paddingBottom: 20,
  },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  title: {
    color: COLORS.text,
    fontSize: 18,
    fontWeight: '700',
  },
  subtitle: {
    color: COLORS.text3,
    fontSize: 11,
  },
  doneBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: COLORS.surface3,
    alignItems: 'center',
    justifyContent: 'center',
  },
  groupHeading: {
    color: COLORS.text3,
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.7,
    marginTop: 4,
  },
  groupList: {
    borderRadius: 14,
    backgroundColor: COLORS.surface2,
    overflow: 'hidden',
  },
  linkRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.line,
  },
  linkText: {
    flex: 1,
  },
  linkTitle: {
    color: COLORS.text,
    fontSize: 14,
    fontWeight: '600',
  },
  linkSub: {
    color: COLORS.text3,
    fontSize: 11.5,
    marginTop: 1,
  },
  box: {
    padding: 11,
    borderRadius: 12,
    backgroundColor: COLORS.surface2,
    gap: 7,
  },
  label: {
    color: COLORS.text2,
    fontSize: 12,
    fontWeight: '600',
  },
  segRow: {
    flexDirection: 'row',
    backgroundColor: COLORS.surface,
    borderRadius: 999,
    padding: 3,
  },
  segItem: {
    flex: 1,
    paddingVertical: 7,
    alignItems: 'center',
    borderRadius: 999,
  },
  segItemActive: {
    backgroundColor: COLORS.accent,
  },
  segText: {
    color: COLORS.text2,
    fontSize: 11.5,
    fontWeight: '600',
  },
  segTextActive: {
    color: COLORS.accentInk,
    fontWeight: '700',
  },
  toggleBox: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 12,
    borderRadius: 12,
    backgroundColor: COLORS.surface2,
  },
  toggleTitle: {
    color: COLORS.text,
    fontSize: 13,
    fontWeight: '700',
  },
  inlineRow: {
    flexDirection: 'row',
    gap: 8,
    alignItems: 'center',
  },
  input: {
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.line,
    borderRadius: 10,
    paddingHorizontal: 11,
    paddingVertical: 8,
    color: COLORS.text,
    fontSize: 13,
  },
  applyBtn: {
    backgroundColor: COLORS.surface3,
    paddingHorizontal: 13,
    paddingVertical: 8,
    borderRadius: 999,
  },
  applyText: {
    color: COLORS.text,
    fontSize: 12,
    fontWeight: '600',
  },
  versionFoot: {
    color: COLORS.text3,
    fontSize: 11,
    textAlign: 'center',
    marginTop: 6,
  },
});
