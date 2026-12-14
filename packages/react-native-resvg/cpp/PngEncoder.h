#pragma once

#include <cstdint>
#include <vector>

namespace rabby_resvg {

std::vector<uint8_t> encodePng(
    const std::vector<uint8_t>& rgba,
    uint32_t width,
    uint32_t height);

}  // namespace rabby_resvg
