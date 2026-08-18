import { Directory, File, Paths } from 'expo-file-system';

import type { EvidenceCapture, Observation, ScannerTelemetry } from '@/types/scanner';

const observationDirectory = new Directory(Paths.document, 'minos-observations');
const indexFile = new File(observationDirectory, 'index.json');

function ensureDirectory() {
  observationDirectory.create({ idempotent: true, intermediates: true });
}

function imagePayload(dataUri: string) {
  const separator = dataUri.indexOf(',');
  if (separator < 0) throw new Error('Observation image payload is malformed.');
  return dataUri.slice(separator + 1);
}

function isObservation(value: unknown): value is Observation {
  if (!value || typeof value !== 'object') return false;
  const candidate = value as Partial<Observation>;
  return (
    typeof candidate.id === 'string' &&
    typeof candidate.timestamp === 'number' &&
    typeof candidate.sceneUri === 'string' &&
    typeof candidate.targetUri === 'string'
  );
}

function normalizeStoredObservation(observation: Observation): Observation {
  return {
    ...observation,
    candidateCount: Number.isFinite(observation.candidateCount) ? observation.candidateCount : 0,
    fieldOfViewDegrees: Number.isFinite(observation.fieldOfViewDegrees)
      ? observation.fieldOfViewDegrees
      : 0,
    angularSpeedDegreesPerSecond: Number.isFinite(observation.angularSpeedDegreesPerSecond)
      ? observation.angularSpeedDegreesPerSecond
      : 0,
    attitudePitchDegrees: Number.isFinite(observation.attitudePitchDegrees)
      ? observation.attitudePitchDegrees
      : 0,
    attitudeRollDegrees: Number.isFinite(observation.attitudeRollDegrees)
      ? observation.attitudeRollDegrees
      : 0,
    attitudeYawDegrees: Number.isFinite(observation.attitudeYawDegrees)
      ? observation.attitudeYawDegrees
      : 0,
  };
}

export async function listObservations(): Promise<Observation[]> {
  ensureDirectory();
  if (!indexFile.exists) return [];

  try {
    const parsed = JSON.parse(await indexFile.text()) as unknown;
    return Array.isArray(parsed)
      ? parsed
          .filter(isObservation)
          .map(normalizeStoredObservation)
          .sort((left, right) => right.timestamp - left.timestamp)
      : [];
  } catch {
    return [];
  }
}

export async function saveObservation(
  capture: EvidenceCapture,
  telemetry: ScannerTelemetry
): Promise<Observation> {
  ensureDirectory();
  const sceneFile = new File(observationDirectory, `${capture.id}-scene.jpg`);
  const targetFile = new File(observationDirectory, `${capture.id}-target.jpg`);
  sceneFile.create({ overwrite: true });
  targetFile.create({ overwrite: true });
  sceneFile.write(imagePayload(capture.sceneUri), { encoding: 'base64' });
  targetFile.write(imagePayload(capture.targetUri), { encoding: 'base64' });

  const observation: Observation = {
    ...capture,
    depthMeters: telemetry.depthMeters ?? capture.depthMeters,
    targetDepthMeters: telemetry.targetDepthMeters ?? capture.targetDepthMeters,
    sceneUri: sceneFile.uri,
    targetUri: targetFile.uri,
    label: telemetry.target?.label || 'UNRESOLVED',
    labelConfidence: telemetry.target?.labelConfidence ?? 0,
    pressureHpa: telemetry.pressureHpa,
    relativeAltitudeMeters: telemetry.relativeAltitudeMeters,
    magneticFieldMicrotesla: telemetry.magneticFieldMicrotesla,
    candidateCount: telemetry.candidateCount,
    fieldOfViewDegrees: telemetry.fieldOfViewDegrees,
    angularSpeedDegreesPerSecond: telemetry.target?.angularSpeedDegreesPerSecond ?? 0,
    attitudePitchDegrees: telemetry.attitudePitchDegrees,
    attitudeRollDegrees: telemetry.attitudeRollDegrees,
    attitudeYawDegrees: telemetry.attitudeYawDegrees,
  };
  const current = await listObservations();
  const next = [observation, ...current.filter((item) => item.id !== observation.id)].slice(0, 100);
  indexFile.create({ overwrite: true });
  indexFile.write(JSON.stringify(next));
  return observation;
}

export function observationCountLabel(count: number) {
  if (count === 0) return 'NO OBSERVATIONS';
  if (count === 1) return '1 OBSERVATION';
  return `${count} OBSERVATIONS`;
}
