require 'shellwords'

# Keeps Pods/.last_build_configuration consistent with the Hermes framework
# actually installed in a warm Pods tree. RN's Hermes build phase treats a
# missing marker as Debug, so deleting the marker on every install can make a
# Debug build reuse a Release framework (and a stale Release marker can make a
# Release archive embed a Debug framework).
module HermesBuildConfiguration
  MARKER_NAME = '.last_build_configuration'
  DEBUG_SYMBOL = 'debugJavaScript'
  IOS_FRAMEWORK_PATH = File.join(
    'hermes-engine',
    'destroot',
    'Library',
    'Frameworks',
    'universal',
    'hermes.xcframework',
    'ios-arm64',
    'hermes.framework',
    'hermes'
  )

  module_function

  def installed_configuration(pods_root)
    framework = File.join(pods_root, IOS_FRAMEWORK_PATH)
    return nil unless File.file?(framework)

    symbols = `nm #{Shellwords.escape(framework)} 2>/dev/null`
    return nil if symbols.strip.empty?

    # The debug Hermes build exports the debug-only `debugJavaScript`; the
    # release one does not. This mirrors the unsigned iOS preflight.
    symbols.include?(DEBUG_SYMBOL) ? 'Debug' : 'Release'
  end

  def sync_marker!(pods_root)
    actual = installed_configuration(pods_root)
    return nil unless actual

    marker = File.join(pods_root, MARKER_NAME)
    current = File.file?(marker) ? File.read(marker).strip : nil
    return actual if current == actual

    File.write(marker, actual)
    actual
  end
end
