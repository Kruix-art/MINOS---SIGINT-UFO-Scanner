import * as React from 'react';
import { Image } from 'expo-image';
import { StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, {
  Circle,
  Defs,
  G,
  Line,
  LinearGradient,
  Path,
  Pattern,
  Rect,
  Stop,
  Text as SvgText,
} from 'react-native-svg';

import { GlassSurface } from '@/components/glass-surface';
import { scannerColors } from '@/theme/colors';
import type { ScannerSettings, ScannerTelemetry, TargetPreview } from '@/types/scanner';

type ScannerHudProps = {
  telemetry: ScannerTelemetry;
  settings: ScannerSettings;
  nativeAvailable: boolean;
  targetPreview: TargetPreview | null;
};

const VIEW_WIDTH = 1000;

export function ScannerHud({ telemetry, settings, nativeAvailable, targetPreview }: ScannerHudProps) {
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const viewHeight = Math.max(VIEW_WIDTH, (height / Math.max(1, width)) * VIEW_WIDTH);
  const centerX = VIEW_WIDTH / 2;
  const centerY = viewHeight / 2;
  const scanlinePath = React.useMemo(
    () =>
      Array.from({ length: Math.ceil(viewHeight / 25) }, (_, index) =>
        `M0 ${index * 25}H${VIEW_WIDTH}`
      ).join(' '),
    [viewHeight]
  );
  const target = telemetry.target;
  const reticleColor = target ? scannerColors.cyan : scannerColors.green;
  const horizonY = centerY + Math.max(-35, Math.min(35, telemetry.attitudePitchDegrees)) * 5;
  const scanPosition = useSharedValue(-80);

  React.useEffect(() => {
    scanPosition.value = -80;
    scanPosition.value = withRepeat(
      withTiming(height + 80, { duration: 2800, easing: Easing.linear }),
      -1,
      false
    );
  }, [height, scanPosition]);

  const scanBandStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: scanPosition.value }],
  }));

  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      <Svg height="100%" viewBox={`0 0 ${VIEW_WIDTH} ${viewHeight}`} width="100%">
        <Defs>
          <LinearGradient id="scopeFade" x1="0" x2="0" y1="0" y2="1">
            <Stop offset="0" stopColor={scannerColors.green} stopOpacity="0" />
            <Stop offset="1" stopColor={scannerColors.green} stopOpacity="0.08" />
          </LinearGradient>
          <LinearGradient id="colorTint" x1="0" x2="1" y1="0" y2="1">
            <Stop offset="0" stopColor="#194dff" stopOpacity="0.4" />
            <Stop offset="0.5" stopColor="#ff2f8c" stopOpacity="0.22" />
            <Stop offset="1" stopColor="#ffb000" stopOpacity="0.35" />
          </LinearGradient>
          <Pattern height="16" id="ditherPattern" patternUnits="userSpaceOnUse" width="16">
            <Circle cx="3" cy="3" fill={scannerColors.green} opacity="0.24" r="1.4" />
            <Circle cx="11" cy="11" fill={scannerColors.cyan} opacity="0.18" r="1.1" />
          </Pattern>
        </Defs>

        {settings.renderMode === 'motion-mask' ? (
          <Rect fill="#000000" height={viewHeight} opacity="0.62" width={VIEW_WIDTH} />
        ) : null}
        {settings.renderMode === 'color-tint' ? (
          <Rect fill="url(#colorTint)" height={viewHeight} width={VIEW_WIDTH} />
        ) : null}
        {settings.renderMode === 'dither-grid' ? (
          <Rect fill="url(#ditherPattern)" height={viewHeight} width={VIEW_WIDTH} />
        ) : null}

        {settings.scanlinesEnabled ? (
          <Path d={scanlinePath} opacity={0.045} stroke={scannerColors.green} strokeWidth="1" />
        ) : null}

        <Rect
          fill="url(#scopeFade)"
          height={viewHeight * 0.42}
          width={VIEW_WIDTH}
          x="0"
          y={viewHeight * 0.58}
        />

        <G
          opacity="0.62"
          transform={`rotate(${-telemetry.attitudeRollDegrees} ${centerX} ${horizonY})`}>
          <Line
            stroke={scannerColors.amber}
            strokeWidth="2"
            x1={centerX - 270}
            x2={centerX - 60}
            y1={horizonY}
            y2={horizonY}
          />
          <Line
            stroke={scannerColors.amber}
            strokeWidth="2"
            x1={centerX + 60}
            x2={centerX + 270}
            y1={horizonY}
            y2={horizonY}
          />
          <Path
            d={`M${centerX - 60} ${horizonY}L${centerX} ${horizonY + 22}L${centerX + 60} ${horizonY}`}
            fill="none"
            stroke={scannerColors.amber}
            strokeWidth="2"
          />
        </G>

        <Circle
          cx={centerX}
          cy={centerY}
          fill="none"
          opacity="0.42"
          r={settings.captureRadius * VIEW_WIDTH}
          stroke={reticleColor}
          strokeDasharray="12 14"
          strokeWidth="2"
        />
        <Circle cx={centerX} cy={centerY} fill="none" r="28" stroke={reticleColor} strokeWidth="3" />
        <Line stroke={reticleColor} strokeWidth="3" x1={centerX - 60} x2={centerX - 20} y1={centerY} y2={centerY} />
        <Line stroke={reticleColor} strokeWidth="3" x1={centerX + 20} x2={centerX + 60} y1={centerY} y2={centerY} />
        <Line stroke={reticleColor} strokeWidth="3" x1={centerX} x2={centerX} y1={centerY - 60} y2={centerY - 20} />
        <Line stroke={reticleColor} strokeWidth="3" x1={centerX} x2={centerX} y1={centerY + 20} y2={centerY + 60} />

        {settings.motionScopeEnabled ? (
          <MotionField telemetry={telemetry} viewHeight={viewHeight} />
        ) : null}

        {target ? (
          <>
            <Rect
              fill="none"
              height={target.height * viewHeight}
              stroke={target.confidence > 0.35 ? scannerColors.cyan : scannerColors.amber}
              strokeWidth="4"
              width={target.width * VIEW_WIDTH}
              x={(target.x - target.width / 2) * VIEW_WIDTH}
              y={(target.y - target.height / 2) * viewHeight}
            />
            <Line
              opacity="0.8"
              stroke={scannerColors.amber}
              strokeWidth="3"
              x1={target.x * VIEW_WIDTH}
              x2={target.predictedX * VIEW_WIDTH}
              y1={target.y * viewHeight}
              y2={target.predictedY * viewHeight}
            />
            <Circle
              cx={target.predictedX * VIEW_WIDTH}
              cy={target.predictedY * viewHeight}
              fill="none"
              r="9"
              stroke={scannerColors.amber}
              strokeWidth="3"
            />
            <Circle
              cx={target.x * VIEW_WIDTH}
              cy={target.y * viewHeight}
              fill="none"
              opacity="0.52"
              r={Math.max(28, target.width * VIEW_WIDTH * 0.72)}
              stroke={scannerColors.cyan}
              strokeDasharray="8 12"
              strokeWidth="2"
            />
            <Line
              opacity="0.72"
              stroke={scannerColors.cyan}
              strokeWidth="2"
              x1={target.x * VIEW_WIDTH + target.width * VIEW_WIDTH * 0.5}
              x2={Math.min(VIEW_WIDTH - 18, target.x * VIEW_WIDTH + target.width * VIEW_WIDTH * 0.5 + 92)}
              y1={(target.y - target.height / 2) * viewHeight}
              y2={(target.y - target.height / 2) * viewHeight - 34}
            />
          </>
        ) : null}

        <Line
          opacity="0.72"
          stroke={scannerColors.amber}
          strokeWidth="3"
          x1={centerX}
          x2={centerX - telemetry.cameraShiftX * VIEW_WIDTH * 7}
          y1={centerY}
          y2={centerY - telemetry.cameraShiftY * viewHeight * 7}
        />

        <Corner x={32} y={32} />
        <Corner flipX x={VIEW_WIDTH - 32} y={32} />
        <Corner flipY x={32} y={viewHeight - 32} />
        <Corner flipX flipY x={VIEW_WIDTH - 32} y={viewHeight - 32} />
      </Svg>

      <Animated.View style={[styles.scanBand, scanBandStyle]} />

      <GlassSurface
        fallbackTint="rgba(4, 17, 12, 0.78)"
        glassEffectStyle="clear"
        style={[styles.telemetryPanel, { maxWidth: width * 0.62, top: insets.top + 10 }]}
        tintColor="rgba(16, 88, 52, 0.22)">
        <Text selectable style={styles.eyebrow}>
          MINOS // RECON
        </Text>
        <Text selectable numberOfLines={2} style={styles.statusText}>
          {telemetry.status}
        </Text>
        <Text selectable numberOfLines={1} style={styles.telemetryText}>
          {telemetry.fps.toFixed(0)} FPS · {telemetry.candidateCount} CAND ·{' '}
          {Math.round(telemetry.sceneStability * 100)}% STABLE
        </Text>
        <Text selectable numberOfLines={1} style={styles.sensorText}>
          DEPTH {telemetry.depthAvailable
            ? telemetry.depthMeters === null
              ? 'SEARCH'
              : `${telemetry.depthMeters.toFixed(1)}m`
            : telemetry.videoStabilizationMode === 'OFF'
              ? 'UNAVAILABLE'
              : 'STANDBY'} · FOV{' '}
          {telemetry.fieldOfViewDegrees.toFixed(0)}° · P{telemetry.attitudePitchDegrees.toFixed(0)}° R
          {telemetry.attitudeRollDegrees.toFixed(0)}°
        </Text>
      </GlassSurface>

      <GlassSurface
        fallbackTint="rgba(4, 17, 12, 0.78)"
        glassEffectStyle="clear"
        style={[styles.capabilityBadge, { top: insets.top + 10 }]}
        tintColor="rgba(14, 115, 64, 0.2)">
        <View
          style={[
            styles.capabilityDot,
            { backgroundColor: nativeAvailable ? scannerColors.green : scannerColors.amber },
          ]}
        />
        <View>
          <Text selectable style={styles.capabilityText}>
            {nativeAvailable
              ? `STAB ${telemetry.videoStabilizationMode}`
              : 'PREVIEW MODE'}
          </Text>
          <Text selectable style={styles.capabilitySubtext}>
            {nativeAvailable ? `${telemetry.foregroundInstances.length} OBJECT MASKS` : 'NATIVE BUILD NEEDED'}
          </Text>
        </View>
      </GlassSurface>

      {settings.motionScopeEnabled ? (
        <GlassSurface
          fallbackTint="rgba(4, 17, 12, 0.78)"
          glassEffectStyle="clear"
          style={[styles.fieldBadge, { bottom: insets.bottom + 78 }]}
          tintColor="rgba(16, 105, 112, 0.18)">
          <View style={styles.fieldPulse} />
          <Text selectable style={styles.fieldText}>
            MASKS {telemetry.foregroundInstances.length} · CAND {telemetry.candidateCount} · MOTION{' '}
            {telemetry.motionCount}
          </Text>
        </GlassSurface>
      ) : null}

      {target ? (
        <GlassSurface
          fallbackTint="rgba(4, 17, 12, 0.82)"
          glassEffectStyle="regular"
          style={[styles.targetCard, { bottom: insets.bottom + 78 }]}
          tintColor="rgba(30, 92, 60, 0.2)">
          {targetPreview?.uri ? <Image source={{ uri: targetPreview.uri }} style={styles.targetPreview} /> : null}
          <Text selectable style={styles.targetTitle}>
            {target.label || 'UNKNOWN'}
          </Text>
          <Text selectable style={styles.targetDetail}>
            TRACK {Math.round(target.confidence * 100)}% · {(target.source || 'none').toUpperCase()}
          </Text>
          <Text selectable style={styles.targetDetail}>
            ANGULAR {target.angularSpeedDegreesPerSecond.toFixed(2)}°/s · FOV{' '}
            {telemetry.fieldOfViewDegrees.toFixed(1)}°
          </Text>
          <Text selectable style={styles.targetDetail}>
            {telemetry.depthAvailable
              ? `TARGET RANGE ${telemetry.targetDepthMeters === null ? '—' : `${telemetry.targetDepthMeters.toFixed(2)}m`}`
              : 'NO LIDAR RANGE'}
          </Text>
        </GlassSurface>
      ) : null}
    </View>
  );
}

