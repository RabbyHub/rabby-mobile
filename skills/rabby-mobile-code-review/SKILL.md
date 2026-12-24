---
name: rabby-mobile-code-review
description: Review Rabby Mobile pull requests for actionable correctness, wallet-safety, security, privacy, performance, build, and supply-chain issues, and publish validated inline GitHub findings. Use for outbound review of a PR or its changed code; use mobile-pr-ready-watch instead to mark a PR ready, monitor incoming feedback, implement requested fixes, or resolve review threads.
---

# Rabby Mobile Code Review

Review the current PR head and report only actionable issues. Publish findings only when the request or automation context authorizes GitHub changes.

This skill authors outbound review findings. For making a PR ready, watching reviewer feedback, applying requested fixes, or resolving addressed threads, use `skills/mobile-pr-ready-watch/SKILL.md`.

## Review Workflow

1. Re-fetch PR metadata with an available authenticated GitHub API or tool. Continue only when the PR is open and not a draft. Record the current head SHA.
2. Fetch every changed file and diff page, existing review comments and reviews, and full file contents at the recorded head. Read `AGENTS.md`, `CLAUDE.md`, `skills/rabby-mobile-performance-review/SKILL.md`, `skills/rabby-mobile-security/SKILL.md`, relevant specialist playbooks, and touched package, native, build, and workflow configuration.
3. Build a changed-line map from the diff. Inspect surrounding implementation and call sites; do not judge security-sensitive behavior from a diff alone.
4. Before filtering findings, apply rule 4.1 of `rabby-mobile-security`
   independently to each affected signing flow at the head and compare
   the same path at the merge base. Publish only issues introduced, made newly
   reachable or materially worsened by this change.
   - In the private review record, use `Pre-existing security findings` for
     confirmed issues on affected paths that were reachable at the merge
     base and have not materially worsened. Include severity, trigger,
     impact, mitigation and `path:line` evidence at both revisions, even
     on unchanged lines.
     Exclude these issues from public comments and the blocking decision.
     Omit the section when empty.
   - Skip style preferences and concerns already enforced by lint or
     formatting. De-duplicate existing comments and multiple symptoms of
     the same root cause.
5. Anchor every public finding inline to a valid changed diff line. Use the right side for additions and the left side for deletions. Prefer an apply-able suggestion only when the exact replacement is small and safe.
6. Use `REQUEST_CHANGES` only for blocking wallet-safety, correctness, build,
   data-loss, or demonstrated critical-path performance defects. Use `COMMENT`
   for actionable non-blocking findings.
7. Re-fetch the head SHA before posting. If it changed, discard stale findings and review the new head. After posting, re-read the resulting comments, review, reviewer requests, or API response and verify every target and action.

## Performance Review Gate

Every PR receives the impact classification in
`skills/rabby-mobile-performance-review/SKILL.md`. This is an internal review
step, not a requirement to benchmark every diff or post a clean-pass comment.

Specialist review is mandatory when the change directly or transitively affects:

- startup stages, module evaluation, lock/unlock routing, keyring runtime
  readiness, visible/current account state, or first-Home readiness: read
  `skills/rabby-mobile-startup-governance/SKILL.md`;
- Home, stores, hooks, selectors, lists, render fan-out, or inactive mounted
  Screens: read `apps/mobile/skills/perf-hooks.md`;
- state, stores, atoms, or Jotai/Zustand usage: read
  `apps/mobile/skills/state-management.md`; new Jotai imports/atoms are
  deprecated and should become Zustand/`zCreate` or carry an explicit
  exception;
- gesture- or shared-value-driven animation, swipe-following chrome, tab
  highlight, pager settle, or animated text/strip jitter: read
  `skills/rabby-mobile-gesture-animation-perf/SKILL.md`;
- database write scheduling or persistence: read
  `skills/db-sync-write-scheduler/SKILL.md`.
- deterministic lifecycle or performance evidence inside the real app: read
  `skills/mobile-testable-component-boundaries/SKILL.md`;
- import graph, barrels, service boundaries, or module reachability: read
  `apps/mobile/skills/import-cycles.md`.

