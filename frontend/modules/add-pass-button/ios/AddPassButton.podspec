Pod::Spec.new do |s|
  s.name           = 'AddPassButton'
  s.version        = '0.1.0'
  s.summary        = "Apple's Add to Apple Wallet button (PKAddPassButton)"
  s.description    = 'Shows the official Add to Apple Wallet badge and reports taps'
  s.author         = ''
  s.homepage       = 'https://docs.expo.dev/modules/'
  s.platforms      = { :ios => '16.4' }
  s.source         = { git: '' }
  s.static_framework = true

  s.dependency 'ExpoModulesCore'
  s.frameworks = 'PassKit'

  s.pod_target_xcconfig = {
    'DEFINES_MODULE' => 'YES',
  }

  s.source_files = "**/*.{h,m,mm,swift}"
end
