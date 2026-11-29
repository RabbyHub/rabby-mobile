#!/usr/bin/env bash
# Build the production-identity *unsigned* iOS archive, then hash the .app tree
# and write an attestation (hash + toolchain + normalization list).
set -euo pipefail

script_dir="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
project_dir="$(cd "$script_dir/../.." && pwd)"
out_dir="${1:-$project_dir/dist/unsigned/ios}"
archive="$out_dir/RabbyMobile.xcarchive"
app="$archive/Products/Applications/RabbyMobile.app"

mkdir -p "$out_dir"
rm -rf "$archive" "${archive}.zip"

# Canonical env pins the parallel bundling knob to false; keep an explicit
# caller request so the parallel lane can be exercised deliberately.
#
# EXPERIMENTAL: bundling in parallel with the archive is byte-identical to the
# inline path (verified on two machines, 2026-11-29) but currently *slower*:
# the produce leg re-runs the Sentry wrapper, composes the source maps and
# rebuilds modules.json, which competes with the native compile. Keep it off
# unless the whole bundle stage is reworked to run exactly once.
requested_prebundle_js="${RABBY_MOBILE_IOS_PREBUNDLE_JS:-false}"
# The canonical env drops every RABBY_MOBILE_* variable it does not own, so keep
# the diagnostic switch before that happens.
requested_timing_summary="${RABBY_MOBILE_IOS_TIMING_SUMMARY:-false}"

export RABBY_MOBILE_IOS_BUILD_UNSIGNED=true
export RABBY_MOBILE_IOS_UNSIGNED_CHANNEL=production
export RABBY_MOBILE_IOS_UNSIGNED_ARCHIVE="$archive"
export RABBY_MOBILE_BUILD_ENV=production

cd "$project_dir"
. "$project_dir/scripts/fns.sh" --source-only
. "$project_dir/scripts/turbo-build/_fns.sh" --source-only
. "$project_dir/scripts/libs/node-runtime.sh"
. "$project_dir/scripts/ci/ios-compilation-cache.sh"
. "$script_dir/canonical-env.sh"
. "$script_dir/prepare.sh"

unsigned_apply_canonical_env
export RABBY_MOBILE_IOS_PREBUNDLE_JS="$requested_prebundle_js"
export RABBY_MOBILE_IOS_TIMING_SUMMARY="$requested_timing_summary"
export RABBY_MOBILE_BUILD_ENV="production"
export buildchannel="appstore"
export SENTRY_DISABLE_AUTO_UPLOAD="${SENTRY_DISABLE_AUTO_UPLOAD:-true}"
export ZERO_AR_DATE="${ZERO_AR_DATE:-$(git -C "$project_dir" show -s --format=%cI HEAD)}"

