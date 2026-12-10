#!/bin/bash
set -euo pipefail

# Registers the devtools mock deeplink scheme (RABBYMOCK_SCHEMA) in the built
# app's Info.plist for Debug and Regression only.
#
# The shared source Info.plist must stay a valid plist. sentry-cli
# (`react-native xcode`, in the bundle phase) and other tooling parse it
# directly; an `#if` block makes it invalid and aborts packaging. Release must
# also never register a scheme that the mock harness listens on.
#
# Xcode runs this phase after ProcessInfoPlistFile and before code signing, so
# the built app carries the scheme while the checked-in plist stays untouched.

case "${CONFIGURATION:-}" in
  Debug | Regression) ;;
  *)
    echo "info: ${CONFIGURATION:-unknown} configuration does not use the mock scheme; skipping"
    exit 0
    ;;
esac

if [ -z "${RABBYMOCK_SCHEMA:-}" ]; then
  echo "info: RABBYMOCK_SCHEMA is not set for ${CONFIGURATION}; skipping mock URL scheme"
  exit 0
fi

: "${TARGET_BUILD_DIR:?Xcode TARGET_BUILD_DIR is required}"
: "${INFOPLIST_PATH:?Xcode INFOPLIST_PATH is required}"

PLIST="${TARGET_BUILD_DIR}/${INFOPLIST_PATH}"
PLIST_BUDDY=/usr/libexec/PlistBuddy

if [ ! -f "$PLIST" ]; then
  echo "error: built Info.plist not found at $PLIST" >&2
  exit 1
fi

if ! "$PLIST_BUDDY" -c "Print :CFBundleURLTypes" "$PLIST" >/dev/null 2>&1; then
  "$PLIST_BUDDY" -c "Add :CFBundleURLTypes array" "$PLIST"
fi

# Idempotent: incremental builds may reuse an already patched plist.
i=0
while "$PLIST_BUDDY" -c "Print :CFBundleURLTypes:$i" "$PLIST" >/dev/null 2>&1; do
  j=0
  while scheme=$("$PLIST_BUDDY" -c "Print :CFBundleURLTypes:$i:CFBundleURLSchemes:$j" "$PLIST" 2>/dev/null); do
    if [ "$scheme" = "$RABBYMOCK_SCHEMA" ]; then
      echo "info: URL scheme $RABBYMOCK_SCHEMA already registered"
      exit 0
    fi
    j=$((j + 1))
  done
  i=$((i + 1))
done

"$PLIST_BUDDY" \
  -c "Add :CFBundleURLTypes:$i dict" \
  -c "Add :CFBundleURLTypes:$i:CFBundleURLSchemes array" \
  -c "Add :CFBundleURLTypes:$i:CFBundleURLSchemes:0 string $RABBYMOCK_SCHEMA" \
  "$PLIST"

# Fail loudly if the write did not land: a silent miss only shows up later as a
# dead deeplink on a device.
if ! "$PLIST_BUDDY" -c "Print :CFBundleURLTypes:$i:CFBundleURLSchemes:0" "$PLIST" | grep -Fxq "$RABBYMOCK_SCHEMA"; then
  echo "error: failed to register mock URL scheme $RABBYMOCK_SCHEMA in $PLIST" >&2
  exit 1
fi

echo "info: registered URL scheme $RABBYMOCK_SCHEMA"
