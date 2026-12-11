#include <cstdint>
#include <fstream>
#include <iostream>
#include <iterator>
#include <stdexcept>
#include <string>
#include <vector>

#include "ResvgConverter.h"

namespace {

constexpr const char* kSvg =
    "<svg xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"0 0 100 50\">"
    "<defs><linearGradient id=\"g\"><stop stop-color=\"#fff\"/>"
    "<stop offset=\"1\" stop-color=\"#000\"/></linearGradient></defs>"
    "<rect width=\"100\" height=\"50\" fill=\"url(#g)\"/></svg>";

constexpr const char* kTextSvg =
    "<svg xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"0 0 350 100\">"
    "<rect width=\"100%\" height=\"100%\" fill=\"#fff\"/>"
    "<text x=\"10\" y=\"60\" fill=\"#000\" font-size=\"50\">"
    "token 1398</text></svg>";

std::vector<uint8_t> readFile(const std::string& path) {
  std::ifstream input(path, std::ios::binary);
  if (!input) throw std::runtime_error("cannot open input file");
  return {
      std::istreambuf_iterator<char>(input),
      std::istreambuf_iterator<char>()};
}

void writeFile(const std::string& path, const std::vector<uint8_t>& bytes) {
  std::ofstream output(path, std::ios::binary);
  if (!output) throw std::runtime_error("cannot open output file");
  output.write(
      reinterpret_cast<const char*>(bytes.data()),
      static_cast<std::streamsize>(bytes.size()));
  if (!output) throw std::runtime_error("cannot write output file");
}

}  // namespace

int main(int argc, char** argv) {
  const std::string output =
      argc > 1 ? argv[1] : "rabby-resvg-host-smoke.png";
  const std::string font_path = argc > 2 ? argv[2] : "";
  try {
    rabby_resvg::Converter converter(
        std::nullopt,
        std::nullopt,
        std::nullopt,
        std::nullopt,
        std::nullopt);
    const bool has_font = !font_path.empty();
    if (has_font) {
      converter.registerFont(readFile(font_path));
    }
    rabby_resvg::RenderOptions options;
    options.width = has_font ? 350.0f : 200.0f;
    options.height = 100.0f;
    const auto png = converter.convert(has_font ? kTextSvg : kSvg, options);
    if (png.size() < 8 || png[1] != 'P' || png[2] != 'N' ||
        png[3] != 'G') {
      throw std::runtime_error("output is not a PNG");
    }
    writeFile(output, png);
    std::cout << "rendered " << png.size() << " bytes\n";
    return 0;
  } catch (const std::exception& error) {
    std::cerr << "resvg host smoke failed: " << error.what() << "\n";
    return 1;
  }
}