# `self` (default) builds in place; `tmp-channel` uses /tmp/rabby-mobile-ios-<channel>.
build_root_spec="${RABBY_MOBILE_IOS_BUILD_ROOT:-self}"
case "$build_root_spec" in
  self) ios_build_root="$(cd "$project_dir/../.." && pwd -P)"; build_root_source="self" ;;
  tmp-channel) ios_build_root="/tmp/rabby-mobile-ios-production"; build_root_source="tmp-channel" ;;
  /*) ios_build_root="$build_root_spec"; build_root_source="explicit" ;;
  *) echo "[unsigned] RABBY_MOBILE_IOS_BUILD_ROOT must be self, tmp-channel or absolute" >&2; exit 2 ;;
esac
current_root="$(cd "$project_dir/../.." && pwd)"
export RABBY_MOBILE_IOS_BUILD_ROOT="$ios_build_root"
export RABBY_MOBILE_IOS_BUILD_ROOT_SOURCE="$build_root_source"
export RABBY_MOBILE_IOS_CANONICAL_ROOT_LEN="${#current_root}"

export RUSTUP_TOOLCHAIN="${RABBY_MOBILE_RUST_TOOLCHAIN:-1.95.0}"
rabby_rustup_home="${RUSTUP_HOME:-$HOME/.rustup}"
rabby_cargo_home="${CARGO_HOME:-$HOME/.cargo}"
rabby_rustflags="${RUSTFLAGS:-}"
rabby_rustflags="$rabby_rustflags --remap-path-prefix=${rabby_rustup_home}/toolchains=/rust-toolchain"
# Fetch first so the registry sources exist before the collapse below; on a
# machine that has never built the crate the glob matches nothing and the raw
# `index.crates.io-<hash>` path would leak into the binary.
if command -v cargo >/dev/null 2>&1; then
  if ! cargo fetch --locked --manifest-path "$project_dir/../../packages/react-native-fs/rust/safe-svg/Cargo.toml" >/dev/null; then
    echo "[unsigned] cargo fetch failed; refusing to build with non-deterministic crate paths" >&2
    exit 1
  fi
fi
for registry_src in "$rabby_cargo_home"/registry/src/*; do
  [ -d "$registry_src" ] || continue
  rabby_rustflags="$rabby_rustflags --remap-path-prefix=${registry_src}=/cargo/registry/src/registry"
done
rabby_rustflags="$rabby_rustflags --remap-path-prefix=${project_dir}/../..=/rabby"
export RUSTFLAGS="$rabby_rustflags"

unsigned_prepare_ios_artifacts || exit $?
unsigned_prepare_ios_native_deps || exit $?
bash "$script_dir/patch-swift-file-literals.sh" || exit $?
sh ./ios/patches/override-xcconfig-release.sh
# NOTE: do not delete Pods/.last_build_configuration here — it forces a full
# `pod install` on every build, which invalidates every pod target and defeats
# the DerivedData/CAS caches. Readiness is decided by turbo_cocoapods_ready.

# Optionally produce the JS bundle concurrently with the archive's compile step;
# the bundle phase then waits for it and copies it in instead of bundling again.
prebundle_pid=""
if [ "$RABBY_MOBILE_IOS_PREBUNDLE_JS" = "true" ]; then
  prebundle_dir="$(mktemp -d "${TMPDIR:-/tmp}/rabby-ios-prebundle.XXXXXX")"
  export RABBY_MOBILE_PREBUILT_BUNDLE_DIR="$prebundle_dir"
  prebundle_settings_json="$out_dir/prebundle-settings.json"
  xcodebuild -project "$project_dir/ios/RabbyMobile.xcodeproj" -target RabbyMobile \
    -configuration Release -showBuildSettings -json > "$prebundle_settings_json"
  echo "[unsigned] prebuilding the JS bundle in $prebundle_dir"
  (
    python3 - "$prebundle_settings_json" "$prebundle_dir" "$project_dir/ios" > "$prebundle_dir/prebundle.log" 2>&1 <<'PREBUNDLE_PY'
import json, os, subprocess, sys

settings_path, out_dir, ios_dir = sys.argv[1], sys.argv[2], sys.argv[3]
data = json.load(open(settings_path))
entries = data if isinstance(data, list) else [data]
settings = {}
for entry in entries:
    settings.update(entry.get("buildSettings") or {})
env = dict(os.environ)
for key, value in settings.items():
    env[str(key)] = str(value)
env["RABBY_MOBILE_PREBUNDLE_OUT"] = out_dir
env.setdefault("PLATFORM_NAME", "iphoneos")
sys.exit(subprocess.call(["bash", "./patches/phase-bundle-rn.sh"], cwd=ios_dir, env=env))
PREBUNDLE_PY
  ) &
  prebundle_pid=$!
fi

ios_timing_args=""
if [ "${RABBY_MOBILE_IOS_TIMING_SUMMARY:-false}" = "true" ]; then
  ios_timing_args="-showBuildTimingSummary"
fi

xcodebuild \
  -workspace "$project_dir/ios/RabbyMobile.xcworkspace" \
  -scheme RabbyMobile \
  -configuration Release \
  -destination 'generic/platform=iOS' \
  -archivePath "$archive" \
  -derivedDataPath "${RABBY_MOBILE_IOS_DERIVED_DATA:-/tmp/rabby-dd}" \
  CODE_SIGNING_ALLOWED=NO \
  CODE_SIGN_IDENTITY="" \
  CODE_SIGNING_REQUIRED=NO \
  SENTRY_DISABLE_AUTO_UPLOAD=true \
  $(rabby_ios_compilation_cache_xcargs) \
  $ios_timing_args \
  archive
archive_status=$?

if [ -n "$prebundle_pid" ]; then
  if ! wait "$prebundle_pid"; then
    echo "[unsigned] prebuilt JS bundle failed; log follows:" >&2
    cat "$prebundle_dir/prebundle.log" >&2 || true
    exit 1
  fi
fi

if [ "$archive_status" -ne 0 ]; then
  exit "$archive_status"
fi

if [ ! -d "$app" ]; then
  echo "[unsigned] unsigned app not found at $app" >&2
  exit 1
fi

node "$script_dir/canonicalize-got.mjs" "$app/RabbyMobile" --root "$current_root" || exit $?
(cd "$(dirname "$archive")" && ditto -c -k --sequesterRsrc --keepParent "$(basename "$archive")" "${archive}.zip")

node "$script_dir/hash.mjs" \
  --platform ios \
  --channel production \
  --tree "$app" \
  --out "$out_dir"
