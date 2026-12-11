#include <cassert>
#include <cstdint>
#include <cstring>
#include <iostream>
#include <string>
#include <vector>

#include "SafeSvg.h"
#include "SafeSvgCAbi.h"

namespace {

using rabby_resvg::SafeSvgError;
using rabby_resvg::renderSafeSvgToPng;

void expectError(
    std::string_view svg,
    uint32_t max_edge,
    uint32_t max_pixels,
    SafeSvgError expected) {
  const auto result = renderSafeSvgToPng(svg, max_edge, max_pixels);
  if (result.error != expected) {
    std::cerr << "unexpected error " << static_cast<int>(result.error)
              << ", expected " << static_cast<int>(expected) << "\n";
    std::abort();
  }
}

void expectPng(std::string_view svg, uint32_t max_edge, uint32_t max_pixels) {
  const auto result = renderSafeSvgToPng(svg, max_edge, max_pixels);
  assert(result.error == SafeSvgError::Ok);
  assert(result.png.size() >= 8);
  assert(result.png[0] == 0x89 && result.png[1] == 'P' &&
         result.png[2] == 'N' && result.png[3] == 'G');
}

constexpr std::string_view kSafeSvg =
    R"SVG(<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 50"><defs><linearGradient id="g"><stop stop-color="#fff"/><stop offset="1" stop-color="#000"/></linearGradient></defs><rect width="100" height="50" fill="url(#g)"/></svg>)SVG";

constexpr std::string_view kEmbeddedPng =
    R"SVG(<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 240"><image width="240" height="240" href="data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAPAAAADwBAMAAADMe/ShAAAAG1BMVEUAAACui2FjhZb/9o5ZWVmGWB5fHQmnfEcAQP8C9EmFAAABQElEQVR42u3by23DMBAFQLWQFtyCWkgLaSEtpIWUHUgHC1isGZJY00Ay7yaR4OzpQfJnu70oGxgMBoPBYDAYDAaD/x68HwmX4R4YDAa/Gs6O3pNkY4HBYPBKeH+UjlUwGAxeDg9J48OAwWBwLTzEdQzTXZlgMBg8A+91GXvYA4PB4Gm4Y4S3JOMjgMFgcC3c5jL9utf7TQEYDAaXwUNFmc2xHZmoTDAYDJ6Gg34ec536cU/Qr4UMnuhqMBgM7ofD7gCfl19HAnwtgMFg8HI4q8ygt1P5sAcGg8HTr6mTcPtn/GAwGFwGh93tD9iyiTpMMBgMfhY8VJnb7wGDweCnwqHxMvjznnP1/VG+j4DBYPAiOG5s9mZlZYLBYHA9nI2QHT37tyMwGAyuh7OOvA0HDAaDl8OTRQkGg8FgMBj8L+Efqp8TFlZDe5MAAAAASUVORK5CYII="/></svg>)SVG";

}  // namespace

