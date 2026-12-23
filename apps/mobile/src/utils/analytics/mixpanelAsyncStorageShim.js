// Resolved by metro.config.js for mixpanel-react-native only. Rabby passes an
// MMKV store to the SDK, so its AsyncStorage fallback must never run.
throw new Error(
  'AsyncStorage is not bundled in Rabby Mobile. Pass a storage to Mixpanel.',
);