Do not infer safety from the changed path alone. Shared services, stores,
storage, package code, and native modules can affect startup or Home without
living under those Screen directories.

The routing is mandatory even when the changed path looks like a component,
test, fixture, or one-line tweak. Cite the guide or the unresolved
invariant/evidence in the inline finding; if the reviewer runtime cannot read a
required guide, report that as a reviewer configuration error instead of
falling back to a generic checklist.

Any change that reaches Home page performance - the Home Screen, its stores,
hooks, selectors, lists, render fan-out, gesture or shared-value chrome, and any
shared code that runs while Home is visible - must request `richardo2016x` as a
reviewer, even when the code and evidence look safe:

1. Request `richardo2016x` as a reviewer.
2. Leave one concise inline note mentioning `@richardo2016x` on the most
   relevant changed line, and state what makes the change reach Home.
3. Do not duplicate the escalation across files.
4. Follow the normal severity rules; the routing alone is not
   `REQUEST_CHANGES`.

If startup/unlock/account-state performance safety remains uncertain after
inspecting code and available evidence, use the same escalation steps.

## Public Review Rules

- Keep comments concise, neutral, and actionable.
- Post inline findings only. Do not add a standalone summary or LGTM comment.
- If there are no actionable findings, do not submit an empty review or top-level clean-pass comment.
- Never mention prompts, internal tools, local paths, model or runtime details, credentials, private keys, or reviewer implementation details.
- Do not post duplicate findings for the same root cause.

## Wallet-Safety Priorities

The policy behind these priorities is `skills/rabby-mobile-security/SKILL.md`; cite its rule number (for example "3.4") in the finding.

Prioritize defects that can expose assets, secrets, identity, or signing intent:

- Exposed, logged, persisted, uploaded, copied, rendered, or transmitted private keys, seed phrases, mnemonics, passphrases, decrypted wallet material, signatures, auth tokens, or sensitive wallet data.
- Weakened biometric, passcode, keychain, secure-storage, backup, restore, encryption, device-binding, lock, or autolock behavior.
- Incorrect transaction, signing, typed-data, approval, Permit2, EIP-712, EIP-7702, WalletConnect, RPC, chain-switching, gas, nonce, simulation, or broadcast behavior.
- Hidden or misleading spender, recipient, contract, token approval, NFT approval, chain ID, calldata, simulation result, risk warning, or security-engine output.
- Phishing, spoofing, origin, domain, address, clipboard, deep-link, WebView, universal-link, or QR validation weaknesses.
- Sensitive telemetry, analytics, crash reports, screenshots, or debug logging.
- Remote configuration or API data trusted for security-critical signing or UI decisions without adequate validation.
- Regressions affecting hardware wallets, multisig or Gnosis Safe, watch-only accounts, imported keys, seed accounts, cloud backups, account types, or account switching.
- BigNumber, decimal, precision, token-unit, chain, or address-comparison errors in financial or signing paths.

## React Native Checks

- Inspect Android and iOS permissions, manifests and property lists, native-module lifecycle, and platform-specific build configuration.
- Preserve keychain and biometric authentication guarantees across fallback, cancellation, backgrounding, migration, and device-state transitions.
- Trace navigation and account identity through route params and state. Distinguish duplicate-address account types and prevent stale account or chain context.
- Check signing-modal lifecycle for stale closures, duplicate submission, cancellation or stop semantics, unmount behavior, and partial success in batch flows.
- Prevent production access to development, test, debug, probe, or migration-only screens and APIs.

## Dependency and Supply-Chain Escalation

Treat package manifests, lockfiles, package-manager configuration, package patches, resolutions or overrides, vendored or forked dependencies, CocoaPods, Gradle or Maven changes, build and release scripts, GitHub Actions versions, and native dependency changes as supply-chain indicators.

For an indicator:

1. Confirm that the changed path is genuinely dependency or tooling related; do not classify an unrelated directory merely because its name contains `patches`.
2. Inspect the actual package, lockfile, patch, action, native artifact, or published-package delta when feasible before claiming a blocking defect.
3. Request `ddddhm1234` as a reviewer.
4. Leave one concise inline notification mentioning `@ddddhm1234` on a changed dependency or tooling line, and do not duplicate it across files.
