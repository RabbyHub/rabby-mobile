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

/**
 * A replace is authoritative only for the time range it observed: from
 * `replaceFrom` (the requested ledger start, or the batch's oldest row) up to
 * its newest row. Ledger facts are immutable, so previous rows outside that
 * range — e.g. a WS update newer than an in-flight HTTP snapshot — are kept.
 */
const getRowsOutsideReplacedRange = (
  incoming: readonly AccountHistoryItem[],
  previous: AccountHistoryItem[],
  replaceFrom: number | undefined,
) => {
  if (incoming.length === 0) {
    return previous;
  }
  let oldest = Infinity;
  let newest = -Infinity;
  for (const row of incoming) {
    oldest = Math.min(oldest, row.time);
    newest = Math.max(newest, row.time);
  }
  const from = replaceFrom ?? oldest;
  return previous.filter(row => row.time < from || row.time > newest);
};

export const mergeSimpleLedgerHistory = (
  incoming: AccountHistoryItem[],
  previous: AccountHistoryItem[],
  write: 'prepend' | 'replace',
  replaceFrom?: number,
): AccountHistoryItem[] => {
  const retained =
    write === 'replace'
      ? getRowsOutsideReplacedRange(incoming, previous, replaceFrom)
      : previous;
  if (!incoming.some(row => row.ledgerKey)) {
    return [...incoming, ...retained];
  }

  // Index every previous row: replaced rows still pass their confirmation on.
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
  for (const row of retained) {
    const key = row.ledgerKey;
    if (!key || (isOccurrenceKey(key) ? !replayed.has(row) : !seen.has(key))) {
      rows.push(row);
    }
  }
  return rows;
};
