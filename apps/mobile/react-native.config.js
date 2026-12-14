const {
  isLegacyReactNativeArchitecture,
} = require('./scripts/react-native-architecture.cjs');
const {
  getCryptoNativeDependencies,
} = require('./scripts/crypto-architecture.cjs');

const isLegacyArchitecture = isLegacyReactNativeArchitecture();

/**
 * @type {import('@react-native-community/cli-types').Config}
 */
module.exports = {
  // Apple system fonts are resolved by UIKit on iOS, never bundled (ITMS-91182).
  assets: ['./assets/custom'],
  iosAssets: [
    // './assets/android/builtin-pages'
  ],
  androidAssets: [
    './assets/fonts',
    // './assets/ios/builtin-pages'
  ],
  dependencies: {
    ...getCryptoNativeDependencies(isLegacyArchitecture ? 'legacy' : 'new'),
    'react-native-mmkv': isLegacyArchitecture
      ? { platforms: { android: null, ios: null } }
      : {},
    'react-native-mmkv-legacy': isLegacyArchitecture
      ? {}
      : { platforms: { android: null, ios: null } },
    // Mixpanel runs in JavaScript mode (src/utils/analytics/mixpanel.ts), so
    // its native iOS and Android SDKs stay out of the app.
    'mixpanel-react-native': {
      platforms: { android: null, ios: null },
    },
    '@rabby-wallet/react-native-ios-context-menu': {
      platforms: {
        android: null,
      },
    },
    '@rabby-wallet/react-native-menu': {
      platforms: {
        ios: null,
      },
    },
    '@rabby-wallet/react-native-keychain-9': {
      platforms: {
        android: {
          packageImportPath:
            'import com.rabbywallet.keychain9.RabbyKeychainV9Package;',
          packageInstance: 'new RabbyKeychainV9Package()',
        },
      },
    },
    ...(process.env.NO_FLIPPER
      ? { 'react-native-flipper': { platforms: { ios: null } } }
      : {}),
  },
};
