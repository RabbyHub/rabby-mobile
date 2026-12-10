#!/usr/bin/env bash
# Keep Xcode's incremental build alive across regenerating steps.
#
# llbuild decides dirtiness from file signatures (mtime + size), not content, so
# a code generator that rewrites byte-identical files still forces a full
# recompile. Snapshot the tree before the generator runs, then restore the old
# mtime for every file whose content is unchanged.
#
# Usage: stabilize-mtimes.sh snapshot <dir> <state-dir>
#        stabilize-mtimes.sh restore  <dir> <state-dir>
set -euo pipefail

mode="${1:-}"
target="${2:-}"
state="${3:-}"

if [ -z "$mode" ] || [ -z "$target" ] || [ -z "$state" ]; then
  echo "usage: stabilize-mtimes.sh snapshot|restore <dir> <state-dir>" >&2
  exit 2
fi

mtime_of() {
  if stat -f %m "$1" >/dev/null 2>&1; then
    stat -f %m "$1"
  else
    stat -c %Y "$1"
  fi
}

hash_of() {
  if command -v shasum >/dev/null 2>&1; then
    shasum -a 256 "$1" | awk '{print $1}'
  else
    sha256sum "$1" | awk '{print $1}'
  fi
}

case "$mode" in
  snapshot)
    mkdir -p "$state"
    : >"$state/files.txt"
    if [ -d "$target" ]; then
      while IFS= read -r -d '' file; do
        printf '%s\t%s\t%s\n' "$(mtime_of "$file")" "$(hash_of "$file")" "${file#"$target"/}" >>"$state/files.txt"
      done < <(find "$target" -type f -print0)
    fi
    ;;
  restore)
    [ -f "$state/files.txt" ] || exit 0
    while IFS=$'\t' read -r mtime hash rel; do
      file="$target/$rel"
      [ -f "$file" ] || continue
      [ "$(hash_of "$file")" = "$hash" ] || continue
      if [ "$(mtime_of "$file")" = "$mtime" ]; then
        continue
      fi
      stamp="$(date -r "$mtime" +%Y%m%d%H%M.%S 2>/dev/null || date -d "@$mtime" +%Y%m%d%H%M.%S)"
      touch -t "$stamp" "$file"
    done <"$state/files.txt"
    ;;
  *)
    echo "unknown mode: $mode" >&2
    exit 2
    ;;
esac
