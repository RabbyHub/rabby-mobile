import { RootNames } from '@/constant/layout';
import { navigateDeprecated, replaceToFirst } from '@/utils/navigation';
import HdKeyring from '@rabby-wallet/eth-hd-keyring';
import type { KeyringTypeName } from '@rabby-wallet/keyring-utils';
import { KEYRING_CLASS, KEYRING_TYPE } from '@rabby-wallet/keyring-utils';
import { t } from 'i18next';
import * as import_english from '@scure/bip39/wordlists/english';
import { setDefaultAddressAliasFromKeyringParamsSync } from '@/core/serviceApi/contact';
import { hdKeyringServiceApi } from '@/core/serviceApi/hdKeyring';
import {
  assertKeyringUnlockedSync,
  generateMnemonicSync,
  getKeyringClassForTypeSnapshot,
  getKeyringInstancesSnapshot,
  keyringServiceApi,
  removePreMnemonicsSync,
  updateHdKeyringIndexSync,
} from '@/core/serviceApi/keyring';
import { setCurrentAccountSync } from '@/core/serviceApi/preference';
import type { Account } from '@/types/account';
import {
  _getKeyringByType,
  addKeyringToStash,
  stashKeyrings,
  requestKeyring,
} from './keyring';
import { verifyPasswordOrUnlock } from './lock';
import {
  ensureWalletUnlocked,
  isWalletUnlockRequired,
  withWalletUnlock,
} from '@/utils/walletUnlockGuard';
import * as SecretVault from '@/core/utils/secretVault';

const getMnemonicKeyrings = () =>
  getKeyringInstancesSnapshot() as unknown as HdKeyring[];

/**
 * Formats a mnemonic string by trimming, splitting by whitespace/comma/newline, and rejoining.
 * @param mnemonic - Raw mnemonic input (may contain newlines, commas, extra spaces)
 * @returns Cleaned mnemonic string (space-separated words)
 */
export function formatMnemonic(mnemonic: string): string {
  const trimmed = mnemonic?.trim() || '';
  const words = trimmed.split(/\s+|,|\n/).filter(Boolean);
  return words.join(' ');
}

/**
 * Validates a mnemonic phrase and returns the cleaned version.
 * Checks each word against the BIP39 English wordlist and validates the full mnemonic.
 * @param mnemonic - Raw mnemonic input
 * @returns The cleaned mnemonic string
 * @throws Error if the mnemonic is invalid
 */
export function validateAndCleanMnemonic(mnemonic: string): string {
  const cleanedMnemonic = formatMnemonic(mnemonic);
  const words = cleanedMnemonic.split(' ');

  // Check each word against the wordlist
  const errorList: Array<{ index: number; word: string }> = [];
  for (let index = 0; index < words.length; index++) {
    const word = words[index]?.trim();
    if (word && !import_english.wordlist.includes(word)) {
      errorList.push({ index, word });
    }
  }

  if (errorList.length > 0) {
    throw new Error(
      `${t('background.error.errorWords', {
        count: errorList.length,
      })}: ${errorList.map(i => i.word).join(',')}`,
    );
  }

  // Validate the full mnemonic
  if (!HdKeyring.validateMnemonic(cleanedMnemonic)) {
    throw new Error(t('background.error.invalidMnemonic'));
  }

  return cleanedMnemonic;
}

export const getMnemonics = async (password: string, address: string) => {
  await verifyPasswordOrUnlock(password);
  const keyring = await keyringServiceApi.getKeyringForAccount(
    address,
    KEYRING_CLASS.MNEMONIC,
  );
  const serialized = await keyring.serialize();
  const seedWords = serialized.mnemonic;

  return seedWords;
};
export const generateMnemonic = () => generateMnemonicSync();
export const getPreMnemonics = async () => {
  try {
    return await keyringServiceApi.getPreMnemonics();
  } catch (error) {
    if (!isWalletUnlockRequired(error)) {
      throw error;
    }
    await ensureWalletUnlocked();
    return keyringServiceApi.getPreMnemonics();
  }
};
export const generatePreMnemonic = withWalletUnlock(() =>
  keyringServiceApi.generatePreMnemonic(),
);
export const removePreMnemonics = () => removePreMnemonicsSync();
export const createKeyringWithMnemonics = withWalletUnlock(
  async (mnemonic: string) => {
    const keyring = await keyringServiceApi.createKeyringWithMnemonics(
      mnemonic,
    );
    removePreMnemonicsSync();
    // return this._setCurrentAccountFromKeyring(keyring);
  },
);

