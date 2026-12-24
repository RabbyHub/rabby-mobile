'use strict';

// Contract test for the Podfile's warm-Pods Hermes configuration marker sync.
// The real Ruby helper runs against a fake Hermes framework and a stubbed nm;
// no CocoaPods or native build is invoked.
const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { test } = require('node:test');

const mobile = path.resolve(__dirname, '..');
const helper = path.join(mobile, 'ios/patches/hermes_build_configuration.rb');
const rn082FrameworkPath = path.join(
  'hermes-engine/destroot/Library/Frameworks/universal/hermesvm.xcframework/ios-arm64/hermesvm.framework/hermesvm',
);
const rn081FrameworkPath = path.join(
  'hermes-engine/destroot/Library/Frameworks/universal/hermes.xcframework/ios-arm64/hermes.framework/hermes',
);
const hasRuby = spawnSync('ruby', ['-v'], { encoding: 'utf8' }).status === 0;

function fixture(
  t,
  { framework, marker, frameworkLayout = rn082FrameworkPath },
) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'rabby-hermes-marker-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const podsRoot = path.join(root, 'Pods');
  const bin = path.join(root, 'bin');
  fs.mkdirSync(bin, { recursive: true });
  const nm = path.join(bin, 'nm');
  fs.writeFileSync(
    nm,
    [
      '#!/bin/sh',
      'if grep -q DEBUG "$1" 2>/dev/null; then',
      '  echo "0000000000000000 T hermes::vm::Runtime::debugJavaScript"',
      'else',
      '  echo "0000000000000000 T hermes::vm::Runtime::other"',
      'fi',
      '',
    ].join('\n'),
    { mode: 0o755 },
  );

  const frameworkFile = path.join(podsRoot, frameworkLayout);
  if (framework !== undefined) {
    fs.mkdirSync(path.dirname(frameworkFile), { recursive: true });
    fs.writeFileSync(frameworkFile, framework);
  }
  const markerFile = path.join(podsRoot, '.last_build_configuration');
  if (marker !== undefined) {
    fs.mkdirSync(podsRoot, { recursive: true });
    fs.writeFileSync(markerFile, marker);
  }

  return {
    podsRoot,
    frameworkFile,
    syncMarker() {
      const result = spawnSync(
        'ruby',
        [
          '-e',
          'require File.expand_path(ARGV[0]); HermesBuildConfiguration.sync_marker!(ARGV[1])',
          helper,
          podsRoot,
        ],
        {
          encoding: 'utf8',
          env: {
            ...process.env,
            PATH: `${bin}:${process.env.PATH || ''}`,
          },
        },
      );
      assert.equal(
        result.status,
        0,
        `ruby helper failed:\n${result.stdout}\n${result.stderr}`,
      );
    },
    readMarker() {
      return fs.existsSync(markerFile)
        ? fs.readFileSync(markerFile, 'utf8').trim()
        : null;
    },
  };
}

// RN's replace_hermes_version.js: a missing marker is assumed to be Debug.
function shouldReplaceHermes(marker, configuration) {
  if (marker != null) {
    return marker !== configuration;
  }
  return configuration !== 'Debug';
}

test(
  'release build -> unchanged pod install -> debug build keeps the Release marker',
  { skip: !hasRuby },
  t => {
    const f = fixture(t, { framework: 'RELEASE', marker: 'Release' });

    // No-op pod install: the installed framework is still Release.
    f.syncMarker();
    assert.equal(f.readMarker(), 'Release');
    // The next Debug build must still replace the Release framework.
    assert.equal(shouldReplaceHermes(f.readMarker(), 'Debug'), true);

    // Once the Debug build swaps the framework, the next install records it.
    fs.writeFileSync(f.frameworkFile, 'DEBUG');
    f.syncMarker();
    assert.equal(f.readMarker(), 'Debug');
  },
);

test(
  'version switch with stale release marker syncs to the debug framework',
  { skip: !hasRuby },
  t => {
    const f = fixture(t, { framework: 'DEBUG', marker: 'Release' });
    f.syncMarker();
    assert.equal(f.readMarker(), 'Debug');
    assert.equal(shouldReplaceHermes(f.readMarker(), 'Release'), true);
  },
);

test(
  'missing marker with a release framework is not treated as debug',
  { skip: !hasRuby },
  t => {
    const f = fixture(t, { framework: 'RELEASE', marker: undefined });
    f.syncMarker();
    assert.equal(f.readMarker(), 'Release');
    assert.equal(shouldReplaceHermes(f.readMarker(), 'Debug'), true);
  },
);

test(
  'an unreadable or absent framework preserves the existing marker',
  { skip: !hasRuby },
  t => {
    const f = fixture(t, { framework: undefined, marker: 'Release' });
    f.syncMarker();
    assert.equal(f.readMarker(), 'Release');
  },
);

test(
  'legacy RN 0.81 hermes.xcframework layout still syncs the marker',
  { skip: !hasRuby },
  t => {
    const f = fixture(t, {
      framework: 'DEBUG',
      marker: 'Release',
      frameworkLayout: rn081FrameworkPath,
    });
    f.syncMarker();
    assert.equal(f.readMarker(), 'Debug');
  },
);
