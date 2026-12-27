/* eslint-disable jsdoc/require-description, jsdoc/require-param-description, jsdoc/require-returns-description */
const { execFileSync } = require('child_process');
const fs = require('fs');
const assert = require('node:assert/strict');
const nodeTest = require('node:test');
const path = require('path');

const {
  analyzeFiles,
  createGitLoader,
  evaluateRecords,
  isExempt,
  listChangedFiles,
  parseGemLock,
  parseManifestChanges,
  parsePodLock,
  parseYarnLock,
  parseYarnRegistryConfig,
  readNpmExemptions,
  resolveMergeBase,
  resolveNpmRegistry,
} = require('./check-dependency-cooldown');

const BASE = 'base';
const HEAD = 'head';

/**
 * @param {Record<string, string>} files
 * @returns {function(string, string): Promise<string>}
 */
function loader(files) {
  return async (filename, ref) => files[`${ref}:${filename}`] || '';
}

nodeTest('parses npm, patch, alias, and workspace Yarn resolutions', () => {
  const lock = `"mixpanel-react-native@npm:4.1.0":
  version: 4.1.0
  resolution: "mixpanel-react-native@npm:4.1.0"

"react-native-mmkv-legacy@patch:react-native-mmkv@npm%3A2.12.2#./patch":
  version: 2.12.2
  resolution: "react-native-mmkv-legacy@patch:react-native-mmkv@npm%3A2.12.2#./patch"

"@rabby-wallet/base-utils@workspace:packages/base-utils":
  version: 0.0.0
  resolution: "@rabby-wallet/base-utils@workspace:packages/base-utils"
`;
  const versions = [...parseYarnLock(lock).values()];
  assert.deepEqual(
    versions.map(record => [record.name, record.version]),
    [
      ['mixpanel-react-native', '4.1.0'],
      ['react-native-mmkv', '2.12.2'],
    ],
  );
});

nodeTest(
  'checks exact manifest changes without treating pinning or patches as new versions',
  () => {
    const base = JSON.stringify({
      dependencies: { same: '^1.0.0', changed: '1.0.0', removed: '1.0.0' },
      resolutions: {},
    });
    const head = JSON.stringify({
      dependencies: {
        same: '1.0.0',
        changed: '2.0.0',
        added: '3.0.0',
        ranged: '^4.0.0',
        local: 'workspace:^',
      },
      resolutions: {
        'react-native-reanimated@3.19.5':
          'patch:react-native-reanimated@npm%3A3.19.5#./reanimated.patch',
      },
    });
    const result = parseManifestChanges(base, head, 'package.json');
    assert.deepEqual(
      result.changes.map(change => [change.name, change.version]),
      [
        ['changed', '2.0.0'],
        ['added', '3.0.0'],
      ],
    );
    assert.equal(result.resolutionProblems.length, 1);
    assert.match(result.resolutionProblems[0], /ranged/u);
  },
);

nodeTest('distinguishes remote Pods from local React Native pods', () => {
  const lock = `PODS:
  - Firebase/Core (11.4.0)
  - RNScreens (4.22.0)
  - RabbyDurationPicker (1.0.0)

DEPENDENCIES:
  - Firebase/Core
  - RNScreens

EXTERNAL SOURCES:
  RNScreens:
    :path: "../node_modules/react-native-screens"
  RabbyDurationPicker:
    :path: "../node_modules/@rabby-wallet/react-native-duration-picker"

SPEC CHECKSUMS:
  Firebase: abc
`;
  const versions = [...parsePodLock(lock).values()];
  assert.equal(
    versions.find(record => record.name === 'Firebase').local,
    false,
  );
  assert.equal(
    versions.find(record => record.name === 'RNScreens').local,
    true,
  );
  assert.equal(
    versions.find(record => record.name === 'RabbyDurationPicker').local,
    true,
  );
});