export const getKeyringByMnemonic = (
  mnemonic: string,
  passphrase = '',
): HdKeyring | undefined => {
  const keyring = getMnemonicKeyrings().find(item => {
    const k = item as unknown as HdKeyring;
    return (
      k.type === KEYRING_CLASS.MNEMONIC &&
      k.mnemonic === mnemonic &&
      (passphrase ? k.checkPassphrase(passphrase) : true)
    );
  }) as unknown as HdKeyring;

  if (passphrase) {
    keyring?.setPassphrase(passphrase);
  }
  return keyring;
};

const _getMnemonicKeyringByAddress = (address: string) => {
  return getMnemonicKeyrings().find(item => {
    const k = item as unknown as HdKeyring;

    return (
      k.type === KEYRING_CLASS.MNEMONIC &&
      k.mnemonic &&
      k.accounts.includes(address)
    );
  }) as unknown as HdKeyring;
};

const updateKeyringInStash = keyring => {
  let keyringId = Object.keys(stashKeyrings).find(key => {
    return (
      stashKeyrings[key].mnemonic === keyring.mnemonic &&
      stashKeyrings[key].publicKey === keyring.publicKey
    );
  }) as number | undefined;

  if (!keyringId) {
    keyringId = addKeyringToStash(keyring);
  }

  return Number(keyringId);
};

const removeMnemonicKeyringFromStash = keyring => {
  const keyringId = Object.keys(stashKeyrings).find(key => {
    return (
      stashKeyrings[key]?.mnemonic &&
      stashKeyrings[key].mnemonic === keyring.mnemonic
    );
  });
  if (keyringId) {
    delete stashKeyrings[keyringId];
  }
};

export const removeMnemonicsKeyRingByPublicKey = withWalletUnlock(
  async (publicKey: string) => {
    const keyring = getMnemonicKeyRingFromPublicKey(publicKey);
    await keyringServiceApi.removeKeyringByPublicKey(publicKey);
    if (keyring) {
      removeMnemonicKeyringFromStash(keyring);
    }
  },
);

const getMnemonicKeyRingFromPublicKey = (publicKey: string) => {
  const targetKeyring = getMnemonicKeyrings().find(item => {
    const k = item as unknown as HdKeyring;
    if (
      k.type === KEYRING_CLASS.MNEMONIC &&
      k.mnemonic &&
      k.publicKey === publicKey
    ) {
      return true;
    }
    return false;
  }) as unknown as HdKeyring;

  return targetKeyring;
};

export const getMnemonicFromPublicKey = (publicKey: string) => {
  assertKeyringUnlockedSync();

  const targetKeyring = getMnemonicKeyRingFromPublicKey(publicKey);

  return targetKeyring?.mnemonic;
};

export const getMnemonicKeyRingIdFromPublicKey = (publicKey: string) => {
  assertKeyringUnlockedSync();

  const targetKeyring = getMnemonicKeyRingFromPublicKey(publicKey);
  let keyringId;
  if (targetKeyring) {
    keyringId = updateKeyringInStash(targetKeyring);
  }
  return keyringId;
};

export const getMnemonicByAddress = (address: string) => {
  assertKeyringUnlockedSync();

  const keyring = _getMnemonicKeyringByAddress(address);
  if (!keyring) {
    throw new Error(t('background.error.notFoundKeyringByAddress'));
  }
  return keyring.mnemonic;
};

