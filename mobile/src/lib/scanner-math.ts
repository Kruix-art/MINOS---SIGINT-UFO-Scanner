import type { MotionPoint } from '@/types/scanner';

export function clamp(value: number, minimum: number, maximum: number) {
  return Math.max(minimum, Math.min(maximum, value));
}

export function effectiveMotionThreshold(baseThreshold: number, shakeMagnitude: number) {
  return Math.round(clamp(baseThreshold + Math.max(0, shakeMagnitude) * 5, 1, 80));
}

export function selectReticleCandidate(points: MotionPoint[], captureRadius: number) {
  const radius = clamp(captureRadius, 0.01, 0.5);
  return points
    .map((point, index) => {
      const distance = Math.hypot(point.x - 0.5, point.y - 0.5);
      if (distance > radius) return null;
      const score =
        (radius - distance) * 5 +
        clamp(point.strength, 0, 1) * 2 +
        Math.min(1, Math.max(0, point.area) / 160);
      return { point, score, index };
    })
    .filter((candidate): candidate is NonNullable<typeof candidate> => candidate !== null)
    .sort((left, right) => right.score - left.score || left.index - right.index)[0]?.point ?? null;
}

export function predictPosition(
  x: number,
  y: number,
  velocityX: number,
  velocityY: number,
  lookAheadSeconds = 0.25
) {
  const lookAhead = clamp(lookAheadSeconds, 0, 2);
  return {
    x: clamp(x + velocityX * lookAhead, 0, 1),
    y: clamp(y + velocityY * lookAhead, 0, 1),
  };
}
