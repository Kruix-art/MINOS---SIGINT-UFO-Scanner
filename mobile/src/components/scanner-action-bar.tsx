import * as Haptics from 'expo-haptics';
import { Image } from 'expo-image';
import { Link, type Href } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { GlassSurface } from '@/components/glass-surface';
import { scannerColors } from '@/theme/colors';
import type { ScannerRenderMode } from '@/types/scanner';

type ScannerActionBarProps = {
  bottomInset: number;
  captureState: 'ready' | 'locking' | 'saving' | 'saved' | 'error';
  nativeAvailable: boolean;
  hapticsEnabled: boolean;
  targetLocked: boolean;
  renderMode: ScannerRenderMode;
  onCapture: () => void;
  onUnlock: () => void;
  onCycleMode: () => void;
};

export function ScannerActionBar({
  bottomInset,
  captureState,
  nativeAvailable,
  hapticsEnabled,
  targetLocked,
  renderMode,
  onCapture,
  onUnlock,
  onCycleMode,
}: ScannerActionBarProps) {
  const capture = () => {
    if (hapticsEnabled) void Haptics.selectionAsync();
    onCapture();
  };

  const unlock = () => {
    if (hapticsEnabled) void Haptics.selectionAsync();
    onUnlock();
  };

  return (
    <View style={[styles.container, { paddingBottom: Math.max(bottomInset, 10) }]}>
      <GlassActionButton
        accent
        capture
        disabled={!nativeAvailable}
        label={
          !nativeAvailable
            ? 'BUILD NEEDED'
            : captureState === 'locking'
              ? 'LOCKING'
              : captureState === 'saving'
                ? 'SAVING'
                : captureState === 'saved'
                  ? 'LOGGED'
                  : captureState === 'error'
                    ? 'SAVE FAILED'
                    : 'LOCK + LOG'
        }
        onPress={capture}
        sublabel="CAPTURE"
      />
      <GlassIconButton
        disabled={!targetLocked}
        icon="sf:xmark"
        label="Clear target"
        onPress={unlock}
      />
      <GlassActionButton
        label={renderMode.replace('-', ' ').toUpperCase()}
        onPress={() => {
          if (hapticsEnabled) void Haptics.selectionAsync();
          onCycleMode();
        }}
        sublabel="VIEW"
      />
      <GlassIconLink
        hapticsEnabled={hapticsEnabled}
        href="/observations"
        icon="sf:archivebox.fill"
        label="Open field logs"
      />
      <GlassIconLink
        hapticsEnabled={hapticsEnabled}
        href="/controls"
        icon="sf:slider.horizontal.3"
        label="Open scanner tuning"
      />
    </View>
  );
}

function GlassActionButton({
  accent = false,
  capture = false,
  disabled = false,
  label,
  sublabel,
  onPress,
}: {
  accent?: boolean;
  capture?: boolean;
  disabled?: boolean;
  label: string;
  sublabel: string;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityLabel={`${label}, ${sublabel}`}
      accessibilityRole="button"
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.squareButton,
        capture && styles.captureButton,
        disabled && styles.disabled,
        pressed && styles.pressed,
      ]}>
      <GlassSurface
        fallbackTint={accent ? 'rgba(81, 246, 158, 0.72)' : 'rgba(6, 18, 13, 0.76)'}
        glassEffectStyle={accent ? 'regular' : 'clear'}
        pointerEvents="none"
        style={[styles.glassFill, styles.squareGlass]}
        tintColor={accent ? 'rgba(82, 255, 163, 0.72)' : 'rgba(7, 68, 39, 0.18)'}
      />
      <View pointerEvents="none" style={styles.buttonContent}>
        <Text style={[styles.label, accent && styles.accentLabel]}>{label}</Text>
        <Text style={[styles.sublabel, accent && styles.accentSublabel]}>{sublabel}</Text>
      </View>
    </Pressable>
  );
}

function GlassIconButton({
  disabled = false,
  icon,
  label,
  onPress,
}: {
  disabled?: boolean;
  icon: string;
  label: string;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityLabel={label}
      accessibilityRole="button"
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.circleButton,
        disabled && styles.disabled,
        pressed && styles.pressed,
      ]}>
      <GlassSurface
        glassEffectStyle="clear"
        pointerEvents="none"
        style={[styles.glassFill, styles.circleGlass]}
        tintColor="rgba(7, 68, 39, 0.18)"
      />
      <Image source={icon} style={styles.utilityIcon} tintColor={scannerColors.white} />
    </Pressable>
  );
}

function GlassIconLink({
  hapticsEnabled,
  href,
  icon,
  label,
}: {
  hapticsEnabled: boolean;
  href: Href;
  icon: string;
  label: string;
}) {
  return (
    <Link href={href} asChild>
      <Pressable
        accessibilityLabel={label}
        accessibilityRole="button"
        onPressIn={() => {
          if (hapticsEnabled) void Haptics.selectionAsync();
        }}
        style={({ pressed }) => [styles.circleButton, pressed && styles.pressed]}>
        <GlassSurface
          glassEffectStyle="clear"
          pointerEvents="none"
          style={[styles.glassFill, styles.circleGlass]}
          tintColor="rgba(7, 68, 39, 0.18)"
        />
        <Image source={icon} style={styles.utilityIcon} tintColor={scannerColors.white} />
      </Pressable>
    </Link>
  );
}

const styles = StyleSheet.create({
  container: {
    alignItems: 'center',
    bottom: 0,
    flexDirection: 'row',
    gap: 7,
    justifyContent: 'center',
    left: 0,
    paddingHorizontal: 8,
    paddingTop: 8,
    position: 'absolute',
    right: 0,
  },
  glassFill: {
    bottom: 0,
    left: 0,
    position: 'absolute',
    right: 0,
    top: 0,
  },
  squareButton: {
    alignSelf: 'stretch',
    borderCurve: 'continuous',
    borderRadius: 20,
    flex: 1,
    height: 62,
    overflow: 'hidden',
  },
  captureButton: {
    flex: 1.12,
  },
  squareGlass: {
    borderCurve: 'continuous',
    borderRadius: 20,
  },
  circleButton: {
    alignItems: 'center',
    borderRadius: 27,
    height: 54,
    justifyContent: 'center',
    overflow: 'hidden',
    width: 54,
  },
  circleGlass: {
    borderRadius: 27,
  },
  buttonContent: {
    alignItems: 'center',
    flex: 1,
    gap: 2,
    justifyContent: 'center',
    paddingHorizontal: 4,
  },
  utilityIcon: {
    height: 19,
    width: 19,
  },
  label: {
    color: scannerColors.white,
    fontFamily: 'Courier',
    fontSize: 10,
    fontWeight: '800',
    textAlign: 'center',
  },
  accentLabel: {
    color: '#031109',
  },
  sublabel: {
    color: scannerColors.muted,
    fontFamily: 'Courier',
    fontSize: 7,
    fontWeight: '700',
  },
  accentSublabel: {
    color: '#1d5734',
  },
  disabled: {
    opacity: 0.38,
  },
  pressed: {
    opacity: 0.58,
    transform: [{ scale: 0.96 }],
  },
});