int main() {
  expectPng(kSafeSvg, 256, 1'000'000);
  {
    const auto result = renderSafeSvgToPng(kSafeSvg, 256, 1'000'000);
    assert(result.width == 256 && result.height == 128);
  }

  expectPng(
      R"SVG(<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><defs><linearGradient id="g"><stop stop-color="#fff"/></linearGradient></defs><rect width="10" height="10" style="fill:url(#g);stroke:#000"/></svg>)SVG",
      64,
      100'000);

  expectError(
      R"SVG(<svg xmlns="http://www.w3.org/2000/svg"><style>rect { fill: url(https://example.com/a.svg); }</style><rect width="1" height="1"/></svg>)SVG",
      64,
      100'000,
      SafeSvgError::UnsafeContent);
  expectError(
      R"SVG(<svg xmlns="http://www.w3.org/2000/svg"><style>@import "theme.css"; rect { fill: red; }</style><rect width="1" height="1"/></svg>)SVG",
      64,
      100'000,
      SafeSvgError::UnsafeContent);
  expectError(
      R"SVG(<svg xmlns="http://www.w3.org/2000/svg"><style>.x { fill: u\72l(https://example.com/a.svg); }</style><rect class="x" width="1" height="1"/></svg>)SVG",
      64,
      100'000,
      SafeSvgError::UnsafeContent);

  for (const auto svg : {
           R"SVG(<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>)SVG",
           R"SVG(<svg xmlns="http://www.w3.org/2000/svg"><image href="https://example.com/a.png"/></svg>)SVG",
           R"SVG(<svg xmlns="http://www.w3.org/2000/svg"><rect onclick="run()" width="1" height="1"/></svg>)SVG",
           R"SVG(<!DOCTYPE svg [<!ENTITY xxe SYSTEM "file:///etc/passwd">]><svg xmlns="http://www.w3.org/2000/svg"/>)SVG",
       }) {
    expectError(svg, 256, 1'000'000, SafeSvgError::UnsafeContent);
  }

  expectPng(kEmbeddedPng, 64, 100'000);
  for (const auto svg : {
           R"SVG(<svg xmlns="http://www.w3.org/2000/svg"><image href="https://example.com/a.png"/></svg>)SVG",
           R"SVG(<svg xmlns="http://www.w3.org/2000/svg"><image href="data:image/svg+xml;base64,PHN2Zy8+"/></svg>)SVG",
           R"SVG(<svg xmlns="http://www.w3.org/2000/svg"><image href="data:image/png;base64,not-base64"/></svg>)SVG",
       }) {
    expectError(svg, 64, 100'000, SafeSvgError::UnsafeContent);
  }

  expectError("<svg><", 256, 1'000'000, SafeSvgError::ParseFailed);

  expectPng(
      R"SVG(<svg xmlns="http://www.w3.org/2000/svg" preserveAspectRatio="xMinYMin meet" viewBox="0 0 350 350"><style>.base { fill: black; font-family: Impact; font-size: 50px; }</style><rect width="100%" height="100%" fill="#E8D33E"/><text x="10" y="60" class="base">token 1398</text><text x="10" y="150" class="base">balanceOf 15721239218291655</text><text x="10" y="230" class="base">locked_end 1680739200</text><text x="10" y="310" class="base">value 4000000000000000000</text></svg>)SVG",
      350,
      350 * 350);
  expectError(
      R"SVG(<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20"><text x="1" y="10">🙂</text></svg>)SVG",
      64,
      100'000,
      SafeSvgError::UnsupportedContent);
  expectError(
      R"SVG(<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20"><path id="p" d="M0 10h20"/><text><textPath href="#p">NFT</textPath></text></svg>)SVG",
      64,
      100'000,
      SafeSvgError::UnsupportedContent);
  expectError(
      R"SVG(<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10000 10000"><rect width="10000" height="10000"/></svg>)SVG",
      1,
      1'000'000,
      SafeSvgError::InvalidArgument);
  {
    const auto result = renderSafeSvgToPng(
        R"SVG(<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10000 10000"><rect width="10000" height="10000"/></svg>)SVG",
        4096,
        1'000'000);
    assert(result.error == SafeSvgError::Ok);
    assert(result.width <= 1000 && result.height <= 1000);
    assert(static_cast<uint64_t>(result.width) * result.height <= 1'000'000);
  }

  {
    char hex[65] = {};
    const std::string_view input = "abc";
    const int32_t status = rabby_safe_svg_sha256(
        reinterpret_cast<const uint8_t*>(input.data()),
        input.size(),
        hex,
        sizeof(hex));
    assert(status == RABBY_SAFE_SVG_OK);
    assert(std::strcmp(
               hex,
               "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad") == 0);
  }

  {
    // The pinned roxmltree parser recurses per nested element; the budget
    // preflight must reject this before the parser can exhaust the stack.
    std::string deep = R"SVG(<svg xmlns="http://www.w3.org/2000/svg">)SVG";
    for (size_t i = 0; i < 4096; ++i) deep += "<g>";
    for (size_t i = 0; i < 4096; ++i) deep += "</g>";
    deep += "</svg>";
    expectError(deep, 64, 100'000, SafeSvgError::UnsafeContent);
  }
  {
    std::string wide = R"SVG(<svg xmlns="http://www.w3.org/2000/svg">)SVG";
    for (size_t i = 0; i < 10'001; ++i) wide += "<g/>";
    wide += "</svg>";
    expectError(wide, 64, 100'000, SafeSvgError::UnsafeContent);
  }

  std::cout << "safe SVG tests passed\n";
  return 0;
}
