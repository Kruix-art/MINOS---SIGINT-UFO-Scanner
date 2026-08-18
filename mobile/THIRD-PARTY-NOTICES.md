# Third-Party Notices and Source Rights

MINOS Motion Scope is built with Expo, React Native, and their transitive open-source dependencies. Their license texts are included in the installed dependency packages and should be regenerated into a release notices screen or file before distribution if required by their licenses.

The iOS implementation uses Apple system frameworks including AVFoundation, Vision, Core Motion, and Core Video. It does not bundle the YOLOv8 ONNX weights or model-downloader URLs from the Python reference implementation.

The current source repository contains a 2026 copyright notice but does not contain a completed license grant for the original MINOS source/design. Before App Store submission, the submitting party must document ownership or obtain written distribution permission. Do not publish the port under the Expo template's MIT license merely because `create-expo-app` supplied that template file.

The `modules/minos-scanner` directory was generated from Expo's local-module template and then replaced with MINOS-specific implementation. Expo template portions remain subject to the MIT notice supplied with the generator; the application-specific code follows the rights status of the MINOS project until its owner chooses a license.
