---
name: tmp-feature-test-release
description: Promote one or more committed changes onto the Thursday tmp branch, push the result without disturbing the current worktree, and dispatch the Rabby Mobile Feature Test workflow in RabbyHub/rabby-ci. Use when Codex needs to merge a fix into `tmp/YYYYMMDD`, especially the current Thursday tmp branch, and start a feature test build.
---

# Tmp Feature Test Release

Prefer the bundled script for this workflow:

```bash
skills/tmp-feature-test-release/scripts/promote_to_tmp_feature_test.sh --commit <sha>
```

Follow these rules:

- Start from committed changes only. Do not try to release uncommitted workspace state.
- Keep the user's main worktree untouched. Use the script's isolated worktree flow instead of switching branches in place.
- Default to the upcoming Thursday tmp branch in `Asia/Shanghai` unless the user names a different `tmp/*` branch.
- Assume the release target is `origin/develop` when the tmp branch does not exist yet. The script mirrors `.github/workflows/create_tmp_release_branch.yml` and creates the remote tmp branch from `origin/develop`.
- The Feature Test workflow lives in `RabbyHub/rabby-ci` as `rabby-mobile-feature-test.yml`; the script dispatches it there with `ref=<tmp branch>` and `REALLY_UPLOAD=true`.
- `--machine`, `--pod-cache`, `--nm-cache` and `--gradle-cache` are accepted for compatibility but ignored: rabby-ci owns the runner choice and cache flags.
- Re-read `RabbyHub/rabby-ci`'s `.github/workflows/rabby-mobile-feature-test.yml` before editing the script if the workflow inputs may have changed.
- Re-read [.github/workflows/create_tmp_release_branch.yml](../../.github/workflows/create_tmp_release_branch.yml) before editing branch-creation logic.

Use these examples as the default entry points:

```bash
# Release the current HEAD commit to this Thursday's tmp branch and trigger Feature Test
skills/tmp-feature-test-release/scripts/promote_to_tmp_feature_test.sh

# Release a specific fix commit to the current Thursday tmp branch
skills/tmp-feature-test-release/scripts/promote_to_tmp_feature_test.sh --commit 2dd2daa6b

# Override the tmp branch (the runner flags remain accepted but are ignored)
skills/tmp-feature-test-release/scripts/promote_to_tmp_feature_test.sh \
  --commit 2dd2daa6b \
  --tmp-branch tmp/20260410
```

Report these values after running the script:

- target tmp branch
- pushed SHA
- Feature Test run URL, if dispatched
- any non-default flags you used

If cherry-pick fails, inspect the preserved worktree printed by the script and resolve conflicts there instead of modifying the user's original checkout.
