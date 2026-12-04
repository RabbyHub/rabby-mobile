import { KEYRING_CLASS } from '@rabby-wallet/keyring-utils';

export const isAccountSupportDirectSign = (type?: string) =>
  type === KEYRING_CLASS.MNEMONIC || type === KEYRING_CLASS.PRIVATE_KEY;

export const isHardWareAccountAccountSupportMiniApproval = (type?: string) =>
  type === KEYRING_CLASS.HARDWARE.LEDGER ||
  type === KEYRING_CLASS.HARDWARE.ONEKEY;

export const isAccountSupportMiniApproval = (type?: string) =>
  isAccountSupportDirectSign(type) ||
  isHardWareAccountAccountSupportMiniApproval(type);
