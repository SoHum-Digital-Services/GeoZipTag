import React, { useState } from 'react';
import {
  Image,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import { Ionicons } from '@expo/vector-icons';
import { AttendanceRecord } from '../types';
import { COLORS } from '../utils/theme';

const APP_ICON = require('../../assets/app-icon.png');
const DEMO_RAVI = require('../../assets/demo-ravi.jpg');
const DEMO_TEAM = require('../../assets/demo-team.jpg');

interface ReportsScreenProps {
  latestRecord?: AttendanceRecord;
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export const ReportsScreen: React.FC<ReportsScreenProps> = ({ latestRecord }) => {
  const [reportType, setReportType] = useState<'single' | 'comparison'>('single');
  const [company, setCompany] = useState('SoHum Digital Services');
  const [project, setProject] = useState('Site Inspection & Attendance');
  const [location, setLocation] = useState(
    latestRecord?.locationLabel || 'Kukatpally, Hyderabad, Telangana'
  );
  const [notes, setNotes] = useState('Verified on-site progress and team attendance stamp.');
  const [primaryUri, setPrimaryUri] = useState<string | null>(latestRecord?.photoUri || null);
  const [beforeUri, setBeforeUri] = useState<string | null>(null);
  const [afterUri, setAfterUri] = useState<string | null>(latestRecord?.photoUri || null);

  const pickImage = async (setter: (uri: string) => void) => {
    const res = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      quality: 0.85,
    });
    if (!res.canceled && res.assets[0]?.uri) {
      setter(res.assets[0].uri);
    }
  };

  const exportPdf = async () => {
    const dateStr = new Date().toLocaleDateString();
    const html = `
      <html>
        <body style="font-family: -apple-system, sans-serif; padding: 28px; color: #16181a;">
          <div style="border-bottom: 2px solid #f2634e; padding-bottom: 12px; display: flex; justify-content: space-between; align-items: center;">
            <div>
              <h1 style="margin: 0; font-size: 20px;">${escapeHtml(company)}</h1>
              <p style="margin: 4px 0 0; font-size: 13px; color: #4e555c;">${escapeHtml(project)}</p>
            </div>
            <span style="font-size: 12px; color: #4e555c;">${escapeHtml(dateStr)}</span>
          </div>
          <p style="background: #f6f4ef; padding: 10px 12px; border-radius: 6px; font-size: 13px;">
            <strong>Location:</strong> ${escapeHtml(location)}
          </p>
          <div style="margin: 16px 0; font-size: 13px;">
            <strong>Notes:</strong><br/>${escapeHtml(notes)}
          </div>
          <p style="font-size: 11px; color: #64748B; text-align: center; border-top: 1px solid #dcd8cf; padding-top: 10px;">
            Generated with GeoZiptag (${reportType === 'single' ? 'Single photo' : 'Before and after'})
          </p>
        </body>
      </html>
    `;
    const { uri } = await Print.printToFileAsync({ html });
    if (await Sharing.isAvailableAsync()) {
      await Sharing.shareAsync(uri, { mimeType: 'application/pdf' });
    }
  };

  return (
    <ScrollView contentContainerStyle={styles.container} showsVerticalScrollIndicator={false}>
      <View style={styles.card}>
        <View style={styles.headerRow}>
          <View style={{ flex: 1 }}>
            <Text style={styles.title}>Create report</Text>
            <Text style={styles.subtitle}>Single photo or before-and-after PDF</Text>
          </View>
          <TouchableOpacity style={styles.btnPrimary} onPress={() => void exportPdf()}>
            <Ionicons name="document-text-outline" size={15} color={COLORS.accentInk} />
            <Text style={styles.btnPrimaryText}>Save PDF</Text>
          </TouchableOpacity>
        </View>

        <View style={styles.segRow}>
          <TouchableOpacity
            style={[styles.segItem, reportType === 'single' && styles.segItemActive]}
            onPress={() => setReportType('single')}
          >
            <Text style={[styles.segText, reportType === 'single' && styles.segTextActive]}>
              Single photo
            </Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.segItem, reportType === 'comparison' && styles.segItemActive]}
            onPress={() => setReportType('comparison')}
          >
            <Text
              style={[styles.segText, reportType === 'comparison' && styles.segTextActive]}
            >
              Before and after
            </Text>
          </TouchableOpacity>
        </View>

        <TextInput
          style={styles.input}
          placeholder="Company"
          placeholderTextColor={COLORS.text3}
          value={company}
          onChangeText={setCompany}
        />
        <TextInput
          style={styles.input}
          placeholder="Project"
          placeholderTextColor={COLORS.text3}
          value={project}
          onChangeText={setProject}
        />
        <TextInput
          style={styles.input}
          placeholder="Location"
          placeholderTextColor={COLORS.text3}
          value={location}
          onChangeText={setLocation}
        />
        <TextInput
          style={[styles.input, { minHeight: 68, textAlignVertical: 'top' }]}
          placeholder="Notes"
          placeholderTextColor={COLORS.text3}
          multiline
          value={notes}
          onChangeText={setNotes}
        />

        <View style={styles.pickRow}>
          {reportType === 'single' ? (
            <TouchableOpacity
              style={styles.btnSecondary}
              onPress={() => void pickImage(setPrimaryUri)}
            >
              <Text style={styles.btnSecondaryText}>Choose photo</Text>
            </TouchableOpacity>
          ) : (
            <>
              <TouchableOpacity
                style={styles.btnSecondary}
                onPress={() => void pickImage(setBeforeUri)}
              >
                <Text style={styles.btnSecondaryText}>Before photo</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.btnSecondary}
                onPress={() => void pickImage(setAfterUri)}
              >
                <Text style={styles.btnSecondaryText}>After photo</Text>
              </TouchableOpacity>
            </>
          )}
        </View>
      </View>

      <View style={styles.sheet}>
        <View style={styles.sheetHead}>
          <View style={styles.sheetBrand}>
            <Image source={APP_ICON} style={styles.sheetLogo} />
            <View>
              <Text style={styles.sheetCompany}>{company || 'Company'}</Text>
              <Text style={styles.sheetProject}>{project || 'Project'}</Text>
            </View>
          </View>
          <Text style={styles.sheetDate}>{new Date().toLocaleDateString()}</Text>
        </View>

        <View style={styles.locStrip}>
          <Text style={styles.locStripText}>Location: {location || '—'}</Text>
        </View>

        {reportType === 'single' ? (
          <Image
            source={primaryUri ? { uri: primaryUri } : DEMO_RAVI}
            style={styles.singlePhoto}
            resizeMode="cover"
          />
        ) : (
          <View style={styles.compareRow}>
            <View style={{ flex: 1 }}>
              <Image
                source={beforeUri ? { uri: beforeUri } : DEMO_RAVI}
                style={styles.comparePhoto}
                resizeMode="cover"
              />
              <Text style={styles.compareLabel}>BEFORE</Text>
            </View>
            <View style={{ flex: 1 }}>
              <Image
                source={afterUri ? { uri: afterUri } : DEMO_TEAM}
                style={styles.comparePhoto}
                resizeMode="cover"
              />
              <Text style={styles.compareLabel}>AFTER</Text>
            </View>
          </View>
        )}

        <View>
          <Text style={styles.notesTitle}>Notes</Text>
          <Text style={styles.notesBody}>{notes || 'No notes provided.'}</Text>
        </View>

        <Text style={styles.sheetFoot}>Generated with GeoZiptag</Text>
      </View>
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  container: {
    padding: 14,
    paddingBottom: 28,
    gap: 14,
  },
  card: {
    backgroundColor: COLORS.surface,
    borderRadius: 18,
    padding: 16,
    borderWidth: 1,
    borderColor: COLORS.line,
    gap: 10,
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
  pickRow: {
    flexDirection: 'row',
    gap: 8,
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
  sheet: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 16,
    gap: 12,
  },
  sheetHead: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    borderBottomWidth: 2,
    borderBottomColor: COLORS.accent,
    paddingBottom: 10,
  },
  sheetBrand: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flex: 1,
  },
  sheetLogo: {
    width: 36,
    height: 36,
    borderRadius: 8,
  },
  sheetCompany: {
    color: '#16181a',
    fontSize: 15,
    fontWeight: '800',
  },
  sheetProject: {
    color: '#4e555c',
    fontSize: 12,
  },
  sheetDate: {
    color: '#4e555c',
    fontSize: 11,
    fontWeight: '600',
  },
  locStrip: {
    backgroundColor: '#f6f4ef',
    borderRadius: 8,
    padding: 9,
  },
  locStripText: {
    color: '#16181a',
    fontSize: 12,
    fontWeight: '600',
  },
  singlePhoto: {
    width: '100%',
    height: 220,
    borderRadius: 10,
  },
  compareRow: {
    flexDirection: 'row',
    gap: 10,
  },
  comparePhoto: {
    width: '100%',
    height: 140,
    borderRadius: 8,
  },
  compareLabel: {
    textAlign: 'center',
    color: '#16181a',
    fontSize: 11,
    fontWeight: '700',
    marginTop: 4,
  },
  notesTitle: {
    color: '#16181a',
    fontSize: 13,
    fontWeight: '700',
  },
  notesBody: {
    color: '#4e555c',
    fontSize: 12,
    marginTop: 3,
  },
  sheetFoot: {
    borderTopWidth: 1,
    borderTopColor: '#dcd8cf',
    paddingTop: 8,
    textAlign: 'center',
    color: '#64748B',
    fontSize: 11,
  },
});