nodeTest(
  'skips local podspecs but checks registry Pods and remote podspecs',
  async () => {
    const filename = 'apps/mobile/ios/Podfile.lock';
    const result = await analyzeFiles({
      files: [{ filename, status: 'modified' }],
      loadText: loader({
        [`${BASE}:${filename}`]: `PODS:
  - hermes-engine (0.81.6)

DEPENDENCIES:

EXTERNAL SOURCES:
  hermes-engine:
    :podspec: "../node_modules/react-native/sdks/hermes-engine/hermes-engine.podspec"
`,
        [`${HEAD}:${filename}`]: `PODS:
  - hermes-engine (0.82.1):
    - hermes-engine/Pre-built (= 0.82.1)
  - hermes-engine/Pre-built (0.82.1)
  - MMKVCore (2.4.0)
  - Local (1.0.0)
  - Remote (1.0.0)
  - SchemeRelative (1.0.0)

DEPENDENCIES:

EXTERNAL SOURCES:
  hermes-engine:
    :podspec: "../node_modules/react-native/sdks/hermes-engine/hermes-engine.podspec"
    :tag: hermes-2025-09-01-RNv0.82.0
  Local:
    :podspec: 'specs/Local.podspec.json'
  Remote:
    :podspec: "https://example.org/Remote.podspec"
  SchemeRelative:
    :podspec: //example.org/SchemeRelative.podspec
`,
      }),
      baseSha: BASE,
      headSha: HEAD,
    });
    assert.deepEqual(result.problems, []);
    assert.deepEqual(
      result.records.map(record => record.name),
      ['MMKVCore', 'Remote', 'SchemeRelative'],
    );
  },
);

nodeTest(
  'checks a local Pod moved to the registry at the same version',
  async () => {
    const filename = 'Podfile.lock';
    const lock = `PODS:
  - SomePod (1.0.0)

DEPENDENCIES:
  - SomePod
`;
    const result = await analyzeFiles({
      files: [{ filename, status: 'modified' }],
      loadText: loader({
        [`${BASE}:${filename}`]: `${lock}
EXTERNAL SOURCES:
  SomePod:
    :podspec: ./SomePod.podspec
`,
        [`${HEAD}:${filename}`]: lock,
      }),
      baseSha: BASE,
      headSha: HEAD,
    });
    assert.deepEqual(result.problems, []);
    assert.deepEqual(
      result.records.map(record => record.name),
      ['SomePod'],
    );
  },
);

nodeTest('parses Bundler gems from a lockfile starting with GEM', () => {
  const versions = [
    ...parseGemLock(`GEM
  remote: https://rubygems.org/
  specs:
    cocoapods (1.14.3)
    fastlane (2.225.0)
      addressable (>= 2.3)

PLATFORMS
  ruby
`).values(),
  ];
  assert.deepEqual(
    versions.map(record => [record.name, record.version]),
    [
      ['cocoapods', '1.14.3'],
      ['fastlane', '2.225.0'],
    ],
  );
});

nodeTest(
  'collects changed registry versions across all supported file types',
  async () => {
    const files = [
      { filename: 'apps/mobile/package.json', status: 'modified' },
      { filename: 'yarn.lock', status: 'modified' },
      { filename: 'apps/mobile/android/app/build.gradle', status: 'modified' },
      {
        filename: 'apps/mobile/android/app/gradle.lockfile',
        status: 'modified',
      },
      { filename: 'apps/mobile/ios/Podfile.lock', status: 'modified' },
      { filename: 'apps/mobile/Gemfile.lock', status: 'modified' },
    ];
    const contents = {
      [`${BASE}:apps/mobile/package.json`]: JSON.stringify({
        dependencies: { 'old-package': '1.0.0' },
      }),
      [`${HEAD}:apps/mobile/package.json`]: JSON.stringify({
        dependencies: { 'old-package': '1.0.0', 'new-package': '2.0.0' },
      }),
      [`${BASE}:yarn.lock`]: '',
      [`${HEAD}:yarn.lock`]: `"new-package@npm:2.0.0":
  version: 2.0.0
  resolution: "new-package@npm:2.0.0"
`,
      [`${BASE}:apps/mobile/android/app/build.gradle`]: '',
      [`${HEAD}:apps/mobile/android/app/build.gradle`]: `dependencies {
  implementation platform('com.google.firebase:firebase-bom:33.2.0')
  testImplementation 'junit:junit:4.13.2'
  implementation 'com.example:dynamic:+'
}`,
      [`${BASE}:apps/mobile/android/app/gradle.lockfile`]: '',
      [`${HEAD}:apps/mobile/android/app/gradle.lockfile`]:
        'com.example:dynamic:2.1.0=compileClasspath\n',
      [`${BASE}:apps/mobile/ios/Podfile.lock`]: `PODS:
  - Firebase/Core (10.0.0)

DEPENDENCIES:
`,
      [`${HEAD}:apps/mobile/ios/Podfile.lock`]: `PODS:
  - Firebase/Core (11.4.0)

DEPENDENCIES:
`,
      [`${BASE}:apps/mobile/Gemfile.lock`]: `GEM
  specs:
    fastlane (2.224.0)
`,
      [`${HEAD}:apps/mobile/Gemfile.lock`]: `GEM
  specs:
    fastlane (2.225.0)
`,
    };
    const result = await analyzeFiles({
      files,
      loadText: loader(contents),
      baseSha: BASE,
      headSha: HEAD,
    });
    assert.deepEqual(
      result.records.map(record => [
        record.ecosystem,
        record.name,
        record.version,
      ]),
      [
        ['npm', 'new-package', '2.0.0'],
        ['maven', 'com.google.firebase:firebase-bom', '33.2.0'],
        ['maven', 'junit:junit', '4.13.2'],
        ['maven', 'com.example:dynamic', '2.1.0'],
        ['cocoapods', 'Firebase', '11.4.0'],
        ['rubygems', 'fastlane', '2.225.0'],
      ],
    );
    assert.deepEqual(result.problems, []);
  },
);

