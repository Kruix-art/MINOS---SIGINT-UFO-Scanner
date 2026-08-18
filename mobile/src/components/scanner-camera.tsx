import { requireNativeView, requireOptionalNativeModule } from 'expo';
import { CameraView, useCameraPermissions } from 'expo-camera';
import { DeviceMotion } from 'expo-sensors';
import * as React from 'react';
import {
  AppState,
  Linking,
  Pressable,
  StyleSheet,
  Text,
  View,
  type AppStateStatus,
  type ViewProps,
} from 'react-native';

import {
  normalizeEvidenceCapture,
  normalizeTargetPreview,
  normalizeTelemetry,
} from '@/lib/scanner-telemetry';
import { scannerColors } from '@/theme/colors';
import type {
  EvidenceCapture,
  ScannerSettings,
  ScannerTelemetry,
  TargetPreview,
} from '@/types/scanner';

type NativeTelemetryEvent = { nativeEvent: ScannerTelemetry };
type NativeErrorEvent = { nativeEvent: { message: string } };
type NativeTargetPreviewEvent = { nativeEvent: TargetPreview };
type NativeEvidenceCaptureEvent = { nativeEvent: EvidenceCapture };

type NativeScannerViewProps = ViewProps &
  Omit<ScannerSettings, 'hapticsEnabled'> & {
    active: boolean;
    captureNonce: number;
    unlockNonce: number;
    onTelemetry: (event: NativeTelemetryEvent) => void;
    onScannerError: (event: NativeErrorEvent) => void;
    onTargetPreview: (event: NativeTargetPreviewEvent) => void;
    onEvidenceCaptured: (event: NativeEvidenceCaptureEvent) => void;
  };

const hasNativeScanner =
  process.env.EXPO_OS === 'ios' && requireOptionalNativeModule('MinosScanner') !== null;

let NativeScannerView: React.ComponentType<NativeScannerViewProps> | null = null;
if (hasNativeScanner) {
  NativeScannerView = requireNativeView<NativeScannerViewProps>('MinosScanner');
}

type ScannerCameraProps = {
  settings: ScannerSettings;
  captureNonce: number;
  unlockNonce: number;
  onTelemetry: (telemetry: ScannerTelemetry) => void;
  onTargetPreview: (preview: TargetPreview) => void;
  onEvidenceCaptured: (capture: EvidenceCapture) => void;
  onError: (message: string | null) => void;
  onNativeAvailability: (available: boolean) => void;
};

function useAppIsActive() {
  const [state, setState] = React.useState<AppStateStatus>(AppState.currentState);

  React.useEffect(() => {
    const subscription = AppState.addEventListener('change', setState);
    return () => subscription.remove();
  }, []);

  return state === 'active';
}

