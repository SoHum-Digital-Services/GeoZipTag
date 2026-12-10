import React, { useMemo, useRef } from 'react';
import {
  GestureResponderEvent,
  Image,
  PanResponder,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import {
  CheckAction,
  EmployeeProfile,
  MapLayerType,
  MapZoomLevel,
  ShiftStatus,
  StampStyle,
} from '../types';
import { esriCenteredGrid, parseCoordinates } from '../utils/attendance';
import { COLORS } from '../utils/theme';

const APP_ICON = require('../../assets/app-icon.png');

interface StampOverlayCardProps {
  stampStyle: StampStyle;
  action: CheckAction;
  status: ShiftStatus;
  clockLabel: string;
  locationLabel: string;
  coordinates: string;
  note?: string;
  employees: EmployeeProfile[];
  mapLayer?: MapLayerType;
  mapZoom?: MapZoomLevel;
  showGroupBox?: boolean;
  position?: 'bottom' | 'top';
  interactive?: boolean;
  onStepStyle?: (dir: -1 | 1) => void;
  onStepEmployee?: (dir: -1 | 1) => void;
  onFlipLog?: () => void;
  onTapLeftTile?: () => void;
  onTapBody?: () => void;
}

function splitClock(clockLabel: string): { hm: string; meridiem: string } {
  const parts = clockLabel.replace(/\s*IST$/i, '').trim().split(/\s+/);
  return {
    hm: parts[0] || '12:00',
    meridiem: (parts[1] || 'AM').toUpperCase(),
  };
}

function shortDateBadge(now = new Date()): string {
  const months = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];
  return `${now.getDate()} ${months[now.getMonth()]}`;
}