export const getMnemonicKeyring = async (
  type: 'address' | 'publickey',
  value: string,
) => {
  assertKeyringUnlockedSync();

  let keyring: HdKeyring;
  if (type === 'address') {
    keyring = await _getMnemonicKeyringByAddress(value);
  } else {
    keyring = await getMnemonicKeyRingFromPublicKey(value);
  }

  if (!keyring) {
    throw new Error(t('background.error.notFoundKeyringByAddress'));
  }

  return keyring;
};

export const getMnemonicKeyringIfNeedPassphrase = async (
  type: 'address' | 'publickey',
  value: string,
) => {
  assertKeyringUnlockedSync();

  const keyring = await getMnemonicKeyring(type, value);
  return keyring.needPassphrase;
};

export const getMnemonicKeyringPassphrase = async (
  type: 'address' | 'publickey',
  value: string,
) => {
  assertKeyringUnlockedSync();

  const keyring = await getMnemonicKeyring(type, value);
  return keyring.passphrase;
};

export const checkPassphraseBelongToMnemonic = async (
  type: 'address' | 'publickey',
  value: string,
  passphrase: string,
) => {
  assertKeyringUnlockedSync();

  const keyring = await getMnemonicKeyring(type, value);
  const result = keyring.checkPassphrase(passphrase);
  if (result) {
    keyring.setPassphrase(passphrase);
  }
  return result;
};

export const getMnemonicAddressInfo = async (address: string) => {
  assertKeyringUnlockedSync();

  const keyring = _getMnemonicKeyringByAddress(address);
  if (!keyring) {
    throw new Error(t('background.error.notFoundKeyringByAddress'));
  }
  return await keyring.getInfoByAddress(address);
};

export const generateKeyringWithMnemonic = async (
  mnemonic: string,
  passphrase?: string,
  byImport = false,
) => {
  // keep passphrase is empty string if not set
  passphrase = passphrase || '';

  if (!HdKeyring.validateMnemonic(mnemonic)) {
    throw new Error(t('background.error.invalidMnemonic'));
  }
  await ensureWalletUnlocked();

  // If import twice use same keyring
  let keyring = getKeyringByMnemonic(mnemonic, passphrase);
  const result = {
    keyringId: null as number | null,
    isExistedKR: false,
  };
  if (!keyring) {
    const Keyring = getKeyringClassForTypeSnapshot(
      KEYRING_CLASS.MNEMONIC,
    ) as any;

    keyring = new Keyring({ mnemonic, passphrase });
    if (byImport) {
      (keyring as any).byImport = true;
    }
    updateHdKeyringIndexSync(keyring as any);
    await keyringServiceApi.addKeyring(keyring as any);
    result.keyringId = addKeyringToStash(keyring);
  } else {
    result.isExistedKR = true;
    result.keyringId = updateKeyringInStash(keyring);
  }

  return result;
};

export const slip39DecodeMnemonics = (secretShares: string[]) => {
  return secretShares.map(secretShare =>
    HdKeyring.slip39DecodeMnemonic(secretShare),
  );
};

export const slip39DecodeMnemonic = (secretShare: string) => {
  return HdKeyring.slip39DecodeMnemonic(secretShare);
};

export const checkHasMnemonic = () => {
  try {
    const keyring = _getKeyringByType(
      KEYRING_CLASS.MNEMONIC,
    ) as unknown as HdKeyring;
    return !!keyring.mnemonic;
  } catch (e) {
    return false;
  }
};

export const requestHDKeyringByMnemonics = (
  mnemonics: string,
  methodName: string,
  passphrase: string,
  ...params: any[]
) => {
  const keyring = getKeyringByMnemonic(mnemonics, passphrase);
  if (!keyring) {
    throw new Error('failed to requestHDKeyringByMnemonics, no keyring found.');
  }
  if (keyring[methodName]) {
    return keyring[methodName].call(keyring, ...params);
  }
};

