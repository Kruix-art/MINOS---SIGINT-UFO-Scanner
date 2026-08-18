import { Image } from 'expo-image';
import * as Haptics from 'expo-haptics';
import { Stack, useFocusEffect } from 'expo-router';
import * as Sharing from 'expo-sharing';
import * as React from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { listObservations, observationCountLabel } from '@/lib/observation-store';
import { useScanner } from '@/state/scanner-context';
import { scannerColors } from '@/theme/colors';
import type { Observation } from '@/types/scanner';

export function ObservationsScreen() {
  const [observations, setObservations] = React.useState<Observation[]>([]);
  const { settings } = useScanner();

  useFocusEffect(
    React.useCallback(() => {
      let active = true;
      void listObservations().then((items) => {
        if (active) setObservations(items);
      });
      return () => {
        active = false;
      };
    }, [])
  );

  return (
    <ScrollView
      contentInsetAdjustmentBehavior="automatic"
      contentContainerStyle={styles.content}
      style={styles.container}>
      <Stack.Title>Observation archive</Stack.Title>
      <Text selectable style={styles.summary}>
        {observationCountLabel(observations.length)} · STORED LOCALLY
      </Text>

      {observations.length === 0 ? (
        <View style={styles.emptyCard}>
          <Text selectable style={styles.emptyTitle}>NO FIELD RECORDS</Text>
          <Text selectable style={styles.emptyText}>
            Return to the scanner and tap Lock + Log. MINOS will preserve the scene, target crop,
            tracking state, depth, motion stability and environmental telemetry.
          </Text>
        </View>
      ) : (
        observations.map((observation) => (
          <ObservationCard
            hapticsEnabled={settings.hapticsEnabled}
            key={observation.id}
            observation={observation}
          />
        ))
      )}
    </ScrollView>
  );
}

function ObservationCard({
  hapticsEnabled,
  observation,
}: {
  hapticsEnabled: boolean;
  observation: Observation;
}) {
  const capturedAt = new Date(observation.timestamp);
  const share = async () => {
    if (hapticsEnabled) void Haptics.selectionAsync();
    if (await Sharing.isAvailableAsync()) {
      await Sharing.shareAsync(observation.sceneUri, {
        dialogTitle: 'Share MINOS observation',
        mimeType: 'image/jpeg',
        UTI: 'public.jpeg',
      });
    }
  };

  return (
    <View style={styles.card}>
      <View style={styles.imageStack}>
        <Image contentFit="cover" source={observation.sceneUri} style={styles.sceneImage} />
        <View
          style={[
            styles.targetFrame,
            {
              height: `${Math.max(4, observation.targetHeight * 100)}%`,
              left: `${Math.max(0, (observation.targetX - observation.targetWidth / 2) * 100)}%`,
              top: `${Math.max(0, (observation.targetY - observation.targetHeight / 2) * 100)}%`,
              width: `${Math.max(4, observation.targetWidth * 100)}%`,
            },
          ]}
        />
        <Image contentFit="cover" source={observation.targetUri} style={styles.targetImage} />
        <View style={styles.classificationBadge}>
          <Text selectable style={styles.classificationText}>
            {observation.label === 'ANALYZING' ? 'UNRESOLVED' : observation.label}
          </Text>
        </View>
      </View>

      <View style={styles.cardBody}>
        <Text selectable style={styles.timestamp}>
          {capturedAt.toLocaleDateString()} · {capturedAt.toLocaleTimeString()}
        </Text>
        <Text selectable style={styles.telemetry}>
          STABILITY {Math.round(observation.sceneStability * 100)}% · SHAKE{' '}
          {observation.shakeMagnitude.toFixed(2)} · SOURCE {observation.source.toUpperCase()}
        </Text>
        <Text selectable style={styles.telemetry}>
          CANDIDATES {observation.candidateCount} · ANGULAR{' '}
          {observation.angularSpeedDegreesPerSecond.toFixed(2)}°/s · FOV{' '}
          {observation.fieldOfViewDegrees.toFixed(1)}°
        </Text>
        <Text selectable style={styles.telemetry}>
          ATTITUDE P{observation.attitudePitchDegrees.toFixed(1)}° R
          {observation.attitudeRollDegrees.toFixed(1)}° Y{observation.attitudeYawDegrees.toFixed(1)}°
        </Text>
        <Text selectable style={styles.telemetry}>
          RANGE {observation.targetDepthMeters === null ? '—' : `${observation.targetDepthMeters.toFixed(2)}m`} ·
          MAG {observation.magneticFieldMicrotesla === null ? '—' : `${observation.magneticFieldMicrotesla.toFixed(1)}µT`}
        </Text>
        <Pressable
          accessibilityLabel="Share observation image"
          accessibilityRole="button"
          onPress={() => void share()}
          style={({ pressed }) => [styles.shareButton, pressed && styles.pressed]}>
          <Text style={styles.shareLabel}>SHARE EVIDENCE</Text>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { backgroundColor: scannerColors.background, flex: 1 },
  content: { gap: 16, padding: 16, paddingBottom: 48 },
  summary: {
    color: scannerColors.green,
    fontFamily: 'Courier',
    fontSize: 12,
    fontWeight: '800',
    letterSpacing: 1.2,
  },
  emptyCard: {
    backgroundColor: scannerColors.panelStrong,
    borderColor: scannerColors.line,
    borderCurve: 'continuous',
    borderRadius: 20,
    borderWidth: 1,
    gap: 10,
    padding: 20,
  },
  emptyTitle: { color: scannerColors.green, fontFamily: 'Courier', fontSize: 16, fontWeight: '900' },
  emptyText: { color: scannerColors.muted, fontSize: 15, lineHeight: 22 },
  card: {
    backgroundColor: scannerColors.panelStrong,
    borderColor: scannerColors.line,
    borderCurve: 'continuous',
    borderRadius: 22,
    borderWidth: 1,
    overflow: 'hidden',
  },
  imageStack: { aspectRatio: 4 / 3, backgroundColor: '#000', position: 'relative' },
  sceneImage: { height: '100%', width: '100%' },
  targetFrame: {
    borderColor: scannerColors.cyan,
    borderRadius: 4,
    borderWidth: 2,
    position: 'absolute',
  },
  targetImage: {
    borderColor: scannerColors.amber,
    borderRadius: 10,
    borderWidth: 1,
    bottom: 12,
    height: 82,
    position: 'absolute',
    right: 12,
    width: 106,
  },
  classificationBadge: {
    backgroundColor: 'rgba(0, 12, 7, 0.86)',
    borderColor: scannerColors.green,
    borderRadius: 8,
    borderWidth: 1,
    left: 12,
    paddingHorizontal: 9,
    paddingVertical: 6,
    position: 'absolute',
    top: 12,
  },
  classificationText: { color: scannerColors.green, fontFamily: 'Courier', fontSize: 11, fontWeight: '900' },
  cardBody: { gap: 8, padding: 14 },
  timestamp: { color: scannerColors.white, fontFamily: 'Courier', fontSize: 13, fontWeight: '900' },
  telemetry: { color: scannerColors.muted, fontFamily: 'Courier', fontSize: 10, lineHeight: 15 },
  shareButton: {
    alignItems: 'center',
    borderColor: scannerColors.green,
    borderCurve: 'continuous',
    borderRadius: 12,
    borderWidth: 1,
    justifyContent: 'center',
    minHeight: 44,
  },
  shareLabel: { color: scannerColors.green, fontFamily: 'Courier', fontSize: 11, fontWeight: '900' },
  pressed: { opacity: 0.65 },
});
