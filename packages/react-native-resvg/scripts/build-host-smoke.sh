#!/usr/bin/env bash

set -euo pipefail

PACKAGE_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
BUILD_DIR="${PACKAGE_DIR}/build/host-smoke"
OUTPUT="${1:-${PACKAGE_DIR}/build/host-smoke/out.png}"

bash "${PACKAGE_DIR}/scripts/fetch-third-party.sh"

cmake -S "${PACKAGE_DIR}/tools" -B "${BUILD_DIR}" \
  -DCMAKE_BUILD_TYPE=Release
cmake --build "${BUILD_DIR}" -j"$(sysctl -n hw.ncpu)"

"${BUILD_DIR}/rabby-resvg-host-smoke" "${OUTPUT}"
echo "[resvg] host smoke output: ${OUTPUT}"
