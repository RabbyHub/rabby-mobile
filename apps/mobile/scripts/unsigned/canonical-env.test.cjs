'use strict';

// Contract test for the unsigned build's canonical environment allowlist.
const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');
const path = require('node:path');
const { test } = require('node:test');

const script = path.join(__dirname, 'canonical-env.sh');

test('preserves the CocoaPods local-podspec recovery opt-in and drops ambient knobs', () => {
  const probe = [
    'source "$1"',
    'unsigned_apply_canonical_env',
    'printf "retry=%s\\n" "${RABBY_MOBILE_COCOAPODS_CLEAR_LOCAL_PODSPECS_RETRY:-}"',
    'printf "skip_repo_update=%s\\n" "${RABBY_MOBILE_COCOAPODS_SKIP_REPO_UPDATE:-}"',
    'printf "leak=%s\\n" "${RABBY_MOBILE_AMBIENT_LEAK:-}"',
    'printf "code=%s\\n" "${RABBY_MOBILE_CODE:-}"',
  ].join('\n');

  const result = spawnSync(
    '/bin/bash',
    ['-c', probe, 'canonical-env-test', script],
    {
      encoding: 'utf8',
      env: {
        ...process.env,
        RABBY_MOBILE_COCOAPODS_CLEAR_LOCAL_PODSPECS_RETRY: 'true',
        RABBY_MOBILE_COCOAPODS_SKIP_REPO_UPDATE: 'true',
        RABBY_MOBILE_AMBIENT_LEAK: 'must-be-dropped',
        RABBY_MOBILE_CODE: 'fixture-code',
      },
    },
  );

  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /^retry=true$/m);
  assert.match(result.stdout, /^skip_repo_update=true$/m);
  assert.match(result.stdout, /^leak=$/m);
  assert.match(result.stdout, /^code=fixture-code$/m);
});
