import type { UserNonFundingLedgerUpdates } from '@rabby-wallet/hyperliquid-sdk';
import { isSameAddress } from '@rabby-wallet/base-utils/dist/isomorphic/address';
import BigNumber from 'bignumber.js';

import {
  HYPE_EVM_BRIDGE_ADDRESS_MAP,
  HYPE_SEND_ASSET_TOKEN_MAP,
} from '@/constant/perps';
import { getPerpsFundingLedgerSettlementNonce } from './fundingHistoryIdentity';
import type { AccountHistoryItem, PerpsWithdrawTarget } from './types';

const bridgeAssets = Object.keys(
  HYPE_EVM_BRIDGE_ADDRESS_MAP,
) as PerpsWithdrawTarget[];

export const getSimpleWithdrawalBridgeAsset = (destination: string) =>
  bridgeAssets.find(asset =>
    isSameAddress(HYPE_EVM_BRIDGE_ADDRESS_MAP[asset], destination),
  );

// A deposit row has no nonce, and one batched L1 transaction can settle
// identical deposits with the same hash and time. Such keys pair by occurrence.
const OCCURRENCE_KEY_PREFIX = 'deposit:';

const isOccurrenceKey = (key: string) => key.startsWith(OCCURRENCE_KEY_PREFIX);

const isSettlementHash = (hash: string) =>
  /^0x[0-9a-f]{64}$/i.test(hash) && !/^0x0+$/i.test(hash);

const normalizeAmounts = (values: unknown[]) => {
  const amounts = values.map(raw => {
    if (raw == null) {
      return null;
    }
    if (
      typeof raw !== 'string' ||
      !/^[+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?$/i.test(raw)
    ) {
      return undefined;
    }
    const amount = new BigNumber(raw);
    return amount.isFinite() ? amount.toString() : undefined;
  });
  return amounts.includes(undefined) ? undefined : amounts;
};

// Compare the raw settlement, before local funding metadata changes its display fields.
export const getSimpleLedgerKey = (
  { hash, time, delta }: UserNonFundingLedgerUpdates,
  account: string | undefined,
  bridgeAsset?: PerpsWithdrawTarget,
): string | undefined => {
  if (!account || !isSettlementHash(hash)) {
    return undefined;
  }
  if (delta.type === 'deposit') {
    const usdc = normalizeAmounts([delta.usdc])?.[0];
    return usdc
      ? OCCURRENCE_KEY_PREFIX +
          JSON.stringify([
            account.toLowerCase(),
            hash.toLowerCase(),
            time,
            usdc,
          ])
      : undefined;
  }
  const nonce = getPerpsFundingLedgerSettlementNonce(delta);
  if (!nonce) {
    return undefined;
  }
  const source = delta.source ?? delta.user;
  let token = delta.token ?? 'USDC';
  if (delta.type === 'send') {
    if (!source || (delta.amount == null && delta.usdcValue == null)) {
      return undefined;
    }
    if (bridgeAsset) {
      const bridgeToken = HYPE_SEND_ASSET_TOKEN_MAP[bridgeAsset];
      if (
        !isSameAddress(source, account) ||
        (delta.user != null && !isSameAddress(delta.user, account)) ||
        (delta.token !== bridgeToken &&
          delta.token !== bridgeToken.split(':')[0])
      ) {
        return undefined;
      }
      token = bridgeToken;
    } else if (
      delta.token &&
      delta.destination &&
      isSameAddress(delta.destination, account)
    ) {
      // Credited by HyperEVM, a provider, or a spot/Perps transfer.
      token = delta.token.split(':')[0];
    } else {
      return undefined;
    }
  } else if (delta.type !== 'withdraw' || delta.usdc == null) {
    return undefined;
  }

  const amounts = normalizeAmounts([
    delta.usdc,
    delta.amount,
    delta.usdcValue,
    delta.fee,
    delta.nativeTokenFee,
  ]);
  if (!amounts) {
    return undefined;
  }
  return JSON.stringify([
    account.toLowerCase(),
    delta.type,
    hash.toLowerCase(),
    nonce,
    token,
    source?.toLowerCase(),
    delta.destination?.toLowerCase(),
    delta.sourceDex,
    delta.destinationDex,
    delta.feeToken,
    ...amounts,
  ]);
};

export const mergeSimpleLedgerHistory = (
  incoming: AccountHistoryItem[],
  previous: AccountHistoryItem[],
  write: 'prepend' | 'replace',
): AccountHistoryItem[] => {
  if (!incoming.some(row => row.ledgerKey)) {
    return write === 'replace' ? incoming : [...incoming, ...previous];
  }

  const previousByKey = new Map<string, AccountHistoryItem[]>();
  for (const row of previous) {
    if (row.ledgerKey) {
      const rows = previousByKey.get(row.ledgerKey);
      if (rows) {
        rows.push(row);
      } else {
        previousByKey.set(row.ledgerKey, [row]);
      }
    }
  }
  const seen = new Set<string>();
  const replayed = new Set<AccountHistoryItem>();
  const rows: AccountHistoryItem[] = [];
  for (const row of incoming) {
    const key = row.ledgerKey;
    let match: AccountHistoryItem | undefined;
    if (key && isOccurrenceKey(key)) {
      // Each previous row absorbs one replay; extra occurrences are new facts.
      match = previousByKey.get(key)?.shift();
      if (match) {
        replayed.add(match);
      }
    } else if (key) {
      if (seen.has(key)) {
        continue;
      }
      seen.add(key);
      match = previousByKey.get(key)?.find(item => item.operationId);
    }
    // Only a verified replay can inherit a previous local confirmation.
    rows.push(
      match?.operationId && !row.operationId
        ? { ...match, hash: row.hash, time: row.time, usdValue: row.usdValue }
        : row,
    );
  }
  if (write === 'prepend') {
    for (const row of previous) {
      const key = row.ledgerKey;
      if (
        !key ||
        (isOccurrenceKey(key) ? !replayed.has(row) : !seen.has(key))
      ) {
        rows.push(row);
      }
    }
  }
  return rows;
};
