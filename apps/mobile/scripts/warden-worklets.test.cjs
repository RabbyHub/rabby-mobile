const assert = require('node:assert/strict');
const test = require('node:test');
const { resolver } = require('../metro.config.js');

const initializer = require.resolve(
  'react-native-worklets/src/initializers/initializers.native.ts',
);
const helpers = [
  '../memory/bundleUnpacker',
  '../bundleMode/metroOverrides',
  '../bundleMode/network',
];

function resolve(platform, name, dev, originModulePath = initializer) {
  return resolver.resolveRequest(
    {
      originModulePath,
      dev,
      resolveRequest: (_, moduleName) => ({
        type: 'sourceFile',
        filePath: moduleName,
      }),
    },
    name,
    platform,
  );
}

for (const platform of ['android', 'ios']) {
  test(`${platform} excludes only unused Worklets Bundle Mode helpers`, () => {
    for (const name of helpers) {
      assert.deepEqual(resolve(platform, name, false), { type: 'empty' });
      assert.equal(resolve(platform, name, true).filePath, name);
      assert.equal(resolve(platform, name, false, __filename).filePath, name);
    }

    for (const name of [
      '../memory/serializable',
      '../threads',
      '../bundleMode/other',
    ]) {
      assert.equal(resolve(platform, name, false).filePath, name);
    }
  });
}
