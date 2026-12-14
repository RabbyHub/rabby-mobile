const crypto = require('crypto');
const path = require('path');
const fs = require('fs');
const { getDefaultConfig, mergeConfig } = require('@react-native/metro-config');
const { FileStore } = require('metro-cache');

// Metro's default cache store lives under os.tmpdir(), which on CI is a per-job
// temporary directory, so the transform cache never survives a run. Point it at
// a persistent directory when the build asks for one; cacheVersion still
// invalidates entries when babel/architecture inputs change.
const metroCacheDir = process.env.RABBY_MOBILE_METRO_CACHE_DIR;
const { withSentryConfig } = require('@sentry/react-native/metro');
const { withRozenite } = require('@rozenite/metro');
const {
  wrapWithReanimatedMetroConfig,
} = require('react-native-reanimated/metro-config');
const { createWardenSerializer } = require('@rabby-wallet/warden-for-js/rn');

const {
  createI18nLivePreviewSerializer,
} = require('./scripts/i18n-live-preview/metro-serializer');
const {
  isLegacyReactNativeArchitecture,
  resolveReactNativeArchitecture,
} = require('./scripts/react-native-architecture.cjs');
const { resolveCryptoModule } = require('./scripts/crypto-architecture.cjs');

const withI18nLivePreview = config => {
  if (!['1', 'true'].includes(process.env.I18N_LIVE_PREVIEW || '')) {
    return config;
  }

  return {
    ...config,
    serializer: {
      ...config.serializer,
      customSerializer: createI18nLivePreviewSerializer({
        upstreamSerializer: config.serializer?.customSerializer,
      }),
    },
  };
};

const withWarden = config => ({
  ...config,
  serializer: {
    ...config.serializer,
    customSerializer: createWardenSerializer(
      config.serializer?.customSerializer,
      {
        dev: false,
        requireCheck: true,
        skipSandboxForEmptyGlobals: true,
        policyDir: './Warden-RN',
        policyOutputPath: 'policy.{platform}.{entry}.json',
      },
    ),
  },
});

const defaultConfig = getDefaultConfig(__dirname);
const { assetExts, sourceExts } = defaultConfig.resolver;

const projectRoot = __dirname;
const workletsNativeInitializer = require.resolve(
  'react-native-worklets/src/initializers/initializers.native.ts',
);
const workspaceRoot = path.resolve(projectRoot, '../..');
const reactNativeArchitecture = resolveReactNativeArchitecture();
const isLegacyArchitecture = isLegacyReactNativeArchitecture();
const legacyMMKVPackageName = 'react-native-mmkv-legacy';
const babelTransformEnvironmentKeys = [
  'APP_ENV',
  'BABEL_ENV',
  'DEV_SERVER_HOSTNAME',
  'NODE_ENV',
  'RABBY_MOBILE_BUILD_CHANNEL',
  'RABBY_MOBILE_BUILD_ENV',
  'RABBY_MOBILE_CODE',
  'RABBY_MOBILE_E2E_SILENT_LOGS',
  'RABBY_MOBILE_KR_PWD',
  'RABBY_MOBILE_SAFE_API_KEY',
  'RABBY_MOBILE_MODULE_LOADING_MODE',
  'RABBY_STARTUP_PROFILER_DEFER_WORKER',
  'RABBY_MOBILE_WALLETCONNECT_PROJECT_ID',
  'RABBY_MOBILE_MIXPANEL_TOKEN',
  'RCT_NEW_ARCH_ENABLED',
  'ORG_GRADLE_PROJECT_newArchEnabled',
  'WITH_ROZENITE',
  'buildchannel',
];
const babelTransformInputFiles = [
  path.resolve(projectRoot, 'babel.config.js'),
  path.resolve(projectRoot, 'package.json'),
  path.resolve(projectRoot, 'scripts/loadables-aliases.generated.cjs'),
  path.resolve(projectRoot, 'scripts/react-native-architecture.cjs'),
  path.resolve(projectRoot, 'scripts/crypto-architecture.cjs'),
  path.resolve(workspaceRoot, 'package.json'),
  path.resolve(workspaceRoot, 'yarn.lock'),
  ...fs
    .readdirSync(projectRoot)
    .filter(fileName => fileName === '.env' || fileName.startsWith('.env.'))
    .sort()
    .map(fileName => path.resolve(projectRoot, fileName)),
];
const babelTransformCacheHash = crypto.createHash('sha256');