export const StampOverlayCard: React.FC<StampOverlayCardProps> = ({
  stampStyle,
  action,
  status,
  clockLabel,
  locationLabel,
  coordinates,
  note,
  employees,
  mapLayer = 'satellite',
  mapZoom = 17,
  showGroupBox = false,
  position = 'bottom',
  interactive = false,
  onStepStyle,
  onStepEmployee,
  onFlipLog,
  onTapLeftTile,
  onTapBody,
}) => {
  const isGroup = stampStyle === 'group' || employees.length > 1;
  const isWeekOff = stampStyle === 'weekoff';
  const isAttendanceCard =
    stampStyle === 'attendance' || stampStyle === 'group' || isWeekOff;

  const mapGrid = useMemo(() => {
    if (isWeekOff || stampStyle === 'qr') return null;
    const parsed = parseCoordinates(coordinates);
    if (!parsed) return null;
    return esriCenteredGrid(parsed.lat, parsed.lon, 68, 100, mapZoom, mapLayer);
  }, [coordinates, isWeekOff, stampStyle, mapLayer, mapZoom]);

  // Keep latest callbacks in refs so PanResponder never captures stale closures
  const callbacksRef = useRef({
    onStepStyle,
    onStepEmployee,
    onFlipLog,
    onTapLeftTile,
    onTapBody,
    isAttendanceCard,
  });
  callbacksRef.current = {
    onStepStyle,
    onStepEmployee,
    onFlipLog,
    onTapLeftTile,
    onTapBody,
    isAttendanceCard,
  };

  const makeZoneResponder = (zone: 'left' | 'body') =>
    useRef(
      PanResponder.create({
        onStartShouldSetPanResponder: () => interactive,
        onMoveShouldSetPanResponder: () => interactive,
        onPanResponderRelease: (_evt: GestureResponderEvent, gesture) => {
          const { dx, dy } = gesture;
          const ax = Math.abs(dx);
          const ay = Math.abs(dy);
          const cb = callbacksRef.current;

          // Horizontal swipe anywhere on the card steps stamp style
          if (ax > 32 && ax > 1.4 * ay) {
            cb.onStepStyle?.(dx < 0 ? 1 : -1);
            return;
          }

          // Vertical swipe on left tile flips LOG IN / LOG OUT; on body steps employee
          if (ay > 20 && ay > 1.4 * ax) {
            if (zone === 'left' && cb.isAttendanceCard) {
              cb.onFlipLog?.();
            } else if (zone === 'body' && cb.isAttendanceCard) {
              cb.onStepEmployee?.(dy < 0 ? 1 : -1);
            }
            return;
          }

          // Tap
          if (ax < 10 && ay < 10) {
            if (zone === 'left') cb.onTapLeftTile?.();
            else cb.onTapBody?.();
          }
        },
      })
    ).current;

  const leftResponder = makeZoneResponder('left');
  const bodyResponder = makeZoneResponder('body');

  const { hm, meridiem } = splitClock(clockLabel);
  const dateShort = shortDateBadge();

  const headerBandColor =
    employees.length === 0
      ? COLORS.noId
      : isWeekOff
        ? COLORS.weekOff
        : action === 'LOG OUT'
          ? COLORS.logOut
          : COLORS.logIn;

  const headerBandLabel =
    employees.length === 0 ? 'NO ID' : isWeekOff ? 'WEEK OFF' : action;

  const statusColor =
    isWeekOff
      ? COLORS.weekOffText
      : status === 'ON TIME'
        ? COLORS.onTime
        : COLORS.lateEarly;

  const mapTileNode = (size: number) => (
    <View style={[styles.mapTile, { width: size, height: size }]}>
      {mapGrid ? (
        <View
          style={{
            position: 'absolute',
            width: 200,
            height: 200,
            left: mapGrid.gridLeft * (size / 68),
            top: mapGrid.gridTop * (size / 68),
          }}
        >
          {mapGrid.tiles.map((t) => (
            <Image
              key={t.key}
              source={{ uri: t.url }}
              style={{
                position: 'absolute',
                left: t.colOffset * 100,
                top: t.rowOffset * 100,
                width: 100,
                height: 100,
              }}
              resizeMode="cover"
            />
          ))}
        </View>
      ) : (
        <Ionicons name="globe-outline" size={22} color={COLORS.tealBright} />
      )}
      {mapGrid && (
        <View style={styles.mapPinOverlay}>
          <Ionicons name="location" size={16} color={COLORS.accent} />
        </View>
      )}
      <View style={styles.esriCreditBg}>
        <Text style={styles.esriCreditText}>© Esri</Text>
      </View>
    </View>
  );

  const brandTab = (
    <View style={[styles.brandTab, position === 'top' ? styles.brandTabBottom : styles.brandTabTop]}>
      <Image source={APP_ICON} style={styles.brandTabIcon} />
      <Text style={styles.brandTabText}>GeoZiptag</Text>
    </View>
  );

  return (
    <View style={styles.wrapper}>
      {position === 'bottom' && brandTab}

      <View style={[styles.card, position === 'bottom' ? styles.cardBottom : styles.cardTop]}>
        {/* Left Interactive Zone (Clock Status Tile / Satellite Map / QR) */}
        <View {...(interactive ? leftResponder.panHandlers : {})}>
          {isAttendanceCard ? (
            <View style={styles.statusTile}>
              <View style={[styles.statusTileBand, { backgroundColor: headerBandColor }]}>
                <Text style={styles.statusTileBandText}>{headerBandLabel}</Text>
              </View>
              <View style={styles.statusTileBody}>
                <Text style={styles.statusTileClock}>{hm}</Text>
                <Text style={styles.statusTileMeridiem}>{meridiem}</Text>
                <Text style={styles.statusTileDate}>{dateShort}</Text>
              </View>
            </View>
          ) : stampStyle === 'qr' ? (
            <View style={styles.qrTile}>
              <Ionicons name="qr-code" size={48} color="#111111" />
            </View>
          ) : (
            mapTileNode(70)
          )}
        </View>

        {/* Center/Right Interactive Body Zone */}
        <View
          style={styles.bodyWrap}
          {...(interactive ? bodyResponder.panHandlers : {})}
        >
          <View style={styles.body}>
            {isAttendanceCard ? (
              <>
                <Text style={[styles.kicker, { color: statusColor }]} numberOfLines={1}>
                  {isWeekOff
                    ? 'WEEK OFF'
                    : isGroup
                      ? 'ATTENDANCE · GROUP'
                      : `ATTENDANCE · ${status}`}
                </Text>
                <Text style={styles.headline} numberOfLines={1}>
                  {employees.length === 0
                    ? 'No employee ID'
                    : isGroup
                      ? `Group of ${employees.length}`
                      : employees[0].id}
                </Text>
                <Text style={styles.subline} numberOfLines={1}>
                  {employees.length === 0
                    ? 'Choose one with the ID button'
                    : isGroup
                      ? employees.map((e) => e.name.split(' ')[0]).slice(0, 3).join(', ')
                      : employees[0].name}
                </Text>
                {!isWeekOff && (
                  <>
                    <Text style={styles.mutedLine} numberOfLines={1}>
                      {locationLabel || 'Location unavailable'}
                    </Text>
                    <Text style={styles.coordLine} numberOfLines={1}>
                      {coordinates}
                    </Text>
                  </>
                )}
                <Text style={styles.dateLine} numberOfLines={1}>
                  {clockLabel}
                </Text>
              </>
            ) : (
              <>
                <Text style={styles.headline} numberOfLines={1}>
                  {locationLabel || 'GPS location'}
                </Text>
                <Text style={styles.coordLine} numberOfLines={1}>
                  {coordinates}
                </Text>
                <Text style={styles.dateLine} numberOfLines={1}>
                  {clockLabel}
                </Text>
                {!!note?.trim() && (
                  <Text style={styles.mutedLine} numberOfLines={1}>
                    Note: {note.trim()}
                  </Text>
                )}
              </>
            )}
          </View>

          {isAttendanceCard && !isWeekOff && mapTileNode(60)}
        </View>
      </View>

      {position === 'top' && brandTab}

      {showGroupBox && isGroup && employees.length > 0 && (
        <View style={styles.groupBox}>
          <Text style={styles.groupHeader}>No · ID · Name ({employees.length})</Text>
          <View style={styles.groupGrid}>
            {employees.slice(0, 20).map((emp, idx) => (
              <Text key={emp.id} style={styles.groupItem} numberOfLines={1}>
                {idx + 1}  {emp.id}  {emp.name}
              </Text>
            ))}
          </View>
        </View>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  wrapper: {
    position: 'relative',
  },
  brandTab: {
    alignSelf: 'flex-end',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: COLORS.card,
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.14)',
  },
  brandTabTop: {
    borderTopLeftRadius: 8,
    borderTopRightRadius: 8,
    borderBottomWidth: 0,
    marginBottom: -1,
    zIndex: 2,
  },
  brandTabBottom: {
    borderBottomLeftRadius: 8,
    borderBottomRightRadius: 8,
    borderTopWidth: 0,
    marginTop: -1,
    zIndex: 2,
  },
  brandTabIcon: {
    width: 14,
    height: 14,
    borderRadius: 3,
  },
  brandTabText: {
    color: COLORS.stampText,
    fontSize: 10.5,
    fontWeight: '700',
  },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
    padding: 8,
    borderRadius: 11,
    backgroundColor: COLORS.card,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.12)',
  },
  cardBottom: {
    borderTopRightRadius: 0,
  },
  cardTop: {
    borderBottomRightRadius: 0,
  },
  statusTile: {
    width: 68,
    height: 68,
    borderRadius: 8,
    overflow: 'hidden',
    backgroundColor: COLORS.stampText,
  },
  statusTileBand: {
    height: 19,
    alignItems: 'center',
    justifyContent: 'center',
  },
  statusTileBandText: {
    color: '#FFFFFF',
    fontSize: 9.5,
    fontWeight: '800',
    letterSpacing: 0.4,
  },
  statusTileBody: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  statusTileClock: {
    color: '#16191a',
    fontSize: 19,
    fontWeight: '800',
    lineHeight: 21,
  },
  statusTileMeridiem: {
    color: '#3c4447',
    fontSize: 8.5,
    fontWeight: '700',
  },
  statusTileDate: {
    color: '#5f676a',
    fontSize: 8,
    fontWeight: '700',
    marginTop: 1,
  },
  mapTile: {
    borderRadius: 8,
    overflow: 'hidden',
    backgroundColor: COLORS.surface2,
    borderWidth: 1,
    borderColor: COLORS.line,
    alignItems: 'center',
    justifyContent: 'center',
  },
  mapPinOverlay: {
    shadowColor: '#000',
    shadowOpacity: 0.7,
    shadowRadius: 3,
    shadowOffset: { width: 0, height: 1 },
  },
  esriCreditBg: {
    position: 'absolute',
    bottom: 1,
    right: 2,
    backgroundColor: 'rgba(0, 0, 0, 0.55)',
    paddingHorizontal: 3,
    borderRadius: 3,
  },
  esriCreditText: {
    color: 'rgba(255, 255, 255, 0.88)',
    fontSize: 6.5,
    fontWeight: '600',
  },
  qrTile: {
    width: 68,
    height: 68,
    borderRadius: 8,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  bodyWrap: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    minWidth: 0,
  },
  body: {
    flex: 1,
    minWidth: 0,
    gap: 1,
  },
  kicker: {
    fontSize: 8.5,
    fontWeight: '800',
    letterSpacing: 1.1,
  },
  headline: {
    color: COLORS.stampText,
    fontSize: 15,
    fontWeight: '700',
  },
  subline: {
    color: COLORS.stampMuted,
    fontSize: 11.5,
    fontWeight: '600',
  },
  mutedLine: {
    color: COLORS.stampMuted,
    fontSize: 10.5,
  },
  coordLine: {
    color: COLORS.coordinate,
    fontSize: 10,
    fontWeight: '600',
  },
  dateLine: {
    color: COLORS.stampText,
    fontSize: 10,
    fontWeight: '500',
  },
  groupBox: {
    marginTop: 6,
    padding: 8,
    borderRadius: 10,
    backgroundColor: COLORS.card,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.12)',
  },
  groupHeader: {
    color: COLORS.stampText,
    fontSize: 10,
    fontWeight: '700',
    marginBottom: 4,
  },
  groupGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 3,
  },
  groupItem: {
    width: '48%',
    color: COLORS.stampText,
    fontSize: 9.5,
  },
});
