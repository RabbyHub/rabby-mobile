#!/usr/bin/env bash

set -euo pipefail

PACKAGE_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
THIRD_PARTY="${PACKAGE_DIR}/third_party"
RESVGCPP_DIR="${THIRD_PARTY}/resvgcpp"
RESVGCPP_COMMIT="882ee89a1f4aca0b5a1dd1f152a66db62614372a"
RESVGCPP_ARCHIVE_SHA256="5e24643727dce1da50a517461f4818ad49eed64a624f7176081820ee506b5950"
PATCH_FILE="${PACKAGE_DIR}/patches/resvgcpp-portability.patch"
STAMP_FILE="${RESVGCPP_DIR}/.rabby-stamp"

mkdir -p "${THIRD_PARTY}"

sha256_of() {
  shasum -a 256 "$1" | awk '{print $1}'
}

patch_sha256="$(sha256_of "${PATCH_FILE}")"
expected_stamp="${RESVGCPP_COMMIT} ${RESVGCPP_ARCHIVE_SHA256} ${patch_sha256}"

if [[ ! -f "${RESVGCPP_DIR}/CMakeLists.txt" ||
      ! -f "${STAMP_FILE}" ||
      "$(cat "${STAMP_FILE}")" != "${expected_stamp}" ]]; then
  echo "[resvg] fetching resvgcpp ${RESVGCPP_COMMIT}"
  # A stale tree (older pin or older patch) must never stay in place: the
  # archive digest is checked before extraction and the stamp records both the
  # commit and the exact patch that was applied.
  rm -rf "${RESVGCPP_DIR}"
  mkdir -p "${RESVGCPP_DIR}"
  archive="$(mktemp "${TMPDIR:-/tmp}/resvgcpp.XXXXXX.tar.gz")"
  trap 'rm -f "${archive}"' EXIT
  curl -L --fail --retry 3 \
    "https://codeload.github.com/Murlokotom/resvgcpp/tar.gz/${RESVGCPP_COMMIT}" \
    -o "${archive}"
  actual_sha256="$(sha256_of "${archive}")"
  if [[ "${actual_sha256}" != "${RESVGCPP_ARCHIVE_SHA256}" ]]; then
    echo "[resvg] resvgcpp archive digest mismatch: expected ${RESVGCPP_ARCHIVE_SHA256}, got ${actual_sha256}" >&2
    exit 1
  fi
  tar -xzf "${archive}" -C "${RESVGCPP_DIR}" --strip-components=1
  rm -f "${archive}"
  trap - EXIT
  echo "[resvg] applying portability patches"
  patch -d "${RESVGCPP_DIR}" -p1 --forward \
    < "${PATCH_FILE}"
  printf '%s\n' "${expected_stamp}" > "${STAMP_FILE}"
fi

echo "[resvg] third-party sources are ready"
