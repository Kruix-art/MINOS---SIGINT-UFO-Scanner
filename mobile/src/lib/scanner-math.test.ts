import assert from 'node:assert/strict';
import test from 'node:test';

import {
  clamp,
  effectiveMotionThreshold,
  predictPosition,
  selectReticleCandidate,
} from './scanner-math';
import { normalizeTargetPreview, normalizeTelemetry } from './scanner-telemetry';

test('clamp keeps normalized positions inside bounds', () => {
  assert.equal(clamp(-0.5, 0, 1), 0);
  assert.equal(clamp(0.4, 0, 1), 0.4);
  assert.equal(clamp(2, 0, 1), 1);
});

test('shake raises the frame-difference threshold deterministically', () => {
  assert.equal(effectiveMotionThreshold(9, 0), 9);
  assert.equal(effectiveMotionThreshold(9, 2), 19);
  assert.equal(effectiveMotionThreshold(70, 9), 80);
});

test('reticle capture ignores off-reticle motion and selects the strongest score', () => {
  const selected = selectReticleCandidate(
    [
      { x: 0.9, y: 0.9, area: 500, strength: 1 },
      { x: 0.5, y: 0.5, area: 20, strength: 0.2 },
      { x: 0.53, y: 0.5, area: 120, strength: 0.95 },
    ],
    0.18
  );
  assert.deepEqual(selected, { x: 0.53, y: 0.5, area: 120, strength: 0.95 });
});

test('reticle selection uses input order as a stable tie-breaker', () => {
  const first = { x: 0.48, y: 0.5, area: 40, strength: 0.5 };
  const second = { x: 0.52, y: 0.5, area: 40, strength: 0.5 };
  assert.equal(selectReticleCandidate([first, second], 0.2), first);
});

test('prediction looks ahead and clamps targets to the visible frame', () => {
  assert.deepEqual(predictPosition(0.95, 0.1, 1, -1, 0.25), { x: 1, y: 0 });
  assert.deepEqual(predictPosition(0.4, 0.4, 0.2, 0.1), {
    x: 0.45,
    y: 0.42500000000000004,
  });
});

test('missing native telemetry fields receive safe render defaults', () => {
  const telemetry = normalizeTelemetry({
    target: {
      x: 0.4,
      y: 0.6,
      width: 0.1,
      height: 0.1,
      predictedX: Number.NaN,
      predictedY: Number.NaN,
      confidence: 0.8,
      source: undefined as never,
      label: '',
      labelConfidence: Number.NaN,
      angularSpeedDegreesPerSecond: Number.NaN,
    },
  });

  assert.equal(telemetry.target?.source, 'none');
  assert.equal(telemetry.target?.label, 'UNKNOWN');
  assert.equal(telemetry.target?.predictedX, 0.4);
  assert.equal(telemetry.target?.predictedY, 0.6);
  assert.equal(telemetry.target?.labelConfidence, 0);
  assert.deepEqual(normalizeTelemetry(undefined).points, []);
  assert.equal(normalizeTelemetry({ target: {} as never }).target, null);
});

test('target depth is retained only when a native LiDAR sample is finite', () => {
  assert.equal(normalizeTelemetry({ targetDepthMeters: 1.82 }).targetDepthMeters, 1.82);
  assert.equal(normalizeTelemetry({ targetDepthMeters: Number.NaN }).targetDepthMeters, null);
});

test('native stabilization and object-mask telemetry normalize safely', () => {
  const telemetry = normalizeTelemetry({
    videoStabilizationSupported: true,
    videoStabilizationMode: 'ENHANCED',
    segmentationAvailable: true,
    segmentationStatus: 'OBJECT MASKS READY · 1 SUBJECT',
    foregroundInstances: [
      {
        id: 3,
        x: 0.4,
        y: 0.6,
        width: 0.2,
        height: 0.3,
        area: 0.05,
        depthMeters: 2.4,
      },
    ],
  });

  assert.equal(telemetry.videoStabilizationMode, 'ENHANCED');
  assert.equal(telemetry.foregroundInstances[0]?.depthMeters, 2.4);
  assert.equal(normalizeTelemetry(undefined).videoStabilizationMode, 'OFF');
  assert.deepEqual(normalizeTelemetry(undefined).foregroundInstances, []);
});

test('target preview events require a JPEG data URI before they reach the HUD', () => {
  const valid = normalizeTargetPreview({
    uri: 'data:image/jpeg;base64,AA==',
    timestamp: 42,
  });
  assert.deepEqual(valid, { uri: 'data:image/jpeg;base64,AA==', timestamp: 42 });
  assert.equal(normalizeTargetPreview({ uri: 'https://example.com/image.jpg' }), null);
  assert.equal(normalizeTargetPreview(undefined), null);
});
