#pragma once

#include <cstdint>
#include <string_view>
#include <vector>

namespace rabby_resvg {

enum class SafeSvgError : int32_t {
  Ok = 0,
  InvalidArgument = 1,
  InputIo = 2,
  InputTooLarge = 3,
  UnsafeContent = 4,
  ParseFailed = 5,
  InvalidSize = 6,
  PixelLimit = 7,
  EncodeFailed = 8,
  Panic = 9,
  UnsupportedContent = 10,
};

struct SafeSvgRenderResult {
  SafeSvgError error = SafeSvgError::Panic;
  uint32_t width = 0;
  uint32_t height = 0;
  std::vector<uint8_t> png;
};

SafeSvgRenderResult renderSafeSvgToPng(
    std::string_view svg,
    uint32_t max_edge,
    uint32_t max_pixels);

}  // namespace rabby_resvg
