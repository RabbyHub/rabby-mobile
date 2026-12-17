'use strict';

// Contract test for the unsigned build's canonical environment allowlist.
// The allowlist is the grep -vE pattern that decides which ambient
// RABBY_MOBILE_* variables are unset before an unsigned build.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { test } = require('node:test');

const script = path.join(__dirname, 'canonical-env.sh');

function readAllowlistPattern() {
  const source = fs.readFileSync(script, 'utf8');
  const match = source.match(/grep -vE '\^RABBY_MOBILE_\(([^)]+)\)\$'/);
  assert.ok(
    match,
    'canonical-env.sh must keep the RABBY_MOBILE_* allowlist grep',
  );
  return new RegExp(`^RABBY_MOBILE_(${match[1]})$`);
}

test('keeps the CocoaPods local-podspec recovery opt-in in the allowlist', () => {
  const allowlist = readAllowlistPattern();

  // Variables matching the allowlist are excluded from the unset loop.
  assert.equal(
    allowlist.test('RABBY_MOBILE_COCOAPODS_CLEAR_LOCAL_PODSPECS_RETRY'),
    true,
  );
  assert.equal(allowlist.test('RABBY_MOBILE_COCOAPODS_SKIP_REPO_UPDATE'), true);
  assert.equal(allowlist.test('RABBY_MOBILE_COCOAPODS_ALWAYS_INSTALL'), true);

  // Ambient/build-only knobs outside the allowlist are still dropped.
  assert.equal(allowlist.test('RABBY_MOBILE_AMBIENT_LEAK'), false);
});
