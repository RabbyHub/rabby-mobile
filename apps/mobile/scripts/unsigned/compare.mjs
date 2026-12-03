#!/usr/bin/env node
/**
 * Compare two attest.json files produced by two independent builders.
 *
 * Exit code 0 means: same normalization list, same contracts/hashes. Toolchain
 * differences are reported as warnings because two builders can produce the
 * same artifact with slightly different host tool versions (for example a Node
 * patch release); the artifact comparison is the authoritative check.
 */
import fs from 'node:fs';

const [aPath, bPath] = process.argv.slice(2);
if (!aPath || !bPath) {
  console.error('usage: compare.mjs <attest-a.json> <attest-b.json>');
  process.exit(2);
}

const a = JSON.parse(fs.readFileSync(aPath, 'utf8'));
const b = JSON.parse(fs.readFileSync(bPath, 'utf8'));

const failures = [];
const warnings = [];
const notes = [];

function compare(label, left, right) {
  if (JSON.stringify(left) !== JSON.stringify(right)) {
    failures.push(
      `${label}\n    A: ${JSON.stringify(left)}\n    B: ${JSON.stringify(
        right,
      )}`,
    );
  }
}

function compareToolchain(label, left, right) {
  if (JSON.stringify(left) !== JSON.stringify(right)) {
    warnings.push(
      `${label}\n    A: ${JSON.stringify(left)}\n    B: ${JSON.stringify(
        right,
      )}`,
    );
  }
}

compare('platform', a.platform, b.platform);
compare('channel', a.channel, b.channel);
compare('commit', a.commit, b.commit);
compare('normalization', a.normalization, b.normalization);
compare('contract', a.contract, b.contract);

// Paths are expected to differ (Xcode/SDK installation paths); everything else
// in the toolchain fingerprint must match.
// Fields that provably change the artifact. Everything else in `toolchain`
// (host patch versions, installed SDK inventory, install paths) is recorded for
// diagnosis only: two builders with identical outputs may differ there.
// The checkout path is mapped out of the binaries (-ffile-prefix-map) and the
// ambient Ruby only drives the pinned CocoaPods, so neither is a contract field.
const COMPARED_TOOLCHAIN_KEYS = [
  'xcode',
  'xcode_build',
  'node',
  'cocoapods',
  'gradle_wrapper',
  'ndk_version',
  'build_tools_version',
];
for (const key of COMPARED_TOOLCHAIN_KEYS) {
  compareToolchain(`toolchain.${key}`, a.toolchain?.[key], b.toolchain?.[key]);
}
for (const key of Object.keys(a.toolchain || {})) {
  if (COMPARED_TOOLCHAIN_KEYS.includes(key)) continue;
  if (JSON.stringify(a.toolchain[key]) !== JSON.stringify(b.toolchain?.[key])) {
    notes.push(
      `host-only difference toolchain.${key}: ${JSON.stringify(
        a.toolchain[key],
      )} vs ${JSON.stringify(b.toolchain?.[key])}`,
    );
  }
}

if (a.artifact || b.artifact) {
  compare('artifact.sha256', a.artifact?.sha256, b.artifact?.sha256);
  compare('artifact.size', a.artifact?.size, b.artifact?.size);
  compare(
    'artifact.bundle.sha256',
    a.artifact?.bundle?.sha256,
    b.artifact?.bundle?.sha256,
  );
}
if (a.tree || b.tree) {
  compare('tree.sha256', a.tree?.tree_sha256, b.tree?.tree_sha256);
  compare('tree.file_count', a.tree?.file_count, b.tree?.file_count);
  if (a.tree?.executable?.sha256 !== b.tree?.executable?.sha256) {
    notes.push(
      'app binary sha256 differs (canonicalisation may have missed a section)',
    );
  }
  if (
    a.tree?.tree_sha256 !== b.tree?.tree_sha256 &&
    a.toolchain?.build_root !== b.toolchain?.build_root
  ) {
    notes.push(
      `different build roots (${a.toolchain?.build_root} vs ${b.toolchain?.build_root}): suspect an uncanonicalised path`,
    );
  }
}

if (a.builder?.host !== b.builder?.host) {
  notes.push(
    `built on different machines: ${a.builder?.host} vs ${b.builder?.host}`,
  );
}

if (warnings.length) {
  console.error(`WARNING (${warnings.length})`);
  for (const warning of warnings) console.error(`  - ${warning}`);
}

if (failures.length) {
  console.error(`MISMATCH (${failures.length})`);
  for (const failure of failures) console.error(`  - ${failure}`);
  process.exit(1);
}

console.log('MATCH');
for (const note of notes) console.log(`  note: ${note}`);
console.log(`  artifact: ${a.artifact?.sha256 || a.tree?.tree_sha256}`);
console.log(
  `  normalization: ${
    a.normalization.length ? a.normalization.join(', ') : 'none'
  }`,
);
