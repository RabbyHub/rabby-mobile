#include <cstdint>
#include <cstdlib>
#include <iostream>

#include "SafeSvgCAbi.h"

int main(int argc, char** argv) {
  if (argc != 5) {
    std::cerr << "usage: " << argv[0]
              << " <input.svg> <output.png> <max_edge> <max_pixels>\n";
    return 2;
  }
  const auto max_edge = static_cast<uint32_t>(std::strtoul(argv[3], nullptr, 10));
  const auto max_pixels =
      static_cast<uint32_t>(std::strtoul(argv[4], nullptr, 10));
  const auto result =
      rabby_safe_svg_render_file(argv[1], argv[2], max_edge, max_pixels);
  if (result.code != RABBY_SAFE_SVG_OK) {
    std::cerr << "render failed: " << result.code << "\n";
    return 1;
  }
  std::cout << result.width << "x" << result.height << "\n";
  return 0;
}
