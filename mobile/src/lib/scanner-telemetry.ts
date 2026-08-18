import type { EvidenceCapture, ScannerTelemetry, TargetPreview } from '@/types/scanner';

function finiteNumber(value: unknown, fallback = 0) {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

export function normalizeTelemetry(value?: Partial<ScannerTelemetry> | null): ScannerTelemetry {
  const rawTarget = value?.target;
  const target =
    rawTarget && Number.isFinite(rawTarget.x) && Number.isFinite(rawTarget.y) ? rawTarget : null;
  return {
    timestamp: finiteNumber(value?.timestamp, Date.now()),
    fps: finiteNumber(value?.fps),
    motionCount: finiteNumber(value?.motionCount),
    motionIntensity: finiteNumber(value?.motionIntensity),
    shakeMagnitude: finiteNumber(value?.shakeMagnitude),
    cameraShiftX: finiteNumber(value?.cameraShiftX),
    cameraShiftY: finiteNumber(value?.cameraShiftY),
    sceneStability: finiteNumber(value?.sceneStability, 1),
    effectiveThreshold: finiteNumber(value?.effectiveThreshold, 14),
    attitudePitchDegrees: finiteNumber(value?.attitudePitchDegrees),
    attitudeRollDegrees: finiteNumber(value?.attitudeRollDegrees),
    attitudeYawDegrees: finiteNumber(value?.attitudeYawDegrees),
    fieldOfViewDegrees: finiteNumber(value?.fieldOfViewDegrees),
    candidateCount: finiteNumber(value?.candidateCount),
    videoStabilizationSupported: value?.videoStabilizationSupported === true,
    videoStabilizationMode:
      typeof value?.videoStabilizationMode === 'string' ? value.videoStabilizationMode : 'OFF',
    segmentationAvailable: value?.segmentationAvailable === true,
    segmentationStatus:
      typeof value?.segmentationStatus === 'string'
        ? value.segmentationStatus
        : 'OBJECT MASKS WARMING',
    status: typeof value?.status === 'string' ? value.status : 'ANALYZING',
    cameraStatus: typeof value?.cameraStatus === 'string' ? value.cameraStatus : 'CAMERA LIVE',
    mode: value?.mode === 'native-analysis' ? 'native-analysis' : 'preview-only',
    depthAvailable: value?.depthAvailable === true,
    depthMeters:
      typeof value?.depthMeters === 'number' && Number.isFinite(value.depthMeters)
        ? value.depthMeters
        : null,
    targetDepthMeters:
      typeof value?.targetDepthMeters === 'number' && Number.isFinite(value.targetDepthMeters)
        ? value.targetDepthMeters
        : null,
    focusPosition: finiteNumber(value?.focusPosition, 0.5),
    pressureHpa: null,
    relativeAltitudeMeters: null,
    magneticFieldMicrotesla: null,
    points: Array.isArray(value?.points)
      ? value.points.map((point) => ({
          x: finiteNumber(point?.x, 0.5),
          y: finiteNumber(point?.y, 0.5),
          area: finiteNumber(point?.area),
          strength: finiteNumber(point?.strength),
          width: finiteNumber(point?.width),
          height: finiteNumber(point?.height),
        }))
      : [],
    trailPoints: Array.isArray(value?.trailPoints)
      ? value.trailPoints.map((point) => ({
          x: finiteNumber(point?.x, 0.5),
          y: finiteNumber(point?.y, 0.5),
          area: finiteNumber(point?.area),
          strength: finiteNumber(point?.strength),
          width: finiteNumber(point?.width),
          height: finiteNumber(point?.height),
          age: finiteNumber(point?.age),
        }))
      : [],
    targetTrail: Array.isArray(value?.targetTrail)
      ? value.targetTrail.map((point) => ({
          x: finiteNumber(point?.x, 0.5),
          y: finiteNumber(point?.y, 0.5),
          age: finiteNumber(point?.age),
        }))
      : [],
    target: target
      ? {
          x: finiteNumber(target.x, 0.5),
          y: finiteNumber(target.y, 0.5),
          width: finiteNumber(target.width, 0.05),
          height: finiteNumber(target.height, 0.05),
          predictedX: finiteNumber(target.predictedX, finiteNumber(target.x, 0.5)),
          predictedY: finiteNumber(target.predictedY, finiteNumber(target.y, 0.5)),
          confidence: finiteNumber(target.confidence),
          source:
            target.source === 'reticle' ||
            target.source === 'segment' ||
            target.source === 'motion' ||
            target.source === 'vision' ||
            target.source === 'predicting'
              ? target.source
              : 'none',
          label: typeof target.label === 'string' && target.label ? target.label : 'UNKNOWN',
          labelConfidence: finiteNumber(target.labelConfidence),
          angularSpeedDegreesPerSecond: finiteNumber(target.angularSpeedDegreesPerSecond),
        }
      : null,
    tracklets: Array.isArray(value?.tracklets)
      ? value.tracklets.map((tracklet) => ({
          id: finiteNumber(tracklet?.id),
          x: finiteNumber(tracklet?.x, 0.5),
          y: finiteNumber(tracklet?.y, 0.5),
          predictedX: finiteNumber(tracklet?.predictedX, finiteNumber(tracklet?.x, 0.5)),
          predictedY: finiteNumber(tracklet?.predictedY, finiteNumber(tracklet?.y, 0.5)),
          width: finiteNumber(tracklet?.width, 0.03),
          height: finiteNumber(tracklet?.height, 0.03),
          duration: finiteNumber(tracklet?.duration),
          confidence: finiteNumber(tracklet?.confidence),
          candidateScore: finiteNumber(tracklet?.candidateScore),
          foregroundConfirmed: tracklet?.foregroundConfirmed === true,
          angularSpeedDegreesPerSecond: finiteNumber(tracklet?.angularSpeedDegreesPerSecond),
        }))
      : [],
    foregroundInstances: Array.isArray(value?.foregroundInstances)
      ? value.foregroundInstances.map((instance) => ({
          id: finiteNumber(instance?.id),
          x: finiteNumber(instance?.x, 0.5),
          y: finiteNumber(instance?.y, 0.5),
          width: finiteNumber(instance?.width, 0.1),
          height: finiteNumber(instance?.height, 0.1),
          area: finiteNumber(instance?.area),
          depthMeters:
            typeof instance?.depthMeters === 'number' && Number.isFinite(instance.depthMeters)
              ? instance.depthMeters
              : null,
        }))
      : [],
  };
}

export function normalizeEvidenceCapture(
  value?: Partial<EvidenceCapture> | null
): EvidenceCapture | null {
  if (
    typeof value?.id !== 'string' ||
    !value.id ||
    typeof value.sceneUri !== 'string' ||
    !value.sceneUri.startsWith('data:image/jpeg;base64,') ||
    typeof value.targetUri !== 'string' ||
    !value.targetUri.startsWith('data:image/jpeg;base64,')
  ) {
    return null;
  }

  const source =
    value.source === 'reticle' ||
    value.source === 'segment' ||
    value.source === 'motion' ||
    value.source === 'vision' ||
    value.source === 'predicting'
      ? value.source
      : 'none';

  return {
    id: value.id,
    timestamp: finiteNumber(value.timestamp, Date.now()),
    sceneUri: value.sceneUri,
    targetUri: value.targetUri,
    targetX: finiteNumber(value.targetX, 0.5),
    targetY: finiteNumber(value.targetY, 0.5),
    targetWidth: finiteNumber(value.targetWidth, 0.1),
    targetHeight: finiteNumber(value.targetHeight, 0.1),
    source,
    shakeMagnitude: finiteNumber(value.shakeMagnitude),
    sceneStability: finiteNumber(value.sceneStability, 1),
    depthMeters:
      typeof value.depthMeters === 'number' && Number.isFinite(value.depthMeters)
        ? value.depthMeters
        : null,
    targetDepthMeters:
      typeof value.targetDepthMeters === 'number' && Number.isFinite(value.targetDepthMeters)
        ? value.targetDepthMeters
        : null,
  };
}

export function normalizeTargetPreview(value?: Partial<TargetPreview> | null): TargetPreview | null {
  if (typeof value?.uri !== 'string' || !value.uri.startsWith('data:image/jpeg;base64,')) {
    return null;
  }

  return {
    uri: value.uri,
    timestamp: finiteNumber(value.timestamp, Date.now()),
  };
}
