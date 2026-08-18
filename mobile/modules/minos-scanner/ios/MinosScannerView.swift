import UIKit
@preconcurrency import AVFoundation
@preconcurrency import CoreImage
@preconcurrency import CoreMotion
@preconcurrency import ExpoModulesCore
@preconcurrency import Vision

private struct MotionComponent {
  let x: Double
  let y: Double
  let width: Double
  let height: Double
  let area: Int
  let strength: Double
}

private struct MotionTrailSample {
  let component: MotionComponent
  let timestamp: TimeInterval
}

private struct TargetTrailSample {
  let x: Double
  let y: Double
  let timestamp: TimeInterval
}

private struct ForegroundInstance {
  let id: Int
  let x: Double
  let y: Double
  let width: Double
  let height: Double
  let area: Double
  var depthMeters: Double?
}

private struct MotionTracklet {
  let id: Int
  var x: Double
  var y: Double
  var width: Double
  var height: Double
  var velocityX: Double
  var velocityY: Double
  var createdAt: TimeInterval
  var lastSeen: TimeInterval
  var hits: Int
  var confidence: Double
  var candidateScore: Double
  var foregroundConfirmed: Bool
}

private struct TargetState {
  var x: Double
  var y: Double
  var width: Double
  var height: Double
  var confidence: Double
  var source: String
  var label: String
  var labelConfidence: Double
  var lastSeen: TimeInterval
}

private final class KalmanAxis {
  private(set) var position = 0.5
  private(set) var velocity = 0.0
  private var p00 = 1.0
  private var p01 = 0.0
  private var p10 = 0.0
  private var p11 = 1.0

  func reset(position: Double) {
    self.position = position
    velocity = 0
    p00 = 1
    p01 = 0
    p10 = 0
    p11 = 1
  }

  func predict(deltaTime: Double) -> Double {
    let dt = max(1.0 / 120.0, min(0.2, deltaTime))
    position += velocity * dt

    let oldP00 = p00
    let oldP01 = p01
    let oldP10 = p10
    let oldP11 = p11
    let processNoise = 0.0025

    p00 = oldP00 + dt * (oldP10 + oldP01) + dt * dt * oldP11 + processNoise
    p01 = oldP01 + dt * oldP11
    p10 = oldP10 + dt * oldP11
    p11 = oldP11 + processNoise * 0.35
    position = max(0, min(1, position))
    return position
  }

  func correct(measurement: Double) -> Double {
    let measurementNoise = 0.015
    let innovation = measurement - position
    let innovationCovariance = p00 + measurementNoise
    let gainPosition = p00 / innovationCovariance
    let gainVelocity = p10 / innovationCovariance
    let oldP00 = p00
    let oldP01 = p01

    position += gainPosition * innovation
    velocity += gainVelocity * innovation
    p00 -= gainPosition * oldP00
    p01 -= gainPosition * oldP01
    p10 -= gainVelocity * oldP00
    p11 -= gainVelocity * oldP01
    position = max(0, min(1, position))
    return position
  }
}

private final class Kalman2D {
  private let horizontal = KalmanAxis()
  private let vertical = KalmanAxis()

  var velocityX: Double { horizontal.velocity }
  var velocityY: Double { vertical.velocity }

  func reset(x: Double, y: Double) {
    horizontal.reset(position: x)
    vertical.reset(position: y)
  }

  func predict(deltaTime: Double) -> (Double, Double) {
    (horizontal.predict(deltaTime: deltaTime), vertical.predict(deltaTime: deltaTime))
  }

  func correct(x: Double, y: Double) -> (Double, Double) {
    (horizontal.correct(measurement: x), vertical.correct(measurement: y))
  }
}

