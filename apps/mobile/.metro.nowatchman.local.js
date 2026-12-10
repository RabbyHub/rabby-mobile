// Local-only: run Metro without Watchman (not for commit).
const base = require('./metro.config.js');
module.exports = (async () => {
  const cfg = await base;
  return { ...cfg, resolver: { ...cfg.resolver, useWatchman: false } };
})();
