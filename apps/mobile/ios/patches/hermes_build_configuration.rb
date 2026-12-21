require 'shellwords'

# Keeps Pods/.last_build_configuration consistent with the Hermes framework
# actually installed in a warm Pods tree. RN's Hermes build phase treats a
# missing marker as Debug, so deleting the marker on every install can make a
# Debug build reuse a Release framework (and a stale Release marker can make a
# Release archive embed a Debug framework).
module HermesBuildConfiguration
  MARKER_NAME = '.last_build_configuration'
  DEBUG_SYMBOL = 'debugJavaScript'
  # RN 0.82 ships hermesvm.xcframework; keep the RN 0.81 layout as fallback.
  IOS_FRAMEWORK_PATHS = [
    File.join(
      'hermes-engine',
      'destroot',
      'Library',
      'Frameworks',
      'universal',
      'hermesvm.xcframework',
      'ios-arm64',
      'hermesvm.framework',
      'hermesvm'
    ),
    File.join(
      'hermes-engine',
      'destroot',
      'Library',
      'Frameworks',
      'ios',
      'hermesvm.framework',
      'hermesvm'
    ),
    File.join(
      'hermes-engine',
      'destroot',
      'Library',
      'Frameworks',
      'universal',
      'hermes.xcframework',
      'ios-arm64',
      'hermes.framework',
      'hermes'
    ),
  ].freeze

  module_function

  def installed_configuration(pods_root)
    framework = IOS_FRAMEWORK_PATHS
      .map { |relative| File.join(pods_root, relative) }
      .find { |path| File.file?(path) }
    return nil unless framework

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
