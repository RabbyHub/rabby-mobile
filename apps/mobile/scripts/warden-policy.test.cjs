const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');
const { transformSync } = require('@babel/core');

const root = path.resolve(__dirname, '..');
const config = require('../metro.config.js');

test('Babel keeps directory imports within the requesting package', () => {
  const { code } = transformSync("require('.'); require('..');", {
    cwd: root,
    filename: path.join(root, 'node_modules/example/lib/child.js'),
    configFile: path.join(root, 'babel.config.js'),
  });
  assert.match(code, /require\(['"]\.['"]\)/);
  assert.match(code, /require\(['"]\.\.['"]\)/);
});

test('legacy QuickCrypto error paths do not log key material', () => {
  for (const file of ['ec.js', 'subtle.js']) {
    const filename = path.join(
      root,
      'node_modules/react-native-quick-crypto-legacy/lib/module',
      file,
    );
    const { code } = transformSync(fs.readFileSync(filename, 'utf8'), {
      cwd: root,
      filename,
      configFile: path.join(root, 'babel.config.js'),
      envName: 'development',
    });
    assert.doesNotMatch(code, /console\.log\(/);
  }
});

test('release serialization rejects missing checks, unapproved globals and app imports', async t => {
  const { serializer } = await config;
  const projectRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'rabby-warden-'));
  t.after(() => fs.rmSync(projectRoot, { recursive: true, force: true }));

  const entry = path.join(projectRoot, 'index.js');
  const caller = path.join(projectRoot, 'node_modules/example/index.js');
  const imports = new Map();
  const graph = {
    dependencies: new Map([
      [entry, { path: entry }],
      [
        caller,
        {
          path: caller,
          dependencies: imports,
          output: [
            {
              type: 'js/module',
              data: { code: '__d(function(g,r,i,a,m,e,d){e.x=g.fetch;});' },
            },
          ],
        },
      ],
    ]),
    transformOptions: { platform: 'android' },
  };
  const build = () =>
    serializer.customSerializer(entry, [], graph, {
      projectRoot,
      dev: false,
      createModuleId: serializer.createModuleIdFactory(),
    });

  await assert.rejects(build(), /Missing required .*check\.json/);
  const dir = path.join(projectRoot, 'Warden-RN');
  fs.mkdirSync(dir);
  fs.copyFileSync(
    path.join(root, 'Warden-RN/check.json'),
    path.join(dir, 'check.json'),
  );
  await assert.rejects(
    build(),
    /Package "example" is not allowed to use global "fetch"/,
  );
  imports.set('app', { absolutePath: entry });
  await assert.rejects(
    build(),
    /Package "example" imports first-party module "\.\/index\.js"/,
  );
});
