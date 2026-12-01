#!/usr/bin/env bash
# Verify that a cold Metro cache and a warm Metro cache produce the same
# release bundle (and asset tree).
#
# Regression guard for RabbyHub/rabby-mobile#2495: a warm-cache build shipped a
# different module-evaluation order than a clean build, so a latent
# module-scope service binding only failed on one of them.
#
# Usage:
#   check-bundle-reproducibility.sh [--platform android|ios] [--out-dir <dir>]
set -euo pipefail

script_dir="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
project_dir="$(cd "$script_dir/../.." && pwd)"

platform="android"
out_dir=""
while [ $# -gt 0 ]; do
  case "$1" in
    --platform) platform="${2:-}"; shift 2 ;;
    --out-dir) out_dir="${2:-}"; shift 2 ;;
    -h|--help) sed -n '3,15p' "$0"; exit 0 ;;
    *) echo "[bundle-repro] unknown argument: $1" >&2; exit 2 ;;
  esac
done
case "$platform" in
  android|ios) ;;
  *) echo "[bundle-repro] --platform must be android or ios" >&2; exit 2 ;;
esac

cd "$project_dir"
export RABBY_MOBILE_UNSIGNED_BUILD=true
. "$project_dir/scripts/unsigned/canonical-env.sh"
unsigned_apply_canonical_env
export RABBY_MOBILE_BUILD_ENV="${RABBY_MOBILE_BUILD_ENV:-regression}"
export buildchannel="${buildchannel:-selfhost-reg}"
export RABBY_MOBILE_MODULE_LOADING_MODE="${RABBY_MOBILE_MODULE_LOADING_MODE:-lazy}"

[ -n "$out_dir" ] || out_dir="$(mktemp -d "${TMPDIR:-/tmp}/rabby-bundle-repro.XXXXXX")"
mkdir -p "$out_dir"
cache_root="$out_dir/metro-cache"
mkdir -p "$cache_root"

bundle() {
  local name="$1"
  shift
  local dir="$out_dir/$name"
  mkdir -p "$dir/assets"
  echo "[bundle-repro] $name: platform=$platform node=$(node -v)"
  TMPDIR="$cache_root" node node_modules/react-native/cli.js bundle \
    --platform "$platform" \
    --dev false \
    --entry-file index.js \
    --bundle-output "$dir/index.bundle" \
    --assets-dest "$dir/assets" \
    --minify true \
    "$@"
}

bundle cold --reset-cache
bundle warm

sha256() {
  if command -v sha256sum >/dev/null 2>&1; then
    sha256sum "$1" | awk '{print $1}'
  else
    shasum -a 256 "$1" | awk '{print $1}'
  fi
}

manifest() {
  local root="$1"
  ( cd "$root" && find . -type f | LC_ALL=C sort | while IFS= read -r file; do
      printf '%s  %s\n' "$(sha256 "$file")" "$file"
    done )
}

cold_sha="$(sha256 "$out_dir/cold/index.bundle")"
warm_sha="$(sha256 "$out_dir/warm/index.bundle")"
echo "[bundle-repro] cold=$cold_sha"
echo "[bundle-repro] warm=$warm_sha"

if [ "$cold_sha" != "$warm_sha" ]; then
  echo "[bundle-repro] FAIL: cold and warm bundles differ" >&2
  exit 1
fi

manifest "$out_dir/cold/assets" > "$out_dir/cold-assets.sha256"
manifest "$out_dir/warm/assets" > "$out_dir/warm-assets.sha256"
if ! diff -u "$out_dir/cold-assets.sha256" "$out_dir/warm-assets.sha256" >/dev/null; then
  echo "[bundle-repro] FAIL: cold and warm asset trees differ" >&2
  diff -u "$out_dir/cold-assets.sha256" "$out_dir/warm-assets.sha256" | head -40 >&2
  exit 1
fi

echo "[bundle-repro] PASS: cold and warm bundles and assets are identical"
echo "[bundle-repro] output: $out_dir"
