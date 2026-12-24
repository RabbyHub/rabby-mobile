/* eslint-disable jsdoc/require-description, jsdoc/require-param-description, jsdoc/require-returns-description, n/no-process-env */
const { execFileSync } = require('child_process');
const fs = require('fs');
const path = require('path');

const DAY_IN_MS = 24 * 60 * 60 * 1000;
const DEFAULT_NPM_REGISTRY = 'https://registry.npmjs.org';
const EXACT_VERSION =
  /^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?(?:\+[0-9A-Za-z.-]+)?$/u;
const EMBEDDED_VERSION =
  /\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?(?:\+[0-9A-Za-z.-]+)?/u;
const DIRECT_DEPENDENCY_FIELDS = [
  'dependencies',
  'devDependencies',
  'optionalDependencies',
];
const LOCAL_PROTOCOLS = ['workspace:', 'file:', 'link:', 'portal:'];

/**
 * @param {string} name
 * @param {string} version
 * @returns {string}
 */
function versionKey(name, version) {
  return `${name}\0${version}`;
}

/**
 * @param {string} key
 * @returns {string}
 */
function packageFromDescriptor(key) {
  const match = key.match(/^(@[^/]+\/[^@]+|[^@]+)@/u);
  return match ? match[1] : key;
}

/**
 * @param {string} key
 * @param {string} spec
 * @returns {{ name: string, version: string } | null}
 */
