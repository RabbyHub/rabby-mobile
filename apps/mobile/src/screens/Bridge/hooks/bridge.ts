import type { QuoteTimedTx } from '@/utils/quoteExpiry';
import { PRE_EXEC_SCOPE } from '@/utils/preExecScope';
import { INTERNAL_REQUEST_SESSION } from '@/constant';
import { RootNames } from '@/constant/layout';
import { sendRequest } from '@/core/apis/provider';
import { bridgeServiceApi } from '@/core/serviceApi/bridge';
import { transactionHistoryServiceApi } from '@/core/serviceApi/transactionHistory';
import type { BridgeRecord } from '@/core/services/bridge';
import type { Account } from '@/core/startupServices/preference';
import type { BridgeTxHistoryItem } from '@/core/services/transactionHistory';
import { approveToken } from '@/screens/Swap/hooks/swap';
import { findChain } from '@/utils/chain';
import i18n from '@/utils/i18n';
import { navigationRef } from '@/utils/navigation';
import type { Tx } from '@rabby-wallet/rabby-api/dist/types';
import { StackActions } from '@react-navigation/native';
import BigNumber from 'bignumber.js';
import {
  buildTempoBatchTransaction,
  shouldUseTempoBatchTransaction,
} from '@/utils/tempo';
import { createTxNonceSequencer } from '@/utils/txNonceSequencer';

export const bridgeToken = async (
  {
    approveId,
    to,
    data,
    payTokenRawAmount,
    payTokenId,
    payTokenChainServerId,
    shouldApprove,
    shouldTwoStepApprove,
    gasPrice,
    info,
    value,
    account,
  }: {
    approveId?: string;
    data: string;
    to: string;
    value: string;
    chainId: number;
    shouldApprove: boolean;
    shouldTwoStepApprove: boolean;
    payTokenId: string;
    payTokenChainServerId: string;
    payTokenRawAmount: string;
    gasPrice?: number;
    info: BridgeRecord;
    account: Account;
  },
  $ctx?: any,
  addBridgeTxHistoryObj?: Omit<BridgeTxHistoryItem, 'hash'>,
) => {
  if (!account) {
    throw new Error(i18n.t('background.error.noCurrentAccount'));
  }
  const chainObj = findChain({ serverId: payTokenChainServerId });
  if (!chainObj) {
    throw new Error(
      i18n.t('background.error.notFindChain', { payTokenChainServerId }),
    );
  }
  const shouldBatchTempoBridge = shouldUseTempoBatchTransaction({
    chainServerId: chainObj.serverId,
    accountType: account.type,
    txCount: 1 + Number(shouldApprove) + Number(shouldTwoStepApprove),
  });
  try {
    if (shouldBatchTempoBridge) {
      const txs: Tx[] = [];
      if (shouldTwoStepApprove) {
        const res = await approveToken({
          chainServerId: payTokenChainServerId,
          id: payTokenId,
          spender: approveId || to,
          amount: 0,
          $ctx: {
            ga: {
              ...$ctx?.ga,
              source: 'approvalAndBridge|tokenApproval',
            },
          },
          gasPrice,
          extra: { isBridge: true },
          isBuild: true,
          account,
        });
        txs.push(res.params[0]);
      }

      if (shouldApprove) {
        const res = await approveToken({
          chainServerId: payTokenChainServerId,
          id: payTokenId,
          spender: approveId || to,
          amount: payTokenRawAmount,
          $ctx: {
            ga: {
              ...$ctx?.ga,
              source: 'approvalAndBridge|tokenApproval',
            },
          },
          gasPrice,
          extra: { isBridge: true },
          isBuild: true,
          account,
        });
        txs.push(res.params[0]);
      }

      if (info) {
        await bridgeServiceApi.addTx(chainObj.enum, data, info);
      }
      txs.push({
        from: account.address,
        quoteExpiresAt: (info?.tx as QuoteTimedTx | undefined)?.quoteExpiresAt,
        to,
        data: data || '0x',
        value: `0x${new BigNumber(value || '0').toString(16)}`,
        chainId: chainObj.id,
        gasPrice: gasPrice
          ? `0x${new BigNumber(gasPrice).toString(16)}`
          : undefined,
        isBridge: true,
      } as unknown as Tx);

      await sendRequest({
        data: {
          $ctx: {
            ga: {
              ...$ctx?.ga,
              source: 'approvalAndBridge|bridge',
            },
          },
          method: 'eth_sendTransaction',
          params: [
            buildTempoBatchTransaction(txs as any, {
              stripTopLevelData: false,
            }) as any,
          ],
        },
        session: INTERNAL_REQUEST_SESSION,
        account,
      }).then(async res => {
        const hash = res as string;
        if (addBridgeTxHistoryObj) {
          await transactionHistoryServiceApi.addBridgeTxHistory({
            ...addBridgeTxHistoryObj,
            hash,
          });
        }
        navigationRef.dispatch(
          StackActions.replace(RootNames.StackRoot, {
            screen: RootNames.Home,
          }),
        );
      });
      return;
    }

    // Each of approve(0) -> approve -> bridge opens a signing page before the
    // one before it is mined, so their nonces are preset in order.
    const nonceSequencer =
      shouldApprove || shouldTwoStepApprove
        ? createTxNonceSequencer({
            account,
            chainId: chainObj.id,
            scope: PRE_EXEC_SCOPE.Bridge,
          })
        : undefined;

    if (shouldTwoStepApprove) {
      await approveToken({
        chainServerId: payTokenChainServerId,
        id: payTokenId,
        spender: approveId || to,
        amount: 0,
        $ctx: {
          ga: {
            ...$ctx?.ga,
            source: 'approvalAndBridge|tokenApproval',
          },
        },
        gasPrice,
        extra: { isBridge: true },
        account,
        nonceSequencer,
      });
    }

    if (shouldApprove) {
      await approveToken({
        chainServerId: payTokenChainServerId,
        id: payTokenId,
        spender: approveId || to,
        amount: payTokenRawAmount,
        $ctx: {
          ga: {
            ...$ctx?.ga,
            source: 'approvalAndBridge|tokenApproval',
          },
        },
        gasPrice,
        extra: { isBridge: true },
        account,
        nonceSequencer,
      });
    }

    if (info) {
      await bridgeServiceApi.addTx(chainObj.enum, data, info);
    }
    const bridgeTx = {
      from: account.address,
      quoteExpiresAt: (info?.tx as QuoteTimedTx | undefined)?.quoteExpiresAt,
      to: to,
      data: data || '0x',
      value: `0x${new BigNumber(value || '0').toString(16)}`,
      chainId: chainObj.id,
      gasPrice: gasPrice
        ? `0x${new BigNumber(gasPrice).toString(16)}`
        : undefined,
      isBridge: true,
    };
    await sendRequest({
      data: {
        $ctx:
          shouldApprove && payTokenId !== chainObj.nativeTokenAddress
            ? {
                ga: {
                  ...$ctx?.ga,
                  source: 'approvalAndBridge|bridge',
                },
              }
            : $ctx,
        method: 'eth_sendTransaction',
        params: [
          nonceSequencer ? await nonceSequencer.assign(bridgeTx) : bridgeTx,
        ],
      },
      session: INTERNAL_REQUEST_SESSION,
      account,
    }).then(async res => {
      const hash = res as string;
      if (addBridgeTxHistoryObj) {
        await transactionHistoryServiceApi.addBridgeTxHistory({
          ...addBridgeTxHistoryObj,
          hash,
        });
      }
      navigationRef.dispatch(
        StackActions.replace(RootNames.StackRoot, {
          screen: RootNames.Home,
        }),
      );
    });
  } catch (e) {}
};

