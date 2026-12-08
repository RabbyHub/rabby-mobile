#include "SafeSvgBridge.h"

#if defined(__ANDROID__)
#include <dlfcn.h>
#endif

namespace rabbyfs {

#if defined(__ANDROID__)
namespace {

struct SafeSvgApi {
  using RenderFileFn = decltype(&rabby_safe_svg_render_file);
  using Sha256Fn = decltype(&rabby_safe_svg_sha256);

  RenderFileFn render_file = nullptr;
  Sha256Fn sha256 = nullptr;
};

const SafeSvgApi& api() {
  static const SafeSvgApi loaded = [] {
    SafeSvgApi result;
    void* handle = dlopen("libreact-native-resvg.so", RTLD_NOW | RTLD_GLOBAL);
    if (!handle) return result;
    result.render_file = reinterpret_cast<SafeSvgApi::RenderFileFn>(
        dlsym(handle, "rabby_safe_svg_render_file"));
    result.sha256 = reinterpret_cast<SafeSvgApi::Sha256Fn>(
        dlsym(handle, "rabby_safe_svg_sha256"));
    return result;
  }();
  return loaded;
}

}  // namespace

bool isSafeSvgBridgeAvailable() {
  return api().render_file != nullptr && api().sha256 != nullptr;
}

RabbySafeSvgRenderResult renderSafeSvgFile(
    const char* input_path,
    const char* output_path,
    uint32_t max_edge,
    uint32_t max_pixels) {
  const auto& bridge = api();
  if (!bridge.render_file) {
    return {RABBY_SAFE_SVG_PANIC, 0, 0};
  }
  return bridge.render_file(input_path, output_path, max_edge, max_pixels);
}

int32_t safeSvgSha256(
    const uint8_t* data,
    size_t data_len,
    char* output_hex,
    size_t output_hex_len) {
  const auto& bridge = api();
  if (!bridge.sha256) return RABBY_SAFE_SVG_PANIC;
  return bridge.sha256(data, data_len, output_hex, output_hex_len);
}

#else

bool isSafeSvgBridgeAvailable() {
  return true;
}

RabbySafeSvgRenderResult renderSafeSvgFile(
    const char* input_path,
    const char* output_path,
    uint32_t max_edge,
    uint32_t max_pixels) {
  return rabby_safe_svg_render_file(
      input_path, output_path, max_edge, max_pixels);
}

int32_t safeSvgSha256(
    const uint8_t* data,
    size_t data_len,
    char* output_hex,
    size_t output_hex_len) {
  return rabby_safe_svg_sha256(data, data_len, output_hex, output_hex_len);
}

#endif

}  // namespace rabbyfs
