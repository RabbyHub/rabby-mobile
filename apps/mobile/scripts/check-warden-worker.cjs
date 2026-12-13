// Run from apps/mobile with Node. A dev server can serialize the same
// production Worker graph repeatedly, including while the main app is in dev.
const assert = require('node:assert/strict');
const { createHash } = require('node:crypto');
const Metro = require('metro');

const hash = input => createHash('sha256').update(input).digest('hex');

async function checkWorker() {
  const config = await Metro.loadConfig({ cwd: process.cwd(), maxWorkers: 2 });
  const serialize = config.serializer.customSerializer;
  config.serializer.customSerializer = async (entry, pre, graph, options) => {
    const originals = [...graph.dependencies.values()];
    const fingerprint = () =>
      hash(JSON.stringify(originals.map(m => m.output)));
    const before = fingerprint();
    const first = await serialize(entry, pre, graph, options);
    const second = await serialize(entry, pre, graph, options);
    assert.equal(hash(first.code), hash(second.code), 'Worker code changed');
    assert.equal(hash(first.map), hash(second.map), 'Worker map changed');
    assert.equal(fingerprint(), before, 'Metro output mutated');
    assert.ok(originals.every(m => m === graph.dependencies.get(m.path)));
    assert.equal(second.code.split('/* warden-metro */').length, 2);
    console.log(
      `[Warden] ${graph.transformOptions.platform} Worker verified (${originals.length} modules)`,
    );
    return second;
  };

  for (const platform of ['ios', 'android']) {
    await Metro.runBuild(config, {
      entry: 'worker-src/worker.thread.ts',
      dev: false,
      minify: true,
      platform,
    });
  }
}

checkWorker().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
