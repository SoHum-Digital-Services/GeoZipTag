import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  Linking,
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
import { CameraView, useCameraPermissions } from 'expo-camera';
import * as Location from 'expo-location';
import * as ImagePicker from 'expo-image-picker';
import * as Sharing from 'expo-sharing';
import ViewShot from 'react-native-view-shot';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  AppPreferences,
  AttendanceRecord,
  CheckAction,
  EmployeeProfile,
  ShiftStatus,
  StampStyle,
} from '../types';
import {
  computeShiftStatus,
  formatCoordinates,
  formatIstClock,
  formatIstTimestamp,
  getInitials,
  parseCoordinates,
} from '../utils/attendance';
import { COLORS } from '../utils/theme';
import { StampOverlayCard } from '../components/StampOverlayCard';
import { HubPage } from '../components/AttendanceHubModal';

const APP_ICON = require('../../assets/app-icon.png');
const DEMO_RAVI = require('../../assets/demo-ravi.jpg');
const DEMO_TEAM = require('../../assets/demo-team.jpg');
const DEMO_ANITA = require('../../assets/demo-anita.jpg');

interface CameraScreenProps {
  roster: EmployeeProfile[];
  sections: string[];
  preferences: AppPreferences;
  latestRecord?: AttendanceRecord;
  onUpdatePreferences: (next: AppPreferences) => void;
  onRecordCreated: (records: AttendanceRecord[]) => void;
  onOpenSettings: () => void;
  onOpenReports: () => void;
  onOpenHub: (page: HubPage) => void;
}

type StatusMode = 'AUTO' | 'ON TIME' | 'LATE' | 'EARLY';

const STYLE_OPTIONS: { id: StampStyle; label: string }[] = [
  { id: 'satellite', label: 'Satellite' },
  { id: 'attendance', label: 'Attendance' },
  { id: 'weekoff', label: 'Week Off' },
  { id: 'group', label: 'Group' },
  { id: 'qr', label: 'QR Location' },
];

