const pkg = require('./package.json');
const { resolvePath } = require('babel-plugin-module-resolver');
const loadableAliases = require('./scripts/loadables-aliases.generated.cjs');
const {
  resolveStartupProfilerWorkerDeferral,
} = require('./scripts/react-native-architecture.cjs');

/** @type {import('@babel/core').ConfigFunction} */
module.exports = api => {
  const callerName = api.caller(caller => caller?.name) || '';
  const callerDev = api.caller(caller => caller?.dev);
  const isDevTransform =
    typeof callerDev === 'boolean'
      ? callerDev
      : process.env.BABEL_ENV === 'development' ||
        process.env.NODE_ENV === 'development';
  const isJestTransform = callerName === 'babel-jest';

  const { version } = pkg;
  const inputBuildEnv = process.env.RABBY_MOBILE_BUILD_ENV;
  if (!process.env.APP_ENV && inputBuildEnv) {
    process.env.APP_ENV = inputBuildEnv;
  }
  const inputBuildChannel =
    process.env.buildchannel || process.env.RABBY_MOBILE_BUILD_CHANNEL;
  const resolvedBuildEnv = inputBuildEnv || 'production';
  const resolvedBuildChannel = inputBuildChannel || 'selfhost-reg';
  const shouldEnableRozenite = process.env.WITH_ROZENITE === 'true';
  const shouldStripConsole =
    inputBuildEnv === 'production' ||
    (!inputBuildEnv && ['appstore', 'selfhost'].includes(resolvedBuildChannel));
  const requestedModuleLoadingMode =
    process.env.RABBY_MOBILE_MODULE_LOADING_MODE || 'lazy';
  if (!['eager', 'lazy'].includes(requestedModuleLoadingMode)) {
    throw new Error(
      `Unsupported RABBY_MOBILE_MODULE_LOADING_MODE: ${requestedModuleLoadingMode}`,
    );
  }
  // Release bundles must stay lazy: eager evaluation of the whole module graph
  // costs seconds of cold start (measured 4.3s vs 0.45s until
  // `Running "RabbyMobile"`). The eager profile is a dev-only debugging aid,
  // so ignore it when the caller is not a dev transform.
  const moduleLoadingMode =
    requestedModuleLoadingMode === 'eager' && !isDevTransform
      ? 'lazy'
      : requestedModuleLoadingMode;
  const shouldInlineDevDynamicImports =
    isDevTransform && moduleLoadingMode === 'lazy';
  const shouldDeferStartupProfilerWorker =
    resolveStartupProfilerWorkerDeferral();
  const regressionScenarioImplExt =
    isDevTransform || resolvedBuildChannel === 'selfhost-reg'
      ? 'nonprod'
      : 'prod';

  const stockHoursImpl =
    inputBuildEnv === 'regression' && inputBuildChannel === 'selfhost-reg'
      ? 'regression'
      : 'prod';

  api.cache.using(() =>
    JSON.stringify({
      buildChannel: resolvedBuildChannel,
      buildEnv: resolvedBuildEnv,
      dotenvEnv: process.env.APP_ENV || '',
      callerName,
      isDevTransform,
      moduleLoadingMode,
      regressionScenarioImplExt,
      stockHoursInputs: [
        process.env.RABBY_MOBILE_BUILD_ENV,
        process.env.buildchannel || process.env.RABBY_MOBILE_BUILD_CHANNEL,
      ],
      shouldEnableRozenite,
      shouldDeferStartupProfilerWorker,
      shouldInlineDevDynamicImports,
    }),
  );

  return {
    presets: [
      [
        '@react-native/babel-preset',
        {
          runtime: 'automatic',
          reactTransform: true,
        },
      ],
    ],
    plugins: [
      [
        'transform-define',
        {
          'process.env.APP_VERSION': version,
          'process.env.RABBY_MOBILE_BUILD_ENV': resolvedBuildEnv,
          'process.env.RABBY_MOBILE_STRIP_CONSOLE': shouldStripConsole
            ? 'true'
            : 'false',
          'process.env.RABBY_MOBILE_MODULE_LOADING_MODE': moduleLoadingMode,
          'process.env.RABBY_STARTUP_PROFILER_DEFER_WORKER':
            shouldDeferStartupProfilerWorker ? 'true' : 'false',
          'process.env.WITH_ROZENITE': shouldEnableRozenite ? 'true' : 'false',
          'process.env.buildchannel': resolvedBuildChannel,
        },
      ],
      [
        'module-resolver',
        {
          root: ['.'],
          // Keep directory imports in their package. Resolving require('.')
          // against the app root would give dependencies the mobile entry.
          resolvePath(source, file, options) {
            return source === '.' || source === '..'
              ? source
              : resolvePath(source, file, options);
          },
          extensions: [
            '.js',
            '.jsx',
            '.ts',
            '.tsx',
            '.android.js',
            '.android.tsx',
            '.ios.js',
            '.ios.tsx',
          ],
          alias: {
            '^@/devtools/stockHoursScenarios/boundary$': `./src/devtools/stockHoursScenarios/boundary.${stockHoursImpl}`,
            '^@/devtools/stockHoursScenarios/setting$': `./src/devtools/stockHoursScenarios/setting.${stockHoursImpl}`,
            '^@/devtools/regressionScenarios/entry$': `./src/devtools/regressionScenarios/entry.${regressionScenarioImplExt}`,
            '^@/devtools/regressionScenarios/runtime$': `./src/devtools/regressionScenarios/runtime.${regressionScenarioImplExt}`,
            '^@/devtools/regressionScenarios/react$': `./src/devtools/regressionScenarios/react.${regressionScenarioImplExt}`,
            '^@/devtools/perpsAnnouncementScenarios/source$': `./src/devtools/perpsAnnouncementScenarios/source.${regressionScenarioImplExt}`,
            '^@/devtools/perpsAnnouncementScenarios/ui$': `./src/devtools/perpsAnnouncementScenarios/ui.${regressionScenarioImplExt}`,
            '^@/hooks/useFeatureActivationDiagnostics$': `./src/hooks/useFeatureActivationDiagnostics.${regressionScenarioImplExt}`,
            '^@/startup/moduleLoading/launchTaskLoaders$': `./src/startup/moduleLoading/launchTaskLoaders.${moduleLoadingMode}`,
            '^@/startup/moduleLoading/setupRuntimeLoaders$': `./src/startup/moduleLoading/setupRuntimeLoaders.${moduleLoadingMode}`,
            ...(loadableAliases[moduleLoadingMode] || {}),
            '@': './src',
            'styled-components/native': 'styled-components/native',
            'styled-components': 'styled-components/native',
          },
        },
      ],
      ['@babel/plugin-transform-export-namespace-from'],

      ['module:react-native-dotenv', { moduleName: '@env' }],
      ['@babel/plugin-proposal-decorators', { legacy: true }],
      ['@babel/plugin-transform-class-static-block'],
      ...(isJestTransform || shouldInlineDevDynamicImports
        ? ['@babel/plugin-transform-dynamic-import']
        : []),
      ['react-native-reanimated/plugin'],
    ],
    // The legacy SDK logs key material on invalid input. Strip those calls
    // even on channels that keep app logs, without approving console in Warden.
    overrides: [
      {
        test: /[\\/]react-native-quick-crypto-legacy[\\/]/,
        plugins: ['transform-remove-console'],
      },
    ],
    ...(shouldStripConsole
      ? {
          env: {
            production: {
              plugins: ['transform-remove-console'],
            },
          },
        }
      : {}),
  };
};
