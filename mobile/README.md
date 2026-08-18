# MINOS Motion Scope for iPhone

This directory is the Expo React Native iPhone port of the original Python/Kivy MINOS camera experiment. The original Python files remain unchanged one directory above.

MINOS analyzes visible movement in rear-camera pixels on the device. It does not receive radio spectrum, cellular, Wi-Fi, Bluetooth, NFC, GPS, or UWB traffic and must not be described as radar, SIGINT equipment, thermal imaging, or an aviation-safety tool.

## What works

- Full-screen rear-camera preview with a full-frame motion field, accessible native HUD, and compact controls.
- Connected-component micro-motion extraction with gyro-adjusted sensitivity.
- Immediate center-reticle capture plus fused Apple Vision, foreground-mask, motion, and Kalman tracking with timed reacquisition and automatic lost-target clearing.
- One-shot on-device Apple Vision classification without bundling the Python project's YOLO weights.
- LiDAR center depth and target-relative range on supported iPhones, plus barometer, relative altitude, magnetometer magnitude, device shake, lens position, and frame-rate telemetry.
- Zoom, mirroring, manual focus, exposure/white-balance locks, four honest visual modes, haptics, permission recovery, lifecycle pause, and an in-app privacy policy.
- The strongest supported AVFoundation video-stabilization mode plus handheld global-motion compensation, persistent motion/target trails, and a locally stored observation capsule with explicit sharing.
- Multi-target visual tracklets with conservative unresolved-candidate scoring. This flags persistent unexplained pixel motion for review; it does not identify an object as extraterrestrial.
- Apple Vision foreground instance masks fused with per-region LiDAR depth to suppress texture noise and provide an entirely local, practical alternative to server/GPU-scale 3D foundation models.
- Native iOS Liquid Glass scanner cards and controls, with real press targets behind the visual-effect layer and a translucent fallback on older systems.
- Quiet handheld operation: sensor events never fire haptics, and optional light confirmation taps default off so the Taptic Engine cannot create a motion-detection feedback loop.

## Development modes

| Mode | Camera preview | Motion/Vision tracking | LiDAR/manual camera controls |
| --- | --- | --- | --- |
| Expo Go | Yes | No; the UI clearly says Preview Only | No |
| Signed development build | Yes | Yes | Yes, when supported by the iPhone |
| Production/TestFlight build | Yes | Yes | Yes, when supported by the iPhone |

The custom local Expo module in `modules/minos-scanner` is why full analysis needs a development or production build rather than the stock Expo Go app.

## Run locally

Requirements: Node.js, Xcode, CocoaPods, an Apple signing team, and an iPhone with Developer Mode enabled.

```bash
npm install
npx expo prebuild --platform ios
npx expo run:ios --device
```

For faster JavaScript iteration after installing the native development build:

```bash
npx expo start --dev-client --lan
```

## Checks

```bash
npm run typecheck
npm run lint
npm test
npx expo-doctor
npx expo export --platform ios
```

Physical-device checks are in [`docs/IPHONE-TEST-CHECKLIST.md`](docs/IPHONE-TEST-CHECKLIST.md). Store-review positioning and submission blockers are in [`docs/APP-STORE-REVIEW.md`](docs/APP-STORE-REVIEW.md). Privacy terms are in [`PRIVACY.md`](PRIVACY.md).
The exact sensor/radio boundary and honest accessory extensions are in [`docs/IPHONE-CAPABILITIES.md`](docs/IPHONE-CAPABILITIES.md).

## Architecture

- `src/app` contains Expo Router route entries only.
- `src/screens` contains scanner, tuning, and privacy screen bodies.
- `src/components` contains the camera bridge and HUD controls.
- `src/state`, `src/hooks`, `src/lib`, and `src/types` contain shared state, sensor hooks, deterministic math, and contracts.
- `modules/minos-scanner/ios` contains the AVFoundation/Vision/Core Motion implementation.

Live frames are not uploaded. Lock + Log saves a scene image, target crop, classification, tracking state, and sensor snapshot in the app's private local archive; export happens only through an explicit system share action.
