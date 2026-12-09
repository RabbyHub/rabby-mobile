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

// Compare the raw settlement, before local funding metadata changes its display fields.
export const getSimpleWithdrawalKey = (
  { hash, delta }: UserNonFundingLedgerUpdates,
  account: string | undefined,
  bridgeAsset?: PerpsWithdrawTarget,
): string | undefined => {
  const nonce = getPerpsFundingLedgerSettlementNonce(delta);
  if (
    !account ||
    !nonce ||
    !/^0x[0-9a-f]{64}$/i.test(hash) ||
    /^0x0+$/i.test(hash)
  ) {
    return undefined;
  }
  const source = delta.source ?? delta.user;
  let token = delta.token ?? 'USDC';
  if (delta.type === 'send') {
    if (
      !bridgeAsset ||
      !source ||
      !isSameAddress(source, account) ||
      (delta.user != null && !isSameAddress(delta.user, account)) ||
      (delta.amount == null && delta.usdcValue == null)
    ) {
      return undefined;
    }
    const bridgeToken = HYPE_SEND_ASSET_TOKEN_MAP[bridgeAsset];
    if (
      delta.token !== bridgeToken &&
      delta.token !== bridgeToken.split(':')[0]
    ) {
      return undefined;
    }
    token = bridgeToken;
  } else if (delta.type !== 'withdraw' || delta.usdc == null) {
    return undefined;
  }

  const amounts = [
    delta.usdc,
    delta.amount,
    delta.usdcValue,
    delta.fee,
    delta.nativeTokenFee,
  ].map(raw => {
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
  if (amounts.includes(undefined)) {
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

export const mergeSimpleWithdrawalHistory = (
  incoming: AccountHistoryItem[],
  previous: AccountHistoryItem[],
  write: 'prepend' | 'replace',
  replaceFrom?: number,
): AccountHistoryItem[] => {
  const retained =
    write === 'replace'
      ? getRowsOutsideReplacedRange(incoming, previous, replaceFrom)
      : previous;
  if (!incoming.some(row => row.withdrawalKey)) {
    return [...incoming, ...retained];
  }

  const linked = new Map<string, AccountHistoryItem>();
  for (const row of previous) {
    if (row.withdrawalKey && row.operationId) {
      linked.set(row.withdrawalKey, row);
    }
  }
  const seen = new Set<string>();
  const rows: AccountHistoryItem[] = [];
  for (const row of incoming) {
    const key = row.withdrawalKey;
    if (key) {
      if (seen.has(key)) {
        continue;
      }
      seen.add(key);
    }
    // Only a verified replay can inherit a previous local confirmation.
    const cached = key && !row.operationId ? linked.get(key) : undefined;
    rows.push(
      cached
        ? { ...cached, hash: row.hash, time: row.time, usdValue: row.usdValue }
        : row,
    );
  }
  for (const row of retained) {
    if (!row.withdrawalKey || !seen.has(row.withdrawalKey)) {
      rows.push(row);
    }
  }
  return rows;
};
