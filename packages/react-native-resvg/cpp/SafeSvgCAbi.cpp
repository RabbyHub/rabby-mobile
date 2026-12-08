#include "SafeSvgCAbi.h"

#include <cstdio>
#include <fstream>
#include <iterator>
#include <optional>
#include <string>
#include <vector>

#include "SafeSvg.h"
#include "Sha256.h"

namespace {

constexpr size_t kMaxInputBytes = 5 * 1024 * 1024;

RabbySafeSvgRenderResult toCResult(const rabby_resvg::SafeSvgRenderResult& result) {
  return RabbySafeSvgRenderResult{
      static_cast<int32_t>(result.error), result.width, result.height};
}

std::optional<std::vector<uint8_t>> readFile(const char* path) {
  std::ifstream input(path, std::ios::binary);
  if (!input) return std::nullopt;
  input.seekg(0, std::ios::end);
  const auto size = input.tellg();
  if (size < 0 || static_cast<uint64_t>(size) > kMaxInputBytes) {
    return std::nullopt;
  }
  input.seekg(0, std::ios::beg);
  std::vector<uint8_t> bytes(static_cast<size_t>(size));
  input.read(reinterpret_cast<char*>(bytes.data()), size);
  if (!input) return std::nullopt;
  return bytes;
}

}  // namespace

extern "C" RabbySafeSvgRenderResult rabby_safe_svg_render_file(
    const char* input_path,
    const char* output_path,
    uint32_t max_edge,
    uint32_t max_pixels) {
  try {
    if (!input_path || !output_path || !*input_path || !*output_path) {
      return {RABBY_SAFE_SVG_INVALID_ARGUMENT, 0, 0};
    }
    auto bytes = readFile(input_path);
    if (!bytes) {
      return {RABBY_SAFE_SVG_INPUT_IO, 0, 0};
    }
    const auto rendered = rabby_resvg::renderSafeSvgToPng(
        std::string_view(
            reinterpret_cast<const char*>(bytes->data()), bytes->size()),
        max_edge,
        max_pixels);
    if (rendered.error != rabby_resvg::SafeSvgError::Ok) {
      return toCResult(rendered);
    }
    std::ofstream output(output_path, std::ios::binary);
    if (!output) {
      return {RABBY_SAFE_SVG_ENCODE_FAILED, 0, 0};
    }
    output.write(
        reinterpret_cast<const char*>(rendered.png.data()),
        static_cast<std::streamsize>(rendered.png.size()));
    if (!output) {
      return {RABBY_SAFE_SVG_ENCODE_FAILED, 0, 0};
    }
    return toCResult(rendered);
  } catch (...) {
    return {RABBY_SAFE_SVG_PANIC, 0, 0};
  }
}

extern "C" int32_t rabby_safe_svg_sha256(
    const uint8_t* data,
    size_t data_len,
    char* output_hex,
    size_t output_hex_len) {
  try {
    if (!data || !output_hex || output_hex_len < 65) {
      return RABBY_SAFE_SVG_INVALID_ARGUMENT;
    }
    const auto hex = rabby_resvg::sha256Hex(
        std::span<const uint8_t>(data, data_len));
    std::copy(hex.begin(), hex.end(), output_hex);
    output_hex[hex.size()] = '\0';
    return RABBY_SAFE_SVG_OK;
  } catch (...) {
    return RABBY_SAFE_SVG_PANIC;
  }
}
