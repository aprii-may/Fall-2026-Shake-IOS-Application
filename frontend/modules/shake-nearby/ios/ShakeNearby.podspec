Pod::Spec.new do |s|
  s.name           = 'ShakeNearby'
  s.version        = '0.1.0'
  s.summary        = 'Finds nearby Shake users over Bonjour and peer-to-peer Wi-Fi'
  s.description    = 'Advertise, browse and send small messages between nearby iPhones'
  s.author         = ''
  s.homepage       = 'https://docs.expo.dev/modules/'
  s.platforms      = { :ios => '16.4' }
  s.source         = { git: '' }
  s.static_framework = true

  s.dependency 'ExpoModulesCore'
  s.frameworks = 'NearbyInteraction'

  s.pod_target_xcconfig = {
    'DEFINES_MODULE' => 'YES',
  }

  s.source_files = "**/*.{h,m,mm,swift}"
end
