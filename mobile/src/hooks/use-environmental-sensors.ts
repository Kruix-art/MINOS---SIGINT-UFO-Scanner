import { Barometer, Magnetometer } from 'expo-sensors';
import * as React from 'react';

export type EnvironmentalSensors = {
  pressureHpa: number | null;
  relativeAltitudeMeters: number | null;
  magneticFieldMicrotesla: number | null;
};

const EMPTY_SENSORS: EnvironmentalSensors = {
  pressureHpa: null,
  relativeAltitudeMeters: null,
  magneticFieldMicrotesla: null,
};

export function useEnvironmentalSensors(active: boolean) {
  const [sensors, setSensors] = React.useState<EnvironmentalSensors>(EMPTY_SENSORS);

  React.useEffect(() => {
    if (!active) return;

    let cancelled = false;
    let barometerSubscription: { remove: () => void } | undefined;
    let magnetometerSubscription: { remove: () => void } | undefined;

    void (async () => {
      const [barometerAvailable, magnetometerAvailable] = await Promise.all([
        Barometer.isAvailableAsync(),
        Magnetometer.isAvailableAsync(),
      ]);
      if (cancelled) return;

      if (barometerAvailable) {
        Barometer.setUpdateInterval(250);
        barometerSubscription = Barometer.addListener(({ pressure, relativeAltitude }) => {
          setSensors((current) => ({
            ...current,
            pressureHpa: Number.isFinite(pressure) ? pressure : null,
            relativeAltitudeMeters:
              typeof relativeAltitude === 'number' && Number.isFinite(relativeAltitude)
                ? relativeAltitude
                : null,
          }));
        });
      }

      if (magnetometerAvailable) {
        Magnetometer.setUpdateInterval(200);
        magnetometerSubscription = Magnetometer.addListener(({ x, y, z }) => {
          const magnitude = Math.sqrt(x * x + y * y + z * z);
          setSensors((current) => ({
            ...current,
            magneticFieldMicrotesla: Number.isFinite(magnitude) ? magnitude : null,
          }));
        });
      }
    })();

    return () => {
      cancelled = true;
      barometerSubscription?.remove();
      magnetometerSubscription?.remove();
    };
  }, [active]);

  return sensors;
}