final class MinosScannerView: ExpoView, AVCaptureVideoDataOutputSampleBufferDelegate,
  AVCaptureDepthDataOutputDelegate {
  override class var layerClass: AnyClass {
    AVCaptureVideoPreviewLayer.self
  }

  private var previewLayer: AVCaptureVideoPreviewLayer {
    // swiftlint:disable:next force_cast
    layer as! AVCaptureVideoPreviewLayer
  }

  private let captureSession = AVCaptureSession()
  private let videoOutput = AVCaptureVideoDataOutput()
  private let depthOutput = AVCaptureDepthDataOutput()
  private let sessionQueue = DispatchQueue(label: "com.minos.motion-scope.capture-session")
  private let processingQueue = DispatchQueue(label: "com.minos.motion-scope.frame-processing")
  private let classificationQueue = DispatchQueue(label: "com.minos.motion-scope.classification")
  private let segmentationQueue = DispatchQueue(
    label: "com.minos.motion-scope.foreground-segmentation",
    qos: .userInitiated
  )
  private let commandLock = NSLock()
  private let motionManager = CMMotionManager()
  private let motionQueue = OperationQueue()
  private let kalman = Kalman2D()

  private var captureDevice: AVCaptureDevice?
  private var configured = false
  private var configurationStarted = false
  private var previousGray: [UInt8]?
  private var motionTrail: [MotionTrailSample] = []
  private var targetTrail: [TargetTrailSample] = []
  private var tracklets: [MotionTracklet] = []
  private var foregroundInstances: [ForegroundInstance] = []
  private var nextTrackletID = 1
  private var target: TargetState?
  private var visionObservation: VNDetectedObjectObservation?
  private var visionSequence = VNSequenceRequestHandler()
  private var captureRequested = false
  private var unlockRequested = false
  private var lastCaptureNonce = 0
  private var lastUnlockNonce = 0
  private var lastFrameTime = 0.0
  private var lastTelemetryTime = 0.0
  private var smoothedFPS = 0.0
  private var frameIndex = 0
  private var shakeMagnitude = 0.0
  private var cameraShiftX = 0.0
  private var cameraShiftY = 0.0
  private var sceneStability = 1.0
  private var effectiveThresholdValue = 9
  private var attitudePitchDegrees = 0.0
  private var attitudeRollDegrees = 0.0
  private var attitudeYawDegrees = 0.0
  private var classificationGeneration = 0
  private var classificationRunning = false
  private var cameraStatus = "CAMERA STARTING"
  private var depthAvailable = false
  private var depthMeters: Double?
  private var targetDepthMeters: Double?
  private var lastTargetPreviewTime = 0.0
  private var lastSegmentationTime = 0.0
  private var segmentationRunning = false
  private var segmentationAvailable = false
  private var segmentationStatus = "OBJECT MASKS WARMING"
  private var videoStabilizationSupported = false
  private var videoStabilizationMode = "OFF"
  private let previewContext = CIContext(options: nil)

  let onTelemetry = EventDispatcher()
  let onScannerError = EventDispatcher()
  let onTargetPreview = EventDispatcher()
  let onEvidenceCaptured = EventDispatcher()

  var active = true {
    didSet { updateSessionState() }
  }
  var threshold = 14
  var minArea = 24
  var maxPoints = 80
  var captureRadius = 0.18
  var lockRadius = 0.16
  var trackingEnabled = true
  var stabilizationEnabled = true {
    didSet {
      if configured, oldValue != stabilizationEnabled {
        reconfigureSessionForSensorPriority()
      } else {
        applyVideoStabilization()
      }
    }
  }
  var objectMaskingEnabled = true
  var motionScopeEnabled = true
  var scanlinesEnabled = true
  var renderMode = "natural"
  var manualFocusEnabled = false {
    didSet { applyCameraControls() }
  }
  var focusPosition = 0.5 {
    didSet { applyCameraControls() }
  }
  var exposureLocked = false {
    didSet { applyCameraControls() }
  }
  var whiteBalanceLocked = false {
    didSet { applyCameraControls() }
  }
  var zoom = 0.0 {
    didSet { applyZoom() }
  }
  var mirrorEnabled = false {
    didSet { applyMirroring() }
  }

  required init(appContext: AppContext? = nil) {
    super.init(appContext: appContext)
    clipsToBounds = true
    backgroundColor = .black
    previewLayer.session = captureSession
    previewLayer.videoGravity = .resizeAspectFill
    startMotionUpdates()
  }

  deinit {
    motionManager.stopGyroUpdates()
    motionManager.stopDeviceMotionUpdates()
    videoOutput.setSampleBufferDelegate(nil, queue: nil)
    depthOutput.setDelegate(nil, callbackQueue: nil)
    if captureSession.isRunning {
      captureSession.stopRunning()
    }
  }

  func applyPendingConfiguration() {
    configureSessionIfNeeded()
    applyZoom()
    applyMirroring()
    applyCameraControls()
    applyVideoStabilization()
    updateSessionState()
  }

  func setCaptureNonce(_ value: Int) {
    guard value != lastCaptureNonce else { return }
    lastCaptureNonce = value
    commandLock.lock()
    captureRequested = true
    commandLock.unlock()
  }

  func setUnlockNonce(_ value: Int) {
    guard value != lastUnlockNonce else { return }
    lastUnlockNonce = value
    commandLock.lock()
    unlockRequested = true
    commandLock.unlock()
  }

  private func configureSessionIfNeeded() {
    guard !configured, !configurationStarted else { return }
    configurationStarted = true

    guard AVCaptureDevice.authorizationStatus(for: .video) == .authorized else {
      configurationStarted = false
      emitError("Camera permission is required before on-device analysis can start.")
      return
    }

    sessionQueue.async { [weak self] in
      guard let self else { return }
      do {
        try self.configureSession()
        self.configured = true
        self.cameraStatus = "CAMERA LIVE · LOCAL VISION"
        self.applyZoom()
        self.applyMirroring()
        self.applyCameraControls()
        self.applyVideoStabilization()
        self.updateSessionState()
      } catch {
        self.configurationStarted = false
        self.emitError("Unable to start the rear camera: \(error.localizedDescription)")
      }
    }
  }

  private func configureSession() throws {
    captureSession.beginConfiguration()
    defer { captureSession.commitConfiguration() }

    let device = preferredRearCamera()
    guard let device else {
      throw ScannerError.cameraUnavailable
    }
    captureDevice = device
    let explicitFormatConfigured = stabilizationEnabled
      ? configureCombinedDepthAndStabilizationFormat(for: device)
      : configureBestDepthFormat(for: device)

    let input = try AVCaptureDeviceInput(device: device)
    guard captureSession.canAddInput(input) else {
      throw ScannerError.cameraInputUnavailable
    }
    captureSession.addInput(input)
    if explicitFormatConfigured, captureSession.canSetSessionPreset(.inputPriority) {
      captureSession.sessionPreset = .inputPriority
    } else if captureSession.canSetSessionPreset(.hd1280x720) {
      captureSession.sessionPreset = .hd1280x720
    } else {
      captureSession.sessionPreset = .vga640x480
    }

    videoOutput.alwaysDiscardsLateVideoFrames = true
    videoOutput.videoSettings = [
      kCVPixelBufferPixelFormatTypeKey as String: kCVPixelFormatType_32BGRA
    ]
    videoOutput.setSampleBufferDelegate(self, queue: processingQueue)
    guard captureSession.canAddOutput(videoOutput) else {
      throw ScannerError.cameraOutputUnavailable
    }
    captureSession.addOutput(videoOutput)

    configureDepthCapture(for: device)

    if let connection = videoOutput.connection(with: .video) {
      if #available(iOS 17.0, *) {
        if connection.isVideoRotationAngleSupported(90) {
          connection.videoRotationAngle = 90
        }
      } else if connection.isVideoOrientationSupported {
        connection.videoOrientation = .portrait
      }
      if connection.isVideoMirroringSupported {
        connection.automaticallyAdjustsVideoMirroring = false
        connection.isVideoMirrored = mirrorEnabled
      }
      configureVideoStabilization(connection: connection, device: device)
    }
  }

  private func configureBestDepthFormat(for device: AVCaptureDevice) -> Bool {
    let depthFormats = device.formats.filter { !$0.supportedDepthDataFormats.isEmpty }
    guard !depthFormats.isEmpty else { return false }
    let targetPixels = 640 * 480
    let selected = depthFormats.min { left, right in
      let leftDimensions = CMVideoFormatDescriptionGetDimensions(left.formatDescription)
      let rightDimensions = CMVideoFormatDescriptionGetDimensions(right.formatDescription)
      let leftDistance = abs(Int(leftDimensions.width * leftDimensions.height) - targetPixels)
      let rightDistance = abs(Int(rightDimensions.width * rightDimensions.height) - targetPixels)
      return leftDistance < rightDistance
    }
    guard let selected else { return false }
    do {
      try device.lockForConfiguration()
      defer { device.unlockForConfiguration() }
      device.activeFormat = selected
      return true
    } catch {
      return false
    }
  }

  private func configureCombinedDepthAndStabilizationFormat(
    for device: AVCaptureDevice
  ) -> Bool {
    let combinedFormats = device.formats.filter { format in
      guard !format.supportedDepthDataFormats.isEmpty else { return false }
      return format.isVideoStabilizationModeSupported(.standard) ||
        format.isVideoStabilizationModeSupported(.cinematic) ||
        {
          if #available(iOS 13.0, *) {
            return format.isVideoStabilizationModeSupported(.cinematicExtended)
          }
          return false
        }() ||
        {
          if #available(iOS 18.0, *) {
            return format.isVideoStabilizationModeSupported(.cinematicExtendedEnhanced)
          }
          return false
        }()
    }
    guard !combinedFormats.isEmpty else { return false }

    let practicalFormats = combinedFormats.filter { format in
      let dimensions = CMVideoFormatDescriptionGetDimensions(format.formatDescription)
      return dimensions.width >= 1_280 && dimensions.width <= 1_920 &&
        dimensions.height >= 720 && dimensions.height <= 1_440
    }
    let candidates = practicalFormats.isEmpty ? combinedFormats : practicalFormats
    let targetPixels = 1_280 * 720
    let selected = candidates.max { left, right in
      let leftRank = stabilizationRank(for: left)
      let rightRank = stabilizationRank(for: right)
      if leftRank != rightRank { return leftRank < rightRank }
      let leftDimensions = CMVideoFormatDescriptionGetDimensions(left.formatDescription)
      let rightDimensions = CMVideoFormatDescriptionGetDimensions(right.formatDescription)
      let leftDistance = abs(Int(leftDimensions.width * leftDimensions.height) - targetPixels)
      let rightDistance = abs(Int(rightDimensions.width * rightDimensions.height) - targetPixels)
      return leftDistance > rightDistance
    }
    guard let selected else { return false }

    do {
      try device.lockForConfiguration()
      defer { device.unlockForConfiguration() }
      device.activeFormat = selected
      if let frameRate = selected.videoSupportedFrameRateRanges.first(where: {
        $0.minFrameRate <= 30 && $0.maxFrameRate >= 30
      }) {
        let duration = CMTime(value: 1, timescale: 30)
        if frameRate.minFrameDuration <= duration && duration <= frameRate.maxFrameDuration {
          device.activeVideoMinFrameDuration = duration
          device.activeVideoMaxFrameDuration = duration
        }
      }
      return true
    } catch {
      return false
    }
  }

  private func stabilizationRank(for format: AVCaptureDevice.Format) -> Int {
    if #available(iOS 18.0, *),
       format.isVideoStabilizationModeSupported(.cinematicExtendedEnhanced) {
      return 4
    }
    if #available(iOS 13.0, *),
       format.isVideoStabilizationModeSupported(.cinematicExtended) {
      return 3
    }
    if format.isVideoStabilizationModeSupported(.cinematic) { return 2 }
    if format.isVideoStabilizationModeSupported(.standard) { return 1 }
    return 0
  }

  private func configureVideoStabilization(
    connection: AVCaptureConnection,
    device: AVCaptureDevice
  ) {
    guard connection.isVideoStabilizationSupported else {
      videoStabilizationSupported = false
      videoStabilizationMode = "UNAVAILABLE"
      return
    }
    videoStabilizationSupported = true
    connection.preferredVideoStabilizationMode = stabilizationEnabled
      ? .auto
      : .off
    videoStabilizationMode = stabilizationModeName(connection.activeVideoStabilizationMode)
  }

  private func strongestSupportedStabilizationMode(
    for device: AVCaptureDevice
  ) -> AVCaptureVideoStabilizationMode {
    let format = device.activeFormat
    if #available(iOS 18.0, *),
       format.isVideoStabilizationModeSupported(.cinematicExtendedEnhanced) {
      return .cinematicExtendedEnhanced
    }
    if #available(iOS 13.0, *), format.isVideoStabilizationModeSupported(.cinematicExtended) {
      return .cinematicExtended
    }
    if format.isVideoStabilizationModeSupported(.cinematic) {
      return .cinematic
    }
    if format.isVideoStabilizationModeSupported(.standard) {
      return .standard
    }
    return .auto
  }

  private func stabilizationModeName(_ mode: AVCaptureVideoStabilizationMode) -> String {
    switch mode {
    case .off: return "OFF"
    case .standard: return "STANDARD"
    case .cinematic: return "CINEMATIC"
    case .cinematicExtended: return "EXTENDED"
    case .previewOptimized: return "PREVIEW"
    case .cinematicExtendedEnhanced: return "ENHANCED"
    case .lowLatency: return "LOW LATENCY"
    case .auto: return "AUTO"
    @unknown default: return "ACTIVE"
    }
  }

  private func applyVideoStabilization() {
    let enabled = stabilizationEnabled
    sessionQueue.async { [weak self] in
      guard let self, let device = self.captureDevice,
            let connection = self.videoOutput.connection(with: .video) else { return }
      self.configureVideoStabilization(connection: connection, device: device)
      if !enabled {
        self.videoStabilizationMode = "OFF"
      }
    }
    DispatchQueue.main.async { [weak self] in
      guard let self, let connection = self.previewLayer.connection,
            connection.isVideoStabilizationSupported else { return }
      connection.preferredVideoStabilizationMode = enabled
        ? .auto
        : .off
    }
  }

  private func negotiateActiveVideoStabilization(attempt: Int = 0) {
    guard stabilizationEnabled, let device = captureDevice,
          let connection = videoOutput.connection(with: .video),
          connection.isVideoStabilizationSupported else { return }

    var modes: [AVCaptureVideoStabilizationMode] = [.auto, .standard, .cinematic]
    if #available(iOS 13.0, *) {
      modes.append(.cinematicExtended)
    }
    if #available(iOS 18.0, *) {
      modes.append(.cinematicExtendedEnhanced)
    }
    guard attempt < modes.count else {
      videoStabilizationMode = stabilizationModeName(connection.activeVideoStabilizationMode)
      return
    }

    let requested = modes[attempt]
    if requested == .auto || device.activeFormat.isVideoStabilizationModeSupported(requested) {
      connection.preferredVideoStabilizationMode = requested
    }
    sessionQueue.asyncAfter(deadline: .now() + 0.22) { [weak self] in
      guard let self else { return }
      let activeMode = connection.activeVideoStabilizationMode
      self.videoStabilizationMode = self.stabilizationModeName(activeMode)
      if activeMode == .off {
        self.negotiateActiveVideoStabilization(attempt: attempt + 1)
      } else {
        DispatchQueue.main.async { [weak self] in
          guard let self, let previewConnection = self.previewLayer.connection,
                previewConnection.isVideoStabilizationSupported else { return }
          previewConnection.preferredVideoStabilizationMode = requested
        }
      }
    }
  }

  private func preferredRearCamera() -> AVCaptureDevice? {
    if #available(iOS 15.4, *),
       let lidarCamera = AVCaptureDevice.default(
         .builtInLiDARDepthCamera,
         for: .video,
         position: .back
       ) {
      return lidarCamera
    }
    return AVCaptureDevice.default(
      .builtInTripleCamera,
      for: .video,
      position: .back
    ) ?? AVCaptureDevice.default(
      .builtInWideAngleCamera,
      for: .video,
      position: .back
    )
  }

  private func configureDepthCapture(for device: AVCaptureDevice) {
    let formats = device.activeFormat.supportedDepthDataFormats.filter { format in
      let pixelType = CMFormatDescriptionGetMediaSubType(format.formatDescription)
      return pixelType == kCVPixelFormatType_DepthFloat16 ||
        pixelType == kCVPixelFormatType_DepthFloat32
    }
    guard let depthFormat = formats.max(by: { left, right in
      let leftSize = CMVideoFormatDescriptionGetDimensions(left.formatDescription)
      let rightSize = CMVideoFormatDescriptionGetDimensions(right.formatDescription)
      return Int(leftSize.width) * Int(leftSize.height) < Int(rightSize.width) * Int(rightSize.height)
    }), captureSession.canAddOutput(depthOutput) else {
      depthAvailable = false
      return
    }

    do {
      try device.lockForConfiguration()
      device.activeDepthDataFormat = depthFormat
      device.unlockForConfiguration()
      depthOutput.alwaysDiscardsLateDepthData = true
      depthOutput.isFilteringEnabled = true
      depthOutput.setDelegate(self, callbackQueue: processingQueue)
      captureSession.addOutput(depthOutput)
      depthAvailable = true
    } catch {
      depthAvailable = false
    }
  }

  private func updateSessionState() {
    guard configured else { return }
    sessionQueue.async { [weak self] in
      guard let self else { return }
      if self.active && !self.captureSession.isRunning {
        self.captureSession.startRunning()
        self.negotiateActiveVideoStabilization()
      } else if !self.active && self.captureSession.isRunning {
        self.captureSession.stopRunning()
      }
    }
  }

  private func reconfigureSessionForSensorPriority() {
    cameraStatus = "CAMERA RECONFIGURING"
    sessionQueue.async { [weak self] in
      guard let self else { return }
      if self.captureSession.isRunning {
        self.captureSession.stopRunning()
      }
      self.captureSession.beginConfiguration()
      self.captureSession.outputs.forEach { self.captureSession.removeOutput($0) }
      self.captureSession.inputs.forEach { self.captureSession.removeInput($0) }
      self.captureSession.commitConfiguration()
      self.captureDevice = nil
      self.configured = false
      self.configurationStarted = false
      self.depthAvailable = false
      self.depthMeters = nil
      self.targetDepthMeters = nil
      self.videoStabilizationSupported = false
      self.videoStabilizationMode = "OFF"
      self.processingQueue.async { [weak self] in
        self?.previousGray = nil
        self?.foregroundInstances = []
        self?.tracklets = []
        self?.motionTrail = []
      }
      self.configureSessionIfNeeded()
    }
  }

  private func applyZoom() {
    guard let device = captureDevice else { return }
    let requestedZoom = zoom
    sessionQueue.async {
      do {
        try device.lockForConfiguration()
        defer { device.unlockForConfiguration() }
        let minimum = max(1, device.minAvailableVideoZoomFactor)
        let maximum = min(6, device.maxAvailableVideoZoomFactor)
        let factor = minimum + CGFloat(requestedZoom) * (maximum - minimum)
        device.ramp(toVideoZoomFactor: factor, withRate: 8)
      } catch {
        // Zoom is optional; frame processing remains available when a lens refuses it.
      }
    }
  }

  private func applyCameraControls() {
    guard let device = captureDevice else { return }
    let useManualFocus = manualFocusEnabled
    let lensPosition = Float(max(0, min(1, focusPosition)))
    let lockExposure = exposureLocked
    let lockWhiteBalance = whiteBalanceLocked
    sessionQueue.async {
      do {
        try device.lockForConfiguration()
        defer { device.unlockForConfiguration() }

        if useManualFocus, device.isLockingFocusWithCustomLensPositionSupported {
          device.setFocusModeLocked(lensPosition: lensPosition, completionHandler: nil)
        } else if device.isFocusModeSupported(.continuousAutoFocus) {
          device.focusMode = .continuousAutoFocus
        }

        let requestedExposure: AVCaptureDevice.ExposureMode = lockExposure ? .locked : .continuousAutoExposure
        if device.isExposureModeSupported(requestedExposure) {
          device.exposureMode = requestedExposure
        }

        let requestedWhiteBalance: AVCaptureDevice.WhiteBalanceMode =
          lockWhiteBalance ? .locked : .continuousAutoWhiteBalance
        if device.isWhiteBalanceModeSupported(requestedWhiteBalance) {
          device.whiteBalanceMode = requestedWhiteBalance
        }
      } catch {
        // Keep analysis running if a virtual lens rejects a manual camera control.
      }
    }
  }

  private func applyMirroring() {
    let mirrored = mirrorEnabled
    DispatchQueue.main.async { [weak self] in
      guard let self, let connection = self.previewLayer.connection,
            connection.isVideoMirroringSupported else { return }
      connection.automaticallyAdjustsVideoMirroring = false
      connection.isVideoMirrored = mirrored
    }
    sessionQueue.async { [weak self] in
      guard let self, let connection = self.videoOutput.connection(with: .video),
            connection.isVideoMirroringSupported else { return }
      connection.automaticallyAdjustsVideoMirroring = false
      connection.isVideoMirrored = mirrored
    }
  }

  private func startMotionUpdates() {
    motionQueue.name = "com.minos.motion-scope.device-motion"
    if motionManager.isDeviceMotionAvailable {
      motionManager.deviceMotionUpdateInterval = 1.0 / 30.0
      motionManager.startDeviceMotionUpdates(
        using: .xArbitraryCorrectedZVertical,
        to: motionQueue
      ) { [weak self] data, _ in
        guard let self, let data else { return }
        let rate = data.rotationRate
        self.shakeMagnitude = sqrt(rate.x * rate.x + rate.y * rate.y + rate.z * rate.z)
        self.attitudePitchDegrees = data.attitude.pitch * 180 / .pi
        self.attitudeRollDegrees = data.attitude.roll * 180 / .pi
        self.attitudeYawDegrees = data.attitude.yaw * 180 / .pi
      }
      return
    }
    guard motionManager.isGyroAvailable else { return }
    motionManager.gyroUpdateInterval = 1.0 / 30.0
    motionManager.startGyroUpdates(to: motionQueue) { [weak self] data, _ in
      guard let self, let rate = data?.rotationRate else { return }
      self.shakeMagnitude = sqrt(rate.x * rate.x + rate.y * rate.y + rate.z * rate.z)
    }
  }

  func captureOutput(
    _ output: AVCaptureOutput,
    didOutput sampleBuffer: CMSampleBuffer,
    from connection: AVCaptureConnection
  ) {
    guard active, let pixelBuffer = CMSampleBufferGetImageBuffer(sampleBuffer) else { return }
    let presentation = CMTimeGetSeconds(CMSampleBufferGetPresentationTimeStamp(sampleBuffer))
    let now = presentation.isFinite ? presentation : ProcessInfo.processInfo.systemUptime
    processFrame(pixelBuffer, timestamp: now)
  }

  func depthDataOutput(
    _ output: AVCaptureDepthDataOutput,
    didOutput depthData: AVDepthData,
    timestamp: CMTime,
    connection: AVCaptureConnection
  ) {
    let converted = depthData.depthDataType == kCVPixelFormatType_DepthFloat32
      ? depthData
      : depthData.converting(toDepthDataType: kCVPixelFormatType_DepthFloat32)
    let map = converted.depthDataMap
    CVPixelBufferLockBaseAddress(map, .readOnly)
    defer { CVPixelBufferUnlockBaseAddress(map, .readOnly) }
    guard let baseAddress = CVPixelBufferGetBaseAddress(map) else { return }

    let width = CVPixelBufferGetWidth(map)
    let height = CVPixelBufferGetHeight(map)
    let rowStride = CVPixelBufferGetBytesPerRow(map) / MemoryLayout<Float32>.size
    let values = baseAddress.assumingMemoryBound(to: Float32.self)
    let sampleRadius = max(2, min(width, height) / 20)
    depthMeters = medianDepth(
      values: values,
      width: width,
      height: height,
      rowStride: rowStride,
      normalizedX: 0.5,
      normalizedY: 0.5,
      radius: sampleRadius
    )

    if let target {
      let targetRadius = max(
        2,
        min(
          min(width, height) / 7,
          Int(max(target.width, target.height) * Double(min(width, height)) * 0.72)
        )
      )
      targetDepthMeters = medianDepth(
        values: values,
        width: width,
        height: height,
        rowStride: rowStride,
        normalizedX: target.x,
        normalizedY: target.y,
        radius: targetRadius
      )
    } else {
      targetDepthMeters = nil
    }

    if !foregroundInstances.isEmpty {
      foregroundInstances = foregroundInstances.map { instance in
        var updated = instance
        let instanceRadius = max(
          2,
          min(
            min(width, height) / 8,
            Int(max(instance.width, instance.height) * Double(min(width, height)) * 0.45)
          )
        )
        updated.depthMeters = medianDepth(
          values: values,
          width: width,
          height: height,
          rowStride: rowStride,
          normalizedX: instance.x,
          normalizedY: instance.y,
          radius: instanceRadius
        )
        return updated
      }
    }
  }

  private func medianDepth(
    values: UnsafePointer<Float32>,
    width: Int,
    height: Int,
    rowStride: Int,
    normalizedX: Double,
    normalizedY: Double,
    radius: Int
  ) -> Double? {
    let centerX = max(0, min(width - 1, Int(normalizedX * Double(width))))
    let centerY = max(0, min(height - 1, Int(normalizedY * Double(height))))
    var samples: [Float32] = []
    samples.reserveCapacity(121)

    let step = max(1, radius / 5)
    for y in stride(from: max(0, centerY - radius), through: min(height - 1, centerY + radius), by: step) {
      for x in stride(from: max(0, centerX - radius), through: min(width - 1, centerX + radius), by: step) {
        let value = values[y * rowStride + x]
        if value.isFinite, value > 0.05, value < 50 {
          samples.append(value)
        }
      }
    }
    samples.sort()
    return samples.isEmpty ? nil : Double(samples[samples.count / 2])
  }

  private func processFrame(_ pixelBuffer: CVPixelBuffer, timestamp: TimeInterval) {
    frameIndex += 1
    let deltaTime = lastFrameTime > 0 ? max(1.0 / 120.0, timestamp - lastFrameTime) : 1.0 / 30.0
    lastFrameTime = timestamp
    let instantFPS = 1.0 / deltaTime
    smoothedFPS = smoothedFPS == 0 ? instantFPS : smoothedFPS * 0.88 + instantFPS * 0.12

    consumeUnlockIfNeeded()
    scheduleForegroundSegmentationIfNeeded(pixelBuffer: pixelBuffer, timestamp: timestamp)
    let components = detectMotion(in: pixelBuffer)
    processCaptureIfNeeded(components: components, pixelBuffer: pixelBuffer, timestamp: timestamp)
    updateTarget(
      components: components,
      pixelBuffer: pixelBuffer,
      timestamp: timestamp,
      deltaTime: deltaTime
    )
    updateTrails(components: components, timestamp: timestamp)
    updateTracklets(components: components, timestamp: timestamp)
    emitTargetPreviewIfNeeded(pixelBuffer: pixelBuffer, timestamp: timestamp)
    emitTelemetryIfNeeded(components: components, timestamp: timestamp)
  }

  private func scheduleForegroundSegmentationIfNeeded(
    pixelBuffer: CVPixelBuffer,
    timestamp: TimeInterval
  ) {
    guard objectMaskingEnabled else {
      foregroundInstances = []
      segmentationStatus = "OBJECT MASKS OFF"
      return
    }
    guard #available(iOS 17.0, *) else {
      segmentationAvailable = false
      segmentationStatus = "OBJECT MASKS REQUIRE IOS 17"
      return
    }
    guard !segmentationRunning, timestamp - lastSegmentationTime >= 0.8 else { return }
    segmentationRunning = true
    lastSegmentationTime = timestamp
    segmentationQueue.async { [weak self] in
      guard let self else { return }
      let instances = self.detectForegroundInstances(in: pixelBuffer)
      self.processingQueue.async { [weak self] in
        guard let self else { return }
        self.foregroundInstances = instances
        self.segmentationAvailable = true
        self.segmentationStatus = instances.isEmpty
          ? "OBJECT MASKS READY · NO SUBJECT"
          : "OBJECT MASKS READY · \(instances.count) SUBJECT\(instances.count == 1 ? "" : "S")"
        self.segmentationRunning = false
      }
    }
  }

  @available(iOS 17.0, *)
  private func detectForegroundInstances(in pixelBuffer: CVPixelBuffer) -> [ForegroundInstance] {
    let request = VNGenerateForegroundInstanceMaskRequest()
    let handler = VNImageRequestHandler(cvPixelBuffer: pixelBuffer, orientation: .up)
    do {
      try handler.perform([request])
      guard let observation = request.results?.first else { return [] }
      let mask = observation.instanceMask
      guard CVPixelBufferGetPixelFormatType(mask) == kCVPixelFormatType_OneComponent8 else {
        return []
      }
      CVPixelBufferLockBaseAddress(mask, .readOnly)
      defer { CVPixelBufferUnlockBaseAddress(mask, .readOnly) }
      guard let baseAddress = CVPixelBufferGetBaseAddress(mask) else { return [] }

      let width = CVPixelBufferGetWidth(mask)
      let height = CVPixelBufferGetHeight(mask)
      let bytesPerRow = CVPixelBufferGetBytesPerRow(mask)
      let bytes = baseAddress.assumingMemoryBound(to: UInt8.self)
      var bounds: [Int: (minX: Int, minY: Int, maxX: Int, maxY: Int, count: Int)] = [:]

      for y in stride(from: 0, to: height, by: 2) {
        for x in stride(from: 0, to: width, by: 2) {
          let identifier = Int(bytes[y * bytesPerRow + x])
          guard identifier > 0 else { continue }
          if let current = bounds[identifier] {
            bounds[identifier] = (
              min(current.minX, x), min(current.minY, y),
              max(current.maxX, x), max(current.maxY, y), current.count + 1
            )
          } else {
            bounds[identifier] = (x, y, x, y, 1)
          }
        }
      }

      let sampledPixelCount = Double(max(1, ((width + 1) / 2) * ((height + 1) / 2)))
      return bounds.compactMap { identifier, box -> ForegroundInstance? in
        let area = Double(box.count) / sampledPixelCount
        guard area >= 0.0012, area <= 0.92 else { return nil }
        let boxWidth = Double(box.maxX - box.minX + 2) / Double(width)
        let boxHeight = Double(box.maxY - box.minY + 2) / Double(height)
        return ForegroundInstance(
          id: identifier,
          x: (Double(box.minX + box.maxX) * 0.5 + 0.5) / Double(width),
          y: (Double(box.minY + box.maxY) * 0.5 + 0.5) / Double(height),
          width: min(1, boxWidth),
          height: min(1, boxHeight),
          area: area,
          depthMeters: nil
        )
      }
      .sorted { $0.area > $1.area }
      .prefix(8)
      .map { $0 }
    } catch {
      return []
    }
  }

  private func containsForeground(_ x: Double, _ y: Double) -> Bool {
    foregroundInstances.contains { instance in
      let padding = 0.012
      return abs(x - instance.x) <= instance.width * 0.5 + padding &&
        abs(y - instance.y) <= instance.height * 0.5 + padding
    }
  }

  private func updateTrails(components: [MotionComponent], timestamp: TimeInterval) {
    motionTrail.removeAll { timestamp - $0.timestamp > 1.65 }
    if frameIndex.isMultiple(of: 2) {
      motionTrail.append(contentsOf: components.prefix(18).map {
        MotionTrailSample(component: $0, timestamp: timestamp)
      })
    }
    if motionTrail.count > 220 {
      motionTrail.removeFirst(motionTrail.count - 220)
    }

    targetTrail.removeAll { timestamp - $0.timestamp > 3.2 }
    if let target {
      let last = targetTrail.last
      let moved = last.map { hypot($0.x - target.x, $0.y - target.y) > 0.003 } ?? true
      let aged = last.map { timestamp - $0.timestamp > 0.12 } ?? true
      if moved || aged {
        targetTrail.append(TargetTrailSample(x: target.x, y: target.y, timestamp: timestamp))
      }
    }
    if targetTrail.count > 80 {
      targetTrail.removeFirst(targetTrail.count - 80)
    }
  }

  private func updateTracklets(components: [MotionComponent], timestamp: TimeInterval) {
    let candidates = Array(components.prefix(28))
    var usedComponentIndexes = Set<Int>()
    var updated: [MotionTracklet] = []
    let fieldOfView = Double(captureDevice?.activeFormat.videoFieldOfView ?? 60)

    for var tracklet in tracklets {
      let deltaTime = max(1.0 / 120.0, min(0.25, timestamp - tracklet.lastSeen))
      let predictedX = tracklet.x + tracklet.velocityX * deltaTime
      let predictedY = tracklet.y + tracklet.velocityY * deltaTime
      let associationRadius = 0.055 + min(0.045, shakeMagnitude * 0.012)
      let match = candidates.enumerated()
        .filter { !usedComponentIndexes.contains($0.offset) }
        .map { index, component in
          (index, component, hypot(component.x - predictedX, component.y - predictedY))
        }
        .filter { $0.2 <= associationRadius }
        .min { left, right in left.2 < right.2 }

      if let match {
        usedComponentIndexes.insert(match.0)
        let component = match.1
        let measuredVelocityX = (component.x - tracklet.x) / deltaTime
        let measuredVelocityY = (component.y - tracklet.y) / deltaTime
        tracklet.velocityX = tracklet.velocityX * 0.68 + measuredVelocityX * 0.32
        tracklet.velocityY = tracklet.velocityY * 0.68 + measuredVelocityY * 0.32
        tracklet.x = component.x
        tracklet.y = component.y
        tracklet.width = component.width
        tracklet.height = component.height
        tracklet.lastSeen = timestamp
        tracklet.hits += 1

        let duration = timestamp - tracklet.createdAt
        let persistence = min(1, duration / 1.4)
        let speed = hypot(tracklet.velocityX, tracklet.velocityY)
        let movement = min(1, speed / 0.09)
        let angularSpeed = speed * fieldOfView
        let usefulScale = component.area >= 6 && component.area <= 900 ? 1.0 : 0.55
        let foregroundConfirmed = containsForeground(component.x, component.y)
        tracklet.foregroundConfirmed = foregroundConfirmed
        let maskFactor = objectMaskingEnabled && !foregroundInstances.isEmpty
          ? (foregroundConfirmed ? 1.12 : (component.area <= 72 && angularSpeed >= 1.0 ? 0.9 : 0.56))
          : 1.0
        tracklet.confidence = min(
          1,
          (Double(tracklet.hits) / 12) * 0.55 + sceneStability * 0.3 + component.strength * 0.15
        )
        tracklet.candidateScore = min(
          1,
          (persistence * 0.38 + movement * 0.2 + component.strength * 0.16
            + sceneStability * 0.16 + min(1, angularSpeed / 12) * 0.1) * usefulScale * maskFactor
        )
        updated.append(tracklet)
      } else if timestamp - tracklet.lastSeen <= 0.58 {
        tracklet.confidence *= 0.84
        tracklet.candidateScore *= 0.9
        updated.append(tracklet)
      }
    }

    for (index, component) in candidates.enumerated()
      where !usedComponentIndexes.contains(index) && updated.count < 16 {
      updated.append(MotionTracklet(
        id: nextTrackletID,
        x: component.x,
        y: component.y,
        width: component.width,
        height: component.height,
        velocityX: 0,
        velocityY: 0,
        createdAt: timestamp,
        lastSeen: timestamp,
        hits: 1,
        confidence: 0.08,
        candidateScore: 0.04,
        foregroundConfirmed: containsForeground(component.x, component.y)
      ))
      nextTrackletID = nextTrackletID == 999 ? 1 : nextTrackletID + 1
    }

    tracklets = Array(updated.sorted {
      if $0.candidateScore == $1.candidateScore { return $0.id < $1.id }
      return $0.candidateScore > $1.candidateScore
    }.prefix(16))
  }

  private func consumeUnlockIfNeeded() {
    commandLock.lock()
    let shouldUnlock = unlockRequested
    unlockRequested = false
    commandLock.unlock()
    if shouldUnlock {
      clearTarget()
    }
  }

  private func processCaptureIfNeeded(
    components: [MotionComponent],
    pixelBuffer: CVPixelBuffer,
    timestamp: TimeInterval
  ) {
    commandLock.lock()
    let armed = captureRequested
    commandLock.unlock()
    guard armed else { return }

    let candidates = components.compactMap { component -> (Double, MotionComponent)? in
      let distance = hypot(component.x - 0.5, component.y - 0.5)
      guard distance <= captureRadius else { return nil }
      let score = (captureRadius - distance) * 5 + component.strength * 2
        + min(1, Double(component.area) / 160)
      return (score, component)
    }
    let best = candidates.max(by: { $0.0 < $1.0 })?.1
    let segmentedTarget = best == nil ? foregroundInstances
      .filter { instance in
        hypot(instance.x - 0.5, instance.y - 0.5) <= captureRadius + max(instance.width, instance.height) * 0.35
      }
      .min { left, right in
        hypot(left.x - 0.5, left.y - 0.5) < hypot(right.x - 0.5, right.y - 0.5)
      } : nil

    commandLock.lock()
    captureRequested = false
    commandLock.unlock()

    let fallbackSize = max(0.10, min(0.28, captureRadius * 1.25))
    let x = best?.x ?? segmentedTarget?.x ?? 0.5
    let y = best?.y ?? segmentedTarget?.y ?? 0.5
    let width = max(0.035, best?.width ?? segmentedTarget?.width ?? fallbackSize)
    let height = max(0.035, best?.height ?? segmentedTarget?.height ?? fallbackSize)
    let source = best != nil ? "motion" : (segmentedTarget != nil ? "segment" : "reticle")
    let capturedTarget = TargetState(
      x: x,
      y: y,
      width: width,
      height: height,
      confidence: best == nil ? 0.72 : 1,
      source: source,
      label: "ANALYZING",
      labelConfidence: 0,
      lastSeen: timestamp
    )
    target = capturedTarget
    kalman.reset(x: x, y: y)
    resetVisionObservation(x: x, y: y, width: width, height: height)
    classificationGeneration += 1
    classifyTarget(
      pixelBuffer: pixelBuffer,
      region: visionRect(x: x, y: y, width: width, height: height),
      generation: classificationGeneration
    )
    emitEvidenceCapture(pixelBuffer: pixelBuffer, target: capturedTarget)
  }

  private func updateTarget(
    components: [MotionComponent],
    pixelBuffer: CVPixelBuffer,
    timestamp: TimeInterval,
    deltaTime: TimeInterval
  ) {
    guard var current = target else { return }
    let predicted = kalman.predict(deltaTime: deltaTime)
    var measurements: [(x: Double, y: Double, confidence: Double, source: String)] = []

    if trackingEnabled, frameIndex.isMultiple(of: 2),
       let visionMeasurement = trackWithVision(pixelBuffer: pixelBuffer) {
      measurements.append((
        x: visionMeasurement.x,
        y: visionMeasurement.y,
        confidence: visionMeasurement.confidence,
        source: visionMeasurement.source
      ))
      current.width = visionMeasurement.width
      current.height = visionMeasurement.height
    }

    if let motionMeasurement = bestMotionMeasurement(
      components: components,
      predictedX: predicted.0,
      predictedY: predicted.1,
      previousX: current.x,
      previousY: current.y
    ) {
      measurements.append((
        x: motionMeasurement.x,
        y: motionMeasurement.y,
        confidence: min(0.9, 0.58 + motionMeasurement.strength * 0.35),
        source: "motion"
      ))
      current.width = max(0.025, motionMeasurement.width)
      current.height = max(0.025, motionMeasurement.height)
    }

    if trackingEnabled, let foregroundMeasurement = bestForegroundMeasurement(
      predictedX: predicted.0,
      predictedY: predicted.1,
      previousX: current.x,
      previousY: current.y
    ) {
      measurements.append((
        x: foregroundMeasurement.x,
        y: foregroundMeasurement.y,
        confidence: 0.68,
        source: "segment"
      ))
      current.width = max(0.04, current.width * 0.35 + foregroundMeasurement.width * 0.65)
      current.height = max(0.04, current.height * 0.35 + foregroundMeasurement.height * 0.65)
    }

    if measurements.isEmpty {
      current.x = predicted.0
      current.y = predicted.1
      let unseenDuration = max(0, timestamp - current.lastSeen)
      current.confidence = max(0.16, current.confidence * exp(-0.32 * deltaTime))
      current.source = unseenDuration < 0.85 ? "holding" : "predicting"
      if trackingEnabled, visionObservation == nil, frameIndex.isMultiple(of: 10) {
        resetVisionObservation(
          x: current.x,
          y: current.y,
          width: current.width,
          height: current.height
        )
      }
      if unseenDuration > 4.0 {
        clearTarget()
        return
      }
    } else {
      let totalWeight = measurements.reduce(0) { $0 + $1.confidence }
      let measuredX = measurements.reduce(0) { $0 + $1.x * $1.confidence } / totalWeight
      let measuredY = measurements.reduce(0) { $0 + $1.y * $1.confidence } / totalWeight
      let corrected = kalman.correct(x: measuredX, y: measuredY)
      let bestMeasurement = measurements.max(by: { $0.confidence < $1.confidence })!
      current.x = corrected.0
      current.y = corrected.1
      current.confidence = min(1, current.confidence * 0.68 + bestMeasurement.confidence * 0.42)
      current.source = measurements.count > 1 ? "fused" : bestMeasurement.source
      current.lastSeen = timestamp

      if bestMeasurement.source == "motion" || bestMeasurement.source == "segment" {
        resetVisionObservation(
          x: current.x,
          y: current.y,
          width: current.width,
          height: current.height
        )
      }
    }
    target = current
  }

  private func detectMotion(in pixelBuffer: CVPixelBuffer) -> [MotionComponent] {
    CVPixelBufferLockBaseAddress(pixelBuffer, .readOnly)
    defer { CVPixelBufferUnlockBaseAddress(pixelBuffer, .readOnly) }

    guard let baseAddress = CVPixelBufferGetBaseAddress(pixelBuffer) else { return [] }
    let sourceWidth = CVPixelBufferGetWidth(pixelBuffer)
    let sourceHeight = CVPixelBufferGetHeight(pixelBuffer)
    let sampleStep = max(4, max(sourceWidth, sourceHeight) / 180)
    let bytesPerRow = CVPixelBufferGetBytesPerRow(pixelBuffer)
    let sampledWidth = max(1, sourceWidth / sampleStep)
    let sampledHeight = max(1, sourceHeight / sampleStep)
    let pixelBytes = baseAddress.assumingMemoryBound(to: UInt8.self)
    var gray = [UInt8](repeating: 0, count: sampledWidth * sampledHeight)

    for sampleY in 0..<sampledHeight {
      let sourceY = sampleY * sampleStep
      for sampleX in 0..<sampledWidth {
        let sourceX = sampleX * sampleStep
        let offset = sourceY * bytesPerRow + sourceX * 4
        let blue = Int(pixelBytes[offset])
        let green = Int(pixelBytes[offset + 1])
        let red = Int(pixelBytes[offset + 2])
        gray[sampleY * sampledWidth + sampleX] = UInt8((red * 77 + green * 150 + blue * 29) >> 8)
      }
    }

    guard let previous = previousGray, previous.count == gray.count else {
      previousGray = gray
      cameraShiftX = 0
      cameraShiftY = 0
      sceneStability = 1
      effectiveThresholdValue = threshold
      return []
    }
    previousGray = gray

    let registration = estimateGlobalTranslation(
      current: gray,
      previous: previous,
      width: sampledWidth,
      height: sampledHeight
    )
    cameraShiftX = Double(registration.shiftX) / Double(max(1, sampledWidth))
    cameraShiftY = Double(registration.shiftY) / Double(max(1, sampledHeight))
    sceneStability = max(0, min(1, 1 - registration.residual / 30))
    let shakePenalty = Int(min(24, shakeMagnitude * 5))
    let residualPenalty = Int(min(18, max(0, registration.residual - 4) * 0.65))
    let effectiveThreshold = min(80, threshold + shakePenalty + residualPenalty)
    effectiveThresholdValue = effectiveThreshold
    var activePixels = [UInt8](repeating: 0, count: gray.count)
    var differences = [UInt8](repeating: 0, count: gray.count)
    for sampleY in 0..<sampledHeight {
      let previousY = sampleY + registration.shiftY
      guard previousY >= 0, previousY < sampledHeight else { continue }
      for sampleX in 0..<sampledWidth {
        let previousX = sampleX + registration.shiftX
        guard previousX >= 0, previousX < sampledWidth else { continue }
        let index = sampleY * sampledWidth + sampleX
        let previousIndex = previousY * sampledWidth + previousX
        let difference = abs(
          Int(gray[index]) - Int(previous[previousIndex]) - registration.brightnessOffset
        )
        differences[index] = UInt8(min(255, difference))
        if difference >= effectiveThreshold {
          activePixels[index] = 1
        }
      }
    }

    var components: [MotionComponent] = []
    var visited = [Bool](repeating: false, count: activePixels.count)
    let neighbors = [
      (-1, -1), (0, -1), (1, -1),
      (-1, 0), (1, 0),
      (-1, 1), (0, 1), (1, 1)
    ]

    for startY in 0..<sampledHeight {
      for startX in 0..<sampledWidth {
        let startIndex = startY * sampledWidth + startX
        guard activePixels[startIndex] == 1, !visited[startIndex] else { continue }

        var stack = [startIndex]
        visited[startIndex] = true
        var count = 0
        var sumX = 0
        var sumY = 0
        var sumDifference = 0
        var minimumX = startX
        var maximumX = startX
        var minimumY = startY
        var maximumY = startY

        while let index = stack.popLast() {
          let y = index / sampledWidth
          let x = index % sampledWidth
          count += 1
          sumX += x
          sumY += y
          sumDifference += Int(differences[index])
          minimumX = min(minimumX, x)
          maximumX = max(maximumX, x)
          minimumY = min(minimumY, y)
          maximumY = max(maximumY, y)

          for (offsetX, offsetY) in neighbors {
            let nextX = x + offsetX
            let nextY = y + offsetY
            guard nextX >= 0, nextX < sampledWidth, nextY >= 0, nextY < sampledHeight else {
              continue
            }
            let nextIndex = nextY * sampledWidth + nextX
            if activePixels[nextIndex] == 1, !visited[nextIndex] {
              visited[nextIndex] = true
              stack.append(nextIndex)
            }
          }
        }

        let fullArea = count * sampleStep * sampleStep
        guard fullArea >= minArea else { continue }
        let centerX = (Double(sumX) / Double(count) + 0.5) / Double(sampledWidth)
        let centerY = (Double(sumY) / Double(count) + 0.5) / Double(sampledHeight)
        let componentWidth = Double(maximumX - minimumX + 1) / Double(sampledWidth)
        let componentHeight = Double(maximumY - minimumY + 1) / Double(sampledHeight)
        components.append(MotionComponent(
          x: centerX,
          y: centerY,
          width: componentWidth,
          height: componentHeight,
          area: fullArea,
          strength: Double(sumDifference) / Double(max(1, count) * 255)
        ))
      }
    }

    components.sort {
      let leftScore = $0.strength * 200 + min(200, Double($0.area))
      let rightScore = $1.strength * 200 + min(200, Double($1.area))
      if leftScore == rightScore {
        if $0.y == $1.y { return $0.x < $1.x }
        return $0.y < $1.y
      }
      return leftScore > rightScore
    }
    return Array(components.prefix(maxPoints))
  }

  private func estimateGlobalTranslation(
    current: [UInt8],
    previous: [UInt8],
    width: Int,
    height: Int
  ) -> (shiftX: Int, shiftY: Int, residual: Double, brightnessOffset: Int) {
    guard stabilizationEnabled, width > 20, height > 20 else {
      return (0, 0, 0, 0)
    }

    let maximumShift = shakeMagnitude > 1.1 ? 6 : 4
    let margin = maximumShift + 2
    var bestShiftX = 0
    var bestShiftY = 0
    var bestScore = Double.greatestFiniteMagnitude
    var bestBrightnessOffset = 0

    for shiftY in -maximumShift...maximumShift {
      for shiftX in -maximumShift...maximumShift {
        var sum: Int64 = 0
        var sumSquares: Int64 = 0
        var count: Int64 = 0

        for y in stride(from: margin, to: height - margin, by: 3) {
          for x in stride(from: margin, to: width - margin, by: 3) {
            let currentValue = Int(current[y * width + x])
            let previousValue = Int(previous[(y + shiftY) * width + x + shiftX])
            let delta = Int64(currentValue - previousValue)
            sum += delta
            sumSquares += delta * delta
            count += 1
          }
        }

        guard count > 0 else { continue }
        let mean = Double(sum) / Double(count)
        let variance = max(0, Double(sumSquares) / Double(count) - mean * mean)
        let score = sqrt(variance)
        if score < bestScore {
          bestScore = score
          bestShiftX = shiftX
          bestShiftY = shiftY
          bestBrightnessOffset = Int(mean.rounded())
        }
      }
    }

    return (bestShiftX, bestShiftY, bestScore, bestBrightnessOffset)
  }

  private func bestMotionMeasurement(
    components: [MotionComponent],
    predictedX: Double,
    predictedY: Double,
    previousX: Double,
    previousY: Double
  ) -> MotionComponent? {
    components
      .compactMap { component -> (Double, MotionComponent)? in
        let predictedDistance = hypot(component.x - predictedX, component.y - predictedY)
        let previousDistance = hypot(component.x - previousX, component.y - previousY)
        let distance = min(predictedDistance, previousDistance)
        guard distance <= lockRadius else { return nil }
        let score = (lockRadius - distance) * 6 + component.strength * 2
          + min(0.8, Double(component.area) / 220)
        return (score, component)
      }
      .max(by: { $0.0 < $1.0 })?.1
  }

  private func bestForegroundMeasurement(
    predictedX: Double,
    predictedY: Double,
    previousX: Double,
    previousY: Double
  ) -> ForegroundInstance? {
    guard objectMaskingEnabled else { return nil }
    return foregroundInstances
      .compactMap { instance -> (Double, ForegroundInstance)? in
        guard instance.area >= 0.002, instance.area <= 0.72 else { return nil }
        let predictedDX = max(0, abs(instance.x - predictedX) - instance.width * 0.5)
        let predictedDY = max(0, abs(instance.y - predictedY) - instance.height * 0.5)
        let previousDX = max(0, abs(instance.x - previousX) - instance.width * 0.5)
        let previousDY = max(0, abs(instance.y - previousY) - instance.height * 0.5)
        let edgeDistance = min(
          hypot(predictedDX, predictedDY),
          hypot(previousDX, previousDY)
        )
        guard edgeDistance <= lockRadius * 0.72 else { return nil }
        let centerDistance = min(
          hypot(instance.x - predictedX, instance.y - predictedY),
          hypot(instance.x - previousX, instance.y - previousY)
        )
        let score = edgeDistance * 4 + centerDistance - min(0.18, instance.area * 0.3)
        return (score, instance)
      }
      .min(by: { $0.0 < $1.0 })?.1
  }

  private func resetVisionObservation(
    x: Double,
    y: Double,
    width: Double,
    height: Double
  ) {
    visionSequence = VNSequenceRequestHandler()
    visionObservation = VNDetectedObjectObservation(
      boundingBox: visionRect(x: x, y: y, width: width, height: height)
    )
  }

  private func trackWithVision(
    pixelBuffer: CVPixelBuffer
  ) -> (x: Double, y: Double, confidence: Double, source: String, width: Double, height: Double)? {
    guard let observation = visionObservation else { return nil }
    let request = VNTrackObjectRequest(detectedObjectObservation: observation)
    request.trackingLevel = .accurate
    do {
      try visionSequence.perform([request], on: pixelBuffer, orientation: .up)
      guard let result = request.results?.first as? VNDetectedObjectObservation,
            !request.isLastFrame,
            result.confidence >= 0.12 else {
        visionObservation = nil
        return nil
      }
      visionObservation = result
      let box = result.boundingBox
      return (
        x: Double(box.midX),
        y: Double(1 - box.midY),
        confidence: Double(result.confidence),
        source: "vision",
        width: Double(box.width),
        height: Double(box.height)
      )
    } catch {
      visionObservation = nil
      return nil
    }
  }

  private func classifyTarget(
    pixelBuffer: CVPixelBuffer,
    region: CGRect,
    generation: Int
  ) {
    guard !classificationRunning else { return }
    classificationRunning = true
    classificationQueue.async { [weak self, pixelBuffer] in
      guard let self else { return }
      let request = VNClassifyImageRequest()
      request.regionOfInterest = region
      let handler = VNImageRequestHandler(cvPixelBuffer: pixelBuffer, orientation: .up)
      do {
        try handler.perform([request])
        let result = request.results?
          .filter { $0.confidence >= 0.12 }
          .max(by: { $0.confidence < $1.confidence })
        let label = result.map { self.displayLabel($0.identifier) } ?? "UNKNOWN"
        let confidence = Double(result?.confidence ?? 0)
        self.processingQueue.async { [weak self] in
          guard let self else { return }
          self.classificationRunning = false
          guard generation == self.classificationGeneration, var current = self.target else { return }
          current.label = label
          current.labelConfidence = confidence
          self.target = current
        }
      } catch {
        self.processingQueue.async { [weak self] in
          guard let self else { return }
          self.classificationRunning = false
          guard generation == self.classificationGeneration, var current = self.target else { return }
          current.label = "UNKNOWN"
          current.labelConfidence = 0
          self.target = current
        }
      }
    }
  }

  private func displayLabel(_ identifier: String) -> String {
    let primary = identifier.split(separator: ",").first.map(String.init) ?? identifier
    return primary
      .replacingOccurrences(of: "_", with: " ")
      .trimmingCharacters(in: .whitespacesAndNewlines)
      .uppercased()
  }

  private func visionRect(
    x: Double,
    y: Double,
    width: Double,
    height: Double
  ) -> CGRect {
    let safeWidth = max(0.02, min(0.7, width))
    let safeHeight = max(0.02, min(0.7, height))
    let originX = max(0, min(1 - safeWidth, x - safeWidth / 2))
    let visionCenterY = 1 - y
    let originY = max(0, min(1 - safeHeight, visionCenterY - safeHeight / 2))
    return CGRect(x: originX, y: originY, width: safeWidth, height: safeHeight)
  }

  private func clearTarget() {
    target = nil
    targetDepthMeters = nil
    visionObservation = nil
    visionSequence = VNSequenceRequestHandler()
    classificationGeneration += 1
  }

  private func emitTargetPreviewIfNeeded(pixelBuffer: CVPixelBuffer, timestamp: TimeInterval) {
    guard timestamp - lastTargetPreviewTime >= 1.0 / 3.0, let target else { return }
    lastTargetPreviewTime = timestamp

    guard let jpeg = targetJPEG(pixelBuffer: pixelBuffer, target: target, quality: 0.55) else { return }

    let payload: [String: Any] = [
      "uri": "data:image/jpeg;base64,\(jpeg.base64EncodedString())",
      "timestamp": Date().timeIntervalSince1970 * 1000
    ]
    DispatchQueue.main.async { [weak self] in
      self?.onTargetPreview(payload)
    }
  }

  private func emitEvidenceCapture(pixelBuffer: CVPixelBuffer, target: TargetState) {
    let image = CIImage(cvPixelBuffer: pixelBuffer)
    guard let sceneImage = previewContext.createCGImage(image, from: image.extent),
          let sceneJPEG = renderedEvidenceImage(
            source: UIImage(cgImage: sceneImage),
            target: target
          ).jpegData(compressionQuality: 0.82),
          let cropJPEG = targetJPEG(pixelBuffer: pixelBuffer, target: target, quality: 0.82) else {
      emitError("The target locked, but its observation image could not be created.")
      return
    }

    var payload: [String: Any] = [
      "id": UUID().uuidString.lowercased(),
      "timestamp": Date().timeIntervalSince1970 * 1000,
      "sceneUri": "data:image/jpeg;base64,\(sceneJPEG.base64EncodedString())",
      "targetUri": "data:image/jpeg;base64,\(cropJPEG.base64EncodedString())",
      "targetX": target.x,
      "targetY": target.y,
      "targetWidth": target.width,
      "targetHeight": target.height,
      "source": target.source,
      "shakeMagnitude": shakeMagnitude,
      "sceneStability": sceneStability
    ]
    if let depthMeters {
      payload["depthMeters"] = depthMeters
    }
    if let targetDepthMeters {
      payload["targetDepthMeters"] = targetDepthMeters
    }
    DispatchQueue.main.async { [weak self] in
      self?.onEvidenceCaptured(payload)
    }
  }

  private func renderedEvidenceImage(source: UIImage, target: TargetState) -> UIImage {
    let renderer = UIGraphicsImageRenderer(size: source.size)
    return renderer.image { context in
      source.draw(in: CGRect(origin: .zero, size: source.size))
      let cg = context.cgContext
      let width = source.size.width
      let height = source.size.height
      let accent = UIColor(red: 0.35, green: 0.91, blue: 1, alpha: 1)
      let green = UIColor(red: 0.46, green: 1, blue: 0.67, alpha: 1)
      let amber = UIColor(red: 1, green: 0.74, blue: 0.26, alpha: 1)

      cg.setFillColor(UIColor.black.withAlphaComponent(0.56).cgColor)
      cg.fill(CGRect(x: 0, y: 0, width: width, height: max(54, height * 0.12)))
      cg.fill(CGRect(x: 0, y: height - max(38, height * 0.08), width: width, height: max(38, height * 0.08)))

      let targetRect = CGRect(
        x: (target.x - target.width / 2) * width,
        y: (target.y - target.height / 2) * height,
        width: max(18, target.width * width),
        height: max(18, target.height * height)
      )
      cg.setStrokeColor(accent.cgColor)
      cg.setLineWidth(max(2, width / 240))
      cg.stroke(targetRect)

      let center = CGPoint(x: width / 2, y: height / 2)
      let reticleRadius = min(width, height) * CGFloat(captureRadius)
      cg.setStrokeColor(green.withAlphaComponent(0.78).cgColor)
      cg.setLineWidth(max(1.5, width / 320))
      cg.strokeEllipse(in: CGRect(
        x: center.x - reticleRadius,
        y: center.y - reticleRadius,
        width: reticleRadius * 2,
        height: reticleRadius * 2
      ))
      cg.move(to: CGPoint(x: center.x - 42, y: center.y))
      cg.addLine(to: CGPoint(x: center.x - 10, y: center.y))
      cg.move(to: CGPoint(x: center.x + 10, y: center.y))
      cg.addLine(to: CGPoint(x: center.x + 42, y: center.y))
      cg.strokePath()

      let title = "MINOS // FIELD OBSERVATION"
      let subtitle = "\(target.source.uppercased()) LOCK  •  STABILITY \(Int(sceneStability * 100))%  •  \(ISO8601DateFormatter().string(from: Date()))"
      let footer = "VISIBLE-LIGHT CANDIDATE  •  LOCAL ANALYSIS  •  IDENTITY UNCONFIRMED"
      title.draw(
        at: CGPoint(x: 12, y: 9),
        withAttributes: [
          .font: UIFont.monospacedSystemFont(ofSize: max(12, width / 34), weight: .bold),
          .foregroundColor: green
        ]
      )
      subtitle.draw(
        at: CGPoint(x: 12, y: 31),
        withAttributes: [
          .font: UIFont.monospacedSystemFont(ofSize: max(8, width / 58), weight: .semibold),
          .foregroundColor: accent
        ]
      )
      footer.draw(
        at: CGPoint(x: 12, y: height - 27),
        withAttributes: [
          .font: UIFont.monospacedSystemFont(ofSize: max(8, width / 58), weight: .bold),
          .foregroundColor: amber
        ]
      )
    }
  }

  private func targetJPEG(
    pixelBuffer: CVPixelBuffer,
    target: TargetState,
    quality: CGFloat
  ) -> Data? {
    let image = CIImage(cvPixelBuffer: pixelBuffer)
    let sourceWidth = image.extent.width
    let sourceHeight = image.extent.height
    let cropScale = max(0.12, min(0.42, max(target.width, target.height) * 3.5))
    let cropWidth = sourceWidth * cropScale
    let cropHeight = sourceHeight * cropScale
    let cropX = max(0, min(sourceWidth - cropWidth, target.x * sourceWidth - cropWidth / 2))
    let topOriginY = max(
      0,
      min(sourceHeight - cropHeight, target.y * sourceHeight - cropHeight / 2)
    )
    let coreImageY = sourceHeight - topOriginY - cropHeight
    let cropRect = CGRect(x: cropX, y: coreImageY, width: cropWidth, height: cropHeight)
    guard let cropImage = previewContext.createCGImage(image, from: cropRect) else { return nil }
    return UIImage(cgImage: cropImage).jpegData(compressionQuality: quality)
  }

  private func emitTelemetryIfNeeded(
    components: [MotionComponent],
    timestamp: TimeInterval
  ) {
    guard timestamp - lastTelemetryTime >= 1.0 / 15.0 else { return }
    lastTelemetryTime = timestamp
    let mirrored = mirrorEnabled
    let pointPayload = components.map { component in
      [
        "x": mirrored ? 1 - component.x : component.x,
        "y": component.y,
        "area": component.area,
        "strength": component.strength,
        "width": component.width,
        "height": component.height
      ] as [String: Any]
    }
    let trailPayload = motionTrail.suffix(120).map { sample in
      let component = sample.component
      return [
        "x": mirrored ? 1 - component.x : component.x,
        "y": component.y,
        "area": component.area,
        "strength": component.strength,
        "width": component.width,
        "height": component.height,
        "age": max(0, timestamp - sample.timestamp)
      ] as [String: Any]
    }
    let targetTrailPayload = targetTrail.map { sample in
      [
        "x": mirrored ? 1 - sample.x : sample.x,
        "y": sample.y,
        "age": max(0, timestamp - sample.timestamp)
      ] as [String: Any]
    }
    let motionIntensity = components.reduce(0) { $0 + $1.area }
    let predictedX = target.map { max(0, min(1, $0.x + kalman.velocityX * 0.25)) }
    let predictedY = target.map { max(0, min(1, $0.y + kalman.velocityY * 0.25)) }
    let fieldOfViewDegrees = Double(captureDevice?.activeFormat.videoFieldOfView ?? 0)
    let angularSpeed = hypot(kalman.velocityX, kalman.velocityY) * fieldOfViewDegrees
    let candidateCount = tracklets.filter {
      timestamp - $0.createdAt >= 0.8 && $0.hits >= 7 && $0.candidateScore >= 0.58
    }.count
    let trackletPayload = tracklets.map { tracklet in
      let predictedTrackX = max(0, min(1, tracklet.x + tracklet.velocityX * 0.2))
      let predictedTrackY = max(0, min(1, tracklet.y + tracklet.velocityY * 0.2))
      return [
        "id": tracklet.id,
        "x": mirrored ? 1 - tracklet.x : tracklet.x,
        "y": tracklet.y,
        "predictedX": mirrored ? 1 - predictedTrackX : predictedTrackX,
        "predictedY": predictedTrackY,
        "width": tracklet.width,
        "height": tracklet.height,
        "duration": max(0, timestamp - tracklet.createdAt),
        "confidence": tracklet.confidence,
        "candidateScore": tracklet.candidateScore,
        "foregroundConfirmed": tracklet.foregroundConfirmed,
        "angularSpeedDegreesPerSecond": hypot(tracklet.velocityX, tracklet.velocityY)
          * fieldOfViewDegrees
      ] as [String: Any]
    }
    let foregroundPayload = foregroundInstances.map { instance in
      var item: [String: Any] = [
        "id": instance.id,
        "x": mirrored ? 1 - instance.x : instance.x,
        "y": instance.y,
        "width": instance.width,
        "height": instance.height,
        "area": instance.area
      ]
      if let depthMeters = instance.depthMeters {
        item["depthMeters"] = depthMeters
      }
      return item
    }
    let stabilizationConnection = videoOutput.connection(with: .video)
    let activeStabilizationMode = stabilizationConnection.map {
      stabilizationModeName($0.activeVideoStabilizationMode)
    } ?? videoStabilizationMode
    let activeStabilizationSupported = stabilizationConnection?.isVideoStabilizationSupported
      ?? videoStabilizationSupported

    var targetPayload: [String: Any]?
    if let target {
      targetPayload = [
        "x": mirrored ? 1 - target.x : target.x,
        "y": target.y,
        "width": target.width,
        "height": target.height,
        "predictedX": mirrored ? 1 - (predictedX ?? target.x) : (predictedX ?? target.x),
        "predictedY": predictedY ?? target.y,
        "confidence": target.confidence,
        "source": target.source,
        "label": target.label,
        "labelConfidence": target.labelConfidence,
        "angularSpeedDegreesPerSecond": angularSpeed
      ]
    }

    commandLock.lock()
    let armed = captureRequested
    commandLock.unlock()
    let status: String
    if let target {
      status = "LOCK \(target.source.uppercased()) · CONF \(Int(target.confidence * 100))%"
    } else if armed {
      status = "CAPTURE ARMED · HOLD MOTION INSIDE RETICLE"
    } else {
      status = "RETICLE READY"
    }

    var payload: [String: Any] = [
      "timestamp": Date().timeIntervalSince1970 * 1000,
      "fps": smoothedFPS,
      "motionCount": components.count,
      "motionIntensity": motionIntensity,
      "shakeMagnitude": shakeMagnitude,
      "cameraShiftX": cameraShiftX,
      "cameraShiftY": cameraShiftY,
      "sceneStability": sceneStability,
      "effectiveThreshold": effectiveThresholdValue,
      "attitudePitchDegrees": attitudePitchDegrees,
      "attitudeRollDegrees": attitudeRollDegrees,
      "attitudeYawDegrees": attitudeYawDegrees,
      "fieldOfViewDegrees": fieldOfViewDegrees,
      "candidateCount": candidateCount,
      "videoStabilizationSupported": activeStabilizationSupported,
      "videoStabilizationMode": activeStabilizationMode,
      "segmentationAvailable": segmentationAvailable,
      "segmentationStatus": segmentationRunning ? "OBJECT MASKS ANALYZING" : segmentationStatus,
      "status": status,
      "cameraStatus": "\(cameraStatus) · \(renderMode.uppercased())",
      "mode": "native-analysis",
      "depthAvailable": depthAvailable,
      "focusPosition": captureDevice.map { Double($0.lensPosition) } ?? focusPosition,
      "points": pointPayload,
      "trailPoints": trailPayload,
      "targetTrail": targetTrailPayload,
      "tracklets": trackletPayload,
      "foregroundInstances": foregroundPayload,
      "target": targetPayload.map { $0 as Any } ?? NSNull()
    ]
    if let depthMeters {
      payload["depthMeters"] = depthMeters
    }
    if let targetDepthMeters {
      payload["targetDepthMeters"] = targetDepthMeters
    }
    DispatchQueue.main.async { [weak self] in
      self?.onTelemetry(payload)
    }
  }

  private func emitError(_ message: String) {
    DispatchQueue.main.async { [weak self] in
      self?.cameraStatus = "CAMERA ERROR"
      self?.onScannerError(["message": message])
    }
  }
}

private enum ScannerError: LocalizedError {
  case cameraUnavailable
  case cameraInputUnavailable
  case cameraOutputUnavailable

  var errorDescription: String? {
    switch self {
    case .cameraUnavailable:
      "No rear camera is available."
    case .cameraInputUnavailable:
      "The rear camera cannot be added to the capture session."
    case .cameraOutputUnavailable:
      "Video frames cannot be added to the capture session."
    }
  }
}

extension MinosScannerView: @unchecked Sendable {}