for (const filePath of babelTransformInputFiles) {
  if (!fs.existsSync(filePath)) {
    continue;
  }

  babelTransformCacheHash.update(path.relative(workspaceRoot, filePath));
  babelTransformCacheHash.update(fs.readFileSync(filePath));
}

for (const environmentKey of babelTransformEnvironmentKeys) {
  babelTransformCacheHash.update(environmentKey);
  babelTransformCacheHash.update(process.env[environmentKey] || '');
}

const babelTransformCacheVersion = babelTransformCacheHash.digest('hex');
const walletConnectKeyValueStorageShim = path.resolve(
  projectRoot,
  'src/core/walletconnect/keyvaluestorageRuntimeShim.js',
);
const mixpanelAsyncStorageShim = path.resolve(
  projectRoot,
  'src/utils/analytics/mixpanelAsyncStorageShim.js',
);
const nodeModulesRoots = [
  path.resolve(projectRoot, 'node_modules'),
  path.resolve(workspaceRoot, 'node_modules'),
];
const resolveMobileReactRuntimeModule = moduleName => {
  const isReactModule =
    moduleName === 'react' || moduleName.startsWith('react/');
  const isReactNativeModule =
    moduleName === 'react-native' || moduleName.startsWith('react-native/');

  if (!isReactModule && !isReactNativeModule) {
    return undefined;
  }

  return require.resolve(moduleName, {
    paths: [projectRoot],
  });
};
const resolveLegacyMMKVModule = moduleName => {
  if (
    !isLegacyArchitecture ||
    (moduleName !== 'react-native-mmkv' &&
      !moduleName.startsWith('react-native-mmkv/'))
  ) {
    return undefined;
  }

  const legacyModuleName = moduleName.replace(
    'react-native-mmkv',
    legacyMMKVPackageName,
  );

  try {
    if (moduleName === 'react-native-mmkv') {
      const packageJsonPath = require.resolve(
        `${legacyMMKVPackageName}/package.json`,
        { paths: [projectRoot] },
      );
      const legacyPackage = require(packageJsonPath);
      const reactNativeEntry =
        legacyPackage['react-native'] ||
        legacyPackage.module ||
        legacyPackage.main;

      return require.resolve(
        path.resolve(path.dirname(packageJsonPath), reactNativeEntry),
      );
    }

    return require.resolve(legacyModuleName, {
      paths: [projectRoot],
    });
  } catch (error) {
    throw new Error(
      `[metro] Legacy Architecture requires ${legacyMMKVPackageName}. Run yarn install before bundling. ${error.message}`,
    );
  }
};
// Keep these exceptions explicit so resolution stays deterministic and cacheable.
// Resolve lazily because not every bundle target installs or consumes every alias.
const resolverSourceAliasCandidates = new Map([
  [
    '@craftzdog/react-native-buffer',
    ['@craftzdog/react-native-buffer/index.js'],
  ],
  [
    '@ledgerhq/context-module',
    [
      '@ledgerhq/context-module/lib/cjs/index.js',
      '@ledgerhq/context-module/lib/esm/index.js',
    ],
  ],
  [
    '@ledgerhq/device-management-kit',
    [
      '@ledgerhq/device-management-kit/lib/cjs/index.js',
      '@ledgerhq/device-management-kit/lib/esm/index.js',
    ],
  ],
  [
    '@ledgerhq/device-signer-kit-ethereum',
    [
      '@ledgerhq/device-signer-kit-ethereum/lib/cjs/index.js',
      '@ledgerhq/device-signer-kit-ethereum/lib/esm/index.js',
    ],
  ],
  [
    '@ledgerhq/device-transport-kit-react-native-ble',
    [
      '@ledgerhq/device-transport-kit-react-native-ble/lib/cjs/index.js',
      '@ledgerhq/device-transport-kit-react-native-ble/lib/esm/index.js',
    ],
  ],
  [
    '@ledgerhq/devices/ble/receiveAPDU',
    [
      '@ledgerhq/devices/lib/ble/receiveAPDU.js',
      '@ledgerhq/devices/lib-es/ble/receiveAPDU.js',
    ],
  ],
  [
    '@ledgerhq/devices/ble/sendAPDU',
    [
      '@ledgerhq/devices/lib/ble/sendAPDU.js',
      '@ledgerhq/devices/lib-es/ble/sendAPDU.js',
    ],
  ],
  [
    '@ledgerhq/domain-service/signers/index',
    [
      '@ledgerhq/domain-service/lib/signers/index.js',
      '@ledgerhq/domain-service/lib-es/signers/index.js',
    ],
  ],
  [
    '@ledgerhq/evm-tools/message/EIP712/index',
    [
      '@ledgerhq/evm-tools/lib/message/EIP712/index.js',
      '@ledgerhq/evm-tools/lib-es/message/EIP712/index.js',
    ],
  ],
  [
    '@ledgerhq/evm-tools/message/index',
    [
      '@ledgerhq/evm-tools/lib/message/index.js',
      '@ledgerhq/evm-tools/lib-es/message/index.js',
    ],
  ],
  [
    '@ledgerhq/evm-tools/selectors/index',
    [
      '@ledgerhq/evm-tools/lib/selectors/index.js',
      '@ledgerhq/evm-tools/lib-es/selectors/index.js',
    ],
  ],
  [
    '@ledgerhq/signer-utils',
    [
      '@ledgerhq/signer-utils/lib/cjs/index.js',
      '@ledgerhq/signer-utils/lib/esm/index.js',
    ],
  ],
  ['p-queue', ['p-queue/dist/index.js']],
]);
const resolveSourceFileAlias = moduleName => {
  const relativeCandidates = resolverSourceAliasCandidates.get(moduleName);
  if (!relativeCandidates) {
    return undefined;
  }

  const absoluteCandidates = nodeModulesRoots.flatMap(nodeModulesRoot =>
    relativeCandidates.map(relativePath =>
      path.resolve(nodeModulesRoot, relativePath),
    ),
  );
  const sourceFile = absoluteCandidates.find(candidate =>
    fs.existsSync(candidate),
  );

  if (!sourceFile) {
    throw new Error(
      `Unable to resolve configured Metro alias ${moduleName}. Checked: ${absoluteCandidates.join(
        ', ',
      )}`,
    );
  }

  return sourceFile;
};
const escapePathForRegex = value =>
  value.replace(/[|\\{}()[\]^$+*?.]/g, '\\$&');
