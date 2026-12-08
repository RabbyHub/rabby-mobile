import { PRE_EXEC_SCOPE } from '@/utils/preExecScope';
import BigNumber from 'bignumber.js';
import type { OpenApiService } from '@rabby-wallet/rabby-api';
import type { CHAINS_ENUM } from '@/types/chain';
import type { QuoteResult } from '@rabby-wallet/rabby-swap/dist/quote';
import { WrapTokenAddressMap } from '@rabby-wallet/rabby-swap';
import { requestETHRpc } from '@/core/apis/provider';
import { resolveEip7702UnwrapAccessList } from '@/utils/eip7702Unwrap';
import { KEYRING_CLASS } from '@rabby-wallet/keyring-utils';
import { findChain, findChainByEnum } from '@/utils/chain';
import i18n from '@/utils/i18n';
import type { AbiCoder } from 'web3-eth-abi';
import abiCoder from 'web3-eth-abi';
import { INTERNAL_REQUEST_SESSION } from '@/constant';
import { swapServiceApi } from '@/core/serviceApi/swap';
import { transactionHistoryServiceApi } from '@/core/serviceApi/transactionHistory';
import { sendRequest } from '@/core/apis/provider';
import { navigationRef } from '@/utils/navigation';
import { StackActions } from '@react-navigation/native';
import { RootNames } from '@/constant/layout';
import type { Tx } from '@rabby-wallet/rabby-api/dist/types';
import type { Account } from '@/core/startupServices/preference';
import type { SwapTxHistoryItem } from '@/core/services/transactionHistory';
import { toChecksumAddress } from '@ethereumjs/util';
import {
  buildTempoBatchTransaction,
  shouldUseTempoBatchTransaction,
} from '@/utils/tempo';
import {
  createTxNonceSequencer,
  type TxNonceSequencer,
} from '@/utils/txNonceSequencer';

export const approveToken = async ({
  chainServerId,
  id,
  spender,
  amount,
  $ctx,
  gasPrice,
  extra,
  isBuild,
  account,
  nonceSequencer,
}: {
  chainServerId: string;
  id: string;
  spender: string;
  amount: number | string;
  $ctx?: any;
  gasPrice?: number;
  extra?: {
    isSwap?: boolean;
    swapPreferMEVGuarded?: boolean;
    isBridge?: boolean;
  };
  isBuild?: boolean;
  account: Account;
  /** Presets the nonce when more txs follow this approve. */
  nonceSequencer?: TxNonceSequencer;
}) => {
  if (!account) {
    throw new Error(i18n.t('background.error.noCurrentAccount'));
  }

  const chainId = findChain({
    serverId: chainServerId,
  })?.id;
  if (!chainId) {
    throw new Error(i18n.t('background.error.invalidChainId'));
  }
  let tx: any = {
    from: account.address,
    to: id,
    chainId: chainId,
    data: (abiCoder as unknown as AbiCoder).encodeFunctionCall(
      {
        constant: false,
        inputs: [
          {
            name: '_spender',
            type: 'address',
          },
          {
            name: '_value',
            type: 'uint256',
          },
        ],
        name: 'approve',
        outputs: [
          {
            name: '',
            type: 'bool',
          },
        ],
        payable: false,
        stateMutability: 'nonpayable',
        type: 'function',
      },
      [toChecksumAddress(spender), amount] as any,
    ),
  };
  if (gasPrice) {
    tx.gasPrice = gasPrice;
  }
  if (extra) {
    tx = {
      ...tx,
      ...extra,
    };
  }
  const sequencer = isBuild ? undefined : nonceSequencer;
  if (sequencer) {
    tx = await sequencer.assign(tx);
  }
  const res = await sendRequest(
    {
      data: {
        $ctx,
        method: 'eth_sendTransaction',
        params: [tx],
      },
      session: INTERNAL_REQUEST_SESSION,
      account,
    },
    isBuild,
  );
  await sequencer?.commit(res as string);
  return res;
};