nodeTest(
  'reports an unresolved dynamic Gradle version without a lock entry',
  async () => {
    const result = await analyzeFiles({
      files: [{ filename: 'android/app/build.gradle', status: 'modified' }],
      loadText: loader({
        [`${HEAD}:android/app/build.gradle`]:
          "implementation 'com.example:dynamic:+'",
      }),
      baseSha: BASE,
      headSha: HEAD,
    });
    assert.equal(result.records.length, 0);
    assert.equal(result.problems.length, 1);
    assert.match(result.problems[0], /dynamic/u);
  },
);

nodeTest(
  'enforces the exact 30-day boundary and existing npm exemptions',
  async () => {
    const now = new Date('2026-12-11T00:00:00.000Z');
    const records = [
      { ecosystem: 'npm', name: 'exact', version: '1.0.0' },
      { ecosystem: 'npm', name: 'recent', version: '1.0.0' },
      { ecosystem: 'npm', name: '@rabby-wallet/internal', version: '1.0.0' },
      { ecosystem: 'cocoapods', name: 'Unknown', version: '1.0.0' },
    ];
    const results = await evaluateRecords({
      records,
      exemptions: ['@rabby-wallet/*'],
      minimumAgeDays: 30,
      now,
      lookup: async record => {
        if (record.name === 'exact') {
          return {
            publishedAt: new Date('2026-11-11T00:00:00.000Z'),
            source: 'test',
          };
        }
        if (record.name === 'recent') {
          return {
            publishedAt: new Date('2026-11-11T00:00:00.001Z'),
            source: 'test',
          };
        }
        throw new Error('timestamp unavailable');
      },
    });
    assert.deepEqual(
      results.map(result => result.status),
      ['pass', 'fail', 'exempt', 'error'],
    );
    assert.equal(isExempt(records[2], ['@rabby-wallet/*']), true);
  },
);

nodeTest('reads the repository npm preapproved package list', () => {
  const exemptions = readNpmExemptions(`npmMinimalAgeGate: 15d
npmPreapprovedPackages:
  - '@rabby-wallet/*'
  - '@debank/*'
  - example-package

nodeLinker: node-modules
`);
  assert.deepEqual(exemptions, [
    '@rabby-wallet/*',
    '@debank/*',
    'example-package',
  ]);
});

nodeTest(
  'resolves Yarn default and scoped registries and strips credentials',
  () => {
    const config =
      parseYarnRegistryConfig(`npmRegistryServer: 'https://registry.npmmirror.com'
npmScopes:
  rabby-wallet:
    npmRegistryServer: 'https://user:pass@npm.internal.example/private/'
`);
    assert.equal(
      resolveNpmRegistry('lodash', config),
      'https://registry.npmmirror.com',
    );
    assert.equal(
      resolveNpmRegistry('@rabby-wallet/rabby-api', config),
      'https://npm.internal.example/private',
    );
    assert.deepEqual(config.registryExceptions, [
      'https://registry.npmmirror.com',
      'https://npm.internal.example/private',
    ]);
    assert.deepEqual(
      parseYarnRegistryConfig('npmMinimalAgeGate: 30d').registryExceptions,
      [],
    );
  },
);

nodeTest(
  'skips only explicitly exempt registries during evaluation',
  async () => {
    const calls = [];
    const results = await evaluateRecords({
      records: [
        { ecosystem: 'npm', name: '@private/internal', version: '1.0.0' },
        { ecosystem: 'npm', name: 'public-package', version: '1.0.0' },
      ],
      exemptions: [],
      yarnRegistry: {
        defaultRegistry: 'https://registry.npmjs.org',
        scopes: { private: 'https://npm.internal.example' },
      },
      registryExceptions: ['https://npm.internal.example'],
      minimumAgeDays: 30,
      now: new Date('2026-12-11T00:00:00.000Z'),
      lookup: async record => {
        calls.push(record);
        return {
          publishedAt: new Date('2026-11-01T00:00:00.000Z'),
          source: 'test',
        };
      },
    });
    assert.deepEqual(
      results.map(result => result.status),
      ['registry-exempt', 'pass'],
    );
    assert.deepEqual(
      calls.map(record => record.name),
      ['public-package'],
    );
    assert.equal(results[0].registry, 'https://npm.internal.example');
  },
);

