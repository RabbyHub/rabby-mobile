import type { IDisplayedAccountWithBalance } from '@/hooks/accountToDisplay';
import { WALLET_INFO } from '@/utils/walletInfo';
import { KEYRING_CLASS, WALLET_NAME } from '@rabby-wallet/keyring-utils';
import { groupBy } from 'lodash';

export type DisplayedAccount = IDisplayedAccountWithBalance & {
  hdPathBasePublicKey?: string;
  hdPathType?: string;
};

export type TypeKeyringGroup = {
  name: string;
  index?: number;
  list: DisplayedAccount[];
  type: string;
  brandName?: string;
  publicKey?: string;
  hdPathBasePublicKey?: string;
  hdPathType?: string;
};

export const WALLET_SORT_SCORE = [
  WALLET_NAME.MetaMask,
  WALLET_NAME.TRUSTWALLET,
  WALLET_NAME.TP,
  WALLET_NAME.imToken,
  WALLET_NAME.MathWallet,
  WALLET_NAME.Rainbow,
  WALLET_NAME.Bitget,
  WALLET_NAME.Zerion,
  WALLET_NAME.UnknownWallet,
  KEYRING_CLASS.HARDWARE.LEDGER,
  KEYRING_CLASS.HARDWARE.ONEKEY,
  KEYRING_CLASS.HARDWARE.KEYSTONE,
].reduce((pre, now, i) => {
  pre[now] = i + 1;
  return pre;
}, {} as { [k: string]: number });

const getSortNum = (s: string) => WALLET_SORT_SCORE[s] || 999999;

const brandWallet = Object.values(WALLET_INFO)
  .filter(Boolean)
  .sort((a, b) => getSortNum(a.brand) - getSortNum(b.brand));

const wallets = groupBy(brandWallet, 'category');

const sortMapping = {
  // [WALLET_BRAND_CATEGORY.HARDWARE]: 10 ** 2,
  // [WALLET_BRAND_CATEGORY.MOBILE]: 10 ** 4,
  // [WALLET_BRAND_CATEGORY.INSTITUTIONAL]: 10 ** 6,
};