const turboBuildBlockList = new RegExp(
  [
    `${escapePathForRegex(path.resolve(projectRoot, '.turbo-build'))}\\/.*`,
    `${escapePathForRegex(path.resolve(workspaceRoot, '.turbo-build'))}\\/.*`,
  ].join('|'),
);

const LOG_FILE = path.join(__dirname, 'jsModuleId.log');

/**
 * Compose functions from right to left.
 * @param {...Function} fns - Functions to compose
 * @returns {Function} Composed function
 */
const compose =
  (...fns) =>
  x =>
    fns.reduceRight((v, f) => f(v), x);

// 保证 module 的顺序
// https://github.com/facebook/metro/blob/d7c74eac8d277ea321a0b81336732764cc0b7e1f/packages/metro/src/lib/createModuleIdFactory.js#L14
const createModuleIdFactory = () => {
  const projPathReg = new RegExp(`^${path.resolve(__dirname, '../..')}/`);

  return function stableStringHash(pathStr) {
    // 初始化参数（选用高熵值参数）
    const BASE = 257n; // 大于 ASCII 范围的质数
    const MOD = 2n ** 53n - 1n; // JS 最大安全整数
    let hash = 0n;
    const _path = pathStr.replace(projPathReg, 'root/');

    for (let i = 0; i < _path.length; i++) {
      // eslint-disable-next-line no-undef
      const charCode = BigInt(_path.charCodeAt(i));
      hash = (hash * BASE + charCode) % MOD;
    }

    const result = Number(hash);
    // The id log is a hashing-lane diagnostic; production builds must not
    // leave a workspace artifact behind.
    if (process.env.APP_ENV === 'hashing') {
      const logEntry = `${_path}\t${result}\n`;
      try {
        fs.appendFileSync(LOG_FILE, logEntry, 'utf8');
      } catch (err) {
        console.error('写入日志失败:', err);
      }
    }
    return result;
  };
};

