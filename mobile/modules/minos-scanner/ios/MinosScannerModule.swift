import ExpoModulesCore

public final class MinosScannerModule: Module {
  public func definition() -> ModuleDefinition {
    Name("MinosScanner")

    View(MinosScannerView.self) {
      Events("onTelemetry", "onScannerError", "onTargetPreview", "onEvidenceCaptured")

      OnViewDidUpdateProps { (view: MinosScannerView) in
        view.applyPendingConfiguration()
      }

      Prop("active") { (view: MinosScannerView, value: Bool?) in
        view.active = value ?? true
      }
      Prop("threshold") { (view: MinosScannerView, value: Int?) in
        view.threshold = max(1, min(60, value ?? 14))
      }
      Prop("minArea") { (view: MinosScannerView, value: Int?) in
        view.minArea = max(1, min(500, value ?? 24))
      }
      Prop("maxPoints") { (view: MinosScannerView, value: Int?) in
        view.maxPoints = max(20, min(500, value ?? 80))
      }
      Prop("zoom") { (view: MinosScannerView, value: Double?) in
        view.zoom = max(0, min(1, value ?? 0))
      }
      Prop("captureRadius") { (view: MinosScannerView, value: Double?) in
        view.captureRadius = max(0.04, min(0.45, value ?? 0.18))
      }
      Prop("lockRadius") { (view: MinosScannerView, value: Double?) in
        view.lockRadius = max(0.04, min(0.5, value ?? 0.16))
      }
      Prop("trackingEnabled") { (view: MinosScannerView, value: Bool?) in
        view.trackingEnabled = value ?? true
      }
      Prop("stabilizationEnabled") { (view: MinosScannerView, value: Bool?) in
        view.stabilizationEnabled = value ?? true
      }
      Prop("objectMaskingEnabled") { (view: MinosScannerView, value: Bool?) in
        view.objectMaskingEnabled = value ?? true
      }
      Prop("motionScopeEnabled") { (view: MinosScannerView, value: Bool?) in
        view.motionScopeEnabled = value ?? true
      }
      Prop("scanlinesEnabled") { (view: MinosScannerView, value: Bool?) in
        view.scanlinesEnabled = value ?? true
      }
      Prop("mirrorEnabled") { (view: MinosScannerView, value: Bool?) in
        view.mirrorEnabled = value ?? false
      }
      Prop("renderMode") { (view: MinosScannerView, value: String?) in
        view.renderMode = value ?? "natural"
      }
      Prop("manualFocusEnabled") { (view: MinosScannerView, value: Bool?) in
        view.manualFocusEnabled = value ?? false
      }
      Prop("focusPosition") { (view: MinosScannerView, value: Double?) in
        view.focusPosition = max(0, min(1, value ?? 0.5))
      }
      Prop("exposureLocked") { (view: MinosScannerView, value: Bool?) in
        view.exposureLocked = value ?? false
      }
      Prop("whiteBalanceLocked") { (view: MinosScannerView, value: Bool?) in
        view.whiteBalanceLocked = value ?? false
      }
      Prop("captureNonce") { (view: MinosScannerView, value: Int?) in
        view.setCaptureNonce(value ?? 0)
      }
      Prop("unlockNonce") { (view: MinosScannerView, value: Int?) in
        view.setUnlockNonce(value ?? 0)
      }
    }
  }
}
