#include "ResvgConverter.h"

#include <algorithm>
#include <cmath>
#include <cstring>
#include <iterator>
#include <memory>
#include <set>
#include <stdexcept>
#include <utility>
#include <zlib.h>

#include "fontdb/src/lib.hpp"
#include "resvg/src/render.hpp"
#include "svgtypes/src/color.hpp"
#include "tiny-skia/src/color.hpp"
#include "tiny-skia/src/pixmap.hpp"
#include "usvg/src/parser/options.hpp"
#include "usvg/src/tree/mod.hpp"

namespace rabby_resvg {
namespace {

struct PngBuffer {
  std::vector<uint8_t> bytes;
};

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

  PngBuffer output;
  static constexpr uint8_t kSignature[8] = {
      0x89, 'P', 'N', 'G', 0x0d, 0x0a, 0x1a, 0x0a};
  output.bytes.insert(
      output.bytes.end(), std::begin(kSignature), std::end(kSignature));
  appendChunk(output.bytes, "IHDR", ihdr);
  appendChunk(output.bytes, "IDAT", compressed);
  appendChunk(output.bytes, "IEND", {});
  return std::move(output.bytes);
}

fontdb::Database buildFontDatabase(
    const std::vector<std::vector<uint8_t>>& fonts,
    const std::optional<std::string>& serif,
    const std::optional<std::string>& sans_serif,
    const std::optional<std::string>& cursive,
    const std::optional<std::string>& fantasy,
    const std::optional<std::string>& monospace) {
  fontdb::Database database;
  for (const auto& font : fonts) {
    database.load_font_data(font);
  }
  if (serif) database.set_serif_family(*serif);
  if (sans_serif) database.set_sans_serif_family(*sans_serif);
  if (cursive) database.set_cursive_family(*cursive);
  if (fantasy) database.set_fantasy_family(*fantasy);
  if (monospace) database.set_monospace_family(*monospace);
  return database;
}

tiny_skia::Color parseBackground(const std::optional<std::string>& value) {
  if (!value) return tiny_skia::Color::TRANSPARENT;
  const auto parsed = svgtypes::color_from_str(*value);
  if (!parsed.is_ok()) return tiny_skia::Color::TRANSPARENT;
  const auto color = parsed.unwrap();
  return tiny_skia::Color::from_rgba8(
      color.red, color.green, color.blue, color.alpha);
}

}  // namespace

Converter::Converter(
    std::optional<std::string> serif_family,
    std::optional<std::string> sans_serif_family,
    std::optional<std::string> cursive_family,
    std::optional<std::string> fantasy_family,
    std::optional<std::string> monospace_family)
    : serif_family_(std::move(serif_family)),
      sans_serif_family_(std::move(sans_serif_family)),
      cursive_family_(std::move(cursive_family)),
      fantasy_family_(std::move(fantasy_family)),
      monospace_family_(std::move(monospace_family)) {}

void Converter::registerFont(std::vector<uint8_t> font) {
  fonts_.push_back(std::move(font));
}

std::vector<std::string> Converter::listFonts() const {
  const auto database = buildFontDatabase(
      fonts_,
      std::nullopt,
      std::nullopt,
      std::nullopt,
      std::nullopt,
      std::nullopt);
  std::set<std::string> families;
  for (const auto* face : database.faces()) {
    for (const auto& family : face->families) {
      if (!family.first.empty()) families.insert(family.first);
    }
  }
  return {families.begin(), families.end()};
}

std::vector<uint8_t> Converter::convert(
    std::string_view svg,
    const RenderOptions& options) const {
  auto database = buildFontDatabase(
      fonts_,
      serif_family_,
      sans_serif_family_,
      cursive_family_,
      fantasy_family_,
      monospace_family_);

  std::string default_font_family = "sans-serif";
  const auto faces = database.faces();
  if (!faces.empty() && !faces.front()->families.empty()) {
    default_font_family = faces.front()->families.front().first;
  }

  usvg::Options usvg_options;
  usvg_options.font_family = default_font_family;
  usvg_options.default_size = *tiny_skia_path::Size::from_wh(
      options.width.value_or(100.0f),
      options.height.value_or(100.0f));
  usvg_options.fontdb =
      std::make_shared<fontdb::Database>(std::move(database));

  usvg::ErrorKind error_kind;
  auto tree = usvg::Tree::from_str(svg, usvg_options, &error_kind);
  if (!tree) {
    throw std::runtime_error("SVG parse failed");
  }

  const auto svg_size = tree->size;
  uint32_t pixel_width = 0;
  uint32_t pixel_height = 0;
  if (options.width && options.height) {
    pixel_width = static_cast<uint32_t>(std::round(*options.width));
    pixel_height = static_cast<uint32_t>(std::round(*options.height));
  } else if (options.width) {
    pixel_width = static_cast<uint32_t>(std::round(*options.width));
    pixel_height = static_cast<uint32_t>(
        svg_size.height() * (*options.width / svg_size.width()));
  } else if (options.height) {
    pixel_width = static_cast<uint32_t>(
        svg_size.width() * (*options.height / svg_size.height()));
    pixel_height = static_cast<uint32_t>(std::round(*options.height));
  } else {
    const float scale = options.scale.value_or(1.0f);
    pixel_width =
        static_cast<uint32_t>(std::round(svg_size.width() * scale));
    pixel_height =
        static_cast<uint32_t>(std::round(svg_size.height() * scale));
  }

  auto pixmap = tiny_skia::Pixmap::new_(pixel_width, pixel_height);
  if (!pixmap) {
    throw std::runtime_error("Cannot create pixmap with the requested size");
  }
  pixmap->fill(parseBackground(options.background));

  const auto original = tree->size.to_int_size();
  auto target_size = tiny_skia::IntSize::from_wh(pixel_width, pixel_height);
  const auto scaled = target_size
      ? original.scale_to(*target_size)
      : original;
  const auto transform = tiny_skia::Transform::from_scale(
      static_cast<float>(scaled.width()) /
          static_cast<float>(original.width()),
      static_cast<float>(scaled.height()) /
          static_cast<float>(original.height()));

  auto pixmap_mut = pixmap->as_mut();
  resvg::render(*tree, transform, pixmap_mut);
  return encodePng(pixmap->take_demultiplied(), pixel_width, pixel_height);
}

}  // namespace rabby_resvg
