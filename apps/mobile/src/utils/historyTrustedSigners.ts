import { KEYRING_CLASS } from '@rabby-wallet/keyring-utils';
import { whitelistServiceApi } from '@/core/serviceApi/whitelist';

type SignerAccount = { address: string; type: string };

// The user signs for every own address except watch-only and Safe ones.
const isOwnSigningAccount = (account: SignerAccount) =>
  account.type !== KEYRING_CLASS.WATCH && account.type !== KEYRING_CLASS.GNOSIS;

/**
 * Addresses whose small txs the hide-scam filter keeps: the whitelist plus the
 * user's own signing addresses. Read at query time, so whitelist edits apply
 * on the next load without re-judging the stored `is_small_tx`.
 */
export async function getHistoryTrustedSigners(
  accounts: readonly SignerAccount[],
): Promise<string[]> {
  let whitelist: string[] = [];
  try {
    whitelist = await whitelistServiceApi.getWhitelist();
  } catch (error) {
    console.error('[history] read whitelist failed', error);
  }

  return [
    ...whitelist,
    ...accounts.filter(isOwnSigningAccount).map(account => account.address),
  ];
}
