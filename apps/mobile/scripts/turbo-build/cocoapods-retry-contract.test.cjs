'use strict';

const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { test } = require('node:test');

// Exercise the unsigned build's environment filter and retry against a temporary
// Pods tree. Only the external CocoaPods command is replaced.
const harness = `
set -euo pipefail
project_dir="$PWD"
. scripts/turbo-build/_fns.sh --source-only
. scripts/unsigned/canonical-env.sh
unsigned_apply_canonical_env
project_dir="$1"
turbo_bundle_pod() {
  [ ! -d "Pods/Local Podspecs" ]
}
turbo_install_cocoapods
`;

for (const enabled of [true, false]) {
  test(`unsigned build clears stale podspecs only on opt-in (enabled=${enabled})`, t => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'rabby-podspecs-'));
    t.after(() => fs.rmSync(root, { recursive: true, force: true }));
    const specs = path.join(root, 'ios/Pods/Local Podspecs');
    fs.mkdirSync(specs, { recursive: true });

    const env = { PATH: '/usr/bin:/bin' };
    if (enabled) env.RABBY_MOBILE_COCOAPODS_CLEAR_LOCAL_PODSPECS_RETRY = 'true';
    const result = spawnSync('/bin/bash', ['-c', harness, 'test', root], {
      cwd: path.resolve(__dirname, '../..'),
      env,
      encoding: 'utf8',
    });
    assert.ifError(result.error);
    assert.equal(result.stderr, '');
    assert.equal(result.status, enabled ? 0 : 1, result.stdout);
    assert.equal(fs.existsSync(specs), !enabled);
  });
}
