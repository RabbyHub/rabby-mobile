import { KeyringTypeName, KEYRING_TYPE } from '@rabby-wallet/keyring-utils';
import { KeyringInstance } from '@rabby-wallet/service-keyring';
import {
  ensureKeyringRuntimeReadyForApi,
  getKeyringByTypeSnapshot,
  getKeyringsByTypeSnapshot,
  hasKeyringInstanceSnapshot,
  keyringServiceApi,
} from '@/core/serviceApi/keyring';
import {
  ensureNotificationServiceReady,
  setCurrentRequestDeferFnSync,
} from '@/core/serviceApi/notification';
import { preferenceServiceApi } from '@/core/serviceApi/preference';
import { ethErrors } from 'eth-rpc-errors';
import { getKeyringParams } from '../utils/getKeyringParams';
import { EVENTS, eventBus } from '@/utils/events';
import { t } from 'i18next';
import { waitSignComponentAmounted } from '../utils/signEvent';
import {
  ensureWalletUnlocked,
  isSensitiveKeyringType,
  withWalletUnlockIf,
} from '@/utils/walletUnlockGuard';

export async function getKeyring<T = KeyringInstance>(
  type: KeyringTypeName,
  callbackOnNewKeyring?: (keyring: KeyringInstance) => void,
): Promise<T> {
  await ensureKeyringRuntimeReadyForApi('api.get_keyring');

  let keyring = getKeyringByTypeSnapshot(type) as any as KeyringInstance;
  let isNewKey = false;

  if (!keyring) {
    const Keyring = await keyringServiceApi.getKeyringClassForType(type);
    keyring = new Keyring(getKeyringParams(type));
    isNewKey = true;
  }

  if (isNewKey) {
    if (isSensitiveKeyringType(type)) {
      await ensureWalletUnlocked();
    }
    await keyringServiceApi.addKeyring(keyring);
    callbackOnNewKeyring?.(keyring);
  }

  return keyring as T;
}

export const stashKeyrings: Record<string | number, any> = {};

export function _getKeyringByType(type: KeyringTypeName) {
  const keyring = getKeyringsByTypeSnapshot(type)[0];

  if (keyring) {
    return keyring;
  }

  throw ethErrors.rpc.internal(`No ${type} keyring found`);
}

export async function requestKeyring(
  type: KeyringTypeName,
  methodName: string,
  keyringId: number | null,
  ...params: any[]
) {
  await ensureKeyringRuntimeReadyForApi('api.request_keyring');

  let keyring: any;
  if (keyringId !== null && keyringId !== undefined) {
    keyring = stashKeyrings[keyringId];
  } else {
    try {
      keyring = _getKeyringByType(type);
    } catch {
      const Keyring = await keyringServiceApi.getKeyringClassForType(type);
      keyring = new Keyring(getKeyringParams(type));
    }
  }
  if (keyring[methodName]) {
    return keyring[methodName].call(keyring, ...params);
  }
}

export const addKeyringToStash = keyring => {
  const stashId = Object.values(stashKeyrings).length + 1;
  stashKeyrings[stashId] = keyring;

  return stashId;
};

export async function _setCurrentAccountFromKeyring(keyring, index = 0) {
  const accounts = keyring.getAccountsWithBrand
    ? await keyring.getAccountsWithBrand()
    : await keyring.getAccounts();
  const account = accounts[index < 0 ? index + accounts.length : index];

  if (!account) {
    throw new Error(t('background.error.emptyAccount'));
  }

  const _account = {
    address: typeof account === 'string' ? account : account.address,
    type: keyring.type,
    brandName: typeof account === 'string' ? keyring.type : account.brandName,
  };
  await preferenceServiceApi.setCurrentAccount(_account);

  return [_account];
}

export const apisKeyring = {
  signTypedData: withWalletUnlockIf(
    (type: string, _from: string, _data: string, _options?: any) =>
      isSensitiveKeyringType(type),
    async (type: string, from: string, data: string, options?: any) => {
      const { signingOperationId, ...keyringOptions } = options || {};
      const keyring = await keyringServiceApi.getKeyringForAccount(from, type);
      const res = await keyringServiceApi.signTypedMessage(
        keyring,
        { from, data },
        keyringOptions,
      );
      if (signingOperationId) {
        eventBus.emit(EVENTS.SIGN_FINISHED, {
          success: true,
          data: res,
          signingOperationId,
        });
      }
      return res;
    },
  ),

  signTypedDataWithUI: async (
    type: string,
    from: string,
    data: string,
    options: Record<string, any> & { signingOperationId: string },
  ) => {
    await ensureNotificationServiceReady();
    const { signingOperationId } = options;
    const fn = async () => {
      return apisKeyring.signTypedData(type, from, data as any, options);
    };

    setCurrentRequestDeferFnSync(fn, signingOperationId);
    // Only the first attempt waits for the waiting UI to mount; retries are
    // started from that mounted UI, which emits no further mount event.
    return waitSignComponentAmounted(signingOperationId).then(mounted =>
      mounted ? fn() : undefined,
    );
  },
};

export const addKeyring = async (
  keyringId: keyof typeof stashKeyrings,
  byImport = true,
) => {
  const keyring = stashKeyrings[keyringId];
  if (keyring) {
    if (isSensitiveKeyringType(keyring.type)) {
      await ensureWalletUnlocked();
    }
    await ensureKeyringRuntimeReadyForApi('api.add_keyring');
    await keyringServiceApi.prepareKeyringMutation();
    keyring.byImport = byImport;
    // If keyring exits, just save
    if (hasKeyringInstanceSnapshot(keyring)) {
      await keyringServiceApi.persistAllKeyrings();
    } else {
      await keyringServiceApi.addKeyring(keyring);
    }
    _setCurrentAccountFromKeyring(keyring, -1);
  } else {
    throw new Error(t('background.error.addKeyring404'));
  }
};

export const hasPrivateKeyInWallet = async (address: string) => {
  let pk: any = null;
  try {
    pk = await keyringServiceApi.getKeyringForAccount(
      address,
      KEYRING_TYPE.SimpleKeyring,
    );
  } catch (e) {
    // just ignore the error
  }
  let mnemonic: any = null;
  try {
    mnemonic = await keyringServiceApi.getKeyringForAccount(
      address,
      KEYRING_TYPE.HdKeyring,
    );
  } catch (e) {
    // just ignore the error
  }
  if (!pk && !mnemonic) {
    return false;
  }
  return pk?.type || mnemonic?.type;
};
