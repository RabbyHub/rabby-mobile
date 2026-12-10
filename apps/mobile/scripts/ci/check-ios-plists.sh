#!/usr/bin/env bash
# Guard the shared iOS plists against content that packaging tools cannot read.
#
# Checks (iOS only):
#   1. every checked-in plist under apps/mobile/ios (excluding Pods) parses
#   2. the app project does not enable INFOPLIST_PREPROCESS
#   3. optional: a built RabbyMobile.app carries the expected mock scheme
#
# Usage:
#   apps/mobile/scripts/ci/check-ios-plists.sh
#   apps/mobile/scripts/ci/check-ios-plists.sh --built-app <RabbyMobile.app> --expect-mock-scheme
#   apps/mobile/scripts/ci/check-ios-plists.sh --built-app <RabbyMobile.app> --forbid-mock-scheme
#
# The parser is python3 plistlib, so the same script runs on macOS and Linux.
set -euo pipefail

repo_root="$(cd "$(dirname "${BASH_SOURCE[0]}")/../../../.." && pwd)"
ios_root="$repo_root/apps/mobile/ios"
pbxproj="$ios_root/RabbyMobile.xcodeproj/project.pbxproj"
built_app=""
mock_expect=""

usage() {
  sed -n '2,14p' "$0"
}

while [ "$#" -gt 0 ]; do
  case "$1" in
    --built-app)
      built_app="${2:?--built-app needs a path}"
      shift 2
      ;;
    --expect-mock-scheme)
      mock_expect="expect"
      shift
      ;;
    --forbid-mock-scheme)
      mock_expect="forbid"
      shift
      ;;
    -h|--help)
      usage
      exit 0
      ;;
    *)
      echo "unknown argument: $1" >&2
      exit 2
      ;;
  esac
done

if [ ! -d "$ios_root" ]; then
  echo "error: iOS directory not found: $ios_root" >&2
  exit 2
fi

python3 - "$repo_root" <<'PY'
import os
import plistlib
import subprocess
import sys

repo_root = sys.argv[1]

def checked_in_plists():
    try:
        files = subprocess.check_output(
            ["git", "-C", repo_root, "ls-files", "apps/mobile/ios"],
            text=True,
        ).splitlines()
    except (OSError, subprocess.CalledProcessError):
        files = []
        for root, dirs, names in os.walk(os.path.join(repo_root, "apps/mobile/ios")):
            dirs[:] = [d for d in dirs if d != "Pods"]
            for name in names:
                if name.endswith(".plist"):
                    files.append(os.path.relpath(os.path.join(root, name), repo_root))
    return [
        path
        for path in files
        if path.endswith(".plist") and "/Pods/" not in path
    ]

failures = []
for rel_path in checked_in_plists():
    path = os.path.join(repo_root, rel_path)
    try:
        with open(path, "rb") as handle:
            plistlib.load(handle)
    except Exception as exc:  # noqa: BLE001 - report every bad plist
        failures.append(f"{rel_path}: {exc}")

if failures:
    print("Invalid checked-in iOS plists:", file=sys.stderr)
    for failure in failures:
        print(f"  {failure}", file=sys.stderr)
    sys.exit(1)

print(f"OK: {len(checked_in_plists())} checked-in iOS plists parse")
PY

if grep -n "INFOPLIST_PREPROCESS" "$pbxproj"; then
  echo "error: INFOPLIST_PREPROCESS is not allowed: it makes the shared Info.plist unreadable to sentry-cli and other tooling." >&2
  exit 1
fi

if [ -n "$built_app" ]; then
  [ -d "$built_app" ] || {
    echo "error: built app not found: $built_app" >&2
    exit 2
  }
  [ -n "$mock_expect" ] || {
    echo "error: --built-app needs --expect-mock-scheme or --forbid-mock-scheme" >&2
    exit 2
  }
  python3 - "$built_app/Info.plist" "$mock_expect" <<'PY'
import plistlib
import sys

plist_path, expectation = sys.argv[1], sys.argv[2]
with open(plist_path, "rb") as handle:
    plist = plistlib.load(handle)

schemes = []
for url_type in plist.get("CFBundleURLTypes", []):
    schemes.extend(url_type.get("CFBundleURLSchemes", []))
mock_schemes = [scheme for scheme in schemes if scheme.startswith("rabbymock-")]

if expectation == "expect" and not mock_schemes:
    print(f"error: {plist_path} is missing a rabbymock-* scheme", file=sys.stderr)
    sys.exit(1)
if expectation == "forbid" and mock_schemes:
    print(
        f"error: {plist_path} contains mock schemes: {', '.join(mock_schemes)}",
        file=sys.stderr,
    )
    sys.exit(1)

print(f"OK: {plist_path} mock schemes={mock_schemes or 'none'}")
PY
fi
