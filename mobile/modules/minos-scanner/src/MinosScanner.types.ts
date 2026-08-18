import type { StyleProp, ViewStyle } from 'react-native';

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
  depthMeters?: number;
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

export type ScannerTarget = {
  x: number;
  y: number;
  width: number;
  height: number;
  predictedX: number;
  predictedY: number;
  confidence: number;
  source: string;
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
  mode: 'native-analysis';
  depthAvailable: boolean;
  depthMeters?: number;
  targetDepthMeters?: number;
  focusPosition: number;
  points: MotionPoint[];
  trailPoints: MotionTrailPoint[];
  targetTrail: TargetTrailPoint[];
  tracklets: MotionTracklet[];
  foregroundInstances: ForegroundInstance[];
  target: ScannerTarget | null;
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
  source: string;
  shakeMagnitude: number;
  sceneStability: number;
  depthMeters?: number;
  targetDepthMeters?: number;
};

export type MinosScannerViewProps = {
  active?: boolean;
  threshold?: number;
  minArea?: number;
  maxPoints?: number;
  zoom?: number;
  captureRadius?: number;
  lockRadius?: number;
  trackingEnabled?: boolean;
  stabilizationEnabled?: boolean;
  objectMaskingEnabled?: boolean;
  motionScopeEnabled?: boolean;
  scanlinesEnabled?: boolean;
  mirrorEnabled?: boolean;
  manualFocusEnabled?: boolean;
  focusPosition?: number;
  exposureLocked?: boolean;
  whiteBalanceLocked?: boolean;
  renderMode?: 'natural' | 'motion-mask' | 'color-tint' | 'dither-grid';
  captureNonce?: number;
  unlockNonce?: number;
  onTelemetry?: (event: { nativeEvent: ScannerTelemetry }) => void;
  onScannerError?: (event: { nativeEvent: { message: string } }) => void;
  onTargetPreview?: (event: { nativeEvent: TargetPreview }) => void;
  onEvidenceCaptured?: (event: { nativeEvent: EvidenceCapture }) => void;
  style?: StyleProp<ViewStyle>;
};