export const buildBridgeToken = async (
  {
    approveId,
    to,
    data,
    payTokenRawAmount,
    payTokenId,
    payTokenChainServerId,
    shouldApprove,
    shouldTwoStepApprove,
    gasPrice,
    info,
    value,
    account,
  }: {
    approveId?: string;
    data: string;
    to: string;
    value: string;
    chainId: number;
    shouldApprove: boolean;
    shouldTwoStepApprove: boolean;
    payTokenId: string;
    payTokenChainServerId: string;
    payTokenRawAmount: string;
    gasPrice?: number;
    info: BridgeRecord;
    account: Account;
  },
  $ctx?: any,
) => {
  if (!account) {
    throw new Error(i18n.t('background.error.noCurrentAccount'));
  }
  const chainObj = findChain({ serverId: payTokenChainServerId });
  if (!chainObj) {
    throw new Error(
      i18n.t('background.error.notFindChain', { payTokenChainServerId }),
    );
  }
  const shouldBatchTempoBridge = shouldUseTempoBatchTransaction({
    chainServerId: chainObj.serverId,
    accountType: account.type,
    txCount: 1 + Number(shouldApprove) + Number(shouldTwoStepApprove),
  });
  const txs: Tx[] = [];
  try {
    if (shouldTwoStepApprove) {
      const res = await approveToken({
        chainServerId: payTokenChainServerId,
        id: payTokenId,
        spender: approveId || to,
        amount: 0,
        $ctx: {
          ga: {
            ...$ctx?.ga,
            source: 'approvalAndBridge|tokenApproval',
          },
        },
        gasPrice,
        extra: { isBridge: true },
        isBuild: true,
        account,
      });

      txs.push(res.params[0]);
    }

    if (shouldApprove) {
      const res = await approveToken({
        chainServerId: payTokenChainServerId,
        id: payTokenId,
        spender: approveId || to,
        amount: payTokenRawAmount,
        $ctx: {
          ga: {
            ...$ctx?.ga,
            source: 'approvalAndBridge|tokenApproval',
          },
        },
        gasPrice,
        extra: { isBridge: true },
        isBuild: true,
        account,
      });
      txs.push(res.params[0]);
    }

    if (info) {
      await bridgeServiceApi.addTx(chainObj.enum, data, info);
    }
    const res = await sendRequest(
      {
        data: {
          $ctx:
            shouldApprove && payTokenId !== chainObj.nativeTokenAddress
              ? {
                  ga: {
                    ...$ctx?.ga,
                    source: 'approvalAndBridge|bridge',
                  },
                }
              : $ctx,
          method: 'eth_sendTransaction',
          params: [
            {
              from: account.address,
              quoteExpiresAt: (info?.tx as QuoteTimedTx | undefined)
                ?.quoteExpiresAt,
              to: to,
              data: data || '0x',
              value: `0x${new BigNumber(value || '0').toString(16)}`,
              chainId: chainObj.id,
              gasPrice: gasPrice
                ? `0x${new BigNumber(gasPrice).toString(16)}`
                : undefined,
              isBridge: true,
            },
          ],
        },
        session: INTERNAL_REQUEST_SESSION,
        account,
      },
      true,
    );
    txs.push(res.params[0]);

    if (shouldBatchTempoBridge) {
      return [
        buildTempoBatchTransaction(txs as any, {
          stripTopLevelData: false,
        }) as any,
      ];
    }

    return txs;
  } catch (e) {
    return [];
  }
};
