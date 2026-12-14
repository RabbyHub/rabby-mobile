#!/usr/bin/env bash
# Build-artifact preparation shared by the unsigned lanes.
#
# These are the same steps the release lanes run before archiving/bundling, so
# the public repository can produce its unsigned artifact without depending on
# the release scripts (which live in the private CI repository).

# The resvg third-party trees are git-ignored and are normally fetched by the
# workspace postinstall. CI cleans ignored files after checkout while keeping
# Yarn's install state, so a warm checkout can skip that postinstall and leave
# the CMake build with no sources. Refetch them explicitly before native work;
# the fetch script is idempotent and pins exact upstream revisions.
unsigned_prepare_resvg_third_party() {
  local package_dir="$project_dir/../../packages/react-native-resvg"
  if [ -f "$package_dir/scripts/fetch-third-party.sh" ]; then
    bash "$package_dir/scripts/fetch-third-party.sh" || return $?
  fi
}

unsigned_prepare_android_artifacts() {
  turbo_prepare_js_dependencies || return $?
  turbo_prepare_ruby_bundle || return $?
  unsigned_prepare_resvg_third_party || return $?

  if turbo_build_enabled; then
    android_build_artifacts_key=$(turbo_compute_android_build_artifacts_key) || return $?
    if turbo_android_build_artifacts_ready "$android_build_artifacts_key"; then
      turbo_log "android build artifacts already up to date"
      return 0
    fi
  fi

  ensure_inpage_bridge_assets || return $?

  yarn check-nodeengines &&
    yarn ../mobile-local-pages make-theme &&
    yarn ../mobile-local-pages build --mode android &&
    yarn react-native-asset &&
    sh ./scripts/fns.sh reset_builtin_assets &&
    yarn buildworker:prod:android
  prepare_status=$?

  if [ $prepare_status -eq 0 ] && turbo_build_enabled; then
    turbo_mark_android_build_artifacts_ready "$android_build_artifacts_key"
  fi

  return $prepare_status
}

unsigned_prepare_ios_artifacts() {
  turbo_prepare_js_dependencies || return $?

  if turbo_build_enabled; then
    ios_build_artifacts_key=$(turbo_compute_ios_build_artifacts_key) || return $?
    if turbo_ios_build_artifacts_ready "$ios_build_artifacts_key"; then
      turbo_log "ios build artifacts already up to date"
      return 0
    fi
  fi

  ensure_inpage_bridge_assets || return $?

  # Generators rewrite ios/build/generated every run; llbuild compares mtimes, so
  # restoring the old mtime for byte-identical files keeps the Xcode build
  # incremental.
  local stabilize_state
  stabilize_state="$(mktemp -d "${TMPDIR:-/tmp}/rabby-ios-stabilize.XXXXXX")"
  bash "$project_dir/scripts/unsigned/stabilize-mtimes.sh" snapshot \
    "$project_dir/ios/build/generated" "$stabilize_state" || true

  yarn check-nodeengines &&
    yarn ../mobile-local-pages make-theme &&
    yarn ../mobile-local-pages build --mode ios &&
    yarn react-native-asset &&
    sh ./scripts/fns.sh reset_builtin_assets &&
    yarn buildworker:prod:ios &&
    yarn syncrnversion
  prepare_status=$?

  if [ -s "$stabilize_state/files.txt" ]; then
    bash "$project_dir/scripts/unsigned/stabilize-mtimes.sh" restore \
      "$project_dir/ios/build/generated" "$stabilize_state" || true
  else
    echo "[unsigned] stabilize snapshot missing (state=$stabilize_state)" >&2
  fi
  rm -rf "$stabilize_state"

  if [ $prepare_status -ne 0 ]; then
    return $prepare_status
  fi

  if turbo_build_enabled; then
    turbo_mark_ios_build_artifacts_ready "$ios_build_artifacts_key"
  fi
}

unsigned_prepare_ios_native_deps() {
  turbo_prepare_ruby_bundle || return $?
  unsigned_prepare_resvg_third_party || return $?
  turbo_prepare_cocoapods || return $?

  # RN writes codegen output into ios/build/generated/ios during pod install;
  # a cached Pods layer can lack it, so regenerate when no headers are present.
  local generated_ios_dir="$project_dir/ios/build/generated/ios"
  if [ ! -d "$generated_ios_dir" ] ||
    [ -z "$(find "$generated_ios_dir" -name '*.h' -maxdepth 3 2>/dev/null | head -1)" ]; then
    echo '[unsigned] ios codegen output missing; re-running pod install' >&2
    turbo_reinstall_cocoapods || return $?
  fi
}