function Corner({ x, y, flipX = false, flipY = false }: { x: number; y: number; flipX?: boolean; flipY?: boolean }) {
  const dx = flipX ? -70 : 70;
  const dy = flipY ? -70 : 70;
  return (
    <>
      <Line stroke={scannerColors.green} strokeWidth="3" x1={x} x2={x + dx} y1={y} y2={y} />
      <Line stroke={scannerColors.green} strokeWidth="3" x1={x} x2={x} y1={y} y2={y + dy} />
    </>
  );
}

function MotionField({ telemetry, viewHeight }: { telemetry: ScannerTelemetry; viewHeight: number }) {
  const fieldGridPath = [0.125, 0.25, 0.375, 0.625, 0.75, 0.875]
    .flatMap((position) => [
      `M${position * VIEW_WIDTH} 0V${viewHeight}`,
      `M0 ${position * viewHeight}H${VIEW_WIDTH}`,
    ])
    .join(' ');
  const centerY = viewHeight / 2;
  const targetPath = telemetry.targetTrail
    .map((point, index) => `${index === 0 ? 'M' : 'L'}${point.x * VIEW_WIDTH} ${point.y * viewHeight}`)
    .join(' ');
  const candidateTracklets = telemetry.tracklets
    .filter((tracklet) => tracklet.candidateScore >= 0.58 && tracklet.duration >= 0.8)
    .slice(0, 4);
  const contextTracklets = telemetry.tracklets
    .filter(
      (tracklet) =>
        tracklet.foregroundConfirmed &&
        tracklet.confidence >= 0.42 &&
        !candidateTracklets.some((candidate) => candidate.id === tracklet.id)
    )
    .slice(0, Math.max(0, 4 - candidateTracklets.length));
  const visibleTracklets = [...candidateTracklets, ...contextTracklets];
  return (
    <>
      <Path
        d={fieldGridPath}
        opacity="0.045"
        stroke={scannerColors.cyan}
        strokeDasharray="3 18"
        strokeWidth="1"
      />
      {[240, 460].map((radius) => (
        <Circle
          key={radius}
          cx="500"
          cy={centerY}
          fill="none"
          opacity="0.075"
          r={radius}
          stroke={scannerColors.cyan}
          strokeDasharray="5 24"
          strokeWidth="1.5"
        />
      ))}
      {telemetry.trailPoints.slice(-36).map((point, index) => {
        const life = Math.max(0, 1 - point.age / 1.65);
        return (
          <Circle
            key={`trail-${index}`}
            cx={point.x * VIEW_WIDTH}
            cy={point.y * viewHeight}
            fill={point.strength > 0.46 ? scannerColors.cyan : scannerColors.green}
            opacity={life * 0.22}
            r={Math.max(1.5, Math.min(4, Math.sqrt(Math.max(1, point.area)) * 0.3))}
          />
        );
      })}
      {telemetry.foregroundInstances.slice(0, 6).map((instance) => {
        const x = (instance.x - instance.width / 2) * VIEW_WIDTH;
        const y = (instance.y - instance.height / 2) * viewHeight;
        const width = instance.width * VIEW_WIDTH;
        const height = instance.height * viewHeight;
        return (
          <React.Fragment key={`mask-${instance.id}`}>
            <Rect
              fill="rgba(88, 232, 255, 0.025)"
              height={height}
              opacity="0.64"
              rx="12"
              stroke={scannerColors.cyan}
              strokeDasharray="3 12"
              strokeWidth="1.4"
              width={width}
              x={x}
              y={y}
            />
            <SvgText
              fill={scannerColors.cyan}
              fontFamily="Courier"
              fontSize="15"
              fontWeight="800"
              opacity="0.8"
              x={x + 5}
              y={Math.max(18, y - 7)}>
              M{String(instance.id).padStart(2, '0')}
              {instance.depthMeters === null ? '' : ` · ${instance.depthMeters.toFixed(1)}m`}
            </SvgText>
          </React.Fragment>
        );
      })}
      {targetPath ? (
        <Path
          d={targetPath}
          fill="none"
          opacity="0.82"
          stroke={scannerColors.amber}
          strokeDasharray="5 7"
          strokeWidth="3"
        />
      ) : null}
      {visibleTracklets.map((tracklet) => {
        const candidate = tracklet.candidateScore >= 0.58 && tracklet.duration >= 0.8;
        const color = candidate ? scannerColors.amber : scannerColors.cyan;
        const x = tracklet.x * VIEW_WIDTH;
        const y = tracklet.y * viewHeight;
        const width = Math.max(22, tracklet.width * VIEW_WIDTH);
        const height = Math.max(22, tracklet.height * viewHeight);
        return (
          <React.Fragment key={`tracklet-${tracklet.id}`}>
            <Rect
              fill="none"
              height={height}
              opacity={candidate ? 0.96 : 0.55}
              stroke={color}
              strokeDasharray={candidate ? 'none' : '5 8'}
              strokeWidth={candidate ? 2.5 : 1.4}
              width={width}
              x={x - width / 2}
              y={y - height / 2}
            />
            <Line
              opacity={0.68}
              stroke={color}
              strokeWidth="1.5"
              x1={x}
              x2={tracklet.predictedX * VIEW_WIDTH}
              y1={y}
              y2={tracklet.predictedY * viewHeight}
            />
            <SvgText
              fill={color}
              fontFamily="Courier"
              fontSize="18"
              fontWeight="800"
              x={x - width / 2}
              y={y - height / 2 - 8}>
              {candidate ? 'UAP' : 'OBJ'}-{String(tracklet.id).padStart(3, '0')} {Math.round(tracklet.candidateScore * 100)}
            </SvgText>
          </React.Fragment>
        );
      })}
      {telemetry.points.slice(0, 24).map((point, index) => {
        const x = point.x * VIEW_WIDTH;
        const y = point.y * viewHeight;
        const coreRadius = Math.max(1.5, Math.min(4.5, Math.sqrt(Math.max(1, point.area)) * 0.32));
        const color = point.strength > 0.46 ? scannerColors.cyan : scannerColors.green;
        return (
          <Circle
            key={`field-${index}`}
            cx={x}
            cy={y}
            fill={color}
            opacity={Math.max(0.18, Math.min(0.68, point.strength * 0.75))}
            r={coreRadius}
          />
        );
      })}
    </>
  );
}