export const addKeyringAndactiveAndPersistAccounts = async (
  mnemonic: string,
  passphrase: string,
  accountsToImport: Pick<Account, 'address' | 'aliasName' | 'index'>[],
  addAlias: boolean,
) => {
  try {
    await ensureWalletUnlocked();

    const Keyring = getKeyringClassForTypeSnapshot(KEYRING_CLASS.MNEMONIC);

    const keyring = new Keyring({ mnemonic, passphrase });

    updateHdKeyringIndexSync(keyring);

    await keyring.activeAccounts?.(accountsToImport.map(acc => acc.index! - 1));

    const detail = keyring.getInfoByAddress(accountsToImport[0].address);
    await keyringServiceApi.addKeyring(keyring);

    if (detail?.basePublicKey) {
      await hdKeyringServiceApi.addUnixRecord(detail.basePublicKey);
    }

    const _account = {
      address: accountsToImport[0].address,
      type: keyring.type,
      brandName: keyring.type,
    };
    if (addAlias) {
      accountsToImport.forEach(({ address, aliasName }) => {
        const curAccount = {
          address,
          type: keyring.type as KeyringTypeName,
          brandName: keyring.type,
        };
        setDefaultAddressAliasFromKeyringParamsSync(curAccount);
      });
    }
    setCurrentAccountSync(_account as any);
  } catch (e) {
    console.error('addKeyringAndactiveAndPersistAccounts error', e);
    throw e;
  }
};

export const activeAndPersistAccountsByMnemonics = async (
  mnemonics: string,
  passphrase: string,
  accountsToImport: Required<Pick<Account, 'address'>>[],
  addDefaultAlias = false,
) => {
  await ensureWalletUnlocked();

  const keyring = getKeyringByMnemonic(mnemonics, passphrase);

  if (!keyring) {
    throw new Error('[activeAndPersistAccountsByMnemonics] no keyring found.');
  }

  const accounts: string[] = [...(await (keyring as any).getAccounts())];

  const currentLength = accounts.length;

  // await requestHDKeyringByMnemonics(
  //   mnemonics,
  //   'activeAccounts',
  //   passphrase,
  //   accountsToImport.map(acc => (acc as any).index! - 1),
  // );

  keyring.activeAccounts(accountsToImport.map(acc => (acc as any).index! - 1));

  // accountEvents.emit('ACCOUNT_ADDED', {
  //   accounts: accountsToImport.map(acc => ({
  //     address: acc.address,
  //     type: keyring.type as KeyringTypeName,
  //     brandName: keyring.type,
  //   })),
  //   scene: 'memonics',
  // });

  const detail = keyring.getInfoByAddress(accountsToImport[0].address);
  if (detail?.basePublicKey) {
    await hdKeyringServiceApi.addUnixRecord(detail.basePublicKey);
  }

  await keyringServiceApi.persistAllKeyrings();
  // Persistence updates the public account snapshot, but seed phrase groups
  // also need the refreshed in-memory keyring membership before import finishes.
  await keyringServiceApi.refreshMemStoreKeyrings();

  const _account = {
    address: accountsToImport[0].address,
    type: keyring.type,
    brandName: keyring.type,
  };
  if (addDefaultAlias) {
    accountsToImport.forEach(({ address }) => {
      const curAccount = {
        address,
        type: keyring.type as KeyringTypeName,
        brandName: keyring.type,
      };
      setDefaultAddressAliasFromKeyringParamsSync(curAccount);
    });
  }
  setCurrentAccountSync(_account as any);
};

export const getKeyringAccountsByAddress = async (address: string) => {
  await ensureWalletUnlocked();

  const keyring = _getMnemonicKeyringByAddress(address);
  if (!keyring) {
    throw new Error(t('background.error.notFoundKeyringByAddress'));
  }
  return await keyring.getAccounts();
};

