#!/usr/bin/env bash

set -euo pipefail

PLATFORM="${1:-}"
ARCHS="${2:-}"
OUTPUT="${3:-}"

if [[ -z "${PLATFORM}" || -z "${ARCHS}" || -z "${OUTPUT}" ]]; then
  echo "usage: build-ios-resvgcpp.sh <iphoneos|iphonesimulator> <archs> <output>" >&2
  exit 2
fi

PACKAGE_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
RESVGCPP_DIR="${PACKAGE_DIR}/third_party/resvgcpp"
HARFBUZZ_DIR="${PACKAGE_DIR}/third_party/harfbuzz"

if [[ ! -f "${RESVGCPP_DIR}/CMakeLists.txt" || ! -f "${HARFBUZZ_DIR}/CMakeLists.txt" ]]; then
  echo "third_party sources are missing; run scripts/fetch-third-party.sh first" >&2
  exit 1
fi

BUILD_ROOT="$(dirname "${OUTPUT}")/cmake-${PLATFORM}"
mkdir -p "${BUILD_ROOT}" "$(dirname "${OUTPUT}")"

# Xcode exports MACOSX_DEPLOYMENT_TARGET (the host macOS target) into script
# phases. CMake then passes CMAKE_OSX_DEPLOYMENT_TARGET for iOS while clang
# still sees the macOS minimum in the environment, which fails the compiler
# check with "conflicting deployment targets". Keep only the iOS value.
unset MACOSX_DEPLOYMENT_TARGET

ARCHIVE_PATHS=()
for ARCH in ${ARCHS}; do
  ARCH_BUILD="${BUILD_ROOT}/${ARCH}"
  ARCH_ARCHIVE="${BUILD_ROOT}/libresvgcpp-${ARCH}.a"
  rm -f "${ARCH_ARCHIVE}"

  cmake -S "${RESVGCPP_DIR}" -B "${ARCH_BUILD}" \
    -DCMAKE_SYSTEM_NAME=iOS \
    -DCMAKE_OSX_SYSROOT="${PLATFORM}" \
    -DCMAKE_OSX_ARCHITECTURES="${ARCH}" \
    -DCMAKE_OSX_DEPLOYMENT_TARGET="${IPHONEOS_DEPLOYMENT_TARGET:-15.1}" \
    -DCMAKE_BUILD_TYPE=Release \
    -DRESVGCPP_INSTALL=OFF \
    -DRESVGCPP_BUILD_TOOLS=OFF \
    -DRESVGCPP_LIBRARY_TYPE=STATIC \
    -DBUILD_SHARED_LIBS=OFF \
    -DHARFBUZZ_SOURCE_DIR="${HARFBUZZ_DIR}"

  cmake --build "${ARCH_BUILD}" --target resvgcpp -j"$(sysctl -n hw.ncpu)"

  LIBRARIES=()
  while IFS= read -r library; do
    LIBRARIES+=("${library}")
  done < <(find "${ARCH_BUILD}" -name '*.a' -type f | sort)

  if [[ "${#LIBRARIES[@]}" -eq 0 ]]; then
    echo "no static libraries produced for ${ARCH}" >&2
    exit 1
  fi

  xcrun libtool -static -o "${ARCH_ARCHIVE}" "${LIBRARIES[@]}"
  ARCHIVE_PATHS+=("${ARCH_ARCHIVE}")
done

if [[ "${#ARCHIVE_PATHS[@]}" -eq 1 ]]; then
  cp "${ARCHIVE_PATHS[0]}" "${OUTPUT}"
else
  xcrun lipo -create "${ARCHIVE_PATHS[@]}" -output "${OUTPUT}"
fi

echo "built ${OUTPUT}"
