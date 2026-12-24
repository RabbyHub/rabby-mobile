#include "SafeSvg.h"

#include <algorithm>
#include <chrono>
#include <cmath>
#include <memory>
#include <mutex>
#include <optional>
#include <stdexcept>
#include <string>
#include <string_view>

#include "BasicFontData.h"
#include "PngEncoder.h"
#include "data-url/src/lib.hpp"
#include "fontdb/src/lib.hpp"
#include "read-fonts/src/font.hpp"
#include "resvg/src/render.hpp"
#include "roxmltree/src/lib.hpp"
#include "skrifa/src/charmap.hpp"
#include "tiny-skia/src/pixmap.hpp"
#include "usvg/src/parser/mod.hpp"
#include "usvg/src/parser/options.hpp"
#include "usvg/src/text/mod.hpp"
#include "usvg/src/tree/mod.hpp"

#if defined(__ANDROID__)
#include <android/log.h>
#endif

namespace rabby_resvg {
namespace {

using PerfClock = std::chrono::steady_clock;

int64_t elapsedUs(PerfClock::time_point start, PerfClock::time_point end) {
  return std::chrono::duration_cast<std::chrono::microseconds>(end - start)
      .count();
}

void logPerfTiming(
    int64_t profile_us,
    int64_t parse_us,
    int64_t render_us,
    int64_t encode_us,
    uint32_t width,
    uint32_t height,
    size_t png_bytes,
    int error) {
#if defined(__ANDROID__)
  __android_log_print(
      ANDROID_LOG_INFO,
      "ResvgPerf",
      "profile=%lld parse=%lld render=%lld encode=%lld w=%u h=%u png=%zu err=%d",
      static_cast<long long>(profile_us),
      static_cast<long long>(parse_us),
      static_cast<long long>(render_us),
      static_cast<long long>(encode_us),
      width,
      height,
      png_bytes,
      error);
#else
  (void)profile_us;
  (void)parse_us;
  (void)render_us;
  (void)encode_us;
  (void)width;
  (void)height;
  (void)png_bytes;
  (void)error;
#endif
}

constexpr size_t kMaxInputBytes = 5 * 1024 * 1024;
constexpr size_t kMaxXmlNodes = 10'000;
constexpr size_t kMaxXmlDepth = 64;
constexpr size_t kMaxAttributes = 50'000;
constexpr size_t kMaxAttributeValueBytes = 64 * 1024;
constexpr size_t kMaxStylesheetBytes = 64 * 1024;
constexpr size_t kMaxTextCharacters = 16 * 1024;
constexpr size_t kMaxEmbeddedPngBytes = 4 * 1024 * 1024;
constexpr uint64_t kMaxEmbeddedPngPixels = 4 * 1024 * 1024;
constexpr uint64_t kMaxTotalEmbeddedPngPixels = 16 * 1024 * 1024;
constexpr uint32_t kMinMaxEdge = 16;
constexpr uint32_t kMaxMaxEdge = 4096;
constexpr uint32_t kMaxAllowedPixels = 16 * 1024 * 1024;
constexpr const char* kBundledFontFamily = "Basic";

bool asciiSpace(char c) {
  return c == ' ' || c == '\t' || c == '\n' || c == '\r' ||
      c == '\f' || c == '\v';
}

std::string_view trimAscii(std::string_view value) {
  while (!value.empty() && asciiSpace(value.front())) {
    value.remove_prefix(1);
  }
  while (!value.empty() && asciiSpace(value.back())) {
    value.remove_suffix(1);
  }
  return value;
}

bool equalsAsciiCaseInsensitive(std::string_view left, std::string_view right) {
  if (left.size() != right.size()) return false;
  for (size_t i = 0; i < left.size(); ++i) {
    char a = left[i];
    char b = right[i];
    if (a >= 'A' && a <= 'Z') a = static_cast<char>(a - 'A' + 'a');
    if (b >= 'A' && b <= 'Z') b = static_cast<char>(b - 'A' + 'a');
    if (a != b) return false;
  }
  return true;
}

bool containsAsciiCaseInsensitive(std::string_view haystack, std::string_view needle) {
  if (needle.size() > haystack.size()) return false;
  for (size_t i = 0; i + needle.size() <= haystack.size(); ++i) {
    if (equalsAsciiCaseInsensitive(haystack.substr(i, needle.size()), needle)) {
      return true;
    }
  }
  return false;
}

bool startsWithAsciiCaseInsensitive(std::string_view value, std::string_view prefix) {
  return value.size() >= prefix.size() &&
      equalsAsciiCaseInsensitive(value.substr(0, prefix.size()), prefix);
}

bool isLocalUrlReference(std::string_view value) {
  value = trimAscii(value);
  if (!startsWithAsciiCaseInsensitive(value, "url(") || value.back() != ')') {
    return false;
  }
  auto reference = trimAscii(value.substr(4, value.size() - 5));
  while (!reference.empty() &&
         (reference.front() == '\'' || reference.front() == '"')) {
    reference.remove_prefix(1);
  }
  while (!reference.empty() &&
         (reference.back() == '\'' || reference.back() == '"')) {
    reference.remove_suffix(1);
  }
  return reference.size() > 1 && reference.front() == '#';
}

bool containsNonLocalUrlReference(std::string_view value) {
  size_t offset = 0;
  while (offset + 4 <= value.size()) {
    size_t relative = std::string_view::npos;
    for (size_t i = offset; i + 4 <= value.size(); ++i) {
      if (equalsAsciiCaseInsensitive(value.substr(i, 4), "url(")) {
        relative = i;
        break;
      }
    }
    if (relative == std::string_view::npos) return false;
    const size_t close = value.find(')', relative + 4);
    if (close == std::string_view::npos) return true;
    const size_t end = close + 1;
    if (!isLocalUrlReference(value.substr(relative, end - relative))) {
      return true;
    }
    offset = end;
  }
  return false;
}

bool validateCssFragment(std::string_view value) {
  return value.find('\\') == std::string_view::npos &&
      value.find('@') == std::string_view::npos &&
      !containsAsciiCaseInsensitive(value, "expression(") &&
      !containsNonLocalUrlReference(value) &&
      !containsAsciiCaseInsensitive(value, "javascript:") &&
      !containsAsciiCaseInsensitive(value, "file:") &&
      !containsAsciiCaseInsensitive(value, "data:") &&
      !containsAsciiCaseInsensitive(value, "http:") &&
      !containsAsciiCaseInsensitive(value, "https:");
}

struct FontContext {
  std::shared_ptr<fontdb::Database> database;
  std::optional<skrifa::charmap::Charmap> charmap;
};

const FontContext& bundledFont() {
  static const FontContext context = [] {
    FontContext result;
    result.database = std::make_shared<fontdb::Database>();
    result.database->load_font_data(std::vector<uint8_t>(
        kRabbyBasicFont, kRabbyBasicFont + kRabbyBasicFontSize));
    result.database->set_serif_family(kBundledFontFamily);
    result.database->set_sans_serif_family(kBundledFontFamily);
    result.database->set_cursive_family(kBundledFontFamily);
    result.database->set_fantasy_family(kBundledFontFamily);
    result.database->set_monospace_family(kBundledFontFamily);

    read_fonts::FontData data(std::span<const uint8_t>(
        kRabbyBasicFont, kRabbyBasicFontSize));
    if (const auto font = read_fonts::FontRef::new_(data)) {
      result.charmap = skrifa::charmap::Charmap::new_(*font);
    }
    return result;
  }();
  return context;
}

bool fontHasCharacter(uint32_t codepoint) {
  const auto& font = bundledFont();
  if (!font.charmap) return false;
  return font.charmap->map(codepoint).has_value();
}

std::optional<uint32_t> nextUtf8(std::string_view value, size_t* offset) {
  if (*offset >= value.size()) return std::nullopt;
  const auto first = static_cast<uint8_t>(value[*offset]);
  if (first < 0x80) {
    *offset += 1;
    return first;
  }
  size_t length = 0;
  uint32_t codepoint = 0;
  if ((first & 0xE0) == 0xC0) {
    length = 2;
    codepoint = first & 0x1F;
  } else if ((first & 0xF0) == 0xE0) {
    length = 3;
    codepoint = first & 0x0F;
  } else if ((first & 0xF8) == 0xF0) {
    length = 4;
    codepoint = first & 0x07;
  } else {
    return std::nullopt;
  }
  if (*offset + length > value.size()) return std::nullopt;
  for (size_t i = 1; i < length; ++i) {
    const auto byte = static_cast<uint8_t>(value[*offset + i]);
    if ((byte & 0xC0) != 0x80) return std::nullopt;
    codepoint = (codepoint << 6) | (byte & 0x3F);
  }
  *offset += length;
  return codepoint;
}

std::optional<std::pair<uint32_t, uint32_t>> embeddedPngDimensions(
    const std::vector<uint8_t>& data) {
  static constexpr uint8_t kSignature[8] = {
      0x89, 'P', 'N', 'G', 0x0d, 0x0a, 0x1a, 0x0a};
  if (data.size() < 24 || data.size() > kMaxEmbeddedPngBytes ||
      !std::equal(std::begin(kSignature), std::end(kSignature), data.begin()) ||
      data[8] != 0x00 || data[9] != 0x00 || data[10] != 0x00 ||
      data[11] != 0x0d || data[12] != 'I' || data[13] != 'H' ||
      data[14] != 'D' || data[15] != 'R') {
    return std::nullopt;
  }
  const uint32_t width = (static_cast<uint32_t>(data[16]) << 24) |
      (static_cast<uint32_t>(data[17]) << 16) |
      (static_cast<uint32_t>(data[18]) << 8) | data[19];
  const uint32_t height = (static_cast<uint32_t>(data[20]) << 24) |
      (static_cast<uint32_t>(data[21]) << 16) |
      (static_cast<uint32_t>(data[22]) << 8) | data[23];
  const uint64_t pixels = static_cast<uint64_t>(width) * height;
  if (width == 0 || height == 0 || width > kMaxMaxEdge ||
      height > kMaxMaxEdge || pixels > kMaxEmbeddedPngPixels) {
    return std::nullopt;
  }
  return std::pair<uint32_t, uint32_t>{width, height};
}

std::optional<uint64_t> validateEmbeddedPngHref(std::string_view value) {
  constexpr std::string_view kPrefix = "data:image/png;base64,";
  if (value.size() <= kPrefix.size() || value.substr(0, kPrefix.size()) != kPrefix) {
    return std::nullopt;
  }
  auto data_url = data_url::DataUrl::process(value);
  if (!data_url || !data_url->mime_type.matches("image", "png") ||
      !data_url->base64) {
    return std::nullopt;
  }
  auto decoded = data_url->decode_to_vec();
  if (!decoded) return std::nullopt;
  auto dimensions = embeddedPngDimensions(decoded->first);
  if (!dimensions) return std::nullopt;
  return static_cast<uint64_t>(dimensions->first) * dimensions->second;
}

// The pinned roxmltree parser recurses for every nested element
// (`parse_element -> parse_children -> parse_element`), so a deeply nested
// document can exhaust the native stack before the post-parse limits run and
// `catch (...)` cannot recover from that. Walk the raw bytes first and reject
// anything over the depth/node/attribute budgets before the parser is entered.
SafeSvgError validateXmlBudgets(std::string_view svg) {
  size_t depth = 0;
  size_t nodes = 0;
  size_t attributes = 0;
  size_t offset = 0;
  const size_t size = svg.size();

  while (offset < size) {
    if (svg[offset] != '<') {
      ++offset;
      continue;
    }

    if (svg.compare(offset, 4, "<!--") == 0) {
      const size_t end = svg.find("-->", offset + 4);
      if (end == std::string_view::npos) return SafeSvgError::ParseFailed;
      offset = end + 3;
      continue;
    }
    if (svg.compare(offset, 9, "<![CDATA[") == 0) {
      const size_t end = svg.find("]]>", offset + 9);
      if (end == std::string_view::npos) return SafeSvgError::ParseFailed;
      offset = end + 3;
      continue;
    }
    if (svg.compare(offset, 2, "<?") == 0) {
      // XML declarations and other processing instructions never nest; the
      // post-parse policy check still rejects PIs.
      const size_t end = svg.find("?>", offset + 2);
      if (end == std::string_view::npos) return SafeSvgError::ParseFailed;
      offset = end + 2;
      continue;
    }
    if (svg.compare(offset, 2, "<!") == 0) {
      return SafeSvgError::UnsafeContent;
    }
    if (svg.compare(offset, 2, "</") == 0) {
      const size_t end = svg.find('>', offset + 2);
      if (end == std::string_view::npos) return SafeSvgError::ParseFailed;
      if (depth == 0) return SafeSvgError::ParseFailed;
      --depth;
      offset = end + 1;
      continue;
    }

    ++nodes;
    if (nodes > kMaxXmlNodes) return SafeSvgError::UnsafeContent;
    ++depth;
    if (depth > kMaxXmlDepth) return SafeSvgError::UnsafeContent;

    size_t cursor = offset + 1;
    while (cursor < size && !asciiSpace(svg[cursor]) &&
           svg[cursor] != '/' && svg[cursor] != '>') {
      ++cursor;
    }

    bool closed = false;
    while (cursor < size) {
      while (cursor < size && asciiSpace(svg[cursor])) ++cursor;
      if (cursor >= size) return SafeSvgError::ParseFailed;
      if (svg[cursor] == '>') {
        ++cursor;
        closed = true;
        break;
      }
      if (svg[cursor] == '/') {
        if (cursor + 1 >= size || svg[cursor + 1] != '>') {
          return SafeSvgError::ParseFailed;
        }
        if (depth == 0) return SafeSvgError::ParseFailed;
        --depth;
        cursor += 2;
        closed = true;
        break;
      }

      const size_t name_start = cursor;
      while (cursor < size && !asciiSpace(svg[cursor]) &&
             svg[cursor] != '=' && svg[cursor] != '/' &&
             svg[cursor] != '>') {
        ++cursor;
      }
      if (cursor == name_start) return SafeSvgError::ParseFailed;
      while (cursor < size && asciiSpace(svg[cursor])) ++cursor;
      if (cursor >= size || svg[cursor] != '=') {
        // Attribute without a value; the parser rejects it after preflight.
        continue;
      }

      ++cursor;
      while (cursor < size && asciiSpace(svg[cursor])) ++cursor;
      ++attributes;
      if (attributes > kMaxAttributes) return SafeSvgError::UnsafeContent;
      if (cursor >= size) return SafeSvgError::ParseFailed;

      size_t value_start = cursor;
      if (svg[cursor] == '"' || svg[cursor] == '\'') {
        const char quote = svg[cursor++];
        value_start = cursor;
        while (cursor < size && svg[cursor] != quote) ++cursor;
        if (cursor >= size) return SafeSvgError::ParseFailed;
      } else {
        while (cursor < size && !asciiSpace(svg[cursor]) &&
               svg[cursor] != '>') {
          ++cursor;
        }
        if (cursor == value_start) return SafeSvgError::ParseFailed;
        if (cursor >= size) return SafeSvgError::ParseFailed;
      }
      if (cursor - value_start > kMaxAttributeValueBytes) {
        return SafeSvgError::UnsafeContent;
      }
      if (svg[cursor] == '"' || svg[cursor] == '\'') ++cursor;
    }
    if (!closed) return SafeSvgError::ParseFailed;
    offset = cursor;
  }

  if (depth != 0) return SafeSvgError::ParseFailed;
  return SafeSvgError::Ok;
}

SafeSvgError validateSvgProfile(std::string_view svg) {
  if (svg.size() > kMaxInputBytes) {
    return SafeSvgError::InputTooLarge;
  }
  if (svg.size() >= 2 && static_cast<uint8_t>(svg[0]) == 0x1f &&
      static_cast<uint8_t>(svg[1]) == 0x8b) {
    return SafeSvgError::UnsafeContent;
  }
  if (!usvg::is_valid_utf8(
          reinterpret_cast<const uint8_t*>(svg.data()), svg.size())) {
    return SafeSvgError::ParseFailed;
  }
  if (containsAsciiCaseInsensitive(svg, "<!doctype") ||
      containsAsciiCaseInsensitive(svg, "<!entity") ||
      containsAsciiCaseInsensitive(svg, "<?xml-stylesheet")) {
    return SafeSvgError::UnsafeContent;
  }

  const auto budget_error = validateXmlBudgets(svg);
  if (budget_error != SafeSvgError::Ok) return budget_error;

  roxmltree::ParsingOptions options;
  options.allow_dtd = false;
  roxmltree::Error parse_error;
  auto document = roxmltree::Document::parse(svg, options, &parse_error);
  if (!document) return SafeSvgError::ParseFailed;

  const auto root = document->root_element();
  const auto root_name = root.tag_name();
  if (!root_name || root_name->name() != "svg") {
    return SafeSvgError::ParseFailed;
  }

  static constexpr std::string_view kForbiddenElements[] = {
      "script", "foreignObject", "animate", "animateMotion",
      "animateTransform", "set", "audio", "video", "iframe"};
  static constexpr std::string_view kUnsupportedElements[] = {"textPath"};

  size_t node_count = 0;
  size_t attribute_count = 0;
  size_t stylesheet_bytes = 0;
  size_t text_characters = 0;
  uint64_t total_embedded_png_pixels = 0;

  for (const auto node : document->descendants()) {
    ++node_count;
    if (node_count > kMaxXmlNodes) return SafeSvgError::UnsafeContent;
    size_t depth = 0;
    for (auto current = node; !current.is_null(); current = current.parent()) {
      ++depth;
    }
    if (depth > kMaxXmlDepth) return SafeSvgError::UnsafeContent;
    if (node.is_pi()) return SafeSvgError::UnsafeContent;

    if (node.is_text()) {
      bool inside_text = false;
      for (auto current = node.parent(); !current.is_null(); current = current.parent()) {
        if (current.is_element()) {
          const auto name = current.tag_name();
          if (name && (name->name() == "text" || name->name() == "tspan")) {
            inside_text = true;
            break;
          }
        }
      }
      if (inside_text) {
        const auto value = node.text();
        size_t offset = 0;
        while (offset < value.size()) {
          const auto codepoint = nextUtf8(value, &offset);
          if (!codepoint) return SafeSvgError::ParseFailed;
          ++text_characters;
          if (text_characters > kMaxTextCharacters) {
            return SafeSvgError::UnsupportedContent;
          }
          if (*codepoint != ' ' && *codepoint != '\t' &&
              *codepoint != '\n' && *codepoint != '\r' &&
              !fontHasCharacter(*codepoint)) {
            return SafeSvgError::UnsupportedContent;
          }
        }
      }
    }
    if (!node.is_element()) continue;

    const auto element_name = node.tag_name();
    if (!element_name) continue;
    const std::string_view name = element_name->name();
    for (const auto forbidden : kForbiddenElements) {
      if (name == forbidden) return SafeSvgError::UnsafeContent;
    }
    for (const auto unsupported : kUnsupportedElements) {
      if (name == unsupported) return SafeSvgError::UnsupportedContent;
    }

    if (name == "style") {
      for (const auto child : node.children()) {
        if (child.is_element()) return SafeSvgError::UnsafeContent;
      }
      std::string stylesheet;
      for (const auto child : node.children()) {
        if (!child.is_text()) continue;
        const auto text = child.text();
        stylesheet_bytes += text.size();
        if (stylesheet_bytes > kMaxStylesheetBytes) {
          return SafeSvgError::UnsafeContent;
        }
        stylesheet.append(text);
      }
      if (!validateCssFragment(stylesheet)) return SafeSvgError::UnsafeContent;
    }

    size_t href_count = 0;
    for (const auto attribute : node.attributes()) {
      if (attribute.name() == "href") ++href_count;
    }
    if (name == "image" && href_count != 1) return SafeSvgError::UnsafeContent;

    for (const auto attribute : node.attributes()) {
      ++attribute_count;
      if (attribute_count > kMaxAttributes ||
          attribute.value().size() > kMaxAttributeValueBytes) {
        return SafeSvgError::UnsafeContent;
      }
      const auto attribute_name = attribute.name();
      const auto value = trimAscii(attribute.value());
      const bool is_embedded_png =
          name == "image" && attribute_name == "href";
      if (attribute_name.size() >= 2 &&
          (attribute_name[0] == 'o' || attribute_name[0] == 'O') &&
          (attribute_name[1] == 'n' || attribute_name[1] == 'N')) {
        return SafeSvgError::UnsafeContent;
      }
      if (is_embedded_png) {
        const auto pixels = validateEmbeddedPngHref(value);
        if (!pixels) return SafeSvgError::UnsafeContent;
        total_embedded_png_pixels += *pixels;
        if (total_embedded_png_pixels > kMaxTotalEmbeddedPngPixels) {
          return SafeSvgError::UnsafeContent;
        }
      } else if (attribute_name == "href" &&
                 (value.empty() || value.front() != '#')) {
        return SafeSvgError::UnsafeContent;
      }
      if (attribute_name == "style") {
        if (!validateCssFragment(value)) return SafeSvgError::UnsafeContent;
      } else if (containsNonLocalUrlReference(value)) {
        return SafeSvgError::UnsafeContent;
      }
      if (!is_embedded_png &&
          (containsAsciiCaseInsensitive(value, "javascript:") ||
           containsAsciiCaseInsensitive(value, "file:") ||
           containsAsciiCaseInsensitive(value, "data:") ||
           containsAsciiCaseInsensitive(value, "http:") ||
           containsAsciiCaseInsensitive(value, "https:"))) {
        return SafeSvgError::UnsafeContent;
      }
      if (containsAsciiCaseInsensitive(value, "url(")) {
        const bool safe = attribute_name == "style"
            ? !containsNonLocalUrlReference(value)
            : isLocalUrlReference(value);
        if (!safe) return SafeSvgError::UnsafeContent;
      }
    }
  }

  return SafeSvgError::Ok;
}

std::optional<SafeSvgError> mapUsvgError(usvg::ErrorKind error) {
  switch (error) {
    case usvg::ErrorKind::ElementsLimitReached:
      return SafeSvgError::UnsafeContent;
    case usvg::ErrorKind::InvalidSize:
      return SafeSvgError::InvalidSize;
    default:
      return SafeSvgError::ParseFailed;
  }
}

}  // namespace

SafeSvgRenderResult renderSafeSvgToPng(
    std::string_view svg,
    uint32_t max_edge,
    uint32_t max_pixels) {
  SafeSvgRenderResult result;
  const auto perf_start = PerfClock::now();
  try {
    const auto profile_error = validateSvgProfile(svg);
    const auto perf_after_profile = PerfClock::now();
    if (profile_error != SafeSvgError::Ok) {
      result.error = profile_error;
      logPerfTiming(
          elapsedUs(perf_start, perf_after_profile),
          0,
          0,
          0,
          0,
          0,
          0,
          static_cast<int>(result.error));
      return result;
    }
    if (max_edge < kMinMaxEdge || max_edge > kMaxMaxEdge ||
        max_pixels == 0 || max_pixels > kMaxAllowedPixels) {
      result.error = SafeSvgError::InvalidArgument;
      return result;
    }

    const auto& font = bundledFont();
    if (!font.database || !font.charmap || font.database->faces().empty()) {
      result.error = SafeSvgError::UnsupportedContent;
      return result;
    }
    const auto font_id = font.database->faces().front()->id;

    usvg::Options options;
    options.resources_dir = std::nullopt;
    options.font_family = kBundledFontFamily;
    options.fontdb = font.database;
    options.image_href_resolver.resolve_data =
        [](const std::string& mime,
           std::shared_ptr<std::vector<uint8_t>> data,
           const usvg::Options&) -> std::optional<usvg::ImageKind> {
      if (mime != "image/png" || !data || !embeddedPngDimensions(*data)) {
        return std::nullopt;
      }
      return usvg::ImageKind{usvg::ImageKindKind::PNG, std::move(data), nullptr};
    };
    options.image_href_resolver.resolve_string =
        [](std::string_view, const usvg::Options&) -> std::optional<usvg::ImageKind> {
      return std::nullopt;
    };
    options.font_resolver.select_font =
        [font_id](const usvg::Font&, std::shared_ptr<fontdb::Database>&)
        -> std::optional<fontdb::ID> { return font_id; };
    options.font_resolver.select_fallback =
        [](uint32_t, const std::vector<fontdb::ID>&,
           std::shared_ptr<fontdb::Database>&) -> std::optional<fontdb::ID> {
      return std::nullopt;
    };

    usvg::ErrorKind error_kind;
    auto tree = usvg::Tree::from_data(
        reinterpret_cast<const uint8_t*>(svg.data()),
        svg.size(),
        options,
        &error_kind);
    const auto perf_after_parse = PerfClock::now();
    if (!tree) {
      result.error = *mapUsvgError(error_kind);
      logPerfTiming(
          elapsedUs(perf_start, perf_after_profile),
          elapsedUs(perf_after_profile, perf_after_parse),
          0,
          0,
          0,
          0,
          0,
          static_cast<int>(result.error));
      return result;
    }

    const float source_width = tree->size.width();
    const float source_height = tree->size.height();
    if (!std::isfinite(source_width) || !std::isfinite(source_height) ||
        source_width <= 0.0f || source_height <= 0.0f) {
      result.error = SafeSvgError::InvalidSize;
      return result;
    }

    const float requested_scale =
        static_cast<float>(max_edge) / std::max(source_width, source_height);
    if (!std::isfinite(requested_scale) || requested_scale <= 0.0f) {
      result.error = SafeSvgError::InvalidSize;
      return result;
    }

    const uint32_t requested_width = static_cast<uint32_t>(
        std::round(source_width * requested_scale));
    const uint32_t requested_height = static_cast<uint32_t>(
        std::round(source_height * requested_scale));
    const uint64_t requested_pixels =
        static_cast<uint64_t>(requested_width) * requested_height;
    const float final_scale = requested_pixels > max_pixels
        ? requested_scale *
            std::sqrt(static_cast<float>(max_pixels) /
                      static_cast<float>(requested_pixels))
        : requested_scale;

    const uint32_t width = static_cast<uint32_t>(
        std::round(source_width * final_scale));
    const uint32_t height = static_cast<uint32_t>(
        std::round(source_height * final_scale));
    const uint64_t pixels = static_cast<uint64_t>(width) * height;
    if (width == 0 || height == 0 || pixels > max_pixels) {
      result.error = SafeSvgError::PixelLimit;
      return result;
    }

    auto pixmap = tiny_skia::Pixmap::new_(width, height);
    if (!pixmap) {
      result.error = SafeSvgError::PixelLimit;
      return result;
    }
    const auto transform = tiny_skia::Transform::from_scale(final_scale, final_scale);
    auto pixmap_mut = pixmap->as_mut();
    resvg::render(*tree, transform, pixmap_mut);
    const auto perf_after_render = PerfClock::now();
    result.png = encodePng(pixmap->take_demultiplied(), width, height);
    const auto perf_after_encode = PerfClock::now();
    result.width = width;
    result.height = height;
    result.error = SafeSvgError::Ok;
    logPerfTiming(
        elapsedUs(perf_start, perf_after_profile),
        elapsedUs(perf_after_profile, perf_after_parse),
        elapsedUs(perf_after_parse, perf_after_render),
        elapsedUs(perf_after_render, perf_after_encode),
        width,
        height,
        result.png.size(),
        0);
    return result;
  } catch (...) {
    result.error = SafeSvgError::Panic;
    return result;
  }
}

}  // namespace rabby_resvg
