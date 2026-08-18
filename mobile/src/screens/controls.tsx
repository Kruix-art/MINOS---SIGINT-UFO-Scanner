import Slider from '@react-native-community/slider';
import * as Haptics from 'expo-haptics';
import { Link, Stack } from 'expo-router';
import { Pressable, ScrollView, StyleSheet, Switch, Text, View } from 'react-native';

import { useScanner } from '@/state/scanner-context';
import { scannerColors } from '@/theme/colors';
import type { ScannerRenderMode } from '@/types/scanner';

const RENDER_MODES: { value: ScannerRenderMode; label: string }[] = [
  { value: 'natural', label: 'Natural' },
  { value: 'motion-mask', label: 'Motion mask' },
  { value: 'color-tint', label: 'Color tint' },
  { value: 'dither-grid', label: 'Dither grid' },
];

export function ControlsScreen() {
  const { settings, updateSetting, setRenderMode, resetSettings } = useScanner();

  return (
    <ScrollView
      contentInsetAdjustmentBehavior="automatic"
      contentContainerStyle={styles.content}
      style={styles.container}>
      <Stack.Title>Scanner tuning</Stack.Title>

      <Text selectable style={styles.intro}>
        Tune visible-motion analysis for the current scene. Higher sensitivity can also amplify
        hand shake, sensor noise, and atmospheric shimmer.
      </Text>

      <Section title="Analysis">
        <ToggleRow
          label="Stabilized recon (off = live LiDAR)"
          onValueChange={(value) => updateSetting('stabilizationEnabled', value)}
          value={settings.stabilizationEnabled}
        />
        <ToggleRow
          label="On-device object masks"
          onValueChange={(value) => updateSetting('objectMaskingEnabled', value)}
          value={settings.objectMaskingEnabled}
        />
        <SettingSlider
          label="Motion threshold"
          maximumValue={60}
          minimumValue={1}
          onValueChange={(value) => updateSetting('threshold', Math.round(value))}
          step={1}
          value={settings.threshold}
          valueLabel={`${settings.threshold}`}
        />
        <SettingSlider
          label="Minimum motion area"
          maximumValue={80}
          minimumValue={1}
          onValueChange={(value) => updateSetting('minArea', Math.round(value))}
          step={1}
          value={settings.minArea}
          valueLabel={`${settings.minArea} px`}
        />
        <SettingSlider
          label="Maximum motion points"
          maximumValue={180}
          minimumValue={20}
          onValueChange={(value) => updateSetting('maxPoints', Math.round(value))}
          step={5}
          value={settings.maxPoints}
          valueLabel={`${settings.maxPoints}`}
        />
      </Section>

      <Section title="Target lock">
        <SettingSlider
          label="Capture radius"
          maximumValue={0.35}
          minimumValue={0.06}
          onValueChange={(value) => updateSetting('captureRadius', value)}
          step={0.01}
          value={settings.captureRadius}
          valueLabel={`${Math.round(settings.captureRadius * 100)}%`}
        />
        <SettingSlider
          label="Reacquire radius"
          maximumValue={0.4}
          minimumValue={0.06}
          onValueChange={(value) => updateSetting('lockRadius', value)}
          step={0.01}
          value={settings.lockRadius}
          valueLabel={`${Math.round(settings.lockRadius * 100)}%`}
        />
        <ToggleRow
          label="Vision tracking"
          onValueChange={(value) => updateSetting('trackingEnabled', value)}
          value={settings.trackingEnabled}
        />
      </Section>

      <Section title="Camera and display">
        <ToggleRow
          label="Haptic confirmations (off = steadier handheld)"
          onValueChange={(value) => updateSetting('hapticsEnabled', value)}
          value={settings.hapticsEnabled}
        />
        <SettingSlider
          label="Camera zoom"
          maximumValue={1}
          minimumValue={0}
          onValueChange={(value) => updateSetting('zoom', value)}
          step={0.01}
          value={settings.zoom}
          valueLabel={`${Math.round(settings.zoom * 100)}%`}
        />
        <ToggleRow
          label="Manual focus"
          onValueChange={(value) => updateSetting('manualFocusEnabled', value)}
          value={settings.manualFocusEnabled}
        />
        {settings.manualFocusEnabled ? (
          <SettingSlider
            label="Lens position"
            maximumValue={1}
            minimumValue={0}
            onValueChange={(value) => updateSetting('focusPosition', value)}
            step={0.01}
            value={settings.focusPosition}
            valueLabel={`${Math.round(settings.focusPosition * 100)}%`}
          />
        ) : null}
        <ToggleRow
          label="Lock exposure"
          onValueChange={(value) => updateSetting('exposureLocked', value)}
          value={settings.exposureLocked}
        />
        <ToggleRow
          label="Lock white balance"
          onValueChange={(value) => updateSetting('whiteBalanceLocked', value)}
          value={settings.whiteBalanceLocked}
        />
        <ToggleRow
          label="Full-screen motion field"
          onValueChange={(value) => updateSetting('motionScopeEnabled', value)}
          value={settings.motionScopeEnabled}
        />
        <ToggleRow
          label="Scanline effect"
          onValueChange={(value) => updateSetting('scanlinesEnabled', value)}
          value={settings.scanlinesEnabled}
        />
        <ToggleRow
          label="Mirror preview"
          onValueChange={(value) => updateSetting('mirrorEnabled', value)}
          value={settings.mirrorEnabled}
        />
      </Section>

      <Section title="Render mode">
        <View style={styles.modeGrid}>
          {RENDER_MODES.map((mode) => {
            const selected = settings.renderMode === mode.value;
            return (
              <Pressable
                key={mode.value}
                accessibilityRole="button"
                accessibilityState={{ selected }}
                onPress={() => {
                  if (settings.hapticsEnabled) void Haptics.selectionAsync();
                  setRenderMode(mode.value);
                }}
                style={({ pressed }) => [
                  styles.modeButton,
                  selected && styles.modeButtonSelected,
                  pressed && styles.pressed,
                ]}>
                <Text style={[styles.modeLabel, selected && styles.modeLabelSelected]}>
                  {mode.label}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </Section>

      <Pressable
        accessibilityRole="button"
        onPress={() => {
          if (settings.hapticsEnabled) void Haptics.selectionAsync();
          resetSettings();
        }}
        style={({ pressed }) => [styles.resetButton, pressed && styles.pressed]}>
        <Text style={styles.resetLabel}>Restore recommended settings</Text>
      </Pressable>

      <Link href="/privacy" asChild>
        <Pressable
          accessibilityHint="Opens the in-app privacy policy and support links"
          accessibilityRole="link"
          style={({ pressed }) => [styles.privacyButton, pressed && styles.pressed]}>
          <Text style={styles.privacyLabel}>Privacy & support</Text>
        </Pressable>
      </Link>

      <Text selectable style={styles.footnote}>
        Display modes are visual overlays, not thermal imaging. Motion intensity comes from camera
        pixels; the magnetic reading is a local field measurement, not radio-signal strength.
      </Text>
    </ScrollView>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <View style={styles.section}>
      <Text selectable style={styles.sectionTitle}>
        {title.toUpperCase()}
      </Text>
      <View style={styles.sectionCard}>{children}</View>
    </View>
  );
}

type SettingSliderProps = {
  label: string;
  minimumValue: number;
  maximumValue: number;
  step: number;
  value: number;
  valueLabel: string;
  onValueChange: (value: number) => void;
};

function SettingSlider({
  label,
  minimumValue,
  maximumValue,
  step,
  value,
  valueLabel,
  onValueChange,
}: SettingSliderProps) {
  const { settings } = useScanner();
  return (
    <View style={styles.setting}>
      <View style={styles.settingHeader}>
        <Text selectable style={styles.settingLabel}>
          {label}
        </Text>
        <Text selectable style={styles.settingValue}>
          {valueLabel}
        </Text>
      </View>
      <Slider
        accessibilityLabel={label}
        maximumTrackTintColor="#31503e"
        maximumValue={maximumValue}
        minimumTrackTintColor={scannerColors.green}
        minimumValue={minimumValue}
        onSlidingComplete={() => {
          if (settings.hapticsEnabled) void Haptics.selectionAsync();
        }}
        onValueChange={onValueChange}
        step={step}
        thumbTintColor={scannerColors.green}
        value={value}
      />
    </View>
  );
}

function ToggleRow({
  label,
  value,
  onValueChange,
}: {
  label: string;
  value: boolean;
  onValueChange: (value: boolean) => void;
}) {
  return (
    <View style={styles.toggleRow}>
      <Text selectable style={styles.settingLabel}>
        {label}
      </Text>
      <Switch
        accessibilityLabel={label}
        onValueChange={onValueChange}
        trackColor={{ false: '#263a2e', true: scannerColors.greenDim }}
        value={value}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    backgroundColor: scannerColors.background,
    flex: 1,
  },
  content: {
    gap: 22,
    padding: 18,
    paddingBottom: 44,
  },
  intro: {
    color: scannerColors.muted,
    fontSize: 15,
    lineHeight: 21,
  },
  section: {
    gap: 8,
  },
  sectionTitle: {
    color: scannerColors.green,
    fontFamily: 'Courier',
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 1.2,
    paddingHorizontal: 4,
  },
  sectionCard: {
    backgroundColor: scannerColors.panelStrong,
    borderColor: scannerColors.line,
    borderCurve: 'continuous',
    borderRadius: 18,
    borderWidth: 1,
    overflow: 'hidden',
  },
  setting: {
    borderBottomColor: scannerColors.line,
    borderBottomWidth: StyleSheet.hairlineWidth,
    gap: 8,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  settingHeader: {
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  settingLabel: {
    color: scannerColors.white,
    fontSize: 15,
    fontWeight: '600',
  },
  settingValue: {
    color: scannerColors.green,
    fontFamily: 'Courier',
    fontSize: 13,
    fontVariant: ['tabular-nums'],
  },
  toggleRow: {
    alignItems: 'center',
    borderBottomColor: scannerColors.line,
    borderBottomWidth: StyleSheet.hairlineWidth,
    flexDirection: 'row',
    justifyContent: 'space-between',
    minHeight: 56,
    paddingHorizontal: 14,
  },
  modeGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    padding: 12,
  },
  modeButton: {
    alignItems: 'center',
    borderColor: scannerColors.line,
    borderCurve: 'continuous',
    borderRadius: 12,
    borderWidth: 1,
    flexBasis: '47%',
    flexGrow: 1,
    justifyContent: 'center',
    minHeight: 44,
  },
  modeButtonSelected: {
    backgroundColor: scannerColors.green,
    borderColor: scannerColors.green,
  },
  modeLabel: {
    color: scannerColors.white,
    fontSize: 14,
    fontWeight: '700',
  },
  modeLabelSelected: {
    color: '#031109',
  },
  resetButton: {
    alignItems: 'center',
    borderColor: scannerColors.greenDim,
    borderCurve: 'continuous',
    borderRadius: 16,
    borderWidth: 1,
    justifyContent: 'center',
    minHeight: 50,
  },
  resetLabel: {
    color: scannerColors.green,
    fontSize: 15,
    fontWeight: '700',
  },
  privacyButton: {
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 48,
  },
  privacyLabel: {
    color: scannerColors.muted,
    fontSize: 14,
    fontWeight: '700',
    textDecorationLine: 'underline',
  },
  footnote: {
    color: scannerColors.muted,
    fontSize: 12,
    lineHeight: 17,
    paddingHorizontal: 4,
  },
  pressed: {
    opacity: 0.65,
  },
});