export const CameraScreen: React.FC<CameraScreenProps> = ({
  roster,
  sections,
  preferences,
  latestRecord,
  onUpdatePreferences,
  onRecordCreated,
  onOpenSettings,
  onOpenReports,
  onOpenHub,
}) => {
  const insets = useSafeAreaInsets();
  const [cameraPermission, requestCameraPermission] = useCameraPermissions();
  const [cameraReady, setCameraReady] = useState(false);
  const [facing, setFacing] = useState<'back' | 'front'>('front');
  const [flash, setFlash] = useState<'off' | 'on' | 'auto'>('off');
  const [captureMode, setCaptureMode] = useState<'photo' | 'video'>('photo');
  const [recording, setRecording] = useState(false);
  const [timerSeconds, setTimerSeconds] = useState<0 | 3 | 10>(0);
  const [countdown, setCountdown] = useState<number>(0);
  const [cameraPanelOpen, setCameraPanelOpen] = useState(false);
  const [capturing, setCapturing] = useState(false);

  const [stampStyle, setStampStyle] = useState<StampStyle>('attendance');
  const [action, setAction] = useState<Exclude<CheckAction, 'WEEK OFF'>>('LOG IN');
  const [statusMode, setStatusMode] = useState<StatusMode>('AUTO');
  const [sectionFilter, setSectionFilter] = useState<string>('ALL');
  const [rosterSearch, setRosterSearch] = useState('');
  const [selectedIds, setSelectedIds] = useState<string[]>(() =>
    roster[1] ? [roster[1].id] : roster[0] ? [roster[0].id] : []
  );

  const [locationLabel, setLocationLabel] = useState('Locating GPS...');
  const [coordinates, setCoordinates] = useState('Waiting for GPS fix');
  const [gpsReady, setGpsReady] = useState(false);
  const [manualLocation, setManualLocation] = useState(false);
  const [stampNote, setStampNote] = useState('');
  const [gpsStatus, setGpsStatus] = useState('');
  const [weekOffImageUri, setWeekOffImageUri] = useState<string | null>(null);

  const [logChoiceOpen, setLogChoiceOpen] = useState(false);
  const [staffSheetOpen, setStaffSheetOpen] = useState(false);
  const [locationSheetOpen, setLocationSheetOpen] = useState(false);
  const [styleSheetOpen, setStyleSheetOpen] = useState(false);
  const [previewUri, setPreviewUri] = useState<string | null>(null);
  const [toast, setToast] = useState('');
  const [composePhotoUri, setComposePhotoUri] = useState<string | null>(null);

  const cameraRef = useRef<CameraView | null>(null);
  const composerRef = useRef<React.ComponentRef<typeof ViewShot> | null>(null);

  const filterSections = useMemo(
    () => ['ALL', ...Array.from(new Set([...sections, ...roster.map((e) => e.teamSection)]))],
    [sections, roster]
  );

  const visibleRoster = useMemo(() => {
    const q = rosterSearch.trim().toLowerCase();
    return roster.filter((emp) => {
      if (sectionFilter !== 'ALL' && emp.teamSection !== sectionFilter) return false;
      if (q && !`${emp.id} ${emp.name} ${emp.teamSection}`.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [roster, sectionFilter, rosterSearch]);

  useEffect(() => {
    setSelectedIds((prev) => {
      const valid = prev.filter((id) => roster.some((e) => e.id === id));
      if (valid.length > 0) return stampStyle === 'group' ? valid : [valid[0]];
      return roster[0] ? [roster[0].id] : [];
    });
  }, [roster, stampStyle]);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(''), 2400);
    return () => clearTimeout(t);
  }, [toast]);

  useEffect(() => {
    let subscription: Location.LocationSubscription | null = null;
    let cancelled = false;

    const applyPosition = async (loc: Location.LocationObject) => {
      if (cancelled || manualLocation) return;
      setGpsReady(true);
      setCoordinates(formatCoordinates(loc.coords.latitude, loc.coords.longitude));
      setGpsStatus(`Live GPS (±${Math.round(loc.coords.accuracy ?? 10)}m)`);
      try {
        const places = await Location.reverseGeocodeAsync({
          latitude: loc.coords.latitude,
          longitude: loc.coords.longitude,
        });
        const p = places[0];
        if (p && !cancelled) {
          const parts = [p.name || p.street, p.district || p.city, p.region]
            .filter(Boolean)
            .slice(0, 3);
          if (parts.length > 0) setLocationLabel(parts.join(', '));
        }
      } catch {
        if (!cancelled) setLocationLabel('GPS Location');
      }
    };

    (async () => {
      if (cameraPermission && !cameraPermission.granted && cameraPermission.canAskAgain) {
        await requestCameraPermission();
      }
      if (cancelled) return;

      let locPerm = await Location.getForegroundPermissionsAsync();
      if (locPerm.status !== 'granted' && locPerm.canAskAgain) {
        locPerm = await Location.requestForegroundPermissionsAsync();
      }
      if (cancelled || locPerm.status !== 'granted') {
        if (!cancelled) {
          setGpsReady(false);
          setLocationLabel('Timestamp only');
          setGpsStatus('Enable Location permission for GPS & satellite map.');
        }
        return;
      }

      try {
        const last = await Location.getLastKnownPositionAsync();
        if (last) void applyPosition(last);

        const current = await Location.getCurrentPositionAsync({
          accuracy: Location.Accuracy.Balanced,
        });
        void applyPosition(current);

        subscription = await Location.watchPositionAsync(
          { accuracy: Location.Accuracy.Balanced, distanceInterval: 15 },
          (pos) => {
            void applyPosition(pos);
          }
        );
      } catch (err) {
        if (!cancelled) {
          setGpsStatus(err instanceof Error ? err.message : 'GPS unavailable');
        }
      }
    })();

    return () => {
      cancelled = true;
      subscription?.remove();
    };
  }, [cameraPermission?.status, manualLocation]);

  const refreshLiveGps = async () => {
    setManualLocation(false);
    try {
      setGpsStatus('Fetching live GPS...');
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== 'granted') {
        setGpsReady(false);
        setGpsStatus('Location permission denied.');
        return;
      }
      const loc = await Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.High,
      });
      setGpsReady(true);
      setCoordinates(formatCoordinates(loc.coords.latitude, loc.coords.longitude));
      try {
        const places = await Location.reverseGeocodeAsync({
          latitude: loc.coords.latitude,
          longitude: loc.coords.longitude,
        });
        const p = places[0];
        if (p) {
          const parts = [p.name || p.street, p.district || p.city, p.region]
            .filter(Boolean)
            .slice(0, 3);
          if (parts.length > 0) setLocationLabel(parts.join(', '));
        }
      } catch {
        setLocationLabel('GPS Location');
      }
      setGpsStatus(`Live GPS (±${Math.round(loc.coords.accuracy ?? 10)}m)`);
    } catch (err) {
      setGpsStatus(err instanceof Error ? err.message : 'GPS unavailable');
    }
  };

  const pickWeekOffPhoto = async () => {
    const res = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      quality: 0.85,
    });
    if (!res.canceled && res.assets[0]?.uri) {
      setWeekOffImageUri(res.assets[0].uri);
    }
  };

  const toggleEmployee = (id: string) => {
    if (stampStyle !== 'group') {
      setSelectedIds([id]);
      setStaffSheetOpen(false);
      return;
    }
    setSelectedIds((prev) =>
      prev.includes(id)
        ? prev.filter((item) => item !== id)
        : prev.length < 20
          ? [...prev, id]
          : prev
    );
  };

  // Stamp Card Interactive Gestures (mirrors cardGesture in web/camera.js)
  const handleStepStyle = (dir: -1 | 1) => {
    const idx = STYLE_OPTIONS.findIndex((o) => o.id === stampStyle);
    const nextIdx = Math.max(0, Math.min(STYLE_OPTIONS.length - 1, idx + dir));
    const next = STYLE_OPTIONS[nextIdx];
    if (next && next.id !== stampStyle) {
      setStampStyle(next.id);
      setLogChoiceOpen(false);
      if (next.id !== 'group') {
        setSelectedIds((prev) => (prev.length > 0 ? [prev[0]] : roster[0] ? [roster[0].id] : []));
      }
    }
  };

  const handleStepEmployee = (dir: -1 | 1) => {
    if (stampStyle === 'group' || roster.length === 0) return;
    const currentId = selectedIds[0];
    const idx = roster.findIndex((e) => e.id === currentId);
    const nextIdx = Math.max(0, Math.min(roster.length - 1, (idx < 0 ? 0 : idx) + dir));
    const next = roster[nextIdx];
    if (next && next.id !== currentId) {
      setSelectedIds([next.id]);
      setLogChoiceOpen(false);
    }
  };

  const handleFlipLog = () => {
    if (stampStyle === 'weekoff') return;
    setAction((prev) => (prev === 'LOG IN' ? 'LOG OUT' : 'LOG IN'));
    setLogChoiceOpen(false);
  };

  const handleTapLeftTile = () => {
    if (stampStyle === 'attendance' || stampStyle === 'group') {
      setLogChoiceOpen((v) => !v);
    } else if (stampStyle === 'weekoff') {
      void pickWeekOffPhoto();
    } else {
      const parsed = parseCoordinates(coordinates);
      if (parsed) {
        const url = `https://www.google.com/maps/search/?api=1&query=${parsed.lat.toFixed(6)},${parsed.lon.toFixed(6)}`;
        void Linking.openURL(url);
      }
    }
  };

  const handleTapBody = () => {
    setLogChoiceOpen(false);
    if (stampStyle === 'attendance' || stampStyle === 'group' || stampStyle === 'weekoff') {
      setStaffSheetOpen(true);
    } else {
      setLocationSheetOpen(true);
    }
  };

  const activeRoster = useMemo(
    () => roster.filter((emp) => selectedIds.includes(emp.id)),
    [roster, selectedIds]
  );

  const isAttendanceStyle =
    stampStyle === 'attendance' || stampStyle === 'group' || stampStyle === 'weekoff';
  const effectiveAction: CheckAction = stampStyle === 'weekoff' ? 'WEEK OFF' : action;
  const previewStatus: ShiftStatus = useMemo(() => {
    if (effectiveAction === 'WEEK OFF') return 'WEEK OFF';
    if (statusMode !== 'AUTO') return statusMode;
    return activeRoster[0] ? computeShiftStatus(activeRoster[0], effectiveAction) : 'ON TIME';
  }, [effectiveAction, statusMode, activeRoster]);

  const sampleSource =
    stampStyle === 'group'
      ? DEMO_TEAM
      : stampStyle === 'weekoff'
        ? weekOffImageUri
          ? { uri: weekOffImageUri }
          : DEMO_ANITA
        : DEMO_RAVI;

  const liveCameraOn =
    Boolean(cameraPermission?.granted) && !(stampStyle === 'weekoff' && weekOffImageUri);

  const runPhotoCapture = async () => {
    if (capturing) return;
    if (isAttendanceStyle && activeRoster.length === 0) return;

    setCapturing(true);
    try {
      let rawUri: string | null = null;
      if (liveCameraOn && cameraReady && cameraRef.current) {
        const pic = await cameraRef.current.takePictureAsync({ quality: 0.85 });
        rawUri = pic?.uri ?? null;
      } else if (stampStyle === 'weekoff' && weekOffImageUri) {
        rawUri = weekOffImageUri;
      }

      setComposePhotoUri(rawUri);
      await new Promise((r) => setTimeout(r, 120));

      let finalUri: string | undefined;
      if (composerRef.current?.capture) {
        finalUri = await composerRef.current.capture();
      }

      const now = new Date();
      const timestamp = formatIstTimestamp(now);
      const targetEmployees = activeRoster.length > 0 ? activeRoster : roster.slice(0, 1);

      const resolveStatus = (emp: EmployeeProfile): ShiftStatus => {
        if (effectiveAction === 'WEEK OFF') return 'WEEK OFF';
        if (statusMode === 'AUTO') return computeShiftStatus(emp, effectiveAction, now);
        return statusMode;
      };

      const created: AttendanceRecord[] = targetEmployees.map((emp, idx) => ({
        id: `rec-${Date.now()}-${idx}`,
        employeeId: emp.id,
        employeeName: emp.name,
        teamSection: emp.teamSection,
        action: effectiveAction,
        status: resolveStatus(emp),
        timestamp,
        isoTimestamp: now.toISOString(),
        locationLabel:
          effectiveAction === 'WEEK OFF' ? 'Week Off (Location Hidden)' : locationLabel,
        coordinates: effectiveAction === 'WEEK OFF' ? '—' : coordinates,
        photoNote:
          stampNote.trim() ||
          (stampStyle === 'group'
            ? `Group photo (${targetEmployees.length} tagged)`
            : stampStyle === 'weekoff'
              ? 'Week Off entry'
              : stampStyle === 'qr'
                ? 'QR Location stamp'
                : stampStyle === 'satellite'
                  ? 'Satellite stamp'
                  : 'Attendance stamp'),
        photoUri: finalUri,
        peopleInPhoto: targetEmployees.length,
        stampStyle,
      }));

      onRecordCreated(created);
      if (finalUri) setPreviewUri(finalUri);
      setToast(
        stampStyle === 'satellite' || stampStyle === 'qr'
          ? `Stamped ${stampStyle.toUpperCase()}`
          : `Stamped ${effectiveAction}`
      );
    } catch (err) {
      setToast(err instanceof Error ? err.message : 'Capture failed');
    } finally {
      setCapturing(false);
    }
  };

  const handleShutterPress = async () => {
    setLogChoiceOpen(false);
    setCameraPanelOpen(false);

    if (captureMode === 'video') {
      if (!liveCameraOn || !cameraRef.current) {
        setToast('Start camera to record video');
        return;
      }
      if (recording) {
        cameraRef.current.stopRecording();
        setRecording(false);
        return;
      }
      setRecording(true);
      try {
        const videoRes = await cameraRef.current.recordAsync({ maxDuration: 60 });
        if (videoRes?.uri && (await Sharing.isAvailableAsync())) {
          await Sharing.shareAsync(videoRes.uri, { mimeType: 'video/mp4' });
        }
      } catch {
        setToast('Video recording stopped');
      } finally {
        setRecording(false);
      }
      return;
    }

    if (timerSeconds > 0 && countdown === 0) {
      for (let s = timerSeconds; s >= 1; s--) {
        setCountdown(s);
        await new Promise((r) => setTimeout(r, 1000));
      }
      setCountdown(0);
    }
    await runPhotoCapture();
  };

  const sharePhoto = async (uri: string) => {
    if (await Sharing.isAvailableAsync()) {
      await Sharing.shareAsync(uri, { mimeType: 'image/jpeg' });
    }
  };

  const clockLabel = formatIstClock();
  const lastThumbUri = latestRecord?.photoUri || previewUri;

  return (
    <View style={styles.root}>
      {/* Original camera-header */}
      <View style={[styles.header, { paddingTop: insets.top + 6 }]}>
        <View style={styles.wordmark}>
          <Image source={APP_ICON} style={styles.brandMark} />
          <Text style={styles.brandName}>GeoZiptag</Text>
        </View>

        <View style={styles.headerTools}>
          <TouchableOpacity
            style={styles.headerIconBtn}
            onPress={() => setStyleSheetOpen(true)}
            accessibilityLabel="Stamp style"
          >
            <Ionicons name="layers-outline" size={20} color={COLORS.text} />
          </TouchableOpacity>
          <TouchableOpacity
            style={styles.headerIconBtn}
            onPress={() => setLocationSheetOpen(true)}
            accessibilityLabel="Location"
          >
            <Ionicons name="location-outline" size={20} color={COLORS.text} />
            {gpsReady && <View style={styles.gpsDot} />}
          </TouchableOpacity>
          <TouchableOpacity
            style={styles.headerIconBtn}
            onPress={() => setStaffSheetOpen(true)}
            accessibilityLabel="Employee"
          >
            <Ionicons name="person-outline" size={20} color={COLORS.text} />
          </TouchableOpacity>
          <TouchableOpacity
            style={styles.headerIconBtn}
            onPress={onOpenReports}
            accessibilityLabel="Reports"
          >
            <Ionicons name="document-text-outline" size={20} color={COLORS.text} />
          </TouchableOpacity>
          <TouchableOpacity
            style={styles.headerIconBtn}
            onPress={onOpenSettings}
            accessibilityLabel="Settings"
          >
            <Ionicons name="options-outline" size={20} color={COLORS.text} />
          </TouchableOpacity>
        </View>
      </View>

      {/* Camera Panel Dropdown (Grid, Timer, Ratio, Add text) */}
      {cameraPanelOpen && (
        <View style={styles.cameraPanel}>
          <TouchableOpacity
            style={styles.panelTile}
            onPress={() => {
              const next =
                preferences.photoRatio === '16:9'
                  ? '4:3'
                  : preferences.photoRatio === '4:3'
                    ? '1:1'
                    : '16:9';
              onUpdatePreferences({ ...preferences, photoRatio: next });
            }}
          >
            <Ionicons name="crop-outline" size={18} color={COLORS.text} />
            <Text style={styles.panelTileTitle}>Ratio</Text>
            <Text style={styles.panelTileSub}>{preferences.photoRatio}</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.panelTile, preferences.showGrid && styles.panelTileActive]}
            onPress={() =>
              onUpdatePreferences({ ...preferences, showGrid: !preferences.showGrid })
            }
          >
            <Ionicons name="grid-outline" size={18} color={COLORS.text} />
            <Text style={styles.panelTileTitle}>Grid</Text>
            <Text style={styles.panelTileSub}>{preferences.showGrid ? 'On' : 'Off'}</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.panelTile, timerSeconds > 0 && styles.panelTileActive]}
            onPress={() =>
              setTimerSeconds((t) => (t === 0 ? 3 : t === 3 ? 10 : 0))
            }
          >
            <Ionicons name="timer-outline" size={18} color={COLORS.text} />
            <Text style={styles.panelTileTitle}>Timer</Text>
            <Text style={styles.panelTileSub}>
              {timerSeconds === 0 ? 'Off' : `${timerSeconds}s`}
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.panelTile}
            onPress={() => {
              setCameraPanelOpen(false);
              setLocationSheetOpen(true);
            }}
          >
            <Ionicons name="text-outline" size={18} color={COLORS.text} />
            <Text style={styles.panelTileTitle}>Add text</Text>
            <Text style={styles.panelTileSub} numberOfLines={1}>
              {stampNote.trim() || 'On stamp'}
            </Text>
          </TouchableOpacity>
        </View>
      )}

      {/* Viewfinder */}
      <View style={styles.viewfinder}>
        {liveCameraOn ? (
          <CameraView
            ref={cameraRef}
            style={StyleSheet.absoluteFill}
            facing={facing}
            flash={flash}
            mode={captureMode === 'video' ? 'video' : 'picture'}
            onCameraReady={() => setCameraReady(true)}
          />
        ) : (
          <Image source={sampleSource} style={StyleSheet.absoluteFill} resizeMode="cover" />
        )}

        {preferences.showGrid && (
          <View style={StyleSheet.absoluteFill} pointerEvents="none">
            <View style={[styles.gridLineH, { top: '33.3%' }]} />
            <View style={[styles.gridLineH, { top: '66.6%' }]} />
            <View style={[styles.gridLineV, { left: '33.3%' }]} />
            <View style={[styles.gridLineV, { left: '66.6%' }]} />
          </View>
        )}

        {countdown > 0 && (
          <View style={styles.countdownOverlay} pointerEvents="none">
            <Text style={styles.countdownText}>{countdown}</Text>
          </View>
        )}

        {!cameraPermission?.granted && (
          <TouchableOpacity
            style={styles.permBanner}
            onPress={() => void requestCameraPermission()}
          >
            <Ionicons name="camera" size={16} color={COLORS.accentInk} />
            <Text style={styles.permBannerText}>Start camera</Text>
          </TouchableOpacity>
        )}

        {/* Quick Log in / Log out popover when tapping left tile */}
        {logChoiceOpen && (
          <View style={styles.logChoice}>
            <TouchableOpacity
              style={[styles.logChoiceBtn, action === 'LOG IN' && styles.logChoiceBtnActive]}
              onPress={() => {
                setAction('LOG IN');
                setLogChoiceOpen(false);
              }}
            >
              <Text
                style={[
                  styles.logChoiceText,
                  action === 'LOG IN' && styles.logChoiceTextActive,
                ]}
              >
                Log in
              </Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.logChoiceBtn, action === 'LOG OUT' && styles.logChoiceBtnActive]}
              onPress={() => {
                setAction('LOG OUT');
                setLogChoiceOpen(false);
              }}
            >
              <Text
                style={[
                  styles.logChoiceText,
                  action === 'LOG OUT' && styles.logChoiceTextActive,
                ]}
              >
                Log out
              </Text>
            </TouchableOpacity>
            <Text style={styles.logChoiceHint}>Swipe tile to flip · swipe card for style</Text>
          </View>
        )}

        {/* Interactive Stamp Card with full swipe & tap gestures */}
        <View
          style={[
            styles.stampOverlay,
            preferences.stampPosition === 'top' ? styles.stampTop : styles.stampBottom,
          ]}
        >
          <StampOverlayCard
            stampStyle={stampStyle}
            action={effectiveAction}
            status={previewStatus}
            clockLabel={clockLabel}
            locationLabel={locationLabel}
            coordinates={coordinates}
            note={stampNote}
            employees={activeRoster.length > 0 ? activeRoster : roster.slice(0, 1)}
            mapLayer={preferences.mapLayer}
            mapZoom={preferences.mapZoom}
            position={preferences.stampPosition}
            interactive
            onStepStyle={handleStepStyle}
            onStepEmployee={handleStepEmployee}
            onFlipLog={handleFlipLog}
            onTapLeftTile={handleTapLeftTile}
            onTapBody={handleTapBody}
          />
        </View>

        {!!toast && (
          <View style={styles.toastPill}>
            <Text style={styles.toastText}>{toast}</Text>
          </View>
        )}
      </View>

      {/* Bottom Controls */}
      <View style={[styles.controls, { paddingBottom: insets.bottom + 8 }]}>
        {/* Location Bar */}
        <TouchableOpacity
          style={styles.locationRow}
          onPress={() => setLocationSheetOpen(true)}
        >
          <Ionicons name="location-outline" size={16} color={COLORS.tealBright} />
          <Text style={styles.locationRowText} numberOfLines={1}>
            {stampStyle === 'weekoff' ? 'Week Off · no GPS' : locationLabel}
          </Text>
          <Ionicons name="chevron-forward" size={16} color={COLORS.text3} />
        </TouchableOpacity>

        {/* 5 Stamp Style Pills */}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.styleTrack}
        >
          {STYLE_OPTIONS.map((opt) => {
            const active = stampStyle === opt.id;
            return (
              <TouchableOpacity
                key={opt.id}
                onPress={() => {
                  setStampStyle(opt.id);
                  setLogChoiceOpen(false);
                  if (opt.id !== 'group') {
                    setSelectedIds((prev) =>
                      prev.length > 0 ? [prev[0]] : roster[0] ? [roster[0].id] : []
                    );
                  }
                }}
                style={[styles.stylePill, active && styles.stylePillActive]}
              >
                <Text style={[styles.stylePillText, active && styles.stylePillTextActive]}>
                  {opt.label}
                </Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>

        {/* Shutter Dock */}
        <View style={styles.captureDock}>
          <TouchableOpacity
            style={styles.dockSlot}
            onPress={() => (lastThumbUri ? setPreviewUri(lastThumbUri) : undefined)}
            disabled={!lastThumbUri}
          >
            {lastThumbUri ? (
              <Image source={{ uri: lastThumbUri }} style={styles.lastThumb} />
            ) : (
              <View style={styles.dockTool}>
                <Ionicons name="image-outline" size={20} color={COLORS.text2} />
              </View>
            )}
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.dockTool}
            onPress={() =>
              setFlash((f) => (f === 'off' ? 'auto' : f === 'auto' ? 'on' : 'off'))
            }
          >
            <Ionicons
              name={flash === 'off' ? 'flash-off-outline' : 'flash'}
              size={20}
              color={flash === 'off' ? COLORS.text2 : COLORS.cream}
            />
          </TouchableOpacity>

          <TouchableOpacity
            style={[
              styles.shutter,
              captureMode === 'video' && styles.shutterVideo,
            ]}
            onPress={() => void handleShutterPress()}
            disabled={capturing}
            activeOpacity={0.85}
          >
            {capturing ? (
              <ActivityIndicator color={COLORS.bg} />
            ) : (
              <View
                style={[
                  styles.shutterInner,
                  captureMode === 'video' && styles.shutterInnerVideo,
                  recording && styles.shutterInnerRecording,
                ]}
              />
            )}
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.dockTool, cameraPanelOpen && styles.dockToolActive]}
            onPress={() => setCameraPanelOpen((v) => !v)}
          >
            <Ionicons
              name="aperture-outline"
              size={20}
              color={cameraPanelOpen ? COLORS.accentHover : COLORS.text2}
            />
          </TouchableOpacity>

          {stampStyle === 'weekoff' ? (
            <TouchableOpacity style={styles.dockTool} onPress={pickWeekOffPhoto}>
              <Ionicons name="cloud-upload-outline" size={20} color={COLORS.text2} />
            </TouchableOpacity>
          ) : (
            <TouchableOpacity
              style={styles.dockTool}
              onPress={() => setFacing((f) => (f === 'back' ? 'front' : 'back'))}
            >
              <Ionicons name="camera-reverse-outline" size={20} color={COLORS.text2} />
            </TouchableOpacity>
          )}
        </View>

        {/* Photo / Video Switch (matches #modeSwitch in web/index.html) */}
        <View style={styles.modeSwitch}>
          {(['photo', 'video'] as const).map((m) => (
            <TouchableOpacity
              key={m}
              style={[styles.modeBtn, captureMode === m && styles.modeBtnActive]}
              onPress={() => setCaptureMode(m)}
            >
              <Text
                style={[styles.modeBtnText, captureMode === m && styles.modeBtnTextActive]}
              >
                {m.toUpperCase()}
              </Text>
            </TouchableOpacity>
          ))}
        </View>
      </View>

      {/* Hidden ViewShot Composer */}
      <View style={styles.hiddenComposer} pointerEvents="none">
        <ViewShot
          ref={composerRef}
          options={{ format: 'jpg', quality: 0.9 }}
          style={styles.composerCanvas}
        >
          <Image
            source={composePhotoUri ? { uri: composePhotoUri } : sampleSource}
            style={StyleSheet.absoluteFill}
            resizeMode="cover"
          />
          <View
            style={[
              styles.composerOverlay,
              preferences.stampPosition === 'top' ? styles.stampTop : styles.stampBottom,
            ]}
          >
            <StampOverlayCard
              stampStyle={stampStyle}
              action={effectiveAction}
              status={previewStatus}
              clockLabel={clockLabel}
              locationLabel={locationLabel}
              coordinates={coordinates}
              note={stampNote}
              employees={activeRoster.length > 0 ? activeRoster : roster.slice(0, 1)}
              mapLayer={preferences.mapLayer}
              mapZoom={preferences.mapZoom}
              position={preferences.stampPosition}
              showGroupBox
            />
          </View>
        </ViewShot>
      </View>

      {/* Stamp Style Sheet */}
      <Modal visible={styleSheetOpen} transparent animationType="slide">
        <Pressable style={styles.modalBackdrop} onPress={() => setStyleSheetOpen(false)}>
          <Pressable style={styles.sheetCard} onPress={() => {}}>
            <View style={styles.sheetHead}>
              <Text style={styles.sheetTitle}>Stamp style</Text>
              <TouchableOpacity
                style={styles.sheetDone}
                onPress={() => setStyleSheetOpen(false)}
              >
                <Ionicons name="close" size={18} color={COLORS.text} />
              </TouchableOpacity>
            </View>
            {STYLE_OPTIONS.map((opt) => (
              <TouchableOpacity
                key={opt.id}
                style={[styles.optionRow, stampStyle === opt.id && styles.optionRowActive]}
                onPress={() => {
                  setStampStyle(opt.id);
                  setStyleSheetOpen(false);
                }}
              >
                <Text style={styles.optionTitle}>{opt.label}</Text>
                {stampStyle === opt.id && (
                  <Ionicons name="checkmark" size={18} color={COLORS.accent} />
                )}
              </TouchableOpacity>
            ))}
          </Pressable>
        </Pressable>
      </Modal>

      {/* Employee Picker Sheet */}
      <Modal visible={staffSheetOpen} transparent animationType="slide">
        <Pressable style={styles.modalBackdrop} onPress={() => setStaffSheetOpen(false)}>
          <Pressable style={styles.sheetCard} onPress={() => {}}>
            <View style={styles.sheetHead}>
              <Text style={styles.sheetTitle}>Employee</Text>
              <TouchableOpacity
                style={styles.sheetDone}
                onPress={() => setStaffSheetOpen(false)}
              >
                <Ionicons name="close" size={18} color={COLORS.text} />
              </TouchableOpacity>
            </View>

            <View style={styles.groupSwitchRow}>
              <View style={{ flex: 1 }}>
                <Text style={styles.optionTitle}>Group photo</Text>
                <Text style={styles.hint}>One photo, several people</Text>
              </View>
              <Switch
                value={stampStyle === 'group'}
                onValueChange={(on) => setStampStyle(on ? 'group' : 'attendance')}
                trackColor={{ false: COLORS.surface3, true: COLORS.accent }}
              />
            </View>

            {stampStyle !== 'weekoff' && (
              <View style={styles.segRow}>
                {(['LOG IN', 'LOG OUT'] as const).map((item) => (
                  <TouchableOpacity
                    key={item}
                    style={[styles.segItem, action === item && styles.segItemActive]}
                    onPress={() => setAction(item)}
                  >
                    <Text
                      style={[
                        styles.segItemText,
                        action === item && styles.segItemTextActive,
                      ]}
                    >
                      {item}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>
            )}

            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ maxHeight: 36 }}>
              <View style={styles.chipRow}>
                {(['AUTO', 'ON TIME', 'LATE', 'EARLY'] as const).map((st) => (
                  <TouchableOpacity
                    key={st}
                    style={[styles.chip, statusMode === st && styles.chipActive]}
                    onPress={() => setStatusMode(st)}
                  >
                    <Text
                      style={[styles.chipText, statusMode === st && styles.chipTextActive]}
                    >
                      {st === 'AUTO' ? 'Automatic' : st}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>
            </ScrollView>

            <TextInput
              style={styles.input}
              placeholder="Search ID or name"
              placeholderTextColor={COLORS.text3}
              value={rosterSearch}
              onChangeText={setRosterSearch}
            />

            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ maxHeight: 36 }}>
              <View style={styles.chipRow}>
                {filterSections.map((sec) => (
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

            <ScrollView style={{ maxHeight: 220 }}>
              {visibleRoster.map((emp) => {
                const selected = selectedIds.includes(emp.id);
                return (
                  <TouchableOpacity
                    key={emp.id}
                    style={[styles.staffRow, selected && styles.staffRowSelected]}
                    onPress={() => toggleEmployee(emp.id)}
                  >
                    <View style={styles.avatar}>
                      <Text style={styles.avatarText}>{getInitials(emp.name)}</Text>
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.staffName}>
                        {emp.id} · {emp.name}
                      </Text>
                      <Text style={styles.staffSub}>
                        {emp.teamSection} · {emp.shiftLabel}
                      </Text>
                    </View>
                    <View style={[styles.checkBox, selected && styles.checkBoxChecked]}>
                      {selected && (
                        <Ionicons name="checkmark" size={14} color={COLORS.accentInk} />
                      )}
                    </View>
                  </TouchableOpacity>
                );
              })}
            </ScrollView>

            <TouchableOpacity
              style={styles.manageIdsBtn}
              onPress={() => {
                setStaffSheetOpen(false);
                onOpenHub('employees');
              }}
            >
              <Text style={styles.manageIdsText}>Add or import IDs</Text>
            </TouchableOpacity>
          </Pressable>
        </Pressable>
      </Modal>

      {/* Location Sheet */}
      <Modal visible={locationSheetOpen} transparent animationType="slide">
        <Pressable style={styles.modalBackdrop} onPress={() => setLocationSheetOpen(false)}>
          <Pressable style={styles.sheetCard} onPress={() => {}}>
            <View style={styles.sheetHead}>
              <Text style={styles.sheetTitle}>Location</Text>
              <TouchableOpacity
                style={styles.sheetDone}
                onPress={() => setLocationSheetOpen(false)}
              >
                <Ionicons name="close" size={18} color={COLORS.text} />
              </TouchableOpacity>
            </View>

            <Text style={styles.fieldLabel}>Place label</Text>
            <TextInput
              style={styles.input}
              value={locationLabel}
              onChangeText={(text) => {
                setManualLocation(true);
                setLocationLabel(text);
              }}
            />

            <Text style={styles.fieldLabel}>Coordinates</Text>
            <TextInput
              style={[styles.input, { color: COLORS.coordinate }]}
              value={coordinates}
              onChangeText={(text) => {
                setManualLocation(true);
                setCoordinates(text);
              }}
            />

            <Text style={styles.fieldLabel}>Note</Text>
            <TextInput
              style={styles.input}
              placeholder="e.g. Foundation inspection, Block B"
              placeholderTextColor={COLORS.text3}
              value={stampNote}
              onChangeText={setStampNote}
            />

            <TouchableOpacity style={styles.primaryBtn} onPress={refreshLiveGps}>
              <Ionicons name="locate" size={16} color={COLORS.accentInk} />
              <Text style={styles.primaryBtnText}>Use my GPS</Text>
            </TouchableOpacity>
            {!!gpsStatus && <Text style={styles.hint}>{gpsStatus}</Text>}
          </Pressable>
        </Pressable>
      </Modal>

      {/* Photo Review Modal */}
      <Modal visible={!!previewUri} transparent animationType="fade">
        <Pressable style={styles.modalBackdrop} onPress={() => setPreviewUri(null)}>
          <Pressable style={styles.sheetCard} onPress={() => {}}>
            <View style={styles.sheetHead}>
              <Text style={styles.sheetTitle}>Stamped photo</Text>
              <TouchableOpacity
                style={styles.sheetDone}
                onPress={() => setPreviewUri(null)}
              >
                <Ionicons name="close" size={18} color={COLORS.text} />
              </TouchableOpacity>
            </View>
            {previewUri && (
              <Image
                source={{ uri: previewUri }}
                style={styles.previewImage}
                resizeMode="contain"
              />
            )}
            {previewUri && (
              <TouchableOpacity
                style={styles.primaryBtn}
                onPress={() => void sharePhoto(previewUri)}
              >
                <Ionicons name="share-outline" size={16} color={COLORS.accentInk} />
                <Text style={styles.primaryBtnText}>Save or Share</Text>
              </TouchableOpacity>
            )}
          </Pressable>
        </Pressable>
      </Modal>
    </View>
  );
};

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: COLORS.bg,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingBottom: 6,
    backgroundColor: COLORS.bg,
  },
  wordmark: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  brandMark: {
    width: 28,
    height: 28,
    borderRadius: 7,
  },
  brandName: {
    color: COLORS.text,
    fontSize: 17,
    fontWeight: '800',
    letterSpacing: -0.3,
  },
  headerTools: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
  },
  headerIconBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  gpsDot: {
    position: 'absolute',
    top: 7,
    right: 7,
    width: 7,
    height: 7,
    borderRadius: 4,
    backgroundColor: COLORS.ok,
    borderWidth: 1.5,
    borderColor: COLORS.bg,
  },
  cameraPanel: {
    flexDirection: 'row',
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    backgroundColor: COLORS.surface,
    borderTopWidth: 1,
    borderBottomWidth: 1,
    borderColor: COLORS.line,
  },
  panelTile: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 8,
    paddingHorizontal: 4,
    borderRadius: 12,
    backgroundColor: COLORS.surface2,
    gap: 2,
  },
  panelTileActive: {
    borderWidth: 1,
    borderColor: COLORS.accent,
  },
  panelTileTitle: {
    color: COLORS.text,
    fontSize: 11,
    fontWeight: '600',
  },
  panelTileSub: {
    color: COLORS.text3,
    fontSize: 9.5,
  },
  viewfinder: {
    flex: 1,
    backgroundColor: '#000',
    overflow: 'hidden',
    borderRadius: 16,
    marginHorizontal: 6,
  },
  gridLineH: {
    position: 'absolute',
    left: 0,
    right: 0,
    height: 1,
    backgroundColor: 'rgba(255,255,255,0.2)',
  },
  gridLineV: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    width: 1,
    backgroundColor: 'rgba(255,255,255,0.2)',
  },
  countdownOverlay: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(0,0,0,0.35)',
  },
  countdownText: {
    color: '#FFFFFF',
    fontSize: 72,
    fontWeight: '800',
  },
  permBanner: {
    position: 'absolute',
    alignSelf: 'center',
    top: '40%',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: COLORS.accent,
    paddingHorizontal: 18,
    paddingVertical: 11,
    borderRadius: 999,
  },
  permBannerText: {
    color: COLORS.accentInk,
    fontSize: 14,
    fontWeight: '700',
  },
  logChoice: {
    position: 'absolute',
    left: 12,
    bottom: 114,
    backgroundColor: COLORS.surface,
    borderRadius: 14,
    padding: 8,
    borderWidth: 1,
    borderColor: COLORS.lineStrong,
    gap: 6,
    zIndex: 20,
  },
  logChoiceBtn: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 999,
    backgroundColor: COLORS.surface2,
  },
  logChoiceBtnActive: {
    backgroundColor: COLORS.accent,
  },
  logChoiceText: {
    color: COLORS.text,
    fontSize: 12.5,
    fontWeight: '600',
  },
  logChoiceTextActive: {
    color: COLORS.accentInk,
    fontWeight: '700',
  },
  logChoiceHint: {
    color: COLORS.text3,
    fontSize: 10,
    paddingHorizontal: 4,
  },
  stampOverlay: {
    position: 'absolute',
    left: 10,
    right: 10,
  },
  stampBottom: {
    bottom: 10,
  },
  stampTop: {
    top: 10,
  },
  toastPill: {
    position: 'absolute',
    alignSelf: 'center',
    top: 14,
    backgroundColor: COLORS.card,
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: COLORS.lineStrong,
  },
  toastText: {
    color: COLORS.cream,
    fontSize: 12,
    fontWeight: '600',
  },
  controls: {
    paddingTop: 8,
    paddingHorizontal: 12,
    backgroundColor: COLORS.bg,
    gap: 8,
  },
  locationRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: COLORS.surface,
    borderRadius: 999,
    paddingHorizontal: 13,
    paddingVertical: 7,
    borderWidth: 1,
    borderColor: COLORS.line,
  },
  locationRowText: {
    flex: 1,
    color: COLORS.text2,
    fontSize: 12,
    fontWeight: '500',
  },
  styleTrack: {
    flexDirection: 'row',
    gap: 6,
    paddingHorizontal: 2,
  },
  stylePill: {
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: 999,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.line,
  },
  stylePillActive: {
    borderColor: COLORS.accent,
    backgroundColor: COLORS.accentSoft,
  },
  stylePillText: {
    color: COLORS.text2,
    fontSize: 12,
    fontWeight: '600',
  },
  stylePillTextActive: {
    color: COLORS.accentHover,
    fontWeight: '700',
  },
  captureDock: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 10,
  },
  dockSlot: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  lastThumb: {
    width: 42,
    height: 42,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: COLORS.lineStrong,
  },
  dockTool: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: COLORS.surface2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dockToolActive: {
    borderWidth: 1,
    borderColor: COLORS.accent,
  },
  shutter: {
    width: 68,
    height: 68,
    borderRadius: 34,
    borderWidth: 3.5,
    borderColor: '#FFFFFF',
    padding: 4,
    alignItems: 'center',
    justifyContent: 'center',
  },
  shutterVideo: {
    borderColor: COLORS.accent,
  },
  shutterInner: {
    width: '100%',
    height: '100%',
    borderRadius: 999,
    backgroundColor: COLORS.text,
  },
  shutterInnerVideo: {
    backgroundColor: COLORS.accent,
  },
  shutterInnerRecording: {
    width: 24,
    height: 24,
    borderRadius: 6,
    backgroundColor: COLORS.accent,
  },
  modeSwitch: {
    flexDirection: 'row',
    alignSelf: 'center',
    backgroundColor: COLORS.surface,
    borderRadius: 999,
    padding: 3,
    gap: 4,
  },
  modeBtn: {
    paddingHorizontal: 16,
    paddingVertical: 5,
    borderRadius: 999,
  },
  modeBtnActive: {
    backgroundColor: COLORS.surface3,
  },
  modeBtnText: {
    color: COLORS.text3,
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.5,
  },
  modeBtnTextActive: {
    color: COLORS.text,
  },
  hiddenComposer: {
    position: 'absolute',
    left: -9999,
    top: 0,
  },
  composerCanvas: {
    width: 720,
    height: 960,
    backgroundColor: '#000',
    overflow: 'hidden',
  },
  composerOverlay: {
    position: 'absolute',
    left: 16,
    right: 16,
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.72)',
    justifyContent: 'center',
    padding: 16,
  },
  sheetCard: {
    backgroundColor: COLORS.surface,
    borderRadius: 20,
    padding: 16,
    borderWidth: 1,
    borderColor: COLORS.lineStrong,
    maxHeight: '85%',
    gap: 10,
  },
  sheetHead: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  sheetTitle: {
    color: COLORS.text,
    fontSize: 17,
    fontWeight: '700',
  },
  sheetDone: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: COLORS.surface3,
    alignItems: 'center',
    justifyContent: 'center',
  },
  groupSwitchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 10,
    borderRadius: 12,
    backgroundColor: COLORS.surface2,
  },
  optionRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 12,
    borderRadius: 12,
    backgroundColor: COLORS.surface2,
  },
  optionRowActive: {
    borderWidth: 1,
    borderColor: COLORS.accent,
  },
  optionTitle: {
    color: COLORS.text,
    fontSize: 14,
    fontWeight: '600',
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
  segItemText: {
    color: COLORS.text2,
    fontSize: 12,
    fontWeight: '600',
  },
  segItemTextActive: {
    color: COLORS.accentInk,
    fontWeight: '700',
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
  staffRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 10,
    borderRadius: 12,
    backgroundColor: COLORS.surface2,
    marginBottom: 7,
  },
  staffRowSelected: {
    borderWidth: 1,
    borderColor: COLORS.accent,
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
  staffName: {
    color: COLORS.text,
    fontSize: 13,
    fontWeight: '700',
  },
  staffSub: {
    color: COLORS.text2,
    fontSize: 11,
  },
  checkBox: {
    width: 20,
    height: 20,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: COLORS.lineStrong,
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkBoxChecked: {
    backgroundColor: COLORS.accent,
    borderColor: COLORS.accent,
  },
  manageIdsBtn: {
    alignItems: 'center',
    paddingVertical: 8,
  },
  manageIdsText: {
    color: COLORS.accentHover,
    fontSize: 13,
    fontWeight: '600',
  },
  fieldLabel: {
    color: COLORS.text2,
    fontSize: 12,
    fontWeight: '600',
  },
  primaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: COLORS.accent,
    borderRadius: 999,
    paddingVertical: 11,
    marginTop: 4,
  },
  primaryBtnText: {
    color: COLORS.accentInk,
    fontSize: 13,
    fontWeight: '700',
  },
  hint: {
    color: COLORS.text3,
    fontSize: 11,
  },
  previewImage: {
    width: '100%',
    height: 360,
    borderRadius: 12,
  },
});