/**
 * Stable module ids for every build, so two machines produce the same byte
 * code for the same sources. (The hashing lane used to be the only consumer;
 * cross-machine reproducibility needs it in production too.)
 * @param {import('metro-config').MetroConfig} config - Input config (immutable)
 * @returns {import('metro-config').MetroConfig} New config with stable ids
 */
// Stable module ids are safe for every build: they only change how ids are
// derived, not when modules are evaluated.
const withStableModuleIds = config => {
  return {
    ...config,
    serializer: {
      ...config.serializer,
      createModuleIdFactory,
    },
  };
};

// The reproducibility lane is what produces the shipped artifact, so it pins
// the remaining knobs. Ordinary builds keep their previous transform behavior
// (lazy requires, injected minifier switches) and Sentry's Debug ID serializer.
const withReproducibleTransforms = config => {
  return {
    ...config,
    serializer: {
      ...config.serializer,
      // hash 一致性时，防止 sentry 或其他来源干扰
      customSerializer: undefined,
    },
    transformer: {
      ...config.transformer,
      minifierConfig: {
        ...(config.transformer?.minifierConfig || {}),
        compress: {
          ...(config.transformer?.minifierConfig?.compress || {}),
          switches: false, // 禁用 switches 优化
        },
      },
      getTransformOptions: async () => ({
        transform: {
          experimentalImportSupport: false,
          // Keep RN's normal inline-require transform: disabling it makes every
          // module eager, which massively slows startup and changes when
          // module-scope side effects run. Reproducibility is covered by the
          // cold/warm bundle check instead.
          inlineRequires: true,
        },
      }),
    },
  };
};

const withReproducibleLane = config =>
  process.env.RABBY_MOBILE_UNSIGNED_BUILD === 'true'
    ? withReproducibleTransforms(config)
    : config;

/**
 * Higher-order function to disable package exports.
 * FIXME: upgrade dependencies to be compatible with metro's new default settings
 * @see https://github.com/expo/expo/discussions/36551
 *
 * known incompatible libraries:
 *   - @ledgerhq/hw-app-eth@6.45.0
 * @param {import('metro-config').MetroConfig} config - Input config (immutable)
 * @returns {import('metro-config').MetroConfig} New config with package exports disabled
 */
const withPackageExportsDisabled = config => {
  return {
    ...config,
    resolver: {
      ...config.resolver,
      unstable_enablePackageExports: false,
    },
  };
};

/**
 * Metro configuration
 * https://reactnative.dev/docs/metro
 *
 * @type {import('metro-config').MetroConfig}
 */
