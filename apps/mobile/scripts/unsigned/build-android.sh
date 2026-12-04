#!/usr/bin/env bash
# Build the production-identity *unsigned* AAB and/or APK, then hash the AAB
# and write an attestation (hash + toolchain + normalization list).
#
# Usage:
#   build-android.sh [--channel production|regression] [--kind aab|apk|both]
#                    [--out-dir <dir>]
#   build-android.sh [production|regression] [<out-dir>]
set -euo pipefail

script_dir="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
project_dir="$(cd "$script_dir/../.." && pwd)"
channel="${RABBY_MOBILE_UNSIGNED_CHANNEL:-production}"
kind="${RABBY_MOBILE_UNSIGNED_KIND:-aab}"
out_dir=""
while [ "$#" -gt 0 ]; do
  case "$1" in
    --channel) channel="${2:-}"; shift 2 ;;
    --kind) kind="${2:-}"; shift 2 ;;
    --out-dir) out_dir="${2:-}"; shift 2 ;;
    production|regression) channel="$1"; shift ;;
    -h|--help) sed -n '3,12p' "$0"; exit 0 ;;
    *) out_dir="$1"; shift ;;
  esac
done
case "$channel" in production|regression) ;; *) echo "[unsigned] invalid channel: $channel" >&2; exit 2 ;; esac
case "$kind" in aab|apk|both) ;; *) echo "[unsigned] --kind must be aab, apk or both" >&2; exit 2 ;; esac
[ -n "$out_dir" ] || out_dir="$project_dir/dist/unsigned/$channel"
# The script cds into $project_dir before copying the artifact, so a
# caller-supplied relative --out-dir must be resolved against the invocation
# cwd first.
case "$out_dir" in
  /*) ;;
  *) out_dir="$PWD/$out_dir" ;;
esac
artifact="$out_dir/app-release-unsigned.aab"
apk_artifact="$out_dir/app-release-unsigned.apk"

mkdir -p "$out_dir"

export RABBY_MOBILE_UNSIGNED_BUILD=true
export RABBY_UNSIGNED_BUILD_NODE="$(node -v)"
export RABBY_MOBILE_UNSIGNED_CHANNEL="$channel"
export RABBY_MOBILE_UNSIGNED_OUT="$artifact"

cd "$project_dir"
. "$project_dir/scripts/fns.sh" --source-only
. "$project_dir/scripts/turbo-build/_fns.sh" --source-only
. "$script_dir/canonical-env.sh"
. "$script_dir/prepare.sh"

unsigned_apply_canonical_env

tasks=()
if [ "$channel" = "production" ]; then
  output_subdir="releaseUnsigned"
  export RABBY_MOBILE_BUILD_ENV="production"
  export buildchannel="${buildchannel:-appstore}"
  case "$kind" in
    aab) tasks=(bundleReleaseUnsigned) ;;
    apk) tasks=(assembleReleaseUnsigned) ;;
    both) tasks=(bundleReleaseUnsigned assembleReleaseUnsigned) ;;
  esac
else
  output_subdir="signonly"
  export RABBY_MOBILE_BUILD_ENV="regression"
  export buildchannel="${buildchannel:-selfhost-reg}"
  case "$kind" in
    aab) tasks=(bundleSignonly) ;;
    apk) tasks=(assembleSignonly) ;;
    both) tasks=(bundleSignonly assembleSignonly) ;;
  esac
fi

export SENTRY_DISABLE_AUTO_UPLOAD="${SENTRY_DISABLE_AUTO_UPLOAD:-true}"
export ZERO_AR_DATE="${ZERO_AR_DATE:-$(git -C "$project_dir" show -s --format=%cI HEAD)}"
load_env_var_from_candidate_files RABBY_MOBILE_CODE || true
validate_rabbit_code || exit 1
# A stale modules.json from an earlier run would be packaged.
rm -f "$project_dir/android/app/src/main/assets/modules.json"
unsigned_prepare_android_artifacts || exit $?
export RABBY_UNSIGNED_REPO_ROOT="$(cd "$project_dir/../.." && pwd)"

# Feature-test / throwaway regression packaging may opt into Gradle's build
# cache and parallelism for speed. The reproducibility lanes (production
# artifacts and the cross-machine hash check) keep the strict defaults.
gradle_parallel=false
gradle_caching=false
if [ "${RABBY_MOBILE_UNSIGNED_FAST:-0}" = "1" ]; then
  echo "[unsigned] fast packaging: Gradle cache and parallelism enabled"
  gradle_parallel=true
  gradle_caching=true
fi
./android/gradlew -p ./android "${tasks[@]}" --no-daemon \
  -I "$script_dir/unsigned.init.gradle" \
  -PreactNativeDevServerIp=127.0.0.1 \
  -Porg.gradle.parallel="$gradle_parallel" -Porg.gradle.caching="$gradle_caching" || exit $?

if [ "$kind" != "apk" ]; then
  built_aab="$(find "$project_dir/android/app/build/outputs/bundle/$output_subdir" -type f -name '*.aab' | head -n 1)"
  [ -n "$built_aab" ] && [ -f "$built_aab" ] || {
    echo "[unsigned] AAB not found under bundle/$output_subdir" >&2
    exit 1
  }
  cp "$built_aab" "$artifact"

  # AGP walks build directories when it packages BUNDLE-METADATA entries, so the
  # container order depends on the machine's filesystem state. Rewrite the zip
  # with a canonical order before hashing; entry names and payloads are untouched.
  node "$script_dir/canonicalize-aab.mjs" "$artifact" || exit $?

  node "$script_dir/hash.mjs" \
    --platform android \
    --channel "$channel" \
    --artifact "$artifact" \
    --bundle-entry base/assets/index.android.bundle \
    --contract "stable-metro-module-ids" \
    --contract "build-time-from-commit" \
    --contract "fixed-build-root" \
    --normalization "aab:container-order" \
    --normalization "aab:resources-source-pool" \
    --out "$out_dir"
fi

if [ "$kind" != "aab" ]; then
  built_apk="$(find "$project_dir/android/app/build/outputs/apk/$output_subdir" -type f -name '*.apk' | head -n 1)"
  [ -n "$built_apk" ] && [ -f "$built_apk" ] || {
    echo "[unsigned] APK not found under apk/$output_subdir" >&2
    exit 1
  }
  cp "$built_apk" "$apk_artifact"
  if command -v sha256sum >/dev/null 2>&1; then
    (cd "$out_dir" && sha256sum "$(basename "$apk_artifact")" > "$(basename "$apk_artifact").sha256")
  else
    (cd "$out_dir" && shasum -a 256 "$(basename "$apk_artifact")" > "$(basename "$apk_artifact").sha256")
  fi
  echo "[unsigned] APK: $apk_artifact"
fi
