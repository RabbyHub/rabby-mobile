#!/usr/bin/env bash
# Xcode compilation cache (LLVM CAS) for the iOS builds.
#
# Swift and Clang compilations are content-addressed: a changed source, flag,
# compiler or module dependency misses, everything else is reused. The CAS is
# kept outside the temporary DerivedData so it survives across CI runs; Xcode
# evicts nothing on its own, so prune this directory (or the whole build-cache
# root) when it grows.
#
# Usage: rabby_ios_compilation_cache_xcargs   -> prints xcodebuild/gym xcargs
rabby_ios_compilation_cache_xcargs() {
  # Measured 2026-11-29 on the Release archive: enabling Xcode's CAS makes every
  # build recompile all 2292 Pods objects (2292 every run), while turning it off
  # restores incremental builds (2292 -> 0 CompileC on the third run). Until the
  # CAS configuration is proven, it is opt-in only.
  if [ "${RABBY_IOS_COMPILATION_CACHE:-off}" != "on" ]; then
    return 0
  fi
  local root="${RABBY_MOBILE_TURBO_LOCAL_CACHE_ROOT:-$HOME/Library/Caches/rabby-mobile/build-cache}"
  local cas="$root/swift-cas"
  mkdir -p "$cas" 2>/dev/null || true
  # Xcode only caches Swift compilations when explicit module builds are on; the
  # archive otherwise warns "swift compiler caching requires explicit module
  # build" and re-runs every SwiftCompile.
  printf 'COMPILATION_CACHE_ENABLE_CACHING=YES COMPILATION_CACHE_KEEP_CAS_DIRECTORY=YES COMPILATION_CACHE_CAS_PATH=%s SWIFT_ENABLE_EXPLICIT_MODULES=YES' "$cas"
}
