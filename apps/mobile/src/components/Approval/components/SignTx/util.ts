import { isSameAddress } from '@rabby-wallet/base-utils/dist/isomorphic/address';
import { keyringServiceApi } from '@/core/serviceApi/keyring';
import type { KEYRING_TYPE } from '@rabby-wallet/keyring-utils';
import { KEYRING_CLASS } from '@rabby-wallet/keyring-utils';

export { normalizeHex, normalizeTxParams } from '@/utils/transactionParams';

export const toType = async (toAddress: string, hasCex?: boolean) => {
  if (hasCex) {
    return 'Exchange';
  }
  try {
    const toAddr = toAddress.toLowerCase();
    const existAccountType = (await keyringServiceApi.getAllAddresses())?.find(
      item => isSameAddress(item.address, toAddr),
    )?.type;
    if (!existAccountType) {
      return 'Unknown';
    }
    if (existAccountType === KEYRING_CLASS.MNEMONIC) {
      return 'SeedPhrase';
    }
    if (existAccountType === KEYRING_CLASS.PRIVATE_KEY) {
      return 'PrivateKey';
    }
    if (
      Object.values(KEYRING_CLASS.HARDWARE).includes(
        existAccountType as KEYRING_TYPE,
      )
    ) {
      return 'Hardware';
    }
  } catch (error) {
    console.error(error);
  }
  return 'Unknown';
};
