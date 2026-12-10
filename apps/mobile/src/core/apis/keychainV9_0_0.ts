import OfficialKeychain from '@rabby-wallet/react-native-keychain-9';

import {
  ANDROID_AUTH_PROMPT_POLICIES,
  KEYCHAIN_STORAGE_TYPES,
  DEFAULT_ANDROID_AUTH_PROMPT_POLICY,
  DEFAULT_KEYCHAIN_STORAGE_TYPE,
  createBusinessKeychainApi,
  KEYCHAIN_AUTH_TYPES,
  KEYCHAIN_DEFAULT_SERVICE,
  KEYCHAIN_ERROR_CODES,
  RequestGenericPurpose,
  type AndroidAuthPromptPolicy,
  type KeychainStorageType,
  coerceKeychainStorageType,
  getDefaultBiometricsAuthenticationType,
  getAuthenticationType,
  getAuthenticationTypeLabel,
  isAuthenticatedByBiometrics,
  isBiometricPromptNotShownError,
  isBiometricsKeyInvalidatedError,
  isBrokenBiometricsEntryError,
  makeKeyChainError,
  parseKeychainError,
  usesAndroidAuthBoundKey,
  type DebugDecryptedKeychainPayload,
  type DebugGenericPasswordDecryptResult,
  type KeychainBusinessApi,
  type KeychainBusinessRequestResult,
  type KeychainCompatibleModule,
  type KeychainDebugState,
  type KeychainEntryState,
  type KeychainSupportedBiometryType,
  type SecureKeyChainInstance,
} from './keychainCommon';

const keychainApi = createBusinessKeychainApi({
  keychainModule: OfficialKeychain as unknown as KeychainCompatibleModule,
  debugNativeModuleName: 'RNRabbyKeychainV9Manager',
  sourceLabel: '@rabby-wallet/react-native-keychain-9@9.2.3-rabby.0',
});

export {
  ANDROID_AUTH_PROMPT_POLICIES,
  KEYCHAIN_STORAGE_TYPES,
  DEFAULT_ANDROID_AUTH_PROMPT_POLICY,
  DEFAULT_KEYCHAIN_STORAGE_TYPE,
  KEYCHAIN_AUTH_TYPES,
  KEYCHAIN_DEFAULT_SERVICE,
  KEYCHAIN_ERROR_CODES,
  RequestGenericPurpose,
  type AndroidAuthPromptPolicy,
  type KeychainStorageType,
  coerceKeychainStorageType,
  getDefaultBiometricsAuthenticationType,
  getAuthenticationType,
  getAuthenticationTypeLabel,
  isAuthenticatedByBiometrics,
  isBiometricPromptNotShownError,
  isBiometricsKeyInvalidatedError,
  isBrokenBiometricsEntryError,
  makeKeyChainError,
  parseKeychainError,
  usesAndroidAuthBoundKey,
  type DebugDecryptedKeychainPayload,
  type DebugGenericPasswordDecryptResult,
  type KeychainBusinessApi,
  type KeychainBusinessRequestResult,
  type KeychainDebugState,
  type KeychainEntryState,
  type KeychainSupportedBiometryType,
  type SecureKeyChainInstance,
};

export const KEYCHAIN_SOURCE_LABEL = keychainApi.KEYCHAIN_SOURCE_LABEL;
export const makeSecureKeyChainInstance =
  keychainApi.makeSecureKeyChainInstance;
export const requestGenericPassword = keychainApi.requestGenericPassword;
export const authenticateForWalletRescue =
  keychainApi.authenticateForWalletRescue;
export const getSupportedBiometryType = keychainApi.getSupportedBiometryType;
export const shouldRequireBiometricProofForSetup =
  keychainApi.shouldRequireBiometricProofForSetup;
export const isPasscodeAuthAvailable = keychainApi.isPasscodeAuthAvailable;
export const getKeychainDebugState = keychainApi.getKeychainDebugState;
export const getKeychainEntryState = keychainApi.getKeychainEntryState;
export const debugRemoveCurrentCipherStorageMarker =
  keychainApi.debugRemoveCurrentCipherStorageMarker;
export const getSupportedStorageTypes = keychainApi.getSupportedStorageTypes;
export const debugWriteMockLegacyBiometricsEntry =
  keychainApi.debugWriteMockLegacyBiometricsEntry;
export const debugDecryptStoredPasswordPayload =
  keychainApi.debugDecryptStoredPasswordPayload;
export const debugDecryptGenericPassword =
  keychainApi.debugDecryptGenericPassword;
export const setGenericPassword = keychainApi.setGenericPassword;
export const migrateAndroidBiometricsToPasscode =
  keychainApi.migrateAndroidBiometricsToPasscode;
export const cacheTrustedVaultKeyString =
  keychainApi.cacheTrustedVaultKeyString;
export const resetGenericPassword = keychainApi.resetGenericPassword;
export const clearApplicationPassword = keychainApi.clearApplicationPassword;
