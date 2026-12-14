#pragma once

#include <array>
#include <cstddef>
#include <cstdint>
#include <span>
#include <string>

namespace rabby_resvg {

std::array<uint8_t, 32> sha256(std::span<const uint8_t> data);
std::string sha256Hex(std::span<const uint8_t> data);

}  // namespace rabby_resvg