const styles = StyleSheet.create({
  scanBand: {
    backgroundColor: 'rgba(88, 232, 255, 0.14)',
    boxShadow: '0 0 24px rgba(88, 232, 255, 0.45)',
    height: 2,
    left: 0,
    position: 'absolute',
    right: 0,
    top: 0,
  },
  telemetryPanel: {
    borderCurve: 'continuous',
    borderRadius: 18,
    gap: 3,
    left: 16,
    paddingHorizontal: 11,
    paddingVertical: 9,
    position: 'absolute',
  },
  eyebrow: {
    color: scannerColors.green,
    fontFamily: 'Courier',
    fontSize: 12,
    fontWeight: '800',
    letterSpacing: 1.2,
  },
  telemetryText: {
    color: scannerColors.white,
    fontFamily: 'Courier',
    fontSize: 11,
    fontVariant: ['tabular-nums'],
    fontWeight: '700',
  },
  statusText: {
    color: scannerColors.cyan,
    fontFamily: 'Courier',
    fontSize: 11,
    fontWeight: '700',
    maxWidth: 230,
  },
  sensorText: {
    color: scannerColors.muted,
    fontFamily: 'Courier',
    fontSize: 8.5,
    fontVariant: ['tabular-nums'],
  },
  capabilityBadge: {
    alignItems: 'center',
    borderCurve: 'continuous',
    borderRadius: 18,
    flexDirection: 'row',
    gap: 6,
    maxWidth: 138,
    paddingHorizontal: 9,
    paddingVertical: 8,
    position: 'absolute',
    right: 14,
  },
  capabilityDot: {
    borderRadius: 4,
    height: 8,
    width: 8,
  },
  capabilityText: {
    color: scannerColors.white,
    fontFamily: 'Courier',
    fontSize: 8.5,
    fontWeight: '800',
    letterSpacing: 0.6,
  },
  capabilitySubtext: {
    color: scannerColors.muted,
    fontFamily: 'Courier',
    fontSize: 7,
    fontWeight: '700',
    marginTop: 2,
  },
  fieldBadge: {
    alignItems: 'center',
    borderCurve: 'continuous',
    borderRadius: 18,
    flexDirection: 'row',
    gap: 7,
    left: 14,
    paddingHorizontal: 10,
    paddingVertical: 6,
    position: 'absolute',
  },
  fieldPulse: {
    backgroundColor: scannerColors.cyan,
    borderRadius: 4,
    height: 7,
    width: 7,
  },
  fieldText: {
    color: scannerColors.cyan,
    fontFamily: 'Courier',
    fontSize: 9,
    fontWeight: '800',
    letterSpacing: 0.4,
  },
  targetCard: {
    borderCurve: 'continuous',
    borderRadius: 22,
    gap: 3,
    maxWidth: 148,
    overflow: 'hidden',
    padding: 8,
    position: 'absolute',
    right: 14,
  },
  targetTitle: {
    color: scannerColors.amber,
    fontFamily: 'Courier',
    fontSize: 13,
    fontWeight: '800',
  },
  targetPreview: {
    aspectRatio: 1,
    backgroundColor: '#06140d',
    borderColor: scannerColors.cyan,
    borderRadius: 8,
    borderWidth: 1,
    marginBottom: 5,
    width: 130,
  },
  targetDetail: {
    color: scannerColors.white,
    fontFamily: 'Courier',
    fontSize: 9,
    fontVariant: ['tabular-nums'],
  },
});