// TODO: if address is existed, return keyringId
export const addMnemonicKeyringAndGotoSuccessScreen = async (
  input: string | string[],
  passphrase = '',
) => {
  const arr = Array.isArray(input) ? input : [input];
  const addresses: string[] = [];
  const currentAddressInfo = {
    keyringId: null,
    isExistedKR: false,
  } as {
    keyringId: number | null;
    isExistedKR: boolean;
  };

  for (let i = 0; i < arr.length; i++) {
    const mnemonics = arr[i];
    const { keyringId, isExistedKR } = await generateKeyringWithMnemonic(
      mnemonics,
      passphrase,
    );

    const firstAddress = await requestKeyring(
      KEYRING_TYPE.HdKeyring,
      'getAddresses',
      keyringId ?? null,
      0,
      1,
    );

    addresses.push(firstAddress[0].address);
    currentAddressInfo.keyringId = keyringId;
    currentAddressInfo.isExistedKR = isExistedKR;

    await new Promise(resolve => setTimeout(resolve, 1));
    await activeAndPersistAccountsByMnemonics(
      mnemonics,
      passphrase,
      firstAddress as any,
      true,
    );
  }

  removePreMnemonicsSync();

  if (addresses.length === 1) {
    return navigateDeprecated(RootNames.StackAddress, {
      screen: RootNames.ImportSuccess,
      params: {
        type: KEYRING_TYPE.HdKeyring,
        brandName: KEYRING_CLASS.MNEMONIC,
        isFirstImport: true,
        address: addresses,
        mnemonicsVaultId: SecretVault.storeMnemonicsPayload({
          mnemonics: arr[0],
          passphrase,
        }),
        keyringId: currentAddressInfo.keyringId || undefined,
        isExistedKR: currentAddressInfo.isExistedKR,
      },
    });
  }

  return navigateDeprecated(RootNames.StackAddress, {
    screen: RootNames.ImportSuccess,
    params: {
      type: KEYRING_TYPE.HdKeyring,
      brandName: KEYRING_CLASS.MNEMONIC,
      isFirstImport: false,
      address: addresses,
    },
  });
};

/**
 * @deprecated
 * Do navigation in UI modules
 */
export const addMnemonicKeyringAndGotoSuccessScreen2024 = async (
  input: string | string[],
  passphrase = '',
) => {
  const arr = Array.isArray(input) ? input : [input];
  const addresses: string[] = [];
  const currentAddressInfo = {
    keyringId: null,
    isExistedKR: false,
  } as {
    keyringId: number | null;
    isExistedKR: boolean;
  };

  for (const mnemonics of arr) {
    const { keyringId, isExistedKR } = await generateKeyringWithMnemonic(
      mnemonics,
      passphrase,
    );

    const firstAddress = await requestKeyring(
      KEYRING_TYPE.HdKeyring,
      'getAddresses',
      keyringId ?? null,
      0,
      1,
    );

    addresses.push(firstAddress[0].address);
    currentAddressInfo.keyringId = keyringId;
    currentAddressInfo.isExistedKR = isExistedKR;

    await new Promise(resolve => setTimeout(resolve, 1));
    await activeAndPersistAccountsByMnemonics(
      mnemonics,
      passphrase,
      firstAddress as any,
      true,
    );
  }

  removePreMnemonicsSync();

  if (addresses.length === 1 && arr[0] !== undefined) {
    return replaceToFirst(RootNames.StackAddress, {
      screen: RootNames.ImportSuccess2024,
      params: {
        type: KEYRING_TYPE.HdKeyring,
        brandName: KEYRING_CLASS.MNEMONIC,
        isFirstImport: true,
        address: addresses,
        mnemonicsVaultId: SecretVault.storeMnemonicsPayload({
          mnemonics: arr[0],
          passphrase,
        }),
        keyringId: currentAddressInfo.keyringId || undefined,
        isExistedKR: currentAddressInfo.isExistedKR,
      },
    });
  }

  return replaceToFirst(RootNames.StackAddress, {
    screen: RootNames.ImportSuccess2024,
    params: {
      type: KEYRING_TYPE.HdKeyring,
      brandName: KEYRING_CLASS.MNEMONIC,
      isFirstImport: false,
      address: addresses,
    },
  });
};
