Pod::Spec.new do |s|
  s.name           = 'MinosScanner'
  s.version        = '1.0.0'
  s.summary        = 'On-device MINOS camera motion analysis for iPhone'
  s.description    = 'AVFoundation and Vision frame processing for the MINOS Expo application.'
  s.author         = 'MINOS contributors'
  s.homepage       = 'https://github.com/hellogreencow/MINOS---SIGINT-UFO-Scanner'
  s.platform       = :ios, '16.4'
  s.source         = { git: 'https://github.com/hellogreencow/MINOS---SIGINT-UFO-Scanner.git' }
  s.static_framework = true

  s.dependency 'ExpoModulesCore'

  # Swift/Objective-C compatibility
  s.pod_target_xcconfig = {
    'DEFINES_MODULE' => 'YES',
  }

  s.source_files = "**/*.{h,m,mm,swift,hpp,cpp}"
  s.resource_bundles = {
    'MinosScanner_privacy' => ['PrivacyInfo.xcprivacy']
  }
end
