import { FailedCode, sendTransaction } from '@/utils/sendTransaction';
import { Tx } from '@rabby-wallet/rabby-api/dist/types';
import { useMemoizedFn, useRequest } from 'ahooks';
import { atom, useAtom, useAtomValue } from 'jotai';
import _, { uniqueId } from 'lodash';
import React, { useMemo, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import {
  getRetryTxRecommendNonce,
  getRetryTxType,
  retryTxReset,
  setRetryTxRecommendNonce,
} from '@/utils/errorTxRetry';
import BigNumber from 'bignumber.js';
import { KEYRING_TYPE } from '@rabby-wallet/keyring-utils';
import { cancel as cancelOneKeyRequest } from '@/core/apis/onekey';
import { isOneKeyDisconnectError } from '@/utils/onekeyError';

type TxStatus = 'sended' | 'signed' | 'idle' | 'failed';

type ListItemType = {
  tx: Tx;
  options: Omit<
    Parameters<typeof sendTransaction>[0],
    'tx' | 'onProgress' | 'wallet'
  >;
  status: TxStatus;
  message?: string;
  hash?: string;
};

const taskListAtom = atom<ListItemType[]>([]);
const taskStatusAtom = atom<'idle' | 'active' | 'paused' | 'completed'>('idle');
const taskErrorAtom = atom<{
  status: 'REJECTED' | 'FAILED';
  content: string;
  description: string;
} | null>(null);

const miniSignTxInfoAtom = atom(get => {
  const index = _.findLastIndex(
    get(taskListAtom),
    item => item.status !== 'idle',
  );
  return {
    status: get(taskStatusAtom),
    totalTxLength: get(taskListAtom).length,
    error: get(taskErrorAtom),
    currentActiveIndex: index <= -1 ? 0 : index,
  };
});

export const useGetMiniSignInfo = () => useAtomValue(miniSignTxInfoAtom);

let globalCurrentTaskId = uniqueId();

// True while a OneKey device is asked to sign a mini-approval tx.
let oneKeySigningInFlight = false;

/**
 * When the mini approval is rejected, cleared or unmounted while the OneKey
 * still shows the confirmation, release the device so the next request does
 * not fail as busy. No-op when nothing is waiting on the device.
 */
export function releaseOneKeyMiniSign() {
  if (!oneKeySigningInFlight) {
    return;
  }
  oneKeySigningInFlight = false;
  cancelOneKeyRequest().catch(e => {
    console.warn('[OneKey] mini sign cancel failed', e);
  });
}
export const useMiniApprovalTask = ({ ga }: { ga?: Record<string, any> }) => {
  const [list, setList] = useAtom(taskListAtom);
  const [status, setStatus] = useAtom(taskStatusAtom);
  const [error, setError] = useAtom(taskErrorAtom);

  const { t } = useTranslation();

  const _updateList = useMemoizedFn(
    ({ index, payload }: { index: number; payload: Partial<ListItemType> }) => {
      setList(prev => {
        const cloned = [...prev];

        cloned[index] = {
          ...cloned[index],
          ...payload,
        };

        return cloned;
      });
    },
  );

  const init = useMemoizedFn((list: ListItemType[]) => {
    releaseOneKeyMiniSign();
    setList(list);
    setStatus('idle');
    setError(null);
    globalCurrentTaskId = uniqueId();
  });

  const retryTxs = useRef<ListItemType[]>([]);

  const { runAsync: start } = useRequest(
    async (isRetry = false) => {
      const currentId = globalCurrentTaskId;
      const resultList: Awaited<ReturnType<typeof sendTransaction>>[] = [];

      if (!isRetry) {
        retryTxs.current = [];
        retryTxReset();
      } else {
        if (!retryTxs.current.length) {
          retryTxs.current = list;
        }
      }

      try {
        setStatus('active');
        // The first tx sent again in this retry takes the retry nonce and the
        // ones after it follow in order, so no two share a nonce.
        let firstRetryIndex: number | null = null;
        for (let index = 0; index < list.length; index++) {
          let item = list[index];

          if (item.status === 'signed') {
            continue;
          }

          if (isRetry) {
            item = retryTxs.current[index];
            if (firstRetryIndex === null) {
              firstRetryIndex = index;
            }
          }

          let tx = item.tx;
          const options = item.options;

          if (isRetry) {
            const retryType = getRetryTxType();
            switch (retryType) {
              case 'nonce': {
                const recommendNonce = getRetryTxRecommendNonce();
                tx.nonce = `0x${new BigNumber(recommendNonce)
                  .plus(index - (firstRetryIndex ?? index))
                  .toString(16)}`;
                break;
              }
              case 'gasPrice': {
                if (tx.gasPrice) {
                  tx.gasPrice = `0x${new BigNumber(
                    new BigNumber(tx.gasPrice, 16).times(1.3).toFixed(0),
                  ).toString(16)}`;
                }
                if (tx.maxFeePerGas) {
                  tx.maxFeePerGas = `0x${new BigNumber(
                    new BigNumber(tx.maxFeePerGas, 16).times(1.3).toFixed(0),
                  ).toString(16)}`;
                }
                break;
              }

              default:
                break;
            }

            if (retryType) {
              const tmp = [...list];
              tmp[index] = { ...item, tx: { ...tx } };
              retryTxs.current = tmp;
            }
          }

          const isOneKey = options.account?.type === KEYRING_TYPE.OneKeyKeyring;
          try {
            if (isOneKey) {
              oneKeySigningInFlight = true;
            }
            const result = await sendTransaction({
              ...options,
              ga,
              tx,
              onProgress: status => {
                if (currentId !== globalCurrentTaskId) {
                  return;
                }
                if (status === 'builded') {
                  _updateList({
                    index,
                    payload: {
                      status: 'sended',
                    },
                  });
                } else if (status === 'signed') {
                  if (isOneKey) {
                    oneKeySigningInFlight = false;
                  }
                  _updateList({
                    index,
                    payload: {
                      status: 'signed',
                    },
                  });
                }
              },
            });
            if (isOneKey && currentId === globalCurrentTaskId) {
              oneKeySigningInFlight = false;
            }
            if (currentId !== globalCurrentTaskId) {
              throw new Error('different taskId');
            }
            _updateList({
              index,
              payload: {
                hash: result?.txHash,
              },
            });
            resultList.push(result);
          } catch (e: any) {
            if (isOneKey && currentId === globalCurrentTaskId) {
              oneKeySigningInFlight = false;
            }
            console.error(e);
            if (currentId !== globalCurrentTaskId) {
              return;
            }
            const msg = e.message || e.name;
            _updateList({
              index,
              payload: {
                status: 'failed',
                message: msg,
              },
            });

            const _status =
              e.name === FailedCode.UserRejected ? 'REJECTED' : 'FAILED';

            retryTxReset();
            // Unplug must not look like a nonce collision on the next tx.
            if (!isOneKeyDisconnectError(e) && !isOneKeyDisconnectError(msg)) {
              await setRetryTxRecommendNonce({
                from: tx.from,
                chainId: tx.chainId,
                account: options.account,
                nonce: tx.nonce,
              });
            }

            setError({
              status: _status,
              content:
                _status === 'REJECTED'
                  ? t('page.signFooterBar.ledger.txRejected')
                  : t('page.signFooterBar.qrcode.txFailed'),
              description: msg,
            });
            // if (!(isLedgerLockError(msg) || msg === 'DISCONNECTED')) {
            //   setError(msg);
            // }
            throw e;
          }
        }

        retryTxReset();
        if (currentId !== globalCurrentTaskId) {
          return;
        }
        setStatus('completed');
        return resultList;
      } catch (e) {
        console.error(e);
        throw e;
      }
    },
    {
      manual: true,
    },
  );

  const handleRetry = useMemoizedFn(async () => {
    setError(null);
    return await start(true);
  });

  const stop = useMemoizedFn(() => {
    setStatus('idle');
  });

  const currentActiveIndex = React.useMemo(() => {
    const index = _.findLastIndex(list, item => item.status !== 'idle');
    return index <= -1 ? 0 : index;
  }, [list]);

  const txStatus = useMemo(() => {
    return list[currentActiveIndex]?.status;
  }, [list, currentActiveIndex]);

  const clear = useMemoizedFn(() => {
    return init([]);
  });

  return {
    list,
    init,
    start,
    retry: handleRetry,
    error,
    status,
    currentActiveIndex,
    total: list.length,
    txStatus,
    stop,
    clear,
  };
};

export const useClearMiniApprovalTask = () => {
  const [, setList] = useAtom(taskListAtom);
  const [, setStatus] = useAtom(taskStatusAtom);
  const [, setError] = useAtom(taskErrorAtom);

  const clear = useMemoizedFn(() => {
    releaseOneKeyMiniSign();
    setList([]);
    setStatus('idle');
    setError(null);
    globalCurrentTaskId = uniqueId();
  });

  return {
    clear,
  };
};

export type MiniApprovalTaskType = ReturnType<typeof useMiniApprovalTask>;