function parseNpmSpec(key, spec) {
  if (LOCAL_PROTOCOLS.some(protocol => spec.startsWith(protocol))) {
    return null;
  }
  if (spec.startsWith('patch:')) {
    const match = spec.match(
      /^patch:(@[^/]+\/[^@]+|[^@]+)@npm(?::|%3A)([^#]+)(?:#|$)/u,
    );
    if (match && EXACT_VERSION.test(match[2])) {
      return { name: match[1], version: match[2] };
    }
    return null;
  }
  if (spec.startsWith('npm:')) {
    const match = spec.match(/^npm:(.+)@([^@]+)$/u);
    if (match && EXACT_VERSION.test(match[2])) {
      return { name: match[1], version: match[2] };
    }
    return null;
  }
  if (EXACT_VERSION.test(spec)) {
    return { name: packageFromDescriptor(key), version: spec };
  }
  return null;
}

/**
 * @param {string} spec
 * @returns {string | null}
 */
function embeddedVersion(spec) {
  const match = spec.match(EMBEDDED_VERSION);
  return match ? match[0] : null;
}

/**
 * @param {string} baseText
 * @param {string} headText
 * @param {string} filename
 * @returns {{ changes: Array<object>, resolutionProblems: string[] }}
 */
function parseManifestChanges(baseText, headText, filename) {
  const baseManifest = baseText ? JSON.parse(baseText) : {};
  const headManifest = headText ? JSON.parse(headText) : {};
  const changes = [];
  const resolutionProblems = [];
  const fields = [...DIRECT_DEPENDENCY_FIELDS, 'resolutions'];
  for (const field of fields) {
    const baseDependencies = baseManifest[field] || {};
    const headDependencies = headManifest[field] || {};
    for (const [key, spec] of Object.entries(headDependencies)) {
      if (typeof spec !== 'string') {
        continue;
      }
      const oldSpec = baseDependencies[key];
      if (oldSpec === spec) {
        continue;
      }
      if (field === 'resolutions' && spec.startsWith('patch:')) {
        continue;
      }
      const parsed = parseNpmSpec(key, spec);
      if (parsed) {
        if (oldSpec && embeddedVersion(oldSpec) === parsed.version) {
          continue;
        }
        changes.push({
          ecosystem: 'npm',
          ...parsed,
          source: filename,
          oldVersion: oldSpec ? embeddedVersion(oldSpec) : null,
        });
        continue;
      }
      if (LOCAL_PROTOCOLS.some(protocol => spec.startsWith(protocol))) {
        continue;
      }
      if (field !== 'resolutions' && !oldSpec) {
        resolutionProblems.push(
          `${filename}: ${field}.${key} uses "${spec}" without a new exact lockfile-independent version`,
        );
      }
    }
  }
  return { changes, resolutionProblems };
}

/**
 * @param {string} resolution
 * @returns {string | null}
 */
function npmResolutionName(resolution) {
  if (resolution.includes('@patch:')) {
    const source = resolution.split('@patch:')[1];
    const match = source.match(/^(@[^/]+\/[^@]+|[^@]+)@npm(?::|%3A)/u);
    return match ? match[1] : null;
  }
  if (resolution.startsWith('patch:')) {
    const match = resolution.match(
      /^patch:(@[^/]+\/[^@]+|[^@]+)@npm(?::|%3A)/u,
    );
    return match ? match[1] : null;
  }
  const match = resolution.match(/^(.+?)@npm:/u);
  return match ? match[1] : null;
}

/**
 * @param {string} value
 * @returns {string}
 */
function unquote(value) {
  const trimmed = value.trim();
  if (trimmed.startsWith('"') && trimmed.endsWith('"')) {
    return JSON.parse(trimmed);
  }
  return trimmed;
}

/**
 * @param {string} text
 * @returns {Map<string, { ecosystem: string, name: string, version: string }>}
 */
function parseYarnLock(text) {
  const versions = new Map();
  let resolution = '';
  let version = '';
  const flush = () => {
    const name = npmResolutionName(resolution);
    if (name && EXACT_VERSION.test(version)) {
      versions.set(versionKey(name, version), {
        ecosystem: 'npm',
        name,
        version,
      });
    }
    resolution = '';
    version = '';
  };
  for (const line of text.split('\n')) {
    if (line && !line.startsWith(' ') && line.endsWith(':')) {
      flush();
      continue;
    }
    if (line.startsWith('  version:')) {
      version = unquote(line.slice('  version:'.length));
    } else if (line.startsWith('  resolution:')) {
      resolution = unquote(line.slice('  resolution:'.length));
    }
  }
  flush();
  return versions;
}

/**
 * @param {string} line
 * @returns {boolean}
 */
function isLocalPodSource(line) {
  if (line.startsWith('    :path:')) {
    return true;
  }
  const prefix = '    :podspec:';
  if (!line.startsWith(prefix)) {
    return false;
  }
  // A podspec can also be a URL. Exclude URI schemes and network paths.
  const value = line.slice(prefix.length).trim();
  const match = value.match(/^(["']?)([^:"'\\]+\.podspec(?:\.json)?)\1$/u);
  return Boolean(match && !match[2].trimStart().startsWith('//'));
}

/**
 * @param {string} text
 * @returns {Map<string, { ecosystem: string, name: string, version: string, local: boolean }>}
 */
function parsePodLock(text) {
  const versions = new Map();
  const localNames = new Set();
  const externalSources = text.split('\nEXTERNAL SOURCES:\n')[1];
  if (externalSources) {
    const section = externalSources.split('\nSPEC CHECKSUMS:\n')[0];
    let currentName = '';
    for (const line of section.split('\n')) {
      const nameMatch = line.match(/^ {2}([^:]+):$/u);
      if (nameMatch) {
        currentName = nameMatch[1];
      } else if (currentName && isLocalPodSource(line)) {
        localNames.add(currentName);
      }
    }
  }
  const pods = text.split('PODS:\n')[1];
  const podsSection = pods ? pods.split('\nDEPENDENCIES:\n')[0] : '';
  for (const line of podsSection.split('\n')) {
    const match = line.match(/^ {2}- ([^ (]+) \(([^)]+)\):?$/u);
    if (!match) {
      continue;
    }
    const name = match[1].split('/')[0];
    const version = match[2];
    versions.set(versionKey(name, version), {
      ecosystem: 'cocoapods',
      name,
      version,
      local: localNames.has(name),
    });
  }
  return versions;
}

/**
 * @param {string} text
 * @returns {Map<string, { ecosystem: string, name: string, version: string }>}
 */
function parseGemLock(text) {
  const versions = new Map();
  const gemSection = text.startsWith('GEM\n')
    ? text.slice('GEM\n'.length)
    : text.split('\nGEM\n')[1];
  if (!gemSection) {
    return versions;
  }
  const specs = gemSection.split(/\n[A-Z][A-Z ]+\n/u)[0];
  for (const line of specs.split('\n')) {
    const match = line.match(/^ {4}([^\s(]+) \(([^)]+)\):?$/u);
    if (match) {
      const [, name, version] = match;
      versions.set(versionKey(name, version), {
        ecosystem: 'rubygems',
        name,
        version,
      });
    }
  }
  return versions;
}

/**
 * @param {string} text
 * @returns {Map<string, { ecosystem: string, name: string, version: string }>}
 */
function parseGradleDependencies(text) {
  const versions = new Map();
  const pattern =
    /^\s*([A-Za-z][A-Za-z0-9]*)\s*\(?\s*(?:(?:enforcedPlatform|platform)\s*\(\s*)?['"]([^'":]+):([^'":]+):([^'":]+)['"]/gmu;
  for (const match of text.matchAll(pattern)) {
    const [configuration, group, artifact, version] = match.slice(1);
    versions.set(`${configuration}:${group}:${artifact}`, {
      ecosystem: 'maven',
      name: `${group}:${artifact}`,
      version,
    });
  }
  return versions;
}

/**
 * @param {string} text
 * @returns {Map<string, string>}
 */
function parseGradleVersionProperties(text) {
  const properties = new Map();
  const pattern =
    /^\s*(?:def\s+)?(?:rootProject\.)?(?:ext\.)?([A-Za-z_][A-Za-z0-9_]*Version)\s*=\s*['"]?([^'"\s#]+)['"]?/gmu;
  for (const match of text.matchAll(pattern)) {
    properties.set(match[1], match[2]);
  }
  return properties;
}

/**
 * @param {string} text
 * @returns {Map<string, { ecosystem: string, name: string, version: string }>}
 */
function parseGradleLock(text) {
  const versions = new Map();
  const pattern = /^([^:\s]+):([^:\s]+):([^=\s]+)=/gmu;
  for (const match of text.matchAll(pattern)) {
    const [, group, artifact, version] = match;
    versions.set(versionKey(`${group}:${artifact}`, version), {
      ecosystem: 'maven',
      name: `${group}:${artifact}`,
      version,
    });
  }
  return versions;
}

/**
 * @param {string} text
 * @param {'pod' | 'podspec' | 'gem'} kind
 * @returns {Map<string, { ecosystem: string, name: string, version: string }>}
 */
function parseDirectNativeDeclarations(text, kind) {
  const versions = new Map();
  const declaration =
    kind === 'podspec' ? '(?:[A-Za-z_][A-Za-z0-9_]*\\.)?dependency' : kind;
  const pattern = new RegExp(
    `^\\s*${declaration}\\s+['"]([^'"]+)['"](?:\\s*,\\s*['"]([^'"]+)['"])?`,
    'gmu',
  );
  for (const match of text.matchAll(pattern)) {
    const [, name, version = ''] = match;
    const ecosystem = kind === 'gem' ? 'rubygems' : 'cocoapods';
    versions.set(versionKey(name, version), { ecosystem, name, version });
  }
  return versions;
}

/**
 * @param {string} filename
 * @returns {boolean}
 */
function isDependencyFile(filename) {
  const basename = path.posix.basename(filename);
  return (
    [
      'package.json',
      'yarn.lock',
      'Podfile',
      'Podfile.lock',
      'Gemfile',
      'Gemfile.lock',
      'Pluginfile',
      'gradle.lockfile',
      'gradle.properties',
    ].includes(basename) ||
    basename.endsWith('.gradle') ||
    basename.endsWith('.gradle.kts') ||
    basename.endsWith('.podspec') ||
    basename.endsWith('.lockfile')
  );
}

/**
 * @param {object} options
 * @param {Array<{ filename: string, status: string }>} options.files
 * @param {function(string, string): Promise<string>} options.loadText
 * @param {string} options.baseSha
 * @param {string} options.headSha
 * @returns {Promise<{ records: Array<object>, problems: string[] }>}
 */
async function analyzeFiles({ files, loadText, baseSha, headSha }) {
  const records = new Map();
  const problems = [];
  const dynamicProblems = [];
  const add = (change, source, oldVersion = null) => {
    const key = `${change.ecosystem}:${versionKey(
      change.name,
      change.version,
    )}`;
    if (!records.has(key)) {
      records.set(key, {
        ecosystem: change.ecosystem,
        name: change.name,
        version: change.version,
        sources: new Set(),
        oldVersions: new Set(),
      });
    }
    const record = records.get(key);
    record.sources.add(source);
    if (oldVersion) {
      record.oldVersions.add(oldVersion);
    }
  };
  const compare = (baseVersions, headVersions, source) => {
    for (const [key, change] of headVersions) {
      const existing = baseVersions.get(key);
      if (!change.local && (!existing || existing.local)) {
        const previous = [...baseVersions.values()].find(
          candidate => candidate.name === change.name,
        );
        add(change, source, previous ? previous.version : null);
      }
    }
  };
  const compareDirectDeclarations = (baseVersions, headVersions, source) => {
    for (const [key, change] of headVersions) {
      if (baseVersions.has(key)) {
        continue;
      }
      const previous = [...baseVersions.values()].find(
        candidate => candidate.name === change.name,
      );
      if (EXACT_VERSION.test(change.version)) {
        add(change, source, previous ? previous.version : null);
      } else {
        dynamicProblems.push({
          ecosystem: change.ecosystem,
          name: change.name,
          message: `${source}: ${change.name} uses unresolved version "${
            change.version || 'unspecified'
          }"; use an exact version or provide a resolved lockfile`,
        });
      }
    }
  };

  for (const file of files) {
    if (!isDependencyFile(file.filename)) {
      continue;
    }
    const { filename } = file;
    const basename = path.posix.basename(filename);
    try {
      const baseText =
        file.status === 'added' ? '' : await loadText(filename, baseSha);
      const headText =
        file.status === 'removed' ? '' : await loadText(filename, headSha);
      if (basename === 'package.json') {
        const result = parseManifestChanges(baseText, headText, filename);
        for (const change of result.changes) {
          add(change, filename, change.oldVersion);
        }
        problems.push(...result.resolutionProblems);
      } else if (basename === 'yarn.lock') {
        compare(parseYarnLock(baseText), parseYarnLock(headText), filename);
      } else if (basename === 'Podfile.lock') {
        compare(parsePodLock(baseText), parsePodLock(headText), filename);
      } else if (basename === 'Gemfile.lock') {
        compare(parseGemLock(baseText), parseGemLock(headText), filename);
      } else if (basename.endsWith('.lockfile')) {
        compare(parseGradleLock(baseText), parseGradleLock(headText), filename);
      } else if (
        basename === 'gradle.properties' ||
        basename.endsWith('.gradle') ||
        basename.endsWith('.gradle.kts')
      ) {
        const baseVersions = parseGradleDependencies(baseText);
        const headVersions = parseGradleDependencies(headText);
        for (const [key, change] of headVersions) {
          const previous = baseVersions.get(key);
          if (previous && previous.version === change.version) {
            continue;
          }
          if (EXACT_VERSION.test(change.version)) {
            add(change, filename, previous ? previous.version : null);
          } else {
            dynamicProblems.push({
              ecosystem: 'maven',
              name: change.name,
              message: `${filename}: ${change.name} uses dynamic or unresolved version "${change.version}"; use an exact version or update a Gradle lockfile`,
            });
          }
        }
        const baseProperties = parseGradleVersionProperties(baseText);
        const headProperties = parseGradleVersionProperties(headText);
        const propertyNames = new Set([
          ...baseProperties.keys(),
          ...headProperties.keys(),
        ]);
        for (const name of propertyNames) {
          const previous = baseProperties.get(name);
          const current = headProperties.get(name);
          if (previous !== current) {
            problems.push(
              `${filename}: ${name} changed from ${previous || 'unset'} to ${
                current || 'removed'
              }; version-property changes require an authoritative resolved dependency snapshot`,
            );
          }
        }
      } else if (basename === 'Podfile' || basename.endsWith('.podspec')) {
        compareDirectDeclarations(
          parseDirectNativeDeclarations(
            baseText,
            basename.endsWith('.podspec') ? 'podspec' : 'pod',
          ),
          parseDirectNativeDeclarations(
            headText,
            basename.endsWith('.podspec') ? 'podspec' : 'pod',
          ),
          filename,
        );
      } else if (basename === 'Gemfile' || basename === 'Pluginfile') {
        compareDirectDeclarations(
          parseDirectNativeDeclarations(baseText, 'gem'),
          parseDirectNativeDeclarations(headText, 'gem'),
          filename,
        );
      }
    } catch (error) {
      problems.push(`${filename}: ${error.message}`);
    }
  }
  for (const problem of dynamicProblems) {
    const resolved = [...records.values()].some(
      record =>
        record.ecosystem === problem.ecosystem && record.name === problem.name,
    );
    if (!resolved) {
      problems.push(problem.message);
    }
  }
  return {
    records: [...records.values()].map(record => ({
      ...record,
      sources: [...record.sources].sort(),
      oldVersions: [...record.oldVersions].sort(),
    })),
    problems,
  };
}

/**
 * @param {string} text
 * @returns {string[]}
 */
function readNpmExemptions(text) {
  const section = text.split('\nnpmPreapprovedPackages:\n')[1];
  if (!section) {
    return [];
  }
  const exemptions = [];
  for (const line of section.split('\n')) {
    if (line && !line.startsWith(' ')) {
      break;
    }
    const match = line.match(/^\s+-\s+['"]?([^'"\s]+)['"]?\s*$/u);
    if (match) {
      exemptions.push(match[1]);
    }
  }
  return exemptions;
}

/**
 * @param {string} value
 * @returns {string}
 */
function normalizeRegistryUrl(value) {
  const url = new URL(value);
  if (!['http:', 'https:'].includes(url.protocol)) {
    throw new Error(`Unsupported npm registry URL: ${value}`);
  }
  url.username = '';
  url.password = '';
  url.search = '';
  url.hash = '';
  return url.toString().replace(/\/+$/u, '');
}

/**
 * @param {string} line
 * @returns {string | null}
 */
function yamlRegistryValue(line) {
  const match = line.match(
    /npmRegistryServer\s*:\s*(?:'([^']+)'|"([^"]+)"|([^\s#]+))/u,
  );
  return match ? match[1] || match[2] || match[3] : null;
}

/**
 * @param {string} text
 * @returns {{ defaultRegistry: string, scopes: Record<string, string>, registryExceptions: string[] }}
 */
function parseYarnRegistryConfig(text) {
  const config = {
    defaultRegistry: DEFAULT_NPM_REGISTRY,
    scopes: {},
    registryExceptions: [],
  };
  const register = value => {
    const registry = normalizeRegistryUrl(value);
    if (
      registry !== DEFAULT_NPM_REGISTRY &&
      !config.registryExceptions.includes(registry)
    ) {
      config.registryExceptions.push(registry);
    }
    return registry;
  };
  let inScopes = false;
  let currentScope = '';
  for (const line of text.split('\n')) {
    if (!line.trim() || line.trim().startsWith('#')) {
      continue;
    }
    if (!line.startsWith(' ')) {
      currentScope = '';
      inScopes = line.startsWith('npmScopes:');
      if (!inScopes && line.startsWith('npmRegistryServer:')) {
        const registry = yamlRegistryValue(line);
        if (registry) {
          config.defaultRegistry = register(registry);
        }
      }
      continue;
    }
    if (!inScopes) {
      continue;
    }
    const scopeMatch = line.match(/^ {2}['"]?([^'":\s]+)['"]?:\s*$/u);
    if (scopeMatch) {
      currentScope = scopeMatch[1];
      continue;
    }
    if (currentScope && line.startsWith('    npmRegistryServer:')) {
      const registry = yamlRegistryValue(line);
      if (registry) {
        config.scopes[currentScope] = register(registry);
      }
    }
  }
  return config;
}

/**
 * @param {string} packageName
 * @param {{ defaultRegistry: string, scopes: Record<string, string> }} config
 * @returns {string}
 */
function resolveNpmRegistry(packageName, config) {
  const scope = packageName.startsWith('@') ? packageName.split('/')[0] : '';
  const unscopedKey = scope.startsWith('@') ? scope.slice(1) : scope;
  return (
    config.scopes[unscopedKey] || config.scopes[scope] || config.defaultRegistry
  );
}

/**
 * @param {string} pattern
 * @param {string} value
 * @returns {boolean}
 */
function matchesGlob(pattern, value) {
  const escaped = pattern.replace(/[.+?^${}()|[\]\\]/gu, '\\$&');
  return new RegExp(`^${escaped.replaceAll('*', '.*')}$`, 'u').test(value);
}

/**
 * @param {object} record
 * @param {string[]} exemptions
 * @returns {boolean}
 */
function isExempt(record, exemptions) {
  return (
    record.ecosystem === 'npm' &&
    exemptions.some(
      pattern =>
        matchesGlob(pattern, record.name) ||
        matchesGlob(pattern, `${record.name}@${record.version}`),
    )
  );
}

/**
 * @param {string} url
 * @param {object} options
 * @param {number} attempts
 * @returns {Promise<Response>}
 */
async function fetchWithRetry(url, options = {}, attempts = 3) {
  let lastError;
  for (let attempt = 0; attempt < attempts; attempt += 1) {
    try {
      const response = await fetch(url, {
        ...options,
        headers: {
          'User-Agent': 'rabby-dependency-cooldown-check/1.0',
          ...options.headers,
        },
        signal: AbortSignal.timeout(30000),
      });
      if (response.status !== 429 && response.status < 500) {
        return response;
      }
      lastError = new Error(`HTTP ${response.status} for ${url}`);
      await response.arrayBuffer();
    } catch (error) {
      lastError = error;
    }
    if (attempt + 1 < attempts) {
      await new Promise(resolve => setTimeout(resolve, 1000 * 2 ** attempt));
    }
  }
  throw lastError;
}

/**
 * @param {string} url
 * @param {object} options
 * @returns {Promise<any>}
 */
async function fetchJson(url, options = {}) {
  const response = await fetchWithRetry(url, options);
  if (!response.ok) {
    throw new Error(`HTTP ${response.status} for ${url}`);
  }
  return response.json();
}

/**
 * @param {string} value
 * @returns {Date}
 */
function parsePublicationDate(value) {
  const normalized = value.includes(' UTC')
    ? value.replace(' ', 'T').replace(' UTC', 'Z')
    : value;
  const date = new Date(normalized);
  if (Number.isNaN(date.getTime())) {
    throw new Error(`Invalid publication timestamp: ${value}`);
  }
  return date;
}

/**
 * @param {object} record
 * @returns {Promise<{ publishedAt: Date, source: string }>}
 */
async function lookupPublication(record) {
  const encodedName = encodeURIComponent(record.name);
  if (record.ecosystem === 'npm') {
    const registry = record.registry || DEFAULT_NPM_REGISTRY;
    const url = `${registry.replace(/\/+$/u, '')}/${encodedName}`;
    const metadata = await fetchJson(url);
    const timestamp = metadata.time && metadata.time[record.version];
    if (!timestamp) {
      throw new Error(
        `${record.name}@${record.version} has no npm publication timestamp`,
      );
    }
    return { publishedAt: parsePublicationDate(timestamp), source: url };
  }
  if (record.ecosystem === 'cocoapods') {
    const url = `https://trunk.cocoapods.org/api/v1/pods/${encodedName}`;
    const metadata = await fetchJson(url);
    const matchedVersion =
      metadata.versions &&
      metadata.versions.find(version => version.name === record.version);
    const timestamp = matchedVersion && matchedVersion.created_at;
    if (!timestamp) {
      throw new Error(
        `${record.name}@${record.version} has no CocoaPods publication timestamp`,
      );
    }
    return { publishedAt: parsePublicationDate(timestamp), source: url };
  }
  if (record.ecosystem === 'rubygems') {
    const url = `https://rubygems.org/api/v2/rubygems/${encodedName}/versions/${encodeURIComponent(
      record.version,
    )}.json`;
    const metadata = await fetchJson(url);
    if (!metadata.created_at) {
      throw new Error(
        `${record.name}@${record.version} has no RubyGems publication timestamp`,
      );
    }
    return {
      publishedAt: parsePublicationDate(metadata.created_at),
      source: url,
    };
  }
  if (record.ecosystem === 'maven') {
    return lookupMavenPublication(record);
  }
  throw new Error(`Unsupported ecosystem: ${record.ecosystem}`);
}

/**
 * @param {object} record
 * @returns {Promise<{ publishedAt: Date, source: string }>}
 */
async function lookupMavenPublication(record) {
  const [group, artifact] = record.name.split(':');
  const query = `g:"${group}" AND a:"${artifact}" AND v:"${record.version}"`;
  const centralUrl = `https://search.maven.org/solrsearch/select?q=${encodeURIComponent(
    query,
  )}&rows=1&wt=json`;
  const googlePath = `${group.replaceAll('.', '/')}/${artifact}/${
    record.version
  }/${artifact}-${record.version}.pom`;
  const googleUrl = `https://dl.google.com/dl/android/maven2/${googlePath}`;
  const googleFirst = /^(?:androidx\.|com\.android\.|com\.google\.)/u.test(
    group,
  );
  const repositories = googleFirst
    ? ['google', 'central']
    : ['central', 'google'];
  const errors = [];
  for (const repository of repositories) {
    try {
      if (repository === 'central') {
        const metadata = await fetchJson(centralUrl);
        const firstDocument =
          metadata.response &&
          metadata.response.docs &&
          metadata.response.docs[0];
        const timestamp = firstDocument && firstDocument.timestamp;
        if (!timestamp) {
          throw new Error('Version not found on Maven Central');
        }
        return { publishedAt: new Date(timestamp), source: centralUrl };
      }
      const response = await fetchWithRetry(googleUrl, { method: 'HEAD' });
      const timestamp = response.headers.get('last-modified');
      if (!response.ok || !timestamp) {
        throw new Error(
          `Version not found on Google Maven (HTTP ${response.status})`,
        );
      }
      return {
        publishedAt: parsePublicationDate(timestamp),
        source: googleUrl,
      };
    } catch (error) {
      errors.push(error.message);
    }
  }
  throw new Error(errors.join('; '));
}

/**
 * @param {object} options
 * @param {Array<object>} options.records
 * @param {string[]} options.exemptions
 * @param {number} options.minimumAgeDays
 * @param {Date} options.now
 * @param {object} [options.yarnRegistry]
 * @param {string[]} [options.registryExceptions]
 * @param {function(object): Promise<object>} [options.lookup]
 * @returns {Promise<Array<object>>}
 */
async function evaluateRecords({
  records,
  exemptions,
  minimumAgeDays,
  now,
  yarnRegistry = { defaultRegistry: DEFAULT_NPM_REGISTRY, scopes: {} },
  registryExceptions = [],
  lookup = lookupPublication,
}) {
  const results = new Array(records.length);
  let nextIndex = 0;
  const evaluate = async record => {
    const resolvedRecord =
      record.ecosystem === 'npm'
        ? { ...record, registry: resolveNpmRegistry(record.name, yarnRegistry) }
        : record;
    if (isExempt(resolvedRecord, exemptions)) {
      return { ...resolvedRecord, status: 'exempt' };
    }
    if (
      resolvedRecord.ecosystem === 'npm' &&
      registryExceptions.includes(resolvedRecord.registry)
    ) {
      return { ...resolvedRecord, status: 'registry-exempt' };
    }
    try {
      const publication = await lookup(resolvedRecord);
      const ageInMs = now.getTime() - publication.publishedAt.getTime();
      return {
        ...resolvedRecord,
        ...publication,
        ageDays: ageInMs / DAY_IN_MS,
        status: ageInMs >= minimumAgeDays * DAY_IN_MS ? 'pass' : 'fail',
      };
    } catch (error) {
      return { ...resolvedRecord, status: 'error', error: error.message };
    }
  };
  const worker = async () => {
    while (nextIndex < records.length) {
      const index = nextIndex;
      nextIndex += 1;
      results[index] = await evaluate(records[index]);
    }
  };
  await Promise.all(Array.from({ length: 4 }, () => worker()));
  return results;
}

/**
 * @param {object} options
 * @param {Array<object>} options.results
 * @param {string[]} options.problems
 * @param {number} options.minimumAgeDays
 * @param {string} options.prUrl
 * @returns {string}
 */
function formatSummary({ results, problems, minimumAgeDays, prUrl }) {
  const failed = results.filter(result => result.status === 'fail');
  const errors = results.filter(result => result.status === 'error');
  const passed = results.filter(result => result.status === 'pass');
  const exempt = results.filter(result => result.status === 'exempt');
  const registryExempt = results.filter(
    result => result.status === 'registry-exempt',
  );
  const lines = [
    '## Dependency cooldown check',
    '',
    `PR: ${prUrl}`,
    '',
    `Minimum age: **${minimumAgeDays} days**`,
    '',
    `- Passed: ${passed.length}`,
    `- Too new: ${failed.length}`,
    `- Registry/parsing errors: ${errors.length + problems.length}`,
    `- Existing npm package exemptions: ${exempt.length}`,
    `- Configured npm registry exemptions: ${registryExempt.length}`,
    '',
  ];
  if (failed.length || errors.length || problems.length) {
    lines.push('| Status | Dependency | Age / error |', '| --- | --- | --- |');
    for (const result of failed) {
      lines.push(
        `| Too new | ${result.ecosystem}: \`${result.name}@${
          result.version
        }\` | ${result.ageDays.toFixed(2)} days |`,
      );
    }
    for (const result of errors) {
      lines.push(
        `| Error | ${result.ecosystem}: \`${result.name}@${
          result.version
        }\` | ${result.error.replaceAll('|', '\\|')} |`,
      );
    }
    for (const problem of problems) {
      lines.push(
        `| Error | Dependency change | ${problem.replaceAll('|', '\\|')} |`,
      );
    }
  } else {
    lines.push(
      'All newly introduced or changed registry versions satisfy the cooldown.',
    );
  }
  return `${lines.join('\n')}\n`;
}

/**
 * @param {string[]} args
 * @returns {string}
 */
function git(args) {
  return execFileSync('git', args, {
    encoding: 'utf8',
    maxBuffer: 32 * 1024 * 1024,
    stdio: ['ignore', 'pipe', 'pipe'],
  });
}

/**
 * @returns {function(string, string): Promise<string>}
 */
function createGitLoader() {
  return async (filename, ref) => git(['show', `${ref}:${filename}`]);
}

/**
 * @param {string} baseSha
 * @param {string} headSha
 * @returns {string}
 */
function resolveMergeBase(baseSha, headSha) {
  return git(['merge-base', baseSha, headSha]).trim();
}

/**
 * @param {string} baseSha
 * @param {string} headSha
 * @returns {Array<{ filename: string, status: string }>}
 */
function listChangedFiles(baseSha, headSha) {
  const output = git([
    '-c',
    'core.quotepath=false',
    'diff',
    '--name-status',
    '--no-renames',
    baseSha,
    headSha,
  ]);
  return output
    .split('\n')
    .filter(Boolean)
    .map(line => {
      const [code, ...parts] = line.split('\t');
      let status = 'modified';
      if (code === 'A') {
        status = 'added';
      } else if (code === 'D') {
        status = 'removed';
      }
      return {
        filename: parts.join('\t'),
        status,
      };
    });
}

/**
 * @returns {Promise<void>}
 */
async function main() {
  const {
    GITHUB_REPOSITORY: repository,
    PR_NUMBER: number,
    PR_BASE_SHA: baseSha,
    PR_HEAD_SHA: headSha,
    GITHUB_STEP_SUMMARY: stepSummary,
  } = process.env;
  if (!repository || !number || !baseSha || !headSha) {
    throw new Error('Missing GitHub PR environment variables');
  }
  const minimumAgeDays = Number(process.env.MINIMUM_DEPENDENCY_AGE_DAYS || 30);
  if (!Number.isFinite(minimumAgeDays) || minimumAgeDays < 0) {
    throw new Error(`Invalid MINIMUM_DEPENDENCY_AGE_DAYS: ${minimumAgeDays}`);
  }
  const mergeBaseSha = resolveMergeBase(baseSha, headSha);
  const loadText = createGitLoader();
  const [files, yarnrc] = await Promise.all([
    listChangedFiles(mergeBaseSha, headSha),
    loadText('.yarnrc.yml', headSha),
  ]);
  const yarnRegistry = parseYarnRegistryConfig(yarnrc);
  const analysis = await analyzeFiles({
    files,
    loadText,
    baseSha: mergeBaseSha,
    headSha,
  });
  const results = await evaluateRecords({
    records: analysis.records,
    exemptions: readNpmExemptions(yarnrc),
    yarnRegistry,
    registryExceptions: yarnRegistry.registryExceptions,
    minimumAgeDays,
    now: new Date(),
  });
  const prUrl = `https://github.com/${repository}/pull/${number}`;
  const summary = formatSummary({
    results,
    problems: analysis.problems,
    minimumAgeDays,
    prUrl,
  });
  if (stepSummary) {
    fs.appendFileSync(stepSummary, summary);
  }
  process.stdout.write(summary);
  const failed = results.filter(result => result.status === 'fail');
  const errors = results.filter(result => result.status === 'error');
  if (failed.length || errors.length || analysis.problems.length) {
    process.exitCode = 1;
  }
}

module.exports = {
  analyzeFiles,
  createGitLoader,
  evaluateRecords,
  formatSummary,
  isDependencyFile,
  isExempt,
  listChangedFiles,
  lookupPublication,
  parseGemLock,
  parseGradleDependencies,
  parseGradleLock,
  parseGradleVersionProperties,
  parseManifestChanges,
  parsePodLock,
  parseYarnLock,
  parseYarnRegistryConfig,
  readNpmExemptions,
  resolveMergeBase,
  resolveNpmRegistry,
};

if (require.main === module) {
  main().catch(error => {
    console.error(error);
    process.exitCode = 1;
  });
}
