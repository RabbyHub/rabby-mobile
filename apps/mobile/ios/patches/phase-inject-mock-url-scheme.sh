#!/bin/bash
set -euo pipefail

# Registers the devtools mock deeplink scheme (RABBYMOCK_SCHEMA) in the built
# app's Info.plist. Only the Debug and Regression configurations set
# RABBYMOCK_SCHEMA, so Release builds leave the plist untouched.
#
# This is done here instead of with `#if` in RabbyMobile/Info.plist: sentry-cli
# (`react-native xcode`, in the bundle phase) parses that source file directly
# to name the release, and preprocessor lines make it an invalid plist, which
# fails Release archives.

if [ -z "${RABBYMOCK_SCHEMA:-}" ]; then
  echo "info: RABBYMOCK_SCHEMA is not set for ${CONFIGURATION:-this configuration}; skipping mock URL scheme"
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
echo "info: registered URL scheme $RABBYMOCK_SCHEMA"
