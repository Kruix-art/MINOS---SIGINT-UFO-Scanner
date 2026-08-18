import {
  GlassView,
  isGlassEffectAPIAvailable,
  isLiquidGlassAvailable,
  type GlassViewProps,
} from 'expo-glass-effect';
import { StyleSheet, View } from 'react-native';

type GlassSurfaceProps = GlassViewProps & {
  fallbackTint?: string;
};

function canRenderLiquidGlass() {
  try {
    return isGlassEffectAPIAvailable() && isLiquidGlassAvailable();
  } catch {
    return false;
  }
}

export function GlassSurface({
  children,
  colorScheme = 'dark',
  fallbackTint = 'rgba(8, 18, 15, 0.72)',
  glassEffectStyle = 'regular',
  isInteractive,
  style,
  tintColor,
  ...viewProps
}: GlassSurfaceProps) {
  if (canRenderLiquidGlass()) {
    return (
      <GlassView
        {...viewProps}
        colorScheme={colorScheme}
        glassEffectStyle={glassEffectStyle}
        isInteractive={isInteractive}
        style={style}
        tintColor={tintColor}>
        {children}
      </GlassView>
    );
  }

  return (
    <View {...viewProps} style={[styles.fallback, { backgroundColor: fallbackTint }, style]}>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  fallback: {
    borderColor: 'rgba(255, 255, 255, 0.14)',
    borderWidth: StyleSheet.hairlineWidth,
  },
});
