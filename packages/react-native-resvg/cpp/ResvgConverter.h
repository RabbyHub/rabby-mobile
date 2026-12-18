#pragma once

#include <cstdint>
#include <optional>
#include <string>
#include <string_view>
#include <vector>

namespace rabby_resvg {

struct RenderOptions {
  std::optional<float> scale;
  std::optional<float> width;
  std::optional<float> height;
  std::optional<std::string> background;
};

class Converter {
 public:
  Converter(
      std::optional<std::string> serif_family,
      std::optional<std::string> sans_serif_family,
      std::optional<std::string> cursive_family,
      std::optional<std::string> fantasy_family,
      std::optional<std::string> monospace_family);

  void registerFont(std::vector<uint8_t> font);
  std::vector<std::string> listFonts() const;
  std::vector<uint8_t> convert(
      std::string_view svg,
      const RenderOptions& options) const;

 private:
  std::vector<std::vector<uint8_t>> fonts_;
  std::optional<std::string> serif_family_;
  std::optional<std::string> sans_serif_family_;
  std::optional<std::string> cursive_family_;
  std::optional<std::string> fantasy_family_;
  std::optional<std::string> monospace_family_;
};

}  // namespace rabby_resvg
