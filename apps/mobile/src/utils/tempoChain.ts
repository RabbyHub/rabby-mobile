import { TEMPO_CHAIN_SERVER_ID } from '@/constant/tempo';

export const normalizeTempoChainServerId = (chainServerId?: string | null) =>
  (chainServerId || '').toLowerCase();

export const isTempoChain = (chainServerId?: string | null) => {
  const normalized = normalizeTempoChainServerId(chainServerId);
  return normalized === normalizeTempoChainServerId(TEMPO_CHAIN_SERVER_ID);
};

/**
 * Whether a Tempo tx takes its nonce from a nonce key's own sequence rather
 * than from the account's. Key 0 is the account's sequence. Only meaningful on
 * a Tempo chain: elsewhere the field is ignored.
 */
export const hasTempoNonceKey = (tx?: object | null) => {
  const nonceKey = (tx as { nonceKey?: unknown } | null | undefined)?.nonceKey;
  if (nonceKey === undefined || nonceKey === null) {
    return false;
  }
  try {
    return BigInt(nonceKey as string | number | bigint) > 0n;
  } catch {
    return false;
  }
};
