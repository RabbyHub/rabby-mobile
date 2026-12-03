#!/usr/bin/env bash
# Build the regression (sign-only) Android APK without signing it.
#
# The build itself is the same unsigned lane the public repository owns; the
# signing/publishing half lives in rabby-ci.
set -euo pipefail

script_dir="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
project_dir="$(cd "$script_dir/../.." && pwd)"
output_path="${1:-$project_dir/.sign-only/app-signonly-unsigned.apk}"
out_dir="$(dirname "$output_path")"

cd "$project_dir"

. "$project_dir/scripts/fns.sh" --source-only
# Resolve the build environment first: `RABBY_MOBILE_CODE` lives in
# `.env.regression` for sign-only packages, and the candidate-file lookup only
# reads the files for the active build environment.
export RABBY_MOBILE_BUILD_ENV="${RABBY_MOBILE_BUILD_ENV:-regression}"
load_env_var_from_candidate_files RABBY_MOBILE_CODE || true
validate_rabbit_code || exit 1

bash ./scripts/unsigned/build-android.sh \
  --channel regression --kind apk --out-dir "$out_dir"
cp "$out_dir/app-release-unsigned.apk" "$output_path"

# The cloud sign-only lane used to prove the rabbit code reached the APK. Keep
# the same gate here so a broken local build never reaches the broker.
if ! unzip -p "$output_path" 'classes*.dex' 2>/dev/null | strings | grep -F "$RABBY_MOBILE_CODE" >/dev/null; then
  echo "RABBY_MOBILE_CODE was not injected into the unsigned APK" >&2
  exit 1
fi

echo "[sign-only] unsigned Android APK: $output_path"
