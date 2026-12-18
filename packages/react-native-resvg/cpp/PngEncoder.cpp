#include "PngEncoder.h"

#include <cstring>
#include <iterator>
#include <stdexcept>
#include <zlib.h>

namespace rabby_resvg {
namespace {

void appendU32(std::vector<uint8_t>& output, uint32_t value) {
  output.push_back(static_cast<uint8_t>((value >> 24) & 0xff));
  output.push_back(static_cast<uint8_t>((value >> 16) & 0xff));
  output.push_back(static_cast<uint8_t>((value >> 8) & 0xff));
  output.push_back(static_cast<uint8_t>(value & 0xff));
}

void appendChunk(
    std::vector<uint8_t>& output,
    const char type[4],
    const std::vector<uint8_t>& data) {
  appendU32(output, static_cast<uint32_t>(data.size()));
  const size_t type_offset = output.size();
  output.insert(output.end(), type, type + 4);
  output.insert(output.end(), data.begin(), data.end());

  uLong crc = crc32(0L, Z_NULL, 0);
  crc = crc32(crc, output.data() + type_offset, 4);
  if (!data.empty()) {
    crc = crc32(crc, data.data(), static_cast<uInt>(data.size()));
  }
  appendU32(output, static_cast<uint32_t>(crc));
}

}  // namespace

std::vector<uint8_t> encodePng(
    const std::vector<uint8_t>& rgba,
    uint32_t width,
    uint32_t height) {
  const size_t row_bytes = static_cast<size_t>(width) * 4;
  if (rgba.size() != row_bytes * height) {
    throw std::runtime_error("RGBA buffer has an unexpected size");
  }

  std::vector<uint8_t> scanlines((row_bytes + 1) * height);
  for (uint32_t y = 0; y < height; ++y) {
    const size_t row_offset = static_cast<size_t>(y) * (row_bytes + 1);
    scanlines[row_offset] = 0;  // PNG filter type: None
    std::memcpy(
        scanlines.data() + row_offset + 1,
        rgba.data() + static_cast<size_t>(y) * row_bytes,
        row_bytes);
  }

  uLongf compressed_size = compressBound(static_cast<uLong>(scanlines.size()));
  std::vector<uint8_t> compressed(compressed_size);
  if (compress2(
          compressed.data(),
          &compressed_size,
          scanlines.data(),
          static_cast<uLong>(scanlines.size()),
          Z_BEST_COMPRESSION) != Z_OK) {
    throw std::runtime_error("PNG deflate failed");
  }
  compressed.resize(compressed_size);

  std::vector<uint8_t> ihdr;
  appendU32(ihdr, width);
  appendU32(ihdr, height);
  ihdr.push_back(8);  // bit depth
  ihdr.push_back(6);  // color type: RGBA
  ihdr.push_back(0);  // compression
  ihdr.push_back(0);  // filter
  ihdr.push_back(0);  // interlace

  std::vector<uint8_t> output;
  static constexpr uint8_t kSignature[8] = {
      0x89, 'P', 'N', 'G', 0x0d, 0x0a, 0x1a, 0x0a};
  output.insert(output.end(), std::begin(kSignature), std::end(kSignature));
  appendChunk(output, "IHDR", ihdr);
  appendChunk(output, "IDAT", compressed);
  appendChunk(output, "IEND", {});
  return output;
}

}  // namespace rabby_resvg
