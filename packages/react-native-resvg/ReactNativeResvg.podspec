require "json"

package = JSON.parse(File.read(File.join(__dir__, "package.json")))

Pod::Spec.new do |s|
  s.name         = "ReactNativeResvg"
  s.version      = package["version"]
  s.summary      = package["description"]
  s.homepage     = "https://github.com/RabbyHub/rabby-mobile"
  s.license      = package["license"]
  s.authors      = { "Rabby" => "dev@rabby.io" }

  s.platforms    = { :ios => "15.1" }
  s.source       = { :git => "https://github.com/RabbyHub/rabby-mobile.git" }

  s.source_files = "ios/**/*.{h,m,mm}", "cpp/**/*.{h,cpp}"
  s.preserve_paths = "scripts/**/*", "third_party/**/*"
  s.requires_arc = true
  s.libraries = "c++", "z"
  s.frameworks = "CoreFoundation", "CoreGraphics", "CoreText"

  resvgcpp_library = "$(TARGET_TEMP_DIR)/rabby-resvg/libresvgcpp.a"
  s.pod_target_xcconfig = {
    "CLANG_CXX_LANGUAGE_STANDARD" => "c++20",
    "GCC_ENABLE_CPP_EXCEPTIONS" => "YES",
    "HEADER_SEARCH_PATHS" => [
      "$(inherited)",
      "\"$(PODS_TARGET_SRCROOT)/third_party/resvgcpp\"",
      "\"$(PODS_TARGET_SRCROOT)/third_party/resvgcpp/resvg/src\"",
      "\"$(PODS_TARGET_SRCROOT)/third_party/resvgcpp/tiny-skia/src\"",
      "\"$(PODS_TARGET_SRCROOT)/third_party/resvgcpp/tiny-skia-path/src\"",
      "\"$(PODS_TARGET_SRCROOT)/third_party/resvgcpp/usvg/src\"",
      "\"$(PODS_TARGET_SRCROOT)/third_party/resvgcpp/svgtypes/src\"",
      "\"$(PODS_TARGET_SRCROOT)/third_party/resvgcpp/fontdb/src\"",
      "\"$(PODS_TARGET_SRCROOT)/third_party/resvgcpp/read-fonts/src\"",
      "\"$(PODS_TARGET_SRCROOT)/third_party/resvgcpp/skrifa/src\"",
      "\"$(PODS_TARGET_SRCROOT)/third_party/harfbuzz/src\"",
    ].join(" "),
    "OTHER_LDFLAGS" => "$(inherited) #{resvgcpp_library}",
    "OTHER_LIBTOOLFLAGS" => "$(inherited) #{resvgcpp_library}",
  }

  s.script_phase = {
    :name => "Build C++ resvgcpp",
    :execution_position => :before_compile,
    :script => <<-SCRIPT,
      set -euo pipefail
      ARCH_LIST="${ARCHS:-${CURRENT_ARCH}}"
      OUTPUT="${TARGET_TEMP_DIR}/rabby-resvg/libresvgcpp.a"
      /bin/bash "${PODS_TARGET_SRCROOT}/scripts/build-ios-resvgcpp.sh" \
        "${PLATFORM_NAME}" "${ARCH_LIST}" "${OUTPUT}"
    SCRIPT
    :output_files => [resvgcpp_library],
  }

  if respond_to?(:install_modules_dependencies, true)
    install_modules_dependencies(s)
  else
    s.dependency "React-Core"
    s.dependency "React-jsi"
  end
end
