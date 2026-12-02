import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { useTranslation } from 'react-i18next';
import {
  GasAccountCheckResult,
  TokenItem,
} from '@rabby-wallet/rabby-api/dist/types';
import { formatGasHeaderUsdValue } from '@/utils/number';
import { findChain, findChainByServerID } from '@/utils/chain';
import { useSignatureInstance } from '@/components2024/MiniSignV2/state/SignatureInstanceContext';
import { useSignatureStore } from '@/components2024/MiniSignV2/state/useSignatureStore';
import { useGasAccountSign } from '@/screens/GasAccount/hooks/atom';
import {
  shouldAutoSwitchToGasAccountFromGasless,
  shouldShowGasLessNotEnough,
} from '@/components/Approval/components/FooterBar/gasLessDecision';
import { useMemoizedFn } from 'ahooks';
import type { SignMainnetHeaderContent } from '@/components/Approval/components/TxComponents/GasSelector/SignMainnetGasSelectorHeader';
import type { ApprovalGasMethod } from '@/components/Approval/components/TxComponents/GasSelector/approvalGasDisplay';
import { useMiniSignFixedMode } from '@/hooks/miniSignGasStore';
import BigNumber from 'bignumber.js';
import { normalizeTxParams } from '@/components/Approval/components/SignTx/util';
import { explainGas } from '@/components/Approval/components/SignTx/calc';
import { checkGasAndNonce } from '@/utils/transaction';
import { intToHex } from '@/utils/number';
import _ from 'lodash';
import { openapi } from '@/core/request';
import {
  buildTopUpResumedTxs,
  GasAccountTopUpResult,
} from '@/screens/GasAccount/components/topUpContinuation';
import {
  calcTempoMaxGasCostRawAmountIn18,
  isTempoBatchSupportedAccountType,
  isTempoChain,
  listTempoFeeTokenOptionsFromCache,
  loadTempoFeeTokenOptionsState,
  TempoFeeTokenOption,
  TxWithTempoExtras,
} from '@/utils/tempo';
import tokenListStore from '@/store/tokens';
import { resolveStoredGasSelection } from '../domain/gasSelection';
import {
  canPayWithMiniSignGasAccount,
  getMiniSignGaslessDisplay,
} from '../state/gasPaymentState';
type GasRowOptions = Pick<
  React.ComponentProps<typeof SignMainnetHeaderContent>,
  | 'onGasSettingsOpenChange'
  | 'renderSwapQuotes'
  | 'onRefreshSwapQuotes'
  | 'swapQuotesLoading'
  | 'swapGasQuoteVisible'
  | 'onSwapGasQuoteVisibleChange'
  | 'hideGasLevelInSummary'
  | 'gasFeeListItemStyle'
  | 'gasFeeListItemInnerStyle'
  | 'textColor'
  | 'gasFeeLabel'
> & {
  loading: boolean;
  noQuote?: boolean;
  chainServeId: string;
  sourceSelector?: React.ReactNode;
  onDepositPopupVisibleChange?: (visible: boolean) => void;
};

const rawAmountToBn = (
  value: string | number | BigNumber | null | undefined,
) => {
  if (BigNumber.isBigNumber(value)) {
    return value;
  }
  return new BigNumber(value || 0);
};

