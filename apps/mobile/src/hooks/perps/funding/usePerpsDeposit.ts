import { createTxNonceSequencer } from '@/utils/txNonceSequencer';
import { PRE_EXEC_SCOPE } from '@/utils/preExecScope';
import { INTERNAL_REQUEST_SESSION } from '@/constant';
import { sendRequest } from '@/core/apis/sendRequest';
import type { Account } from '@/core/startupServices/preference';
import { perpsStore, usePerpsStore } from '@/hooks/perps/usePerpsStore';
import { KEYRING_CLASS } from '@rabby-wallet/keyring-utils';
import { useDepositSigner } from '@/hooks/useDepositSigner';
import type { Tx } from '@rabby-wallet/rabby-api/dist/types';
import { useMemoizedFn, useUnmountedRef } from 'ahooks';
import { last } from 'lodash';
import { useMemo, useState } from 'react';
import { trackDepositBroadcasts } from '@/hooks/depositBatchProgress';

import { openapi } from '@/core/request';

import { isSamePerpsFundingAccount } from './accountGuard';
import {
  createPerpsFundingOperation,
  persistPerpsFundingJournalEntry,
} from './fundingHistory';
import type { PerpBridgeHistory, PerpsDepositOptions } from './types';

const PERPS_DEPOSIT_GA = {
  category: 'Perps',
  source: 'Perps',
  trigger: 'Perps',
};

export const usePerpsDeposit = ({
  currentPerpsAccount,
  txs,
  active,
  chainServerId,
  onHardwareSignFailure,
}: {
  currentPerpsAccount?: Account | null;
  txs: Tx[];
  active: boolean;
  chainServerId?: string;
  onHardwareSignFailure: () => void;
}) => {
  const { setLocalLoadingHistory } = usePerpsStore();
  const unmounted = useUnmountedRef();
  const [partialBatch, setPartialBatch] = useState<{
    batch: Tx[];
    offset: number;
    nextProviderTx?: Tx;
  }>();
  const offset = partialBatch?.batch === txs ? partialBatch.offset : 0;
  const nextProviderTx =
    partialBatch?.batch === txs ? partialBatch.nextProviderTx : undefined;
  const remaining = useMemo(() => {
    if (!offset) {
      return txs;
    }
    const pending = txs.slice(offset);
    if (nextProviderTx) {
      pending[0] = nextProviderTx;
    }
    return pending;
  }, [txs, offset, nextProviderTx]);
  const signer = useDepositSigner({
    account: currentPerpsAccount,
    txs: remaining,
    active,
    chainServerId,
    ga: PERPS_DEPOSIT_GA,
  });

  const postPerpBridgeQuote = useMemoizedFn(
    async (hash: string, cacheBridgeHistory?: PerpBridgeHistory) => {
      if (!hash || !cacheBridgeHistory) {
        throw new Error('No hash tx');
      }

      const res = await openapi.postPerpBridgeHistory({
        from_chain_id: cacheBridgeHistory.from_chain_id,
        from_token_id: cacheBridgeHistory.from_token_id,
        from_token_amount: cacheBridgeHistory.from_token_amount,
        to_token_amount: cacheBridgeHistory.to_token_amount,
        tx_id: hash,
        tx: cacheBridgeHistory.tx,
      });
      console.log('postPerpBridgeQuote res', res);
    },
  );

  const isCurrentBatch = useMemoizedFn(
    (batch: Tx[], owner: Account) =>
      !unmounted.current &&
      active &&
      batch === txs &&
      isSamePerpsFundingAccount(
        owner,
        perpsStore.getState().currentPerpsAccount,
      ),
  );

  const handleDeposit = useMemoizedFn(
    async (
      amount: string,
      cacheBridgeHistory?: PerpBridgeHistory,
      options?: PerpsDepositOptions,
    ): Promise<string | undefined> => {
      if (
        !currentPerpsAccount ||
        !txs.length ||
        !isCurrentBatch(txs, currentPerpsAccount)
      ) {
        return;
      }

      const time = Date.now() - 1000;
      const handleSetHistory = async (hash: string) => {
        if (options?.skipHistory) {
          return;
        }
        const operation = createPerpsFundingOperation({
          account: currentPerpsAccount,
          fundingRoute: cacheBridgeHistory ? 'provider' : 'direct',
          history: options?.history ?? {
            amount: amount.toString(),
            asset: 'USDC',
            settlementAmount: amount.toString(),
          },
          localType:
            cacheBridgeHistory || options?.isHypeDeposit
              ? 'receive'
              : 'deposit',
          identity: { sourceHash: hash },
          time,
        });
        if (!operation) {
          return;
        }
        await persistPerpsFundingJournalEntry(operation.journalEntry);
        const activeAccount = perpsStore.getState().currentPerpsAccount;
        if (isSamePerpsFundingAccount(activeAccount, currentPerpsAccount)) {
          setLocalLoadingHistory([operation.historyItem], false);
        }
        if (cacheBridgeHistory) {
          postPerpBridgeQuote(hash, cacheBridgeHistory).catch(error => {
            console.error('[perpsDeposit] post bridge history failed', error);
          });
        }
      };

      const progress = trackDepositBroadcasts(
        remaining,
        signer.supported ? signer.instance : undefined,
      );
      let hash: string | undefined;
      let pendingProviderTx: Tx | undefined;
      try {
        if (signer.supported) {
          hash = last(await signer.submit());
        } else {
          const sequencer =
            remaining.length > 1
              ? createTxNonceSequencer({
                  account: currentPerpsAccount,
                  chainId: remaining[0].chainId,
                  scope: PRE_EXEC_SCOPE.Perps,
                })
              : undefined;
          for (const [index, tx] of remaining.entries()) {
            pendingProviderTx = sequencer ? await sequencer.assign(tx) : tx;
            if (!isCurrentBatch(txs, currentPerpsAccount)) {
              return;
            }
            const sent = await sendRequest<string>({
              data: {
                method: 'eth_sendTransaction',
                params: [pendingProviderTx],
                $ctx: { ga: PERPS_DEPOSIT_GA },
              },
              session: INTERNAL_REQUEST_SESSION,
              account: currentPerpsAccount,
            });
            progress.record(index, sent);
            pendingProviderTx = undefined;
            await sequencer?.commit(sent);
          }
          hash = progress.depositHash;
        }
      } catch (error) {
        hash = progress.depositHash;
        if (!hash) {
          if (!isCurrentBatch(txs, currentPerpsAccount)) {
            throw error;
          }
          if (
            Object.values(KEYRING_CLASS.HARDWARE).some(
              type => type === currentPerpsAccount.type,
            )
          ) {
            onHardwareSignFailure();
          } else if (progress.sentCount) {
            setPartialBatch({
              batch: txs,
              offset: offset + progress.sentCount,
              nextProviderTx: pendingProviderTx,
            });
          }
          throw error;
        }
      } finally {
        progress.stop();
      }

      if (hash) {
        try {
          await handleSetHistory(hash);
        } catch (error) {
          console.error(
            '[perpsDeposit] save broadcast transaction failed',
            error,
          );
        }
      }
      return hash;
    },
  );

  return { handleDeposit, signer };
};
