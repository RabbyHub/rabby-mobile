import { getRecommendNonce } from '@/core/apis/recommendNonce';
import { transactionHistoryServiceApi } from '@/core/serviceApi/transactionHistory';
import type { Account } from '@/types/account';
import type { PreExecScope } from '@/utils/preExecScope';
import { KEYRING_TYPE } from '@rabby-wallet/keyring-utils';
import type { Tx } from '@rabby-wallet/rabby-api/dist/types';
import BigNumber from 'bignumber.js';

type SequencedTx = Pick<Tx, 'from'> & {
  nonce?: string | number;
  nonceKey?: unknown;
};

const toHexNonce = (nonce: BigNumber) => `0x${nonce.toString(16)}`;

const hasNonce = (nonce: SequencedTx['nonce']) =>
  nonce !== undefined && nonce !== null && nonce !== '';

// A Safe signs its own Safe nonce, and a Tempo nonce key keeps a nonce per
// key: neither shares the account's nonce sequence.
const shouldSkipPreset = (account: Account, tx: SequencedTx) =>
  account.type === KEYRING_TYPE.GnosisKeyring || tx.nonceKey != null;

/**
 * Reads the nonce a submitted tx was really sent with, which the signing
 * page may have changed. Resolves null when the hash is not in history.
 */
export const readSentTxNonce = async ({
  account,
  chainId,
  hash,
}: {
  account: Account;
  chainId: number;
  hash?: string | null;
}) => {
  if (!hash || typeof hash !== 'string') {
    return null;
  }
  try {
    const groups = await transactionHistoryServiceApi.getTransactionGroups({
      address: account.address,
      chainId,
    });
    const lowerHash = hash.toLowerCase();
    const sent = groups.find(group =>
      group.txs.some(item => item.hash?.toLowerCase() === lowerHash),
    );
    return sent ? new BigNumber(sent.nonce) : null;
  } catch (error) {
    console.error('[txNonceSequencer] read sent tx nonce failed', error);
    return null;
  }
};

/**
 * Presets the nonce of built-in txs that one flow sends in a row without
 * waiting for each to be mined (approve -> swap, a loop of signing pages).
 *
 * The recommended nonce only counts txs already in the local history, so each
 * signing page could otherwise pick the nonce of the tx sent just before it.
 */
export const createTxNonceSequencer = ({
  account,
  chainId,
  scope,
}: {
  account: Account;
  chainId: number;
  /** The feature sending the txs, so the first one also follows its own pending txs. */
  scope?: PreExecScope | null;
}) => {
  let nextNonce: BigNumber | null = null;

  const assign = async <T extends SequencedTx>(tx: T): Promise<T> => {
    if (shouldSkipPreset(account, tx)) {
      return tx;
    }
    if (hasNonce(tx.nonce)) {
      nextNonce = new BigNumber(tx.nonce!).plus(1);
      return tx;
    }
    if (!nextNonce) {
      nextNonce = new BigNumber(
        await getRecommendNonce({ from: tx.from, chainId, account, scope }),
      );
    }
    const nonce = nextNonce;
    nextNonce = nonce.plus(1);
    return { ...tx, nonce: toHexNonce(nonce) };
  };

  /** Puts the next tx right after the nonce this hash was really sent with. */
  const commit = async (hash?: string | null) => {
    const sentNonce = await readSentTxNonce({ account, chainId, hash });
    if (sentNonce) {
      nextNonce = sentNonce.plus(1);
    }
  };

  return { assign, commit };
};

export type TxNonceSequencer = ReturnType<typeof createTxNonceSequencer>;

/**
 * Sends txs of one chain one by one, each through its own signing page,
 * with their nonces preset in order. Stops at the first rejected or failed
 * tx, so no later nonce is left waiting on a gap.
 */
export const sendTxsWithPresetNonce = async <
  T extends SequencedTx & { chainId: number },
>({
  txs,
  account,
  scope,
  send,
}: {
  txs: T[];
  account: Account;
  /** The feature sending the txs. */
  scope?: PreExecScope | null;
  send: (tx: T) => Promise<string>;
}) => {
  const sequencer =
    txs.length > 1
      ? createTxNonceSequencer({ account, chainId: txs[0].chainId, scope })
      : undefined;
  const results: string[] = [];
  for (const tx of txs) {
    const result = await send(sequencer ? await sequencer.assign(tx) : tx);
    await sequencer?.commit(result);
    results.push(result);
  }
  return results;
};

/**
 * For built-in tasks that wait for each tx to be mined before sending the
 * next one. Right after a receipt the RPC may still report the old count,
 * so each chain's next nonce is kept above the last nonce this task sent.
 * Only sent txs move it, so a tx that failed to submit leaves no gap.
 */
export const createSentTxNonceFloor = ({
  account,
  scope,
}: {
  account: Account;
  /** The feature the task sends for, when it has one. */
  scope?: PreExecScope | null;
}) => {
  const lastSentNonce = new Map<number, BigNumber>();

  /** Presets consecutive nonces for one group of txs of one chain. */
  const assignGroup = async <T extends SequencedTx & { chainId: number }>(
    txs: T[],
  ): Promise<T[]> => {
    const first = txs[0];
    if (
      !first ||
      txs.some(tx => shouldSkipPreset(account, tx) || hasNonce(tx.nonce))
    ) {
      return txs;
    }
    const chainNonce = new BigNumber(
      await getRecommendNonce({
        from: first.from,
        chainId: first.chainId,
        account,
        scope,
      }),
    );
    const floor = lastSentNonce.get(first.chainId)?.plus(1);
    const base = floor && floor.gt(chainNonce) ? floor : chainNonce;
    return txs.map((tx, index) => ({
      ...tx,
      nonce: toHexNonce(base.plus(index)),
    }));
  };

  const assign = async <T extends SequencedTx & { chainId: number }>(
    tx: T,
  ): Promise<T> => (await assignGroup([tx]))[0];

  /** Records the last tx of a sent group. */
  const commit = async (chainId: number, hash?: string | null) => {
    const sentNonce = await readSentTxNonce({ account, chainId, hash });
    if (sentNonce) {
      const prev = lastSentNonce.get(chainId);
      if (!prev || sentNonce.gt(prev)) {
        lastSentNonce.set(chainId, sentNonce);
      }
    }
  };

  return { assign, assignGroup, commit };
};

export type SentTxNonceFloor = ReturnType<typeof createSentTxNonceFloor>;