export function ScannerCamera({
  settings,
  captureNonce,
  unlockNonce,
  onTelemetry,
  onTargetPreview,
  onEvidenceCaptured,
  onError,
  onNativeAvailability,
}: ScannerCameraProps) {
  const [permission, requestPermission] = useCameraPermissions();
  const isActive = useAppIsActive();
  const shakeMagnitude = React.useRef(0);
  const { hapticsEnabled: _hapticsEnabled, ...nativeSettings } = settings;

  React.useEffect(() => {
    onNativeAvailability(hasNativeScanner);
  }, [onNativeAvailability]);

  React.useEffect(() => {
    if (hasNativeScanner) return;

    DeviceMotion.setUpdateInterval(100);
    const subscription = DeviceMotion.addListener(({ rotationRate }) => {
      if (!rotationRate) return;
      shakeMagnitude.current = Math.sqrt(
        rotationRate.alpha ** 2 + rotationRate.beta ** 2 + rotationRate.gamma ** 2
      );
    });
    const interval = setInterval(() => {
      onTelemetry({
        timestamp: Date.now(),
        fps: 0,
        motionCount: 0,
        motionIntensity: 0,
        shakeMagnitude: shakeMagnitude.current,
        cameraShiftX: 0,
        cameraShiftY: 0,
        sceneStability: 0,
        effectiveThreshold: settings.threshold,
        attitudePitchDegrees: 0,
        attitudeRollDegrees: 0,
        attitudeYawDegrees: 0,
        fieldOfViewDegrees: 0,
        candidateCount: 0,
        videoStabilizationSupported: false,
        videoStabilizationMode: 'OFF',
        segmentationAvailable: false,
        segmentationStatus: 'OBJECT MASKS REQUIRE DEVELOPMENT BUILD',
        status: 'PREVIEW ONLY · DEVELOPMENT BUILD REQUIRED',
        cameraStatus: isActive ? 'CAMERA LIVE' : 'CAMERA PAUSED',
        mode: 'preview-only',
        depthAvailable: false,
        depthMeters: null,
        targetDepthMeters: null,
        focusPosition: 0.5,
        pressureHpa: null,
        relativeAltitudeMeters: null,
        magneticFieldMicrotesla: null,
        points: [],
        trailPoints: [],
        targetTrail: [],
        tracklets: [],
        foregroundInstances: [],
        target: null,
      });
    }, 500);

    return () => {
      clearInterval(interval);
      subscription.remove();
    };
  }, [isActive, onTelemetry, settings.threshold]);

  if (!permission) {
    return <CameraMessage title="Preparing camera" detail="Checking camera access…" />;
  }

  if (!permission.granted) {
    const openPermission = permission.canAskAgain ? requestPermission : Linking.openSettings;
    return (
      <CameraMessage
        title="Camera access is off"
        detail="MINOS analyzes visible motion locally. It saves a scene and target crop only when you tap Lock + Log, and never uploads automatically."
        action={permission.canAskAgain ? 'Allow camera' : 'Open Settings'}
        onAction={() => void openPermission()}
      />
    );
  }

  if (NativeScannerView) {
    return (
      <NativeScannerView
        {...nativeSettings}
        active={isActive}
        captureNonce={captureNonce}
        unlockNonce={unlockNonce}
        onTelemetry={(event) => onTelemetry(normalizeTelemetry(event.nativeEvent))}
        onScannerError={(event) => onError(event.nativeEvent.message)}
        onTargetPreview={(event) => {
          const preview = normalizeTargetPreview(event.nativeEvent);
          if (preview) onTargetPreview(preview);
        }}
        onEvidenceCaptured={(event) => {
          const capture = normalizeEvidenceCapture(event.nativeEvent);
          if (capture) onEvidenceCaptured(capture);
        }}
        style={StyleSheet.absoluteFill}
      />
    );
  }

  return (
    <CameraView
      active={isActive}
      animateShutter={false}
      autofocus="on"
      facing="back"
      mirror={settings.mirrorEnabled}
      onCameraReady={() => onError(null)}
      onMountError={(event) => onError(event.message)}
      style={StyleSheet.absoluteFill}
      zoom={settings.zoom}
    />
  );
}

type CameraMessageProps = {
  title: string;
  detail: string;
  action?: string;
  onAction?: () => void;
};

function CameraMessage({ title, detail, action, onAction }: CameraMessageProps) {
  return (
    <View style={styles.messageContainer}>
      <View style={styles.messageCard}>
        <Text selectable style={styles.messageTitle}>
          {title}
        </Text>
        <Text selectable style={styles.messageDetail}>
          {detail}
        </Text>
        {action && onAction ? (
          <Pressable
            accessibilityRole="button"
            onPress={onAction}
            style={({ pressed }) => [styles.permissionButton, pressed && styles.pressed]}>
            <Text style={styles.permissionButtonText}>{action}</Text>
          </Pressable>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  messageContainer: {
    bottom: 0,
    left: 0,
    position: 'absolute',
    right: 0,
    top: 0,
    alignItems: 'center',
    backgroundColor: scannerColors.background,
    justifyContent: 'center',
    padding: 24,
  },
  messageCard: {
    alignItems: 'center',
    backgroundColor: scannerColors.panelStrong,
    borderColor: scannerColors.line,
    borderCurve: 'continuous',
    borderRadius: 24,
    borderWidth: 1,
    gap: 12,
    maxWidth: 380,
    padding: 24,
  },
  messageTitle: {
    color: scannerColors.white,
    fontSize: 22,
    fontWeight: '700',
    textAlign: 'center',
  },
  messageDetail: {
    color: scannerColors.muted,
    fontSize: 15,
    lineHeight: 21,
    textAlign: 'center',
  },
  permissionButton: {
    backgroundColor: scannerColors.green,
    borderCurve: 'continuous',
    borderRadius: 14,
    minHeight: 46,
    justifyContent: 'center',
    paddingHorizontal: 20,
  },
  permissionButtonText: {
    color: '#021007',
    fontSize: 16,
    fontWeight: '700',
  },
  pressed: {
    opacity: 0.72,
  },
});