const config = {
  ...(metroCacheDir
    ? { cacheStores: [new FileStore({ root: metroCacheDir })] }
    : {}),
  cacheVersion: `${defaultConfig.cacheVersion}:${babelTransformCacheVersion}:react-native-architecture=${reactNativeArchitecture}`,
  projectRoot,
  transformer: {
    babelTransformerPath: require.resolve('./webview-raw-transformer'),

    // babelTransformerPath: require.resolve(
    //   'react-native-svg-transformer/react-native',
    // ),
    getTransformOptions: async () => ({
      transform: {
        experimentalImportSupport: false,
        inlineRequires: true,
      },
    }),
  },
  resolver: {
    assetExts: assetExts.filter(ext => ext !== 'svg'),
    sourceExts: [
      ...sourceExts,
      'svg',
      'webview.injected.js',
      'webview.injected.ts',
      'webview.injected.tsx',
    ],
    blockList: turboBuildBlockList,
    enableGlobalPackages: true,
    extraNodeModules: {
      ...require('node-libs-react-native'),
      assert: require.resolve('assert'),
      stream: require.resolve('readable-stream'),
      'react-native': path.resolve(projectRoot, 'node_modules/react-native'),
    },
    resolveRequest: (context, moduleName, platform) => {
      // Worklets 0.8 imports these helpers even with Bundle Mode disabled.
      // They reference Metro's private __r or mock networking. Exclude them
      // while preserving the normal Worklets runtime and development tooling.
      if (
        context.dev === false &&
        context.originModulePath === workletsNativeInitializer &&
        (moduleName === '../memory/bundleUnpacker' ||
          moduleName === '../bundleMode/metroOverrides' ||
          moduleName === '../bundleMode/network')
      ) {
        return { type: 'empty' };
      }

      const cryptoModule = resolveCryptoModule(moduleName, {
        architecture: reactNativeArchitecture,
        projectRoot,
      });
      if (cryptoModule) {
        return { filePath: cryptoModule, type: 'sourceFile' };
      }

      const legacyMMKVModule = resolveLegacyMMKVModule(moduleName);
      if (legacyMMKVModule) {
        return {
          filePath: legacyMMKVModule,
          type: 'sourceFile',
        };
      }

      const mobileReactRuntimeModule =
        resolveMobileReactRuntimeModule(moduleName);
      if (mobileReactRuntimeModule) {
        return {
          filePath: mobileReactRuntimeModule,
          type: 'sourceFile',
        };
      }

      // Workspace packages resolve these from the root node_modules while the
      // app resolves its own copy. Two instances make `Gesture` undefined in
      // the scene pager, so pin both to the app copy.
      if (
        moduleName === 'react-native-gesture-handler' ||
        moduleName === 'react-native-reanimated'
      ) {
        return context.resolveRequest(
          {
            ...context,
            originPackage: undefined,
            originModulePath: path.join(projectRoot, 'index.js'),
          },
          moduleName,
          platform,
        );
      }

      if (moduleName === '@walletconnect/keyvaluestorage') {
        return {
          filePath: walletConnectKeyValueStorageShim,
          type: 'sourceFile',
        };
      }

      // Mixpanel's JavaScript mode requires AsyncStorage only when no storage
      // is passed. Rabby passes MMKV and does not install AsyncStorage.
      if (
        moduleName === '@react-native-async-storage/async-storage' &&
        context.originModulePath.includes(
          `${path.sep}mixpanel-react-native${path.sep}`,
        )
      ) {
        return {
          filePath: mixpanelAsyncStorageShim,
          type: 'sourceFile',
        };
      }

      const sourceFileAlias = resolveSourceFileAlias(moduleName);
      if (sourceFileAlias) {
        return {
          filePath: sourceFileAlias,
          type: 'sourceFile',
        };
      }

      return context.resolveRequest(context, moduleName, platform);
    },
  },
  watchFolders: [
    path.resolve(projectRoot, 'node_modules'),
    path.resolve(workspaceRoot, 'node_modules'),
    path.resolve(workspaceRoot, 'packages'),
  ],
};

const mergedConfig = compose(
  withI18nLivePreview,
  withReproducibleLane,
  withStableModuleIds,
  withSentryConfig,
  wrapWithReanimatedMetroConfig,
  withPackageExportsDisabled,
)(mergeConfig(defaultConfig, config));

const rozeniteEnabled = process.env.WITH_ROZENITE === 'true';

const configWithRozenite = rozeniteEnabled
  ? withRozenite(mergedConfig, {
      enabled: true,
      include: [
        '@rozenite/react-navigation-plugin',
        '@rozenite/network-activity-plugin',
        '@rozenite/storage-plugin',
        '@rabby-wallet/rozenite-resource-flow-plugin',
      ],
    })
  : mergedConfig;

module.exports = withWarden(configWithRozenite);