nodeTest('rejects a Gradle root-property-only version bump', async () => {
  const filename = 'apps/mobile/android/build.gradle';
  const result = await analyzeFiles({
    files: [{ filename, status: 'modified' }],
    loadText: loader({
      [`${BASE}:${filename}`]: 'ext {\n  kotlinVersion = "2.0.21"\n}',
      [`${HEAD}:${filename}`]: 'ext {\n  kotlinVersion = "2.1.0"\n}',
    }),
    baseSha: BASE,
    headSha: HEAD,
  });
  assert.equal(result.records.length, 0);
  assert.equal(result.problems.length, 1);
  assert.match(result.problems[0], /kotlinVersion/u);
});

nodeTest(
  'parses podspec dependencies and rejects unresolved declarations',
  async () => {
    const exactFile = 'Exact.podspec';
    const dynamicFile = 'Dynamic.podspec';
    const result = await analyzeFiles({
      files: [
        { filename: exactFile, status: 'modified' },
        { filename: dynamicFile, status: 'modified' },
      ],
      loadText: loader({
        [`${BASE}:${exactFile}`]: "s.dependency 'SomePod', '1.2.2'",
        [`${HEAD}:${exactFile}`]: "s.dependency 'SomePod', '1.2.3'",
        [`${BASE}:${dynamicFile}`]: "spec.dependency 'OtherPod', '~> 0.9'",
        [`${HEAD}:${dynamicFile}`]: "spec.dependency 'OtherPod', '~> 1.0'",
      }),
      baseSha: BASE,
      headSha: HEAD,
    });
    assert.deepEqual(
      result.records.map(record => [
        record.ecosystem,
        record.name,
        record.version,
      ]),
      [['cocoapods', 'SomePod', '1.2.3']],
    );
    assert.equal(result.problems.length, 1);
    assert.match(result.problems[0], /OtherPod/u);
  },
);

nodeTest(
  'uses merge base to exclude target-only dependency changes',
  async () => {
    const directory = fs.mkdtempSync(
      path.join(process.cwd(), '.tmp-cooldown-merge-base-'),
    );
    const run = args =>
      execFileSync('git', args, { cwd: directory, encoding: 'utf8' }).trim();
    const originalDirectory = process.cwd();
    try {
      run(['init', '-b', 'main']);
      run(['config', 'user.name', 'test']);
      run(['config', 'user.email', 'test@example.com']);
      fs.writeFileSync(
        path.join(directory, 'package.json'),
        '{"dependencies":{"demo":"1.0.0"}}\n',
      );
      run(['add', 'package.json']);
      run(['commit', '-m', 'diverge']);
      const divergence = run(['rev-parse', 'HEAD']);
      run(['checkout', '-b', 'feature']);
      fs.writeFileSync(path.join(directory, 'feature.txt'), 'feature\n');
      run(['add', 'feature.txt']);
      run(['commit', '-m', 'feature']);
      const feature = run(['rev-parse', 'HEAD']);
      run(['checkout', 'main']);
      fs.writeFileSync(
        path.join(directory, 'package.json'),
        '{"dependencies":{"demo":"2.0.0"}}\n',
      );
      run(['add', 'package.json']);
      run(['commit', '-m', 'target upgrade']);
      const target = run(['rev-parse', 'HEAD']);
      process.chdir(directory);
      const mergeBase = resolveMergeBase(target, feature);
      assert.equal(mergeBase, divergence);
      assert.equal(
        listChangedFiles(target, feature).some(
          file => file.filename === 'package.json',
        ),
        true,
      );
      const files = listChangedFiles(mergeBase, feature);
      assert.deepEqual(files, [{ filename: 'feature.txt', status: 'added' }]);
      const analysis = await analyzeFiles({
        files,
        loadText: createGitLoader(),
        baseSha: mergeBase,
        headSha: feature,
      });
      assert.deepEqual(analysis.records, []);
      assert.deepEqual(analysis.problems, []);
    } finally {
      process.chdir(originalDirectory);
      fs.rmSync(directory, { recursive: true, force: true });
    }
  },
);
