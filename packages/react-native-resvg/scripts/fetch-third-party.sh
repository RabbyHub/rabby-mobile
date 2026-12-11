#!/usr/bin/env bash

set -euo pipefail

PACKAGE_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
THIRD_PARTY="${PACKAGE_DIR}/third_party"
RESVGCPP_DIR="${THIRD_PARTY}/resvgcpp"
RESVGCPP_COMMIT="882ee89a1f4aca0b5a1dd1f152a66db62614372a"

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

echo "[resvg] third-party sources are ready"
