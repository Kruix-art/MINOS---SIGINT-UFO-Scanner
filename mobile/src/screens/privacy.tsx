import { Stack } from 'expo-router';
import { ScrollView, StyleSheet, Text, View } from 'react-native';

import { scannerColors } from '@/theme/colors';

export function PrivacyScreen() {
  return (
    <ScrollView
      contentInsetAdjustmentBehavior="automatic"
      contentContainerStyle={styles.content}
      style={styles.container}>
      <Stack.Title>Privacy & support</Stack.Title>

      <Text selectable style={styles.updated}>
        POLICY DATE · JULY 27, 2026
      </Text>

      <PolicySection title="On-device processing">
        MINOS analyzes camera frames and optional motion, barometer, magnetometer, and LiDAR depth
        readings on your iPhone. Live analysis stays in memory. Tapping Lock + Log saves an
        observation image, target crop, and sensor snapshot in private app storage.
      </PolicySection>

      <PolicySection title="What is not collected">
        MINOS has no account, advertising, analytics, location request, microphone use, or cloud
        service. Observations are never uploaded automatically. You control any export through the
        system share sheet.
      </PolicySection>

      <PolicySection title="Permissions">
        Camera access is required for the scanner. Motion access helps distinguish hand shake from
        scene motion. You can change permission access at any time in iPhone Settings. The app
        remains paused while it is in the background.
      </PolicySection>

      <PolicySection title="Limits">
        MINOS is a camera motion visualizer. It is not radar, SIGINT, radio-spectrum equipment,
        thermal imaging, an identification authority, or a navigation or aviation-safety tool.
        Labels and target locks can be wrong.
      </PolicySection>

    </ScrollView>
  );
}

function PolicySection({ title, children }: { title: string; children: string }) {
  return (
    <View style={styles.section}>
      <Text selectable style={styles.sectionTitle}>
        {title}
      </Text>
      <Text selectable style={styles.body}>
        {children}
      </Text>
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
    padding: 20,
    paddingBottom: 52,
  },
  updated: {
    color: scannerColors.green,
    fontFamily: 'Courier',
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 1.1,
  },
  section: {
    backgroundColor: scannerColors.panelStrong,
    borderColor: scannerColors.line,
    borderCurve: 'continuous',
    borderRadius: 18,
    borderWidth: 1,
    gap: 7,
    padding: 16,
  },
  sectionTitle: {
    color: scannerColors.white,
    fontSize: 17,
    fontWeight: '700',
  },
  body: {
    color: scannerColors.muted,
    fontSize: 15,
    lineHeight: 22,
  },
});