export const useDirectSignGasRow = ({
  loading,
  noQuote,
  chainServeId,
  gasFeeListItemStyle,
  gasFeeListItemInnerStyle,
  textColor,
  onDepositPopupVisibleChange,
  onGasSettingsOpenChange,
  renderSwapQuotes,
  onRefreshSwapQuotes,
  swapQuotesLoading,
  swapGasQuoteVisible,
  onSwapGasQuoteVisibleChange,
  hideGasLevelInSummary,
  sourceSelector,
  gasFeeLabel,
}: GasRowOptions) => {
  const { t } = useTranslation();
  const resolvedGasFeeLabel =
    gasFeeLabel ?? t('page.transactions.detail.GasFee');
  const chainId = useMemo(
    () => findChainByServerID(chainServeId)?.id || 0,
    [chainServeId],
  );

  const { accountId, sig } = useGasAccountSign();
  const instance = useSignatureInstance();

  const { ctx, config } = useSignatureStore();
  const fixedModeOnCurrentChain = useMiniSignFixedMode(
    ctx?.txs?.[0]?.chainId || chainId,
  );
  const showGasContent =
    !!ctx?.txsCalc?.length && !loading && !noQuote && !!config?.account;

  const isReady = (ctx?.txsCalc?.length || 0) > 0;
  const isGasNotEnough = !!ctx?.isGasNotEnough;
  const { canUseGasLess, gasLessConfig, showGasLess, useGasLess } =
    getMiniSignGaslessDisplay(ctx, config);
  const isGasAccountDeposit =
    config?.preferGasless && config.purpose === 'gasAccountTopUp';
  const allowGasAccount =
    !isGasAccountDeposit || (!!ctx && canPayWithMiniSignGasAccount(ctx));
  const noCustomRPC = ctx?.noCustomRPC ?? true;
  const [manualGasMethod, setManualGasMethod] = useState<
    ApprovalGasMethod | undefined
  >(undefined);
  const accountAddress = config?.account?.address;
  const accountType = config?.account?.type;
  const manualGasScopeKey = useMemo(() => {
    const scopeChainId = ctx?.chainId || chainId;

    if (!accountAddress || !scopeChainId) {
      return '';
    }

    return `${accountType}:${accountAddress}:${scopeChainId}`;
  }, [accountAddress, accountType, chainId, ctx?.chainId]);
  const manualGasScopeKeyRef = useRef('');

  useEffect(() => {
    if (!manualGasScopeKey) {
      return;
    }

    if (
      manualGasScopeKeyRef.current &&
      manualGasScopeKeyRef.current !== manualGasScopeKey
    ) {
      setManualGasMethod(undefined);
    }

    manualGasScopeKeyRef.current = manualGasScopeKey;
  }, [manualGasScopeKey]);

  const canGotoUseGasAccount =
    allowGasAccount &&
    // isSupportedAddr &&
    noCustomRPC &&
    !!ctx?.gasAccount?.balance_is_enough &&
    !ctx?.gasAccount.chain_not_support &&
    !!ctx?.gasAccount.is_gas_account;

  const effectiveGasMethod = config?.preferGasless
    ? ctx?.gasMethod
    : manualGasMethod ?? ctx?.gasMethod;
  const payGasByGasAccount = effectiveGasMethod === 'gasAccount';

  const showGasLessToSign = showGasLess && !payGasByGasAccount && canUseGasLess;

  const canDepositUseGasAccount =
    !isGasAccountDeposit &&
    // isSupportedAddr &&
    noCustomRPC &&
    !!ctx?.gasAccount &&
    !ctx?.gasAccount?.balance_is_enough &&
    !ctx?.gasAccount.chain_not_support;

  const gasAccountCanPay =
    effectiveGasMethod === 'gasAccount' &&
    // isSupportedAddr &&
    noCustomRPC &&
    !!ctx?.gasAccount?.balance_is_enough &&
    !ctx?.gasAccount.chain_not_support &&
    !!ctx?.gasAccount.is_gas_account &&
    !(ctx?.gasAccount as any).err_msg;

  const chain = findChain({ id: ctx?.chainId })!;

  const gasToken = ctx?.gasToken || {
    tokenId: chain?.nativeTokenAddress || '',
    symbol: chain?.nativeTokenSymbol || '',
    decimals: chain?.nativeTokenDecimals || 18,
    logoUrl: chain?.nativeTokenLogo || '',
  };
  const checkTxValueInBalance = !isTempoChain(chain?.serverId);

  const handleToggleGasless = value => {
    instance.toggleGasless(value);
  };

  const currentAccount = config?.account;
  const txs = useMemo(() => ctx?.txs || [], [ctx?.txs]);
  const txsResult = ctx?.txsCalc;
  const currentTx = txs[0];
  const { isSpeedUp, isCancel } = currentTx
    ? normalizeTxParams(currentTx)
    : { isSpeedUp: false, isCancel: false };
  const gasAccountCost = allowGasAccount
    ? (ctx?.gasAccount as GasAccountCheckResult | undefined)
    : undefined;
  const [tempoGasTokenList, setTempoGasTokenList] = useState<
    TempoFeeTokenOption[]
  >([]);
  const [tempoGasTokenLoading, setTempoGasTokenLoading] = useState(false);
  const txFeeToken =
    ((currentTx as unknown as TxWithTempoExtras | undefined)?.feeToken as
      | string
      | undefined) || '';
  const totalGasCost = useMemo(
    () =>
      (txsResult || []).reduce(
        (sum, item) => {
          sum.gasCostAmount = sum.gasCostAmount.plus(
            item.gasCost?.gasCostAmount || 0,
          );
          sum.gasCostUsd = sum.gasCostUsd.plus(item.gasCost?.gasCostUsd || 0);
          return sum;
        },
        {
          gasCostUsd: new BigNumber(0),
          gasCostAmount: new BigNumber(0),
          success: true,
        },
      ),
    [txsResult],
  );
  const maxGasCostRawAmount = useMemo(
    () =>
      (txsResult || []).reduce(
        (sum, item) =>
          sum.plus(new BigNumber(item.gasCost.maxGasCostRawAmount || 0)),
        new BigNumber(0),
      ),
    [txsResult],
  );
  const maxGasCostRawAmountText = useMemo(
    () => maxGasCostRawAmount.toFixed(),
    [maxGasCostRawAmount],
  );
  const maxGasCostRawAmountIn18 = useMemo(
    () => calcTempoMaxGasCostRawAmountIn18(txs),
    [txs],
  );
  const maxGasCostRawAmountIn18Text = useMemo(
    () => maxGasCostRawAmountIn18.toFixed(),
    [maxGasCostRawAmountIn18],
  );
  const currentTempoTokenId =
    txFeeToken || ctx?.tempoPreferredFeeTokenId || gasToken.tokenId || '';
  const showTempoGasTokenSelector =
    !!chain &&
    isTempoChain(chain.serverId) &&
    effectiveGasMethod !== 'gasAccount' &&
    isTempoBatchSupportedAccountType(currentAccount?.type);
  const getCachedTokenItems = useCallback(() => {
    if (!currentAccount?.address) {
      return [];
    }

    return (tokenListStore.getState().tokenListMap[
      currentAccount.address.toLowerCase()
    ] || []) as unknown as TokenItem[];
  }, [currentAccount?.address]);
  const gasCalcMethod = useCallback(
    async (price: number) => {
      if (!currentAccount) {
        return {
          gasCostUsd: new BigNumber(0),
          gasCostAmount: new BigNumber(0),
        };
      }

      const res = await Promise.all(
        (txsResult || []).map(item =>
          explainGas({
            gasUsed: item.gasUsed,
            gasPrice: price,
            chainId,
            nativeTokenPrice:
              item.preExecResult.native_token.price ||
              ctx?.nativeTokenPrice ||
              0,
            tx: item.tx,
            gasLimit: item.gasLimit,
            account: currentAccount,
            preparedL1Fee: item.L1feeCache,
            gasTokenDecimals: gasToken.decimals || 18,
          }),
        ),
      );

      return res.reduce(
        (sum, item) => {
          sum.gasCostAmount = sum.gasCostAmount.plus(item.gasCostAmount);
          sum.gasCostUsd = sum.gasCostUsd.plus(item.gasCostUsd);
          return sum;
        },
        {
          gasCostUsd: new BigNumber(0),
          gasCostAmount: new BigNumber(0),
        },
      );
    },
    [
      chainId,
      ctx?.nativeTokenPrice,
      currentAccount,
      gasToken.decimals,
      txsResult,
    ],
  );
  const checkGasLevelIsNotEnough = useMemoizedFn(
    (
      gas,
      type?: 'gasAccount' | 'native',
    ): Promise<[boolean, number, GasAccountCheckResult?]> => {
      const initialTxs = ctx?.txsCalc || [];
      let nextTxs = initialTxs;

      if (!isReady || !initialTxs.length || !currentAccount) {
        return Promise.resolve([true, 0]);
      }

      return Promise.all(
        initialTxs.map(async item => {
          const tx = {
            ...item.tx,
            ...(ctx?.is1559
              ? {
                  maxFeePerGas: intToHex(Math.round(gas.price || 0)),
                  maxPriorityFeePerGas:
                    gas.maxPriorityFee < 0
                      ? item.tx.maxFeePerGas
                      : intToHex(Math.round(gas.maxPriorityFee)),
                }
              : { gasPrice: intToHex(Math.round(gas.price)) }),
          };
          return {
            ...item,
            tx,
            gasCost: await explainGas({
              gasUsed: item.gasUsed,
              gasPrice: gas.price,
              chainId,
              nativeTokenPrice: item.preExecResult.native_token.price,
              tx,
              gasLimit: item.gasLimit,
              account: currentAccount,
              preparedL1Fee: item.L1feeCache,
              gasTokenDecimals: gasToken.decimals || 18,
            }),
          };
        }),
      ).then(arr => {
        let balance = ctx?.nativeTokenBalance || '';
        nextTxs = arr;

        if (!nextTxs.length) {
          return [true, 0] as [boolean, number];
        }

        if (type === 'native') {
          const checkResult = nextTxs.map(item => {
            const result = checkGasAndNonce({
              recommendGasLimitRatio: item.recommendGasLimitRatio,
              recommendGasLimit: item.gasLimit,
              recommendNonce: item.tx.nonce,
              tx: item.tx,
              gasLimit: item.gasLimit,
              nonce: item.tx.nonce,
              isCancel,
              gasExplainResponse: item.gasCost,
              isSpeedUp,
              isGnosisAccount: false,
              nativeTokenBalance: balance,
              gasTokenDecimals: gasToken.decimals || 18,
              gasTokenId: gasToken.tokenId,
              tempoPreferredFeeTokenId: ctx?.tempoPreferredFeeTokenId,
              checkTxValueInBalance,
            });
            const txValueRaw = checkTxValueInBalance
              ? rawAmountToBn(item.tx.value || 0)
              : new BigNumber(0);
            balance = new BigNumber(balance)
              .minus(txValueRaw)
              .minus(new BigNumber(item.gasCost.maxGasCostRawAmount || 0))
              .toFixed();
            return result;
          });

          return [_.flatten(checkResult)?.some(e => e.code === 3001), 0] as [
            boolean,
            number,
          ];
        }

        return openapi
          .checkGasAccountTxs({
            sig: sig || '',
            account_id: accountId || currentAccount.address,
            tx_list: arr.map(item => ({
              ...item.tx,
              gas: item.gasLimit,
              gasPrice: intToHex(gas.price),
            })),
          })
          .then(gasAccountRes => [
            !gasAccountRes.balance_is_enough,
            (gasAccountRes.gas_account_cost.estimate_tx_cost || 0) +
              (gasAccountRes.gas_account_cost?.gas_cost || 0),
            gasAccountRes,
          ]);
      });
    },
  );

  const handleAutoChangeGasMethod = useCallback(
    async (method: ApprovalGasMethod) => {
      try {
        instance.setGasMethod(method);
      } catch (error) {
        console.error('Gas method change error:', error);
      }
    },
    [instance],
  );

  const handleChangeGasMethod = useCallback(
    async (method: ApprovalGasMethod) => {
      setManualGasMethod(method);
      try {
        instance.setGasMethod(method, { manual: true });
      } catch (error) {
        console.error('Gas method change error:', error);
      }
    },
    [instance],
  );

  const handleGasChange = useCallback(
    async gas => {
      try {
        await instance.updateGasLevel(gas);
      } catch (error) {
        console.error('Gas change error:', error);
      }
    },
    [instance],
  );

  const handleSelectTempoGasToken = useCallback(
    async (
      token: TempoFeeTokenOption,
      options?: Parameters<typeof instance.setTempoFeeToken>[1],
    ) => {
      instance.setTempoFeeToken(token, options);
      if (ctx?.selectedGas) {
        await handleGasChange(ctx.selectedGas as any);
      }
    },
    [ctx?.selectedGas, handleGasChange, instance],
  );

  useEffect(() => {
    if (!currentAccount?.address || !chain || !showTempoGasTokenSelector) {
      setTempoGasTokenList([]);
      setTempoGasTokenLoading(false);
      return;
    }

    let mounted = true;
    const cachedTokenItems = getCachedTokenItems();
    const cachedOptions = listTempoFeeTokenOptionsFromCache({
      tokenList: cachedTokenItems,
      chainServerId: chain.serverId,
      maxGasCostRawAmount,
      maxGasCostRawAmountDecimals: gasToken.decimals || 18,
      maxGasCostRawAmountIn18,
    });

    if (cachedOptions.length) {
      setTempoGasTokenList(cachedOptions);
    }

    setTempoGasTokenLoading(true);
    loadTempoFeeTokenOptionsState({
      account: currentAccount,
      userAddress: currentAccount.address,
      chainServerId: chain.serverId,
      tokenList: cachedTokenItems,
      txFeeToken,
      maxGasCostRawAmount,
      maxGasCostRawAmountDecimals: gasToken.decimals || 18,
      maxGasCostRawAmountIn18,
    })
      .then(({ options, preferredTokenId, selectedOption }) => {
        if (!mounted) {
          return;
        }
        setTempoGasTokenList(options);
        if (
          selectedOption &&
          currentTempoTokenId.toLowerCase() !== selectedOption.id.toLowerCase()
        ) {
          const shouldApplyFallbackFeeToken =
            !!txFeeToken &&
            txFeeToken.toLowerCase() !== selectedOption.id.toLowerCase();
          handleSelectTempoGasToken(selectedOption, {
            applyFeeToken: shouldApplyFallbackFeeToken,
            tempoPreferredFeeTokenId: preferredTokenId,
          });
        }
      })
      .catch(() => {})
      .finally(() => {
        if (mounted) {
          setTempoGasTokenLoading(false);
        }
      });

    return () => {
      mounted = false;
    };
  }, [
    chain,
    chain?.serverId,
    currentAccount,
    currentAccount?.address,
    currentTempoTokenId,
    gasToken.decimals,
    getCachedTokenItems,
    handleSelectTempoGasToken,
    maxGasCostRawAmount,
    maxGasCostRawAmountIn18,
    maxGasCostRawAmountIn18Text,
    maxGasCostRawAmountText,
    showTempoGasTokenSelector,
    txFeeToken,
  ]);

  const handleChangeGasAccount = useMemoizedFn(async () => {
    await handleChangeGasMethod('gasAccount');
    if (ctx?.selectedGas) {
      await handleGasChange(ctx.selectedGas as any);
    }
  });

  const handleTopUpWaitResult = useMemoizedFn(
    async (result: GasAccountTopUpResult) => {
      if (!ctx || !config || !ctx.txs.length) {
        return;
      }

      const nextTxs = await buildTopUpResumedTxs({
        txs: ctx.txs,
        originalAccount: config.account,
        originalChainServerId: chain.serverId,
        topUpResult: result,
      });

      if (config.preferGasless) {
        const latest = instance.getState();
        if (latest.status !== 'ready' || latest.ctx !== ctx) return;

        // Funding may have consumed a nonce and changed both fee-payment options.
        instance.clearManualGasMethod();
        const gas = ctx.selectedGas;
        await instance.prefetch({
          config,
          txs: nextTxs,
          gasSelection: gas
            ? {
                lastSelection: resolveStoredGasSelection({
                  gasLevel: gas.level,
                  gasPrice: gas.price,
                }),
              }
            : undefined,
        });
        return;
      }
      instance.replaceTxs(nextTxs);
      setManualGasMethod('gasAccount');
      instance.setGasMethod('gasAccount', { manual: true });
      handleGasChange(ctx?.selectedGas);
    },
  );

  const showGasFeeTooHighTips = ctx?.gasFeeTooHigh && !loading && !noQuote;
  const showGasLessNotEnoughTip = shouldShowGasLessNotEnough({
    showGasLess,
    isGasNotEnough,
    payGasByGasAccount: !!payGasByGasAccount,
    canUseGasLess,
  });
  const showGasAccountTip = payGasByGasAccount && !gasAccountCanPay;
  const showGasTips =
    showGasLessToSign || showGasLessNotEnoughTip || showGasAccountTip;

  useEffect(() => {
    if (manualGasMethod) {
      return;
    }

    if (
      shouldAutoSwitchToGasAccountFromGasless({
        showGasLess,
        isGasNotEnough,
        canUseGasLess,
        canGotoUseGasAccount: !!canGotoUseGasAccount,
      }) &&
      !payGasByGasAccount
    ) {
      handleAutoChangeGasMethod('gasAccount');
    }
  }, [
    canGotoUseGasAccount,
    canUseGasLess,
    handleAutoChangeGasMethod,
    isGasNotEnough,
    manualGasMethod,
    payGasByGasAccount,
    showGasLess,
  ]);

  const gasSelectorHeaderProps: React.ComponentProps<
    typeof SignMainnetHeaderContent
  > | null =
    showGasContent && currentTx && currentAccount
      ? {
          textColor,
          gasFeeListItemStyle,
          gasFeeListItemInnerStyle,
          allowGasAccount,
          fixedMode: !isGasAccountDeposit,
          defaultFixedModeOnCurrentChain:
            !isGasAccountDeposit && fixedModeOnCurrentChain,
          tx: currentTx,
          gasAccountCost,
          noCustomRPC: config?.preferGasless ? noCustomRPC : undefined,
          gasMethod: effectiveGasMethod,
          onChangeGasMethod: handleChangeGasMethod,
          onAutoChangeGasMethod: handleAutoChangeGasMethod,
          disableAutoGasLevelSwitch: config?.preferGasless
            ? !!ctx?.manualGasMethod
            : !!manualGasMethod,
          showGasMethodShortcut: false,
          hideGasLevelInSummary,
          rightPrefix: sourceSelector,
          disabled: false,
          isReady,
          gasLimit: ctx?.txs?.[0]?.gas,
          gasList: ctx?.gasList || [],
          selectedGas: ctx?.selectedGas || null,
          version: txsResult?.[0]?.preExecResult?.pre_exec_version || 'v0',
          chainId: ctx?.chainId || chainId,
          onChange: handleGasChange,
          nonce: ctx?.txsCalc?.[0]?.tx?.nonce || '0x1',
          isSpeedUp: !!isSpeedUp,
          isCancel: !!isCancel,
          is1559: !!ctx?.is1559,
          isHardware: false,
          nativeTokenBalance: ctx?.nativeTokenBalance || '0x0',
          gasToken,
          showTempoGasTokenSelector,
          tempoGasTokenList,
          tempoPreferredFeeTokenId: ctx?.tempoPreferredFeeTokenId,
          onSelectTempoGasToken: handleSelectTempoGasToken,
          tempoGasTokenLoading,
          gasPriceMedian: ctx?.gasPriceMedian || null,
          gas: totalGasCost,
          gasCalcMethod,
          checkGasLevelIsNotEnough,
          account: currentAccount,
          gasCostUsdStr: formatGasHeaderUsdValue(
            totalGasCost.gasCostUsd.toString(10),
          ),
          nativeTokenInsufficient: isGasNotEnough,
          freeGasAvailable: canUseGasLess,
          onGasSettingsOpenChange,
          renderSwapQuotes,
          onRefreshSwapQuotes,
          swapQuotesLoading,
          swapGasInteractionDisabled: false,
          swapGasQuoteVisible,
          onSwapGasQuoteVisibleChange,
          gasFeeLabel: resolvedGasFeeLabel,
        }
      : null;
  return {
    gasSelectorHeaderProps,
    showGasFeeTooHighTips,
    showGasContent,
    gasTips: showGasTips
      ? {
          showGasLessToSign,
          useGasLess,
          handleToggleGasless,
          gasLessConfig,
          showGasLessNotEnoughTip,
          isGasNotEnough,
          canGotoUseGasAccount,
          canDepositUseGasAccount,
          handleChangeGasAccount,
          onDepositPopupVisibleChange,
          handleTopUpWaitResult,
          showGasAccountTip,
          noCustomRPC,
          gasAccountAddress: accountId || config?.account.address || '',
          gasAccountCost,
        }
      : undefined,
  };
};
export type DirectSignGasTipsProps = NonNullable<
  ReturnType<typeof useDirectSignGasRow>['gasTips']
>;
