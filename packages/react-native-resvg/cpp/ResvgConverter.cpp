#include "ResvgConverter.h"

#include <algorithm>
#include <cmath>
#include <memory>
#include <set>
#include <stdexcept>
#include <utility>

#include "fontdb/src/lib.hpp"
#include "resvg/src/render.hpp"
#include "stb_image_write.h"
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

void appendPngBytes(void* context, void* data, int size) {
  if (context == nullptr || data == nullptr || size <= 0) return;
  auto* output = static_cast<PngBuffer*>(context);
  const auto* begin = static_cast<const uint8_t*>(data);
  output->bytes.insert(output->bytes.end(), begin, begin + size);
}

std::vector<uint8_t> encodePng(
    const std::vector<uint8_t>& rgba,
    uint32_t width,
    uint32_t height) {
  PngBuffer output;
  if (stbi_write_png_to_func(
          appendPngBytes,
          &output,
          static_cast<int>(width),
          static_cast<int>(height),
          4,
          rgba.data(),
          static_cast<int>(width * 4)) == 0) {
    throw std::runtime_error("PNG encoding failed");
  }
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
