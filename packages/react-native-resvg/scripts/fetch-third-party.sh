#!/usr/bin/env bash

set -euo pipefail

PACKAGE_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
THIRD_PARTY="${PACKAGE_DIR}/third_party"
RESVGCPP_DIR="${THIRD_PARTY}/resvgcpp"
HARFBUZZ_DIR="${THIRD_PARTY}/harfbuzz"
RESVGCPP_COMMIT="96d15a8e61997c146d13be2b201f776ed50eb119"
HARFBUZZ_VERSION="14.6.0"

mkdir -p "${THIRD_PARTY}"

if [[ ! -f "${RESVGCPP_DIR}/CMakeLists.txt" ]]; then
  echo "[resvg] fetching resvgcpp ${RESVGCPP_COMMIT}"
  rm -rf "${RESVGCPP_DIR}"
  mkdir -p "${RESVGCPP_DIR}"
  curl -L --fail --retry 3 \
    "https://codeload.github.com/Murlokotom/resvgcpp/tar.gz/${RESVGCPP_COMMIT}" \
    | tar -xz -C "${RESVGCPP_DIR}" --strip-components=1
fi

if [[ ! -f "${RESVGCPP_DIR}/.rabby-patched" ]]; then
  echo "[resvg] applying portability patches"
  patch -d "${RESVGCPP_DIR}" -p1 --forward \
    < "${PACKAGE_DIR}/patches/resvgcpp-portability.patch"
  touch "${RESVGCPP_DIR}/.rabby-patched"
fi

if [[ ! -f "${HARFBUZZ_DIR}/CMakeLists.txt" ]]; then
  echo "[resvg] fetching HarfBuzz ${HARFBUZZ_VERSION}"
  rm -rf "${HARFBUZZ_DIR}"
  mkdir -p "${HARFBUZZ_DIR}"
  curl -L --fail --retry 3 \
    "https://github.com/harfbuzz/harfbuzz/releases/download/${HARFBUZZ_VERSION}/harfbuzz-${HARFBUZZ_VERSION}.tar.xz" \
    | tar -xJ -C "${HARFBUZZ_DIR}" --strip-components=1
fi

echo "[resvg] third-party sources are ready"
