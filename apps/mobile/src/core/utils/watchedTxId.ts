import { getTempoNonceKey, isTempoChain } from '@/utils/tempoChain';

/**
 * The id a tx is watched under until it is mined; attempts with the same nonce
 * share it. A tx with a Tempo nonce key gets one of its own, as it can have the
 * same nonce as a tx of the account.
 */
export const getWatchedTx = ({
  address,
  nonce,
  chain,
  rawTx,
}: {
  address: string;
  nonce: string | number;
  chain: { enum: string; serverId?: string };
  rawTx: object;
}) => {
  const nonceKey = isTempoChain(chain.serverId)
    ? getTempoNonceKey(rawTx)
    : undefined;
  const id = `${address}_${nonce}_${chain.enum}`;
  return { id: nonceKey ? `${id}_key${nonceKey}` : id, nonceKey };
};
