#!/usr/bin/env bash
# Build an *unsigned* iOS archive for one channel (production by default), then
# hash the .app tree and write an attestation (hash + toolchain + normalization
# list). The channel selects the scheme/configuration and the artifact identity:
#   production -> scheme RabbyMobile          / Release    / com.debank.rabby-mobile
#   regression -> scheme RabbyMobileRegression / Regression / com.debank.rabby-mobile-regression
# The archive and .app tree are hashed unsigned. A separate export-prepared
# copy is ad-hoc signed with the Release entitlements so a later
# `xcodebuild -exportArchive` / Xcode Organizer export keeps
# push/applinks/iCloud/... without contaminating the reproducibility hash.
set -euo pipefail

script_dir="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
project_dir="$(cd "$script_dir/../.." && pwd)"
out_dir="${1:-$project_dir/dist/unsigned/ios}"
# The script cds into $project_dir before archiving, so resolve a relative
# output directory against the invocation cwd first.
case "$out_dir" in
  /*) ;;
  *) out_dir="$PWD/$out_dir" ;;
esac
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
requested_archive_check="${RABBY_MOBILE_IOS_ARCHIVE_CHECK:-false}"
requested_metro_cache="${RABBY_MOBILE_METRO_USE_CACHE:-false}"
requested_lane="${RABBY_MOBILE_IOS_LANE:-archive}"
requested_derived_data="${RABBY_MOBILE_IOS_DERIVED_DATA:-/tmp/rabby-dd}"
requested_channel="${RABBY_MOBILE_IOS_UNSIGNED_CHANNEL:-production}"
requested_derived_check="${RABBY_MOBILE_IOS_DERIVED_DATA_CHECK:-/tmp/rabby-dd-archive-check}"

case "$requested_channel" in
  production)
    unsigned_scheme="RabbyMobile"
    unsigned_configuration="Release"
    unsigned_build_env="production"
    unsigned_buildchannel="appstore"
    unsigned_app_env="production"
    ;;
  regression)
    unsigned_scheme="RabbyMobileRegression"
    unsigned_configuration="Regression"
    unsigned_build_env="regression"
    unsigned_buildchannel="selfhost-reg"
    unsigned_app_env="regression"
    ;;
  *)
    echo "[unsigned] RABBY_MOBILE_IOS_UNSIGNED_CHANNEL must be production or regression (got: $requested_channel)" >&2
    exit 2
    ;;
esac

export RABBY_MOBILE_IOS_BUILD_UNSIGNED=true
export RABBY_MOBILE_IOS_UNSIGNED_CHANNEL="$requested_channel"
export RABBY_MOBILE_IOS_UNSIGNED_ARCHIVE="$archive"
export RABBY_MOBILE_BUILD_ENV="$unsigned_build_env"
if [ "$requested_channel" = "regression" ]; then
  export RABBY_MOBILE_SIGN_ONLY=true
fi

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
export RABBY_MOBILE_IOS_ARCHIVE_CHECK="$requested_archive_check"
export RABBY_MOBILE_IOS_DERIVED_DATA_CHECK="$requested_derived_check"
export RABBY_MOBILE_IOS_LANE="$requested_lane"
export RABBY_MOBILE_METRO_USE_CACHE="$requested_metro_cache"
export RABBY_MOBILE_IOS_DERIVED_DATA="$requested_derived_data"
export RABBY_MOBILE_BUILD_ENV="$unsigned_build_env"
export buildchannel="$unsigned_buildchannel"
if [ "$requested_channel" = "regression" ]; then
  export RABBY_MOBILE_SIGN_ONLY=true
fi
export SENTRY_DISABLE_AUTO_UPLOAD="${SENTRY_DISABLE_AUTO_UPLOAD:-true}"
export ZERO_AR_DATE="${ZERO_AR_DATE:-$(git -C "$project_dir" show -s --format=%cI HEAD)}"

# `self` (default) builds in place; `tmp-channel` uses /tmp/rabby-mobile-ios-<channel>.
build_root_spec="${RABBY_MOBILE_IOS_BUILD_ROOT:-self}"
case "$build_root_spec" in
  self) ios_build_root="$(cd "$project_dir/../.." && pwd -P)"; build_root_source="self" ;;
  tmp-channel) ios_build_root="/tmp/rabby-mobile-ios-${requested_channel}"; build_root_source="tmp-channel" ;;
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

# Xcode script phases source ios/.xcode.env.local (git-ignored). A leftover file
# from another workflow (e.g. APP_ENV=hashing from a hash-validation run) would
# silently override the bundle environment, so always write a canonical one.
cat > "$project_dir/ios/.xcode.env.local" <<XCODE_ENV
export APP_ENV=$unsigned_app_env
XCODE_ENV

unsigned_prepare_ios_artifacts || exit $?
unsigned_prepare_ios_native_deps || exit $?
bash "$script_dir/patch-swift-file-literals.sh" || exit $?
bash "$project_dir/scripts/ci/check-ios-plists.sh" || exit $?
sh ./ios/patches/override-xcconfig-release.sh

# A warm Pods tree reused across RN versions can hold the debug Hermes prebuilt
# while Pods/.last_build_configuration still says Release; RN's Xcode phase then
# skips the swap and the Release/Regression archive embeds debug Hermes
# (startup crash in HermesRuntimeImpl::debugJavaScript). Invalidate the stamp
# only when the installed framework is still the debug one, so the phase
# re-materializes the release framework for this configuration.
hermes_pod_framework="$project_dir/ios/Pods/hermes-engine/destroot/Library/Frameworks/universal/hermes.xcframework/ios-arm64/hermes.framework/hermes"
if [ -f "$hermes_pod_framework" ]; then
  hermes_symbols="$(nm "$hermes_pod_framework" 2>/dev/null || true)"
  case "$hermes_symbols" in
    *debugJavaScript*)
      echo "[unsigned] debug Hermes framework detected in Pods; clearing .last_build_configuration"
      rm -f "$project_dir/ios/Pods/.last_build_configuration"
      ;;
  esac
fi

# Optionally produce the JS bundle concurrently with the archive's compile step;
# the bundle phase then waits for it and copies it in instead of bundling again.
prebundle_pid=""
if [ "$RABBY_MOBILE_IOS_PREBUNDLE_JS" = "true" ]; then
  prebundle_dir="$(mktemp -d "${TMPDIR:-/tmp}/rabby-ios-prebundle.XXXXXX")"
  export RABBY_MOBILE_PREBUILT_BUNDLE_DIR="$prebundle_dir"
  prebundle_settings_json="$out_dir/prebundle-settings.json"
  xcodebuild -project "$project_dir/ios/RabbyMobile.xcodeproj" -target RabbyMobile \
    -configuration "$unsigned_configuration" -showBuildSettings -json > "$prebundle_settings_json"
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

ios_lane="${RABBY_MOBILE_IOS_LANE:-archive}"
derived_data="${RABBY_MOBILE_IOS_DERIVED_DATA:-/tmp/rabby-dd}"

xcode_common_args=(
  -workspace "$project_dir/ios/RabbyMobile.xcworkspace"
  -scheme "$unsigned_scheme"
  -configuration "$unsigned_configuration"
  -destination 'generic/platform=iOS'
  CODE_SIGNING_ALLOWED=NO
  CODE_SIGN_IDENTITY=
  CODE_SIGNING_REQUIRED=NO
  SENTRY_DISABLE_AUTO_UPLOAD=true
)

# Optional ccache for the C/ObjC/C++ half of the archive (Swift keeps using the
# Xcode CAS). Xcode resolves the compiler from the CC/CXX build settings, so give
# it a masquerade directory where clang/clang++ are symlinks to ccache.
ios_ccache_args=()
if [ "${RABBY_IOS_CCACHE:-off}" = "on" ]; then
  ccache_bin="$(command -v ccache || true)"
  if [ -n "$ccache_bin" ]; then
    ccache_bin_dir="$HOME/.cache/rabby-ci/ccache-bin"
    mkdir -p "$ccache_bin_dir"
    ln -sf "$ccache_bin" "$ccache_bin_dir/clang"
    ln -sf "$ccache_bin" "$ccache_bin_dir/clang++"
    export CCACHE_DIR="${CCACHE_DIR:-$HOME/Library/Caches/ccache}"
    export CCACHE_BASEDIR="$(cd "$project_dir/../.." && pwd)"
    export CCACHE_COMPILERCHECK="${CCACHE_COMPILERCHECK:-content}"
    export CCACHE_SLOPPINESS="${CCACHE_SLOPPINESS:-clang_index_store,file_stat_matches,modules,time_macros}"
    export CCACHE_MAXSIZE="${CCACHE_MAXSIZE:-30G}"
    ios_ccache_args=(
      "CC=$ccache_bin_dir/clang"
      "CXX=$ccache_bin_dir/clang++"
      "CCACHE_DIR=$CCACHE_DIR"
      "CCACHE_BASEDIR=$CCACHE_BASEDIR"
      "CCACHE_COMPILERCHECK=$CCACHE_COMPILERCHECK"
      "CCACHE_SLOPPINESS=$CCACHE_SLOPPINESS"
    )
    echo "[unsigned] ccache enabled: $CCACHE_DIR (basedir $CCACHE_BASEDIR)"
  else
    echo "[unsigned] RABBY_IOS_CCACHE=on but ccache is not installed" >&2
  fi
fi

run_xcodebuild() {
  local derived="$1"
  shift
  # shellcheck disable=SC2068
  xcodebuild "${xcode_common_args[@]}" -derivedDataPath "$derived" \
    ${ios_ccache_args[@]+"${ios_ccache_args[@]}"} \
    $(rabby_ios_compilation_cache_xcargs) $ios_timing_args "$@"
}

# Xcode's script phases (RN codegen) rewrite ios/build/generated during the
# build without declaring outputs, so the next build sees fresh mtimes and
# recompiles everything. Snapshot before the build and restore the mtime of
# byte-identical files afterwards; a real source change keeps its new mtime.
stabilize_state="$(mktemp -d "${TMPDIR:-/tmp}/rabby-ios-build-stabilize.XXXXXX")"
bash "$script_dir/stabilize-mtimes.sh" snapshot \
  "$project_dir/ios/build/generated" "$stabilize_state" || true

if [ "$ios_lane" = "build" ]; then
  # `archive` rebuilds every target on each invocation (ArchiveIntermediates uses
  # its own product paths), while `build` reuses objects. The unsigned lane only
  # needs the .app, so build by default for repeatable/incremental runs.
  # Archive post-processes (strips) the product; mirror that for parity.
  run_xcodebuild "$derived_data" \
    DEPLOYMENT_POSTPROCESSING=YES STRIP_INSTALLED_PRODUCT=YES COPY_PHASE_STRIP=NO \
    build
  archive_status=$?
  built_app="$derived_data/Build/Products/${unsigned_configuration}-iphoneos/RabbyMobile.app"
  app="$out_dir/RabbyMobile.app"
else
  run_xcodebuild "$derived_data" -archivePath "$archive" archive
  archive_status=$?
  built_app="$archive/Products/Applications/RabbyMobile.app"
fi

if [ -n "$prebundle_pid" ]; then
  if ! wait "$prebundle_pid"; then
    echo "[unsigned] prebuilt JS bundle failed; log follows:" >&2
    cat "$prebundle_dir/prebundle.log" >&2 || true
    exit 1
  fi
fi

if [ -s "$stabilize_state/files.txt" ]; then
  bash "$script_dir/stabilize-mtimes.sh" restore \
    "$project_dir/ios/build/generated" "$stabilize_state" || true
fi
rm -rf "$stabilize_state"

if [ "$archive_status" -ne 0 ]; then
  exit "$archive_status"
fi

if [ ! -d "$built_app" ]; then
  echo "[unsigned] unsigned app not found at $built_app" >&2
  exit 1
fi

if [ "$requested_channel" = "regression" ]; then
  bash "$project_dir/scripts/ci/check-ios-plists.sh" --built-app "$built_app" --expect-mock-scheme || exit $?
else
  bash "$project_dir/scripts/ci/check-ios-plists.sh" --built-app "$built_app" --forbid-mock-scheme || exit $?
fi

if [ "$ios_lane" = "build" ]; then
  rm -rf "$app"
  cp -R "$built_app" "$app"
fi

# Refuse to hash/publish an unsigned archive that embedded the debug Hermes
# prebuilt; production and regression channels must ship the release framework.
for hermes_framework in \
  "$built_app/Frameworks/hermes.framework/hermes" \
  "$built_app/Frameworks/hermesvm.framework/hermesvm"; do
  [ -f "$hermes_framework" ] || continue
  hermes_symbols="$(nm "$hermes_framework" 2>/dev/null || true)"
  case "$hermes_symbols" in
    *debugJavaScript*)
      echo "[unsigned] ERROR: debug Hermes framework embedded in $hermes_framework" >&2
      exit 1
      ;;
  esac
done

got_summary="$(RABBY_CANONICALIZE_DEBUG=1 node "$script_dir/canonicalize-got.mjs" \
  "$app/RabbyMobile" --root "$current_root")" || exit $?
printf '%s\n' "$got_summary" >&2
if [ -n "${GITHUB_STEP_SUMMARY:-}" ]; then
  printf 'canonicalize-got: %s\n' "$(printf '%s' "$got_summary" | tr '\n' ' ')" \
    >>"$GITHUB_STEP_SUMMARY"
fi

# The unsigned archive and its ZIP are the reproducible artifacts. Keep them
# untouched by signing so their hashes describe the tree that every builder
# produces. The export-ready copy is created after hashing below.
if [ "$ios_lane" = "build" ]; then
  (cd "$out_dir" && ditto -c -k --sequesterRsrc --keepParent RabbyMobile.app RabbyMobile.app.zip)
else
  (cd "$(dirname "$archive")" && ditto -c -k --sequesterRsrc --keepParent "$(basename "$archive")" "${archive}.zip")
fi

node "$script_dir/hash.mjs" \
  --platform ios \
  --channel "$requested_channel" \
  --tree "$app" \
  --out "$out_dir"

# Optional cross-check: a full `archive` in a separate DerivedData must produce
# the same unsigned .app tree as the incremental `build` lane.
if [ "$ios_lane" = "build" ] && [ "${RABBY_MOBILE_IOS_ARCHIVE_CHECK:-false}" = "true" ]; then
  check_dd="$RABBY_MOBILE_IOS_DERIVED_DATA_CHECK"
  check_archive="$out_dir/RabbyMobile-check.xcarchive"
  check_out="$out_dir/archive-check"
  rm -rf "$check_archive" "$check_out"
  mkdir -p "$check_out"
  echo "[unsigned] archive cross-check in $check_dd"
  run_xcodebuild "$check_dd" -archivePath "$check_archive" archive || exit $?
  check_app="$check_archive/Products/Applications/RabbyMobile.app"
  node "$script_dir/canonicalize-got.mjs" "$check_app/RabbyMobile" --root "$current_root" || exit $?
  node "$script_dir/hash.mjs" --platform ios --channel "$requested_channel" --tree "$check_app" --out "$check_out" || exit $?
  node "$script_dir/compare.mjs" "$out_dir/attest.json" "$check_out/attest.json" || {
    echo "[unsigned] archive cross-check MISMATCH" >&2
    exit 1
  }
fi

# Produce a separate export-ready archive. This is the only artifact that
# carries a placeholder signature: it lets Xcode/exportArchive preserve push,
# applinks, iCloud and communication-notification entitlements. The unsigned
# archive and its attestation above remain the reproducibility contract.
unsigned_entitlements="$project_dir/ios/RabbyMobile/RabbyMobileRelease.entitlements"
if [ "$ios_lane" != "build" ] && [ -d "$app" ] && [ -f "$unsigned_entitlements" ]; then
  prepared_dir="$out_dir/export-prepared"
  prepared_archive="$prepared_dir/RabbyMobile.xcarchive"
  prepared_app="$prepared_archive/Products/Applications/RabbyMobile.app"
  prepared_entitlements="$prepared_dir/RabbyMobileRelease.entitlements"
  rm -rf "$prepared_dir"
  mkdir -p "$prepared_dir"
  ditto "$archive" "$prepared_archive"
  cp "$unsigned_entitlements" "$prepared_entitlements"
  if [ "$requested_channel" = "production" ]; then
    /usr/libexec/PlistBuddy -c 'Set :aps-environment production' "$prepared_entitlements" 2>/dev/null ||
      /usr/libexec/PlistBuddy -c 'Add :aps-environment string production' "$prepared_entitlements"
  fi
  codesign --force --deep --sign - --timestamp=none \
    --entitlements "$prepared_entitlements" "$prepared_app" || exit $?
  codesign -d --entitlements :- "$prepared_app" \
    > "$prepared_dir/prepared-entitlements.plist" 2>/dev/null || true
  echo "[unsigned] export-ready archive: $prepared_archive"

  # The raw `RabbyMobile.xcarchive.zip` above is the reproducibility artifact:
  # it intentionally has no signature, so its hash matches another builder's
  # output. The delivery directory is the only archive a signer should receive;
  # it contains the pre-signed copy that makes Xcode keep the release
  # entitlements during Organizer / exportArchive.
  delivery_dir="$out_dir/delivery"
  delivery_archive="$delivery_dir/RabbyMobile.xcarchive"
  rm -rf "$delivery_dir"
  mkdir -p "$delivery_dir"
  ditto "$prepared_archive" "$delivery_archive"
  cp "$prepared_entitlements" "$delivery_dir/RabbyMobileRelease.entitlements"
  cp "$prepared_dir/prepared-entitlements.plist" \
    "$delivery_dir/prepared-entitlements.plist" 2>/dev/null || true
  (
    cd "$delivery_dir"
    ditto -c -k --sequesterRsrc --keepParent RabbyMobile.xcarchive \
      RabbyMobile.xcarchive.zip
  )
  echo "[unsigned] delivery archive: $delivery_dir/RabbyMobile.xcarchive.zip"
fi