export const dexSwap = async (
  {
    chain,
    quote,
    needApprove,
    spender,
    pay_token_id,
    gasPrice,
    shouldTwoStepApprove,
    postSwapParams,
    swapPreferMEVGuarded,
    account,
  }: {
    chain: CHAINS_ENUM;
    quote: QuoteResult;
    needApprove: boolean;
    spender: string;
    pay_token_id: string;
    unlimited: boolean;
    gasPrice?: number;
    shouldTwoStepApprove: boolean;
    swapPreferMEVGuarded: boolean;

    postSwapParams?: Omit<
      Parameters<OpenApiService['postSwap']>[0],
      'tx_id' | 'tx'
    >;
    account: Account;
    isApprove?: boolean;
    isTwoStep?: boolean;
  },
  $ctx?: any,
  addSwapTxHistoryObj?: Omit<SwapTxHistoryItem, 'hash'>,
) => {
  if (!account) {
    throw new Error(i18n.t('background.error.noCurrentAccount'));
  }

  const chainObj = findChainByEnum(chain);
  if (!chainObj) {
    throw new Error(i18n.t('background.error.notFindChain', { chain }));
  }
  const shouldBatchTempoSwap = shouldUseTempoBatchTransaction({
    chainServerId: chainObj.serverId,
    accountType: account.type,
    txCount: 1 + Number(needApprove) + Number(shouldTwoStepApprove),
  });
  const shouldRecordSwapPendingTx = account.type !== KEYRING_CLASS.GNOSIS;
  try {
    if (shouldBatchTempoSwap) {
      const txs: Tx[] = [];
      if (shouldTwoStepApprove) {
        const res = await approveToken({
          chainServerId: chainObj.serverId,
          id: pay_token_id,
          spender,
          amount: 0,
          $ctx: {
            ga: {
              ...$ctx?.ga,
              source: 'approvalAndSwap|tokenApproval',
            },
          },
          gasPrice,
          extra: { isSwap: true, swapPreferMEVGuarded },
          isBuild: true,
          account,
        });
        txs.push(res.params[0]);
      }

      if (needApprove) {
        const res = await approveToken({
          chainServerId: chainObj.serverId,
          id: pay_token_id,
          spender,
          amount: quote.fromTokenAmount,
          $ctx: {
            ga: {
              ...$ctx?.ga,
              source: 'approvalAndSwap|tokenApproval',
            },
          },
          gasPrice,
          extra: { isSwap: true, swapPreferMEVGuarded },
          isBuild: true,
          account,
        });
        txs.push(res.params[0]);
      }

      if (postSwapParams) {
        await swapServiceApi.addTx(chain, quote.tx.data, postSwapParams);
      }

      const unwrapAccessList = await resolveEip7702UnwrapAccessList({
        from: quote.tx.from || account.address,
        to: quote.tx.to,
        data: quote.tx.data,
        chainServerId: chainObj.serverId,
        wrapTokenAddress: WrapTokenAddressMap[chainObj.enum],
        requestETHRpc: (req, serverId) => requestETHRpc(req, serverId, account),
      });
      const swapTx = {
        from: quote.tx.from,
        to: quote.tx.to,
        data: quote.tx.data || '0x',
        value: `0x${new BigNumber(quote.tx.value || '0').toString(16)}`,
        chainId: chainObj.id,
        gasPrice: gasPrice
          ? `0x${new BigNumber(gasPrice).toString(16)}`
          : undefined,
        ...(unwrapAccessList?.length ? { accessList: unwrapAccessList } : {}),
        isSwap: true,
        swapPreferMEVGuarded,
      } as unknown as Tx;
      txs.push(swapTx);

      await sendRequest({
        data: {
          $ctx: {
            ga: {
              ...$ctx?.ga,
              source: 'approvalAndSwap|swap',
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
        if (addSwapTxHistoryObj) {
          const swapTxHistoryObj = {
            ...addSwapTxHistoryObj,
            hash,
          };
          if (shouldRecordSwapPendingTx) {
            await transactionHistoryServiceApi.addSwapTxHistory(
              swapTxHistoryObj,
            );
          }
        }
        navigationRef.dispatch(
          StackActions.replace(RootNames.StackRoot, {
            screen: RootNames.Home,
          }),
        );
      });
      return;
    }

    // Each of approve(0) -> approve -> swap opens a signing page before the
    // one before it is mined, so their nonces are preset in order.
    const nonceSequencer =
      needApprove || shouldTwoStepApprove
        ? createTxNonceSequencer({
            account,
            chainId: chainObj.id,
            scope: PRE_EXEC_SCOPE.Swap,
          })
        : undefined;

    if (shouldTwoStepApprove) {
      // unTriggerTxCounter.increase(3);

      await approveToken({
        chainServerId: chainObj.serverId,
        id: pay_token_id,
        spender,
        amount: 0,
        $ctx: {
          ga: {
            ...$ctx?.ga,
            source: 'approvalAndSwap|tokenApproval',
          },
        },
        gasPrice,
        extra: { isSwap: true, swapPreferMEVGuarded },
        account,
        nonceSequencer,
      });

      // unTriggerTxCounter.decrease();
    }

    if (needApprove) {
      if (!shouldTwoStepApprove) {
        // unTriggerTxCounter.increase(2);
      }
      await approveToken({
        chainServerId: chainObj.serverId,
        id: pay_token_id,
        spender,
        amount: quote.fromTokenAmount,
        $ctx: {
          ga: {
            ...$ctx?.ga,
            source: 'approvalAndSwap|tokenApproval',
          },
        },
        gasPrice,
        extra: { isSwap: true, swapPreferMEVGuarded },
        account,
        nonceSequencer,
      });

      // unTriggerTxCounter.decrease();
    }

    if (postSwapParams) {
      await swapServiceApi.addTx(chain, quote.tx.data, postSwapParams);
    }

    const unwrapAccessList = await resolveEip7702UnwrapAccessList({
      from: quote.tx.from || account.address,
      to: quote.tx.to,
      data: quote.tx.data,
      chainServerId: chainObj.serverId,
      wrapTokenAddress: WrapTokenAddressMap[chainObj.enum],
      requestETHRpc: (req, serverId) => requestETHRpc(req, serverId, account),
    });
    const swapTx = {
      from: quote.tx.from,
      to: quote.tx.to,
      data: quote.tx.data || '0x',
      value: `0x${new BigNumber(quote.tx.value || '0').toString(16)}`,
      chainId: chainObj.id,
      gasPrice: gasPrice
        ? `0x${new BigNumber(gasPrice).toString(16)}`
        : undefined,
      ...(unwrapAccessList?.length ? { accessList: unwrapAccessList } : {}),
      isSwap: true,
      swapPreferMEVGuarded,
    };

    await sendRequest({
      data: {
        $ctx:
          needApprove && pay_token_id !== chainObj.nativeTokenAddress
            ? {
                ga: {
                  ...$ctx?.ga,
                  source: 'approvalAndSwap|swap',
                },
              }
            : $ctx,
        method: 'eth_sendTransaction',
        params: [nonceSequencer ? await nonceSequencer.assign(swapTx) : swapTx],
      },
      session: INTERNAL_REQUEST_SESSION,
      account,
    })
      .then(async res => {
        const hash = res as string;
        console.log('after swap  hash: ', hash);
        if (addSwapTxHistoryObj) {
          const swapTxHistoryObj = {
            ...addSwapTxHistoryObj,
            hash,
          };
          if (shouldRecordSwapPendingTx) {
            await transactionHistoryServiceApi.addSwapTxHistory(
              swapTxHistoryObj,
            );
          }
        }
        navigationRef.dispatch(
          StackActions.replace(RootNames.StackRoot, {
            screen: RootNames.Home,
          }),
        );
      })
      .catch(error => {
        console.log('swap error', error);
        throw error;
      });

    console.log('after sendRequest');
    // unTriggerTxCounter.decrease();
  } catch (e) {
    // unTriggerTxCounter.reset();
    throw e;
  }
};

export const buildDexSwap = async (
  {
    chain,
    quote,
    needApprove,
    spender,
    pay_token_id,
    gasPrice,
    shouldTwoStepApprove,
    postSwapParams,
    swapPreferMEVGuarded,
    account,
  }: {
    chain: CHAINS_ENUM;
    quote: QuoteResult;
    needApprove: boolean;
    spender: string;
    pay_token_id: string;
    unlimited: boolean;
    gasPrice?: number;
    shouldTwoStepApprove: boolean;
    swapPreferMEVGuarded: boolean;

    postSwapParams?: Omit<
      Parameters<OpenApiService['postSwap']>[0],
      'tx_id' | 'tx'
    >;
    account: Account;
  },
  $ctx?: any,
) => {
  if (!account) {
    throw new Error(i18n.t('background.error.noCurrentAccount'));
  }

  const chainObj = findChainByEnum(chain);
  if (!chainObj) {
    throw new Error(i18n.t('background.error.notFindChain', { chain }));
  }
  const shouldBatchTempoSwap = shouldUseTempoBatchTransaction({
    chainServerId: chainObj.serverId,
    accountType: account.type,
    txCount: 1 + Number(needApprove) + Number(shouldTwoStepApprove),
  });
  const txs: Tx[] = [];
  try {
    if (shouldTwoStepApprove) {
      // unTriggerTxCounter.increase(3);

      const res = await approveToken({
        chainServerId: chainObj.serverId,
        id: pay_token_id,
        spender,
        amount: 0,
        $ctx: {
          ga: {
            ...$ctx?.ga,
            source: 'approvalAndSwap|tokenApproval',
          },
        },
        gasPrice,
        extra: { isSwap: true, swapPreferMEVGuarded },
        isBuild: true,
        account,
      });

      txs.push(res.params[0]);
      // unTriggerTxCounter.decrease();
    }

    if (needApprove) {
      if (!shouldTwoStepApprove) {
        // unTriggerTxCounter.increase(2);
      }
      const res = await approveToken({
        chainServerId: chainObj.serverId,
        id: pay_token_id,
        spender,
        amount: quote.fromTokenAmount,
        $ctx: {
          ga: {
            ...$ctx?.ga,
            source: 'approvalAndSwap|tokenApproval',
          },
        },
        gasPrice,
        extra: { isSwap: true, swapPreferMEVGuarded },
        isBuild: true,
        account,
      });

      txs.push(res.params[0]);
      // unTriggerTxCounter.decrease();
    }

    if (postSwapParams) {
      await swapServiceApi.addTx(chain, quote.tx.data, postSwapParams);
    }

    const unwrapAccessList = await resolveEip7702UnwrapAccessList({
      from: quote.tx.from || account.address,
      to: quote.tx.to,
      data: quote.tx.data,
      chainServerId: chainObj.serverId,
      wrapTokenAddress: WrapTokenAddressMap[chainObj.enum],
      requestETHRpc: (req, serverId) => requestETHRpc(req, serverId, account),
    });
    const res = await sendRequest(
      {
        data: {
          $ctx:
            needApprove && pay_token_id !== chainObj.nativeTokenAddress
              ? {
                  ga: {
                    ...$ctx?.ga,
                    source: 'approvalAndSwap|swap',
                  },
                }
              : $ctx,
          method: 'eth_sendTransaction',
          params: [
            {
              from: quote.tx.from,
              to: quote.tx.to,
              data: quote.tx.data || '0x',
              value: `0x${new BigNumber(quote.tx.value || '0').toString(16)}`,
              chainId: chainObj.id,
              gasPrice: gasPrice
                ? `0x${new BigNumber(gasPrice).toString(16)}`
                : undefined,
              ...(unwrapAccessList?.length
                ? { accessList: unwrapAccessList }
                : {}),
              isSwap: true,
              swapPreferMEVGuarded,
            },
          ],
        },
        session: INTERNAL_REQUEST_SESSION,
        account,
      },
      true,
    );

    txs.push(res.params[0]);

    if (shouldBatchTempoSwap) {
      return [
        buildTempoBatchTransaction(txs as any, {
          stripTopLevelData: false,
        }) as any,
      ];
    }

    return txs;

    // unTriggerTxCounter.decrease();
  } catch (e) {
    // unTriggerTxCounter.reset();
  }
};
