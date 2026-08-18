import { Link } from 'expo-router';
import { ScrollView, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { scannerColors } from '@/theme/colors';

type SafetyDisclosureProps = {
  onContinue: () => void;
};

export function SafetyDisclosure({ onContinue }: SafetyDisclosureProps) {
  const insets = useSafeAreaInsets();

  return (
    <ScrollView
      contentInsetAdjustmentBehavior="automatic"
      contentContainerStyle={[
        styles.content,
        { paddingTop: insets.top + 28, paddingBottom: insets.bottom + 28 },
      ]}
      style={styles.container}>
      <View style={styles.mark}>
        <View style={styles.markRing} />
        <View style={styles.markHorizontal} />
        <View style={styles.markVertical} />
      </View>

      <Text selectable style={styles.eyebrow}>
        MINOS · UAP FIELD SYSTEM
      </Text>
      <Text selectable style={styles.title}>
        Observe motion.{`\n`}Preserve evidence.
      </Text>
      <Text selectable style={styles.intro}>
        MINOS analyzes visible changes in the rear-camera image on your iPhone. Processing stays on
        the device.
      </Text>

      <View style={styles.factList}>
        <Fact title="Camera only" detail="It does not emit or receive radar, radio, or SIGINT signals." />
        <Fact title="Results have limits" detail="Locks and labels can be wrong. Never use MINOS for navigation or aviation safety." />
        <Fact title="User-controlled evidence" detail="Lock + Log saves one scene and target crop locally. Nothing uploads automatically." />
        <Fact title="Use responsibly" detail="Do not use while driving or record people where consent is required." />
      </View>

      <Pressable
        accessibilityHint="Continues to the camera permission request"
        accessibilityRole="button"
        onPress={onContinue}
        style={({ pressed }) => [styles.continueButton, pressed && styles.pressed]}>
        <Text style={styles.continueText}>Continue to camera</Text>
      </Pressable>

      <Link href="/privacy" asChild>
        <Pressable accessibilityRole="link" style={({ pressed }) => pressed && styles.pressed}>
          <Text style={styles.privacyLink}>Privacy & support</Text>
        </Pressable>
      </Link>
    </ScrollView>
  );
}

function Fact({ title, detail }: { title: string; detail: string }) {
  return (
    <View style={styles.fact}>
      <View style={styles.factDot} />
      <View style={styles.factCopy}>
        <Text selectable style={styles.factTitle}>
          {title}
        </Text>
        <Text selectable style={styles.factDetail}>
          {detail}
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    backgroundColor: scannerColors.background,
    flex: 1,
  },
  content: {
    alignSelf: 'center',
    flexGrow: 1,
    gap: 20,
    justifyContent: 'center',
    maxWidth: 520,
    paddingHorizontal: 24,
  },
  mark: {
    alignItems: 'center',
    height: 82,
    justifyContent: 'center',
    width: 82,
  },
  markRing: {
    borderColor: scannerColors.green,
    borderRadius: 41,
    borderWidth: 2,
    height: 82,
    position: 'absolute',
    width: 82,
  },
  markHorizontal: {
    backgroundColor: scannerColors.green,
    height: 2,
    width: 110,
  },
  markVertical: {
    backgroundColor: scannerColors.green,
    height: 110,
    position: 'absolute',
    width: 2,
  },
  eyebrow: {
    color: scannerColors.green,
    fontFamily: 'Courier',
    fontSize: 12,
    fontWeight: '800',
    letterSpacing: 1.3,
  },
  title: {
    color: scannerColors.white,
    fontSize: 42,
    fontWeight: '800',
    letterSpacing: -1.2,
    lineHeight: 45,
  },
  intro: {
    color: scannerColors.muted,
    fontSize: 17,
    lineHeight: 24,
  },
  factList: {
    gap: 14,
  },
  fact: {
    alignItems: 'flex-start',
    flexDirection: 'row',
    gap: 12,
  },
  factDot: {
    backgroundColor: scannerColors.green,
    borderRadius: 4,
    height: 8,
    marginTop: 7,
    width: 8,
  },
  factCopy: {
    flex: 1,
    gap: 2,
  },
  factTitle: {
    color: scannerColors.white,
    fontSize: 15,
    fontWeight: '700',
  },
  factDetail: {
    color: scannerColors.muted,
    fontSize: 14,
    lineHeight: 19,
  },
  continueButton: {
    alignItems: 'center',
    backgroundColor: scannerColors.green,
    borderCurve: 'continuous',
    borderRadius: 16,
    justifyContent: 'center',
    minHeight: 54,
    paddingHorizontal: 20,
  },
  continueText: {
    color: '#031109',
    fontSize: 17,
    fontWeight: '800',
  },
  privacyLink: {
    color: scannerColors.muted,
    fontSize: 14,
    fontWeight: '700',
    textAlign: 'center',
    textDecorationLine: 'underline',
  },
  pressed: {
    opacity: 0.72,
  },
});
