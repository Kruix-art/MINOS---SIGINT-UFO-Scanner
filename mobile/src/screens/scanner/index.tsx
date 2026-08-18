import * as Haptics from 'expo-haptics';
import * as React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { SafetyDisclosure } from '@/components/safety-disclosure';
import { GlassSurface } from '@/components/glass-surface';
import { ScannerActionBar } from '@/components/scanner-action-bar';
import { ScannerCamera } from '@/components/scanner-camera';
import { ScannerHud } from '@/components/scanner-hud';
import { useEnvironmentalSensors } from '@/hooks/use-environmental-sensors';
import { saveObservation } from '@/lib/observation-store';
import { useScanner } from '@/state/scanner-context';
import { scannerColors } from '@/theme/colors';
import {
  EMPTY_TELEMETRY,
  type EvidenceCapture,
  type ScannerRenderMode,
  type ScannerTelemetry,
  type TargetPreview,
} from '@/types/scanner';

const RENDER_MODES: ScannerRenderMode[] = [
  'natural',
  'motion-mask',
  'color-tint',
  'dither-grid',
];

export function ScannerScreen() {
  const insets = useSafeAreaInsets();
  const {
    settings,
    captureNonce,
    unlockNonce,
    disclosureAccepted,
    requestCapture,
    requestUnlock,
    setRenderMode,
    acceptDisclosure,
  } = useScanner();
  const [telemetry, setTelemetry] = React.useState<ScannerTelemetry>(EMPTY_TELEMETRY);
  const [nativeAvailable, setNativeAvailable] = React.useState(false);
  const [cameraError, setCameraError] = React.useState<string | null>(null);
  const [targetPreview, setTargetPreview] = React.useState<TargetPreview | null>(null);
  const [captureState, setCaptureState] = React.useState<'ready' | 'locking' | 'saving' | 'saved' | 'error'>('ready');
  const telemetryRef = React.useRef<ScannerTelemetry>(EMPTY_TELEMETRY);
  const environmentalSensors = useEnvironmentalSensors(disclosureAccepted);

  const handleTelemetry = React.useCallback((next: ScannerTelemetry) => {
    const locked = next.target !== null;
    if (!locked) setTargetPreview(null);
    const merged = { ...next, ...environmentalSensors };
    telemetryRef.current = merged;
    setTelemetry(merged);
  }, [environmentalSensors]);

  const handleEvidenceCaptured = React.useCallback((capture: EvidenceCapture) => {
    setCaptureState('saving');
    setTimeout(() => {
      void saveObservation(capture, telemetryRef.current)
        .then(() => {
          setCaptureState('saved');
          if (settings.hapticsEnabled) void Haptics.selectionAsync();
          setTimeout(() => setCaptureState('ready'), 1800);
        })
        .catch((error: unknown) => {
          setCaptureState('error');
          setCameraError(error instanceof Error ? error.message : 'Observation could not be saved.');
        });
    }, 650);
  }, [settings.hapticsEnabled]);

  const handleCapture = React.useCallback(() => {
    setCaptureState('locking');
    requestCapture();
  }, [requestCapture]);

  const cycleMode = () => {
    const currentIndex = RENDER_MODES.indexOf(settings.renderMode);
    setRenderMode(RENDER_MODES[(currentIndex + 1) % RENDER_MODES.length]);
  };

  if (!disclosureAccepted) {
    return <SafetyDisclosure onContinue={acceptDisclosure} />;
  }

  return (
    <View style={styles.container}>
      <ScannerCamera
        captureNonce={captureNonce}
        onError={setCameraError}
        onEvidenceCaptured={handleEvidenceCaptured}
        onNativeAvailability={setNativeAvailable}
        onTelemetry={handleTelemetry}
        onTargetPreview={setTargetPreview}
        settings={settings}
        unlockNonce={unlockNonce}
      />
      <ScannerHud
        nativeAvailable={nativeAvailable}
        settings={settings}
        targetPreview={targetPreview}
        telemetry={telemetry}
      />

      {cameraError ? (
        <GlassSurface
          fallbackTint="rgba(90, 8, 18, 0.86)"
          glassEffectStyle="regular"
          style={[styles.errorBanner, { top: insets.top + 104 }]}
          tintColor="rgba(205, 24, 49, 0.42)">
          <Text selectable style={styles.errorText}>
            CAMERA ERROR · {cameraError}
          </Text>
        </GlassSurface>
      ) : null}

      <ScannerActionBar
        bottomInset={insets.bottom}
        captureState={captureState}
        hapticsEnabled={settings.hapticsEnabled}
        nativeAvailable={nativeAvailable}
        onCapture={handleCapture}
        onCycleMode={cycleMode}
        onUnlock={requestUnlock}
        renderMode={settings.renderMode}
        targetLocked={telemetry.target !== null}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    backgroundColor: scannerColors.background,
    flex: 1,
  },
  errorBanner: {
    borderCurve: 'continuous',
    borderRadius: 18,
    left: 16,
    paddingHorizontal: 12,
    paddingVertical: 9,
    position: 'absolute',
    right: 16,
  },
  errorText: {
    color: scannerColors.white,
    fontFamily: 'Courier',
    fontSize: 11,
    fontWeight: '700',
  },
});
