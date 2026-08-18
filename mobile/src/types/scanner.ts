export type ScannerRenderMode = 'natural' | 'motion-mask' | 'color-tint' | 'dither-grid';
export type TrackingSource = 'none' | 'reticle' | 'segment' | 'motion' | 'vision' | 'predicting';

export type MotionPoint = {
  x: number;
  y: number;
  area: number;
  strength: number;
  width?: number;
  height?: number;
};

export type MotionTrailPoint = MotionPoint & { age: number };
export type TargetTrailPoint = { x: number; y: number; age: number };

export type ForegroundInstance = {
  id: number;
  x: number;
  y: number;
  width: number;
  height: number;
  area: number;
  depthMeters: number | null;
};

export type MotionTracklet = {
  id: number;
  x: number;
  y: number;
  predictedX: number;
  predictedY: number;
  width: number;
  height: number;
  duration: number;
  confidence: number;
  candidateScore: number;
  foregroundConfirmed: boolean;
  angularSpeedDegreesPerSecond: number;
};

export type TrackedTarget = {
  x: number;
  y: number;
  width: number;
  height: number;
  predictedX: number;
  predictedY: number;
  confidence: number;
  source: TrackingSource;
  label: string;
  labelConfidence: number;
  angularSpeedDegreesPerSecond: number;
};

export type ScannerTelemetry = {
  timestamp: number;
  fps: number;
  motionCount: number;
  motionIntensity: number;
  shakeMagnitude: number;
  cameraShiftX: number;
  cameraShiftY: number;
  sceneStability: number;
  effectiveThreshold: number;
  attitudePitchDegrees: number;
  attitudeRollDegrees: number;
  attitudeYawDegrees: number;
  fieldOfViewDegrees: number;
  candidateCount: number;
  videoStabilizationSupported: boolean;
  videoStabilizationMode: string;
  segmentationAvailable: boolean;
  segmentationStatus: string;
  status: string;
  cameraStatus: string;
  mode: 'native-analysis' | 'preview-only';
  depthAvailable: boolean;
  depthMeters: number | null;
  targetDepthMeters: number | null;
  focusPosition: number;
  pressureHpa: number | null;
  relativeAltitudeMeters: number | null;
  magneticFieldMicrotesla: number | null;
  points: MotionPoint[];
  trailPoints: MotionTrailPoint[];
  targetTrail: TargetTrailPoint[];
  tracklets: MotionTracklet[];
  foregroundInstances: ForegroundInstance[];
  target: TrackedTarget | null;
};

export type TargetPreview = {
  uri: string;
  timestamp: number;
};

export type EvidenceCapture = {
  id: string;
  timestamp: number;
  sceneUri: string;
  targetUri: string;
  targetX: number;
  targetY: number;
  targetWidth: number;
  targetHeight: number;
  source: TrackingSource;
  shakeMagnitude: number;
  sceneStability: number;
  depthMeters: number | null;
  targetDepthMeters: number | null;
};

export type Observation = Omit<EvidenceCapture, 'sceneUri' | 'targetUri'> & {
  sceneUri: string;
  targetUri: string;
  label: string;
  labelConfidence: number;
  pressureHpa: number | null;
  relativeAltitudeMeters: number | null;
  magneticFieldMicrotesla: number | null;
  candidateCount: number;
  fieldOfViewDegrees: number;
  angularSpeedDegreesPerSecond: number;
  attitudePitchDegrees: number;
  attitudeRollDegrees: number;
  attitudeYawDegrees: number;
};

export type ScannerSettings = {
  threshold: number;
  minArea: number;
  maxPoints: number;
  zoom: number;
  captureRadius: number;
  lockRadius: number;
  trackingEnabled: boolean;
  hapticsEnabled: boolean;
  stabilizationEnabled: boolean;
  objectMaskingEnabled: boolean;
  motionScopeEnabled: boolean;
  scanlinesEnabled: boolean;
  mirrorEnabled: boolean;
  manualFocusEnabled: boolean;
  focusPosition: number;
  exposureLocked: boolean;
  whiteBalanceLocked: boolean;
  renderMode: ScannerRenderMode;
};

export const DEFAULT_SCANNER_SETTINGS: ScannerSettings = {
  threshold: 14,
  minArea: 24,
  maxPoints: 80,
  zoom: 0,
  captureRadius: 0.18,
  lockRadius: 0.16,
  trackingEnabled: true,
  hapticsEnabled: false,
  stabilizationEnabled: true,
  objectMaskingEnabled: true,
  motionScopeEnabled: true,
  scanlinesEnabled: true,
  mirrorEnabled: false,
  manualFocusEnabled: false,
  focusPosition: 0.5,
  exposureLocked: false,
  whiteBalanceLocked: false,
  renderMode: 'natural',
};

export const EMPTY_TELEMETRY: ScannerTelemetry = {
  timestamp: 0,
  fps: 0,
  motionCount: 0,
  motionIntensity: 0,
  shakeMagnitude: 0,
  cameraShiftX: 0,
  cameraShiftY: 0,
  sceneStability: 1,
  effectiveThreshold: 14,
  attitudePitchDegrees: 0,
  attitudeRollDegrees: 0,
  attitudeYawDegrees: 0,
  fieldOfViewDegrees: 0,
  candidateCount: 0,
  videoStabilizationSupported: false,
  videoStabilizationMode: 'OFF',
  segmentationAvailable: false,
  segmentationStatus: 'OBJECT MASKS WARMING',
  status: 'CAMERA STANDBY',
  cameraStatus: 'WAITING',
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
};
