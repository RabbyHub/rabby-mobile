import { TEMPO_CHAIN_SERVER_ID } from '@/constant/tempo';

export const normalizeTempoChainServerId = (chainServerId?: string | null) =>
  (chainServerId || '').toLowerCase();

export const isTempoChain = (chainServerId?: string | null) => {
  const normalized = normalizeTempoChainServerId(chainServerId);
  return normalized === normalizeTempoChainServerId(TEMPO_CHAIN_SERVER_ID);
};

/**
 * The nonce key whose own sequence a Tempo tx takes its nonce from, or
 * undefined for the account's sequence, which is key 0. Only meaningful on a
 * Tempo chain: elsewhere the field is ignored.
 */
export const getTempoNonceKey = (tx?: object | null) => {
  const nonceKey = (tx as { nonceKey?: unknown } | null | undefined)?.nonceKey;
  if (nonceKey === undefined || nonceKey === null) {
    return undefined;
  }
  try {
    const key = BigInt(nonceKey as string | number | bigint);
    return key > 0n ? key.toString() : undefined;
  } catch {
    return undefined;
  }
};

/** Whether a Tempo tx has a nonce sequence of its own, see getTempoNonceKey. */
export const hasTempoNonceKey = (tx?: object | null) =>
  getTempoNonceKey(tx) !== undefined;
