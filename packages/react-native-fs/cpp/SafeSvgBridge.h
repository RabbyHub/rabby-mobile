#pragma once

#include "SafeSvgCAbi.h"

namespace rabbyfs {

bool isSafeSvgBridgeAvailable();

RabbySafeSvgRenderResult renderSafeSvgFile(
    const char* input_path,
    const char* output_path,
    uint32_t max_edge,
    uint32_t max_pixels);

int32_t safeSvgSha256(
    const uint8_t* data,
    size_t data_len,
    char* output_hex,
    size_t output_hex_len);

}  // namespace rabbyfs
