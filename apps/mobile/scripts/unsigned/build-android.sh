#!/usr/bin/env bash
# Build the production-identity *unsigned* AAB, then hash it and write an
# attestation (hash + toolchain + normalization list).
#
# The same file is what a second machine rebuilds for cross-checking and what
# the signing machine signs once both hashes agree.
set -euo pipefail

script_dir="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
project_dir="$(cd "$script_dir/../.." && pwd)"
channel="${RABBY_MOBILE_UNSIGNED_CHANNEL:-production}"
if [ "$#" -gt 0 ] && [ "$1" != "production" ] && [ "$1" != "regression" ]; then
  out_dir="$1"
else
  if [ "$#" -gt 0 ]; then channel="$1"; fi
  out_dir="$project_dir/dist/unsigned/$channel"
fi
artifact="$out_dir/app-release-unsigned.aab"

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

if [ "$channel" = "production" ]; then
  gradle_task="bundleReleaseUnsigned"
  output_subdir="releaseUnsigned"
  export RABBY_MOBILE_BUILD_ENV="production"
  export buildchannel="${buildchannel:-appstore}"
else
  gradle_task="bundleSignonly"
  output_subdir="signonly"
  export RABBY_MOBILE_BUILD_ENV="regression"
  export buildchannel="${buildchannel:-selfhost-reg}"
fi

export SENTRY_DISABLE_AUTO_UPLOAD="${SENTRY_DISABLE_AUTO_UPLOAD:-true}"
export ZERO_AR_DATE="${ZERO_AR_DATE:-$(git -C "$project_dir" show -s --format=%cI HEAD)}"
load_env_var_from_candidate_files RABBY_MOBILE_CODE || true
validate_rabbit_code || exit 1
# A stale modules.json from an earlier run would be packaged.
rm -f "$project_dir/android/app/src/main/assets/modules.json"
unsigned_prepare_android_artifacts || exit $?
export RABBY_UNSIGNED_REPO_ROOT="$(cd "$project_dir/../.." && pwd)"
./android/gradlew -p ./android "$gradle_task" --no-daemon \
  -I "$script_dir/unsigned.init.gradle" \
  -PreactNativeDevServerIp=127.0.0.1 \
  -Porg.gradle.parallel=false -Porg.gradle.caching=false || exit $?

built_aab="$(find "$project_dir/android/app/build/outputs/bundle/$output_subdir" -type f -name '*.aab' | head -n 1)"
[ -n "$built_aab" ] && [ -f "$built_aab" ] || {
  echo "[unsigned] AAB not found under bundle/$output_subdir" >&2
  exit 1
}
cp "$built_aab" "$artifact"

# AGP walks build directories when it packages BUNDLE-METADATA entries, so the
# container order depends on the machine's filesystem state. Rewrite the zip with
# a canonical order before hashing; entry names and payloads are untouched.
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
  --out "$out_dir"
