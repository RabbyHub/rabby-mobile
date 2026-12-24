import {
  gasLimitFloor,
  isEthTransfer,
  canKeepGasLimit,
  isEthereumNetwork,
  isUsableGas,
} from '@/utils/transferGas';
import { DEFAULT_GAS_LIMIT_RATIO } from '@/constant/gas';
import { SUPPORT_1559_KEYRING_TYPE } from '@/constant/tx';
import { apiCustomTestnet } from '@/core/apis';
import { getDappSnapshot } from '@/core/serviceApi/dapp';
import {
  getLastTimeGasSelection,
  updateLastTimeGasSelection,
} from '@/core/serviceApi/preference';
import { transactionHistoryServiceApi } from '@/core/serviceApi/transactionHistory';
import type { Account, ChainGas } from '@/core/startupServices/preference';
import { useApproval } from '@/hooks/useApproval';
import { useCommonPopupView } from '@/hooks/useCommonPopupView';
import { intToHex } from '@/utils/number';
import { KEYRING_CLASS, KEYRING_TYPE } from '@rabby-wallet/keyring-utils';
import type { GasLevel, Tx } from '@rabby-wallet/rabby-api/dist/types';
import BigNumber from 'bignumber.js';
import { isHexString } from 'ethereumjs-util';
import React, { useCallback, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { WaitingSignComponent } from '../map';
import type { AppColors2024Variants } from '@/constant/theme';
import { useTheme2024 } from '@/hooks/theme';
import { useEnterPassphraseModal } from '@/hooks/useEnterPassphraseModal';
import { useFindChain } from '@/hooks/useFindChain';
import i18n from '@/utils/i18n';
import { toChecksumAddress } from '@ethereumjs/util';
import { BottomSheetScrollView } from '@gorhom/bottom-sheet';
import { useMount, useRequest } from 'ahooks';
import { StyleSheet, View } from 'react-native';
import { normalizeTxParams } from '../SignTx/util';
import { isQueuedSafeTransaction } from '../SignTx/safeProposal';
import type { GasSelectorResponse } from '../TxComponents/GasSelector/GasSelectorHeader';
import { GasSelectorHeader } from '../TxComponents/GasSelector/GasSelectorHeader';
import { FooterBar } from '../FooterBar/FooterBar';
import { FooterTip } from '../FooterBar/FooterTip';
import {
  SignAdvancedSettings,
  type AdvancedSettingsChange,
} from '../SignAdvancedSettings';
import { TestnetActions } from '../TestnetActions';
import { Card } from '@/components/Card';
import { TestnetTag } from '../TestnetTag';
import { getInternalGasLimit } from './getInternalGasLimit';
import {
  applyCustomNetworkGas,
  getCustomNetworkGasCost,
  hasValidCustomNetworkGasFields,
  parseRequestFee,
  resolveCustomGasPriorityFee,
} from './gas';

const checkGasAndNonce = ({
  recommendGasLimitRatio,
  recommendGasLimit,
  recommendNonce,
  tx,
  gasLimit,
  nonce,
  isCancel,
  maxGasCostAmount,
  isSpeedUp,
  isGnosisAccount,
  nativeTokenBalance,
}: {
  recommendGasLimitRatio: number;
  nativeTokenBalance: string;
  recommendGasLimit: number | string | BigNumber;
  recommendNonce: number | string | BigNumber;
  tx: Tx;
  gasLimit: number | string | BigNumber;
  nonce: number | string | BigNumber;
  maxGasCostAmount: number | string | BigNumber;
  isCancel: boolean;
  isSpeedUp: boolean;
  isGnosisAccount: boolean;
}) => {
  const errors: {
    code: number;
    msg: string;
    level?: 'warn' | 'danger' | 'forbidden';
  }[] = [];
  const minimum = gasLimitFloor(tx, recommendGasLimit);
  if (!isGnosisAccount && isEthTransfer(tx) && !Number(recommendGasLimit)) {
    errors.push({
      code: 3006,
      msg: i18n.t('page.signTx.failToFetchGasCost'),
      level: 'forbidden',
    });
  } else if (!isGnosisAccount && new BigNumber(gasLimit).lt(minimum)) {
    errors.push({
      code: 3006,
      msg: i18n.t('page.signTx.gasLimitNotEnough', { min: minimum }),
      level: 'forbidden',
    });
  }
  if (
    !isGnosisAccount &&
    new BigNumber(gasLimit).lt(
      new BigNumber(recommendGasLimit).times(recommendGasLimitRatio),
    ) &&
    new BigNumber(gasLimit).gte(minimum)
  ) {
    if (recommendGasLimitRatio === DEFAULT_GAS_LIMIT_RATIO) {
      const realRatio = new BigNumber(gasLimit).div(recommendGasLimit);
      if (realRatio.lt(DEFAULT_GAS_LIMIT_RATIO) && realRatio.gt(1)) {
        errors.push({
          code: 3004,
          msg: i18n.t('page.signTx.gasLimitLessThanExpect'),
          level: 'warn',
        });
      } else if (realRatio.lt(1)) {
        errors.push({
          code: 3005,
          msg: i18n.t('page.signTx.gasLimitLessThanGasUsed'),
          level: 'danger',
        });
      }
    } else {
      if (new BigNumber(gasLimit).lt(recommendGasLimit)) {
        errors.push({
          code: 3004,
          msg: i18n.t('page.signTx.gasLimitLessThanExpect'),
          level: 'warn',
        });
      }
    }
  }
  let sendNativeTokenAmount = new BigNumber(tx.value); // current transaction native token transfer count
  sendNativeTokenAmount = isNaN(sendNativeTokenAmount.toNumber())
    ? new BigNumber(0)
    : sendNativeTokenAmount;
  if (
    !isGnosisAccount &&
    new BigNumber(maxGasCostAmount)
      .plus(sendNativeTokenAmount.div(1e18))
      .isGreaterThan(new BigNumber(nativeTokenBalance).div(1e18))
  ) {
    errors.push({
      code: 3001,
      msg: i18n.t('page.signTx.nativeTokenNotEngouthForGas'),
      level: 'forbidden',
    });
  }
  if (new BigNumber(nonce).lt(recommendNonce) && !(isCancel || isSpeedUp)) {
    errors.push({
      code: 3003,
      msg: i18n.t('page.signTx.nonceLowerThanExpect', [
        new BigNumber(recommendNonce).toString,
      ] as any) as string,
    });
  }
  return errors;
};

const useCheckGasAndNonce = ({
  recommendGasLimitRatio,
  recommendGasLimit,
  recommendNonce,
  tx,
  gasLimit,
  nonce,
  isCancel,
  maxGasCostAmount,
  isSpeedUp,
  isGnosisAccount,
  nativeTokenBalance,
}: Parameters<typeof checkGasAndNonce>[0]) => {
  return useMemo(
    () =>
      checkGasAndNonce({
        recommendGasLimitRatio,
        recommendGasLimit,
        recommendNonce,
        tx,
        gasLimit,
        nonce,
        isCancel,
        maxGasCostAmount,
        isSpeedUp,
        isGnosisAccount,
        nativeTokenBalance,
      }),
    [
      recommendGasLimitRatio,
      recommendGasLimit,
      recommendNonce,
      tx,
      gasLimit,
      nonce,
      isCancel,
      maxGasCostAmount,
      isSpeedUp,
      isGnosisAccount,
      nativeTokenBalance,
    ],
  );
};
interface SignTxProps<TData extends any[] = any[]> {
  params: {
    session: {
      origin: string;
      icon: string;
      name: string;
    };
    data: TData;
    isGnosis?: boolean;
    account?: Account;
    $ctx?: any;
  };
  account: Account;
  origin?: string;
}

export const SignTestnetTx = ({
  params,
  origin,
  account: $account,
}: SignTxProps) => {
  const { isGnosis } = params;
  const currentAccount = params.isGnosis ? params.account! : $account;
  const { colors2024 } = useTheme2024();
  const styles = React.useMemo(() => getStyles(colors2024), [colors2024]);
  const site = getDappSnapshot(origin || '');

  const {
    data = '0x',
    from,
    gas,
    gasPrice,
    nonce,
    to,
    value,
    maxFeePerGas,
    maxPriorityFeePerGas,
    isSpeedUp,
    isCancel,
    isSend,
    isSwap,
    isBridge,
    swapPreferMEVGuarded,
    isViewGnosisSafe: requestedViewGnosisSafe,
    reqId,
    safeTxGas,
  } = normalizeTxParams(params.data[0]);

  const isViewGnosisSafe = isQueuedSafeTransaction(
    origin,
    requestedViewGnosisSafe,
  );
  const chainId = +params?.data?.[0]?.chainId;
  const chain = useFindChain({ id: chainId });
  const keyringSupports1559 = SUPPORT_1559_KEYRING_TYPE.includes(
    currentAccount.type as any,
  );
  // decided once in init, from the network's detected support and the keyring
  const [support1559, setSupport1559] = useState(false);

  const [realNonce, setRealNonce] = useState('');
  // Keep the gas limit already reserved by an internal send.
  const [gasLimit, setGasLimit] = useState<string | undefined>(() =>
    getInternalGasLimit({ origin, gas: gas || params.data[0].gasLimit }),
  );
  const [selectedGas, setSelectedGas] = useState<GasLevel | null>(null);
  const [isGnosisAccount, setIsGnosisAccount] = useState(false);
  const [isCoboArugsAccount, setIsCoboArugsAccount] = useState(false);
  const [nonceChanged, setNonceChanged] = useState(false);
  const [isReady, setIsReady] = useState(false);
  const [isLedger, setIsLedger] = useState(false);
  // const hasConnectedLedgerHID = useLedgerDeviceConnected();
  const [isHardware, setIsHardware] = useState(false);
  const [nativeTokenBalance, setNativeTokenBalance] = useState('0x0');
  const [canProcess, setCanProcess] = useState(true);
  const [cantProcessReason, setCantProcessReason] = useState('');

  let updateNonce = true;
  if (isCancel || isSpeedUp || (nonce && from === to) || nonceChanged) {
    updateNonce = false;
  }

  const getGasPrice = () => {
    let result = '';
    if (maxFeePerGas) {
      result = isHexString(maxFeePerGas)
        ? maxFeePerGas
        : intToHex(maxFeePerGas);
    }
    if (gasPrice) {
      result = isHexString(gasPrice) ? gasPrice : intToHex(parseInt(gasPrice));
    }
    if (Number.isNaN(Number(result))) {
      result = '';
    }
    return result;
  };

  const [tx, setTx] = useState<Tx>({
    chainId,
    data: data || '0x', // can not execute with empty string, use 0x instead
    from,
    gas: gas || params.data[0].gasLimit,
    gasPrice: getGasPrice(),
    nonce,
    to: to ? toChecksumAddress(to) : to,
    value,
  });

  const { data: recommendNonce, runAsync: runGetNonce } = useRequest(
    async () => {
      return apiCustomTestnet.getCustomTestnetNonce({
        address: currentAccount.address,
        chainId: chainId,
      });
    },
    {
      manual: true,
    },
  );

  const { data: gasUsed, runAsync: runGetGasUsed } = useRequest(
    async () => {
      try {
        const res = await apiCustomTestnet.estimateCustomTestnetGas({
          address: currentAccount.address,
          chainId: chainId,
          tx: isEthereumNetwork(chainId)
            ? { ...tx, gas: undefined, gasLimit: undefined }
            : tx,
        });
        if (isEthTransfer(tx) && !isUsableGas(Number(res))) return '0x0';
        setGasLimit(currentGasLimit =>
          canKeepGasLimit(tx, currentGasLimit, res)
            ? currentGasLimit
            : `0x${new BigNumber(res)
                .multipliedBy(1.5)
                .integerValue()
                .toString(16)}`,
        );
        return `0x${new BigNumber(res).integerValue().toString(16)}`;
      } catch (e) {
        console.error(e);
        if (isEthTransfer(tx)) return '0x0';
        const fallback = intToHex(2000000);
        setGasLimit(currentGasLimit => currentGasLimit || fallback);
        return fallback;
      }
    },
    {
      manual: true,
    },
  );

  const {
    loading: isLoadingGasMarket,
    data: gasList,
    mutate: setGasList,
    runAsync: runGetGasMarket,
  } = useRequest(
    async (custom: number, eip1559: boolean) => {
      return apiCustomTestnet.getCustomTestnetGasMarket({
        chainId,
        custom,
        eip1559,
      });
    },
    {
      manual: true,
    },
  );

  const { data: lastTimeGas, runAsync: runGetLastTimeGasSelection } =
    useRequest(
      async () => {
        return getLastTimeGasSelection(chainId);
      },
      {
        manual: true,
      },
    );

  const init = async () => {
    setIsLedger(currentAccount?.type === KEYRING_CLASS.HARDWARE.LEDGER);
    // setIsHardware(
    //   !!Object.values(HARDWARE_KEYRING_TYPES).find(
    //     item => item.type === currentAccount.type,
    //   ),
    // );

    if (currentAccount.type === KEYRING_TYPE.GnosisKeyring) {
      setIsGnosisAccount(true);
    }
    // if (currentAccount.type === KEYRING_TYPE.CoboArgusKeyring) {
    //   setIsCoboArugsAccount(true);
    // }
    checkCanProcess();
    const [balance, is1559] = await Promise.all([
      apiCustomTestnet.getCustomTestnetToken({
        chainId,
        address: currentAccount.address,
      }),
      keyringSupports1559
        ? apiCustomTestnet
            .getCustomTestnetEip1559Support(chainId)
            .catch(() => false)
        : false,
    ]);
    setSupport1559(is1559);

    setNativeTokenBalance(balance.rawAmount);
    let customGasPrice = 0;
    let useCachedCustomGasPrice = false;
    const lastTimeGas = await runGetLastTimeGasSelection();
    if (lastTimeGas?.lastTimeSelect === 'gasPrice' && lastTimeGas.gasPrice) {
      // use cached gasPrice if exist
      customGasPrice = lastTimeGas.gasPrice;
      useCachedCustomGasPrice = true;
    }
    if (
      isSpeedUp ||
      isCancel ||
      ((isSend || isSwap || isBridge) && tx.gasPrice)
    ) {
      // use gasPrice set by dapp when it's a speedup or cancel tx
      customGasPrice = parseInt(tx.gasPrice!);
      useCachedCustomGasPrice = false;
    }
    await runGetGasUsed();
    const recommendNonce = await runGetNonce();
    if (updateNonce) {
      setRealNonce(intToHex(recommendNonce));
    }
    const gasList = await runGetGasMarket(customGasPrice, is1559);
    // const median = gasList.find((item) => item.level === 'normal');
    let gas: GasLevel | null = null;

    if (
      ((isSend || isSwap || isBridge) && customGasPrice) ||
      isSpeedUp ||
      isCancel ||
      lastTimeGas?.lastTimeSelect === 'gasPrice'
    ) {
      gas = gasList.find(item => item.level === 'custom')!;
    } else if (
      lastTimeGas?.lastTimeSelect &&
      lastTimeGas?.lastTimeSelect === 'gasLevel'
    ) {
      const target = gasList.find(
        item => item.level === lastTimeGas?.gasLevel,
      )!;
      if (target) {
        gas = target;
      } else {
        gas = gasList.find(item => item.level === 'normal')!;
      }
    } else {
      // no cache, use the fast level in gasMarket
      gas = gasList.find(item => item.level === 'normal')!;
    }

    if (is1559 && gas.level === 'custom') {
      const customGas: GasLevel = {
        ...gas,
        priority_price: resolveCustomGasPriorityFee({
          price: gas.price,
          fromRequest: !useCachedCustomGasPrice,
          // a request with gasPrice is priced in full, see getGasPrice
          requestPriorityFee: gasPrice
            ? undefined
            : parseRequestFee(maxPriorityFeePerGas),
          cachedPriorityFee: lastTimeGas?.maxPriorityFee,
          marketPriorityFee: gas.priority_price,
        }),
      };
      gas = customGas;
      // the gas selector reads the custom level from gasList, keep its tip
      setGasList(
        gasList.map(item => (item.level === 'custom' ? customGas : item)),
      );
    }

    setSelectedGas(gas);
    setTx(applyCustomNetworkGas({ tx, gas, support1559: is1559 }));
    setIsReady(true);
  };

  useMount(() => {
    init();
  });

  const { t } = useTranslation();

  const [getApproval, resolveApproval, rejectApproval] = useApproval();

  const checkCanProcess = async () => {
    const session = params.session;

    if (currentAccount.type === KEYRING_TYPE.WatchAddressKeyring) {
      setCanProcess(false);
      setCantProcessReason(t('page.signTx.canOnlyUseImportedAddress'));
    }
    if (currentAccount.type === KEYRING_TYPE.GnosisKeyring || isGnosis) {
      setCanProcess(false);
      setCantProcessReason(t('page.signTx.multiSigChainNotMatch'));
    }
  };

  const handleGasChange = (gas: GasSelectorResponse) => {
    const nextGas: GasLevel = {
      level: gas.level,
      front_tx_count: gas.front_tx_count,
      estimated_seconds: gas.estimated_seconds,
      base_fee: gas.base_fee,
      price: Math.round(gas.price),
      priority_price: support1559 ? gas.maxPriorityFee : gas.priority_price,
    };
    setSelectedGas(nextGas);
    if (gas.level === 'custom') {
      setGasList(
        (gasList || []).map(item => {
          if (item.level === 'custom') {
            return { ...gas, priority_price: nextGas.priority_price };
          }
          return item;
        }),
      );
    }
    const beforeNonce = realNonce || tx.nonce;
    const afterNonce = intToHex(gas.nonce);

    setTx({
      ...applyCustomNetworkGas({ tx, gas: nextGas, support1559 }),
      gas: intToHex(gas.gasLimit),
      nonce: afterNonce,
    });

    setGasLimit(intToHex(gas.gasLimit));
    setRealNonce(`0x${new BigNumber(afterNonce).toString(16)}`);
    if (beforeNonce !== afterNonce) {
      setNonceChanged(true);
    }
  };

  const handleAdvancedSettingsChange = (gas: AdvancedSettingsChange) => {
    const beforeNonce = realNonce || tx.nonce;
    const afterNonce = intToHex(gas.nonce);
    setTx({
      ...tx,
      gas: intToHex(gas.gasLimit),
      nonce: afterNonce,
    });
    setGasLimit(intToHex(gas.gasLimit));

    if (!isGnosisAccount) {
      setRealNonce(afterNonce);
    }

    if (beforeNonce !== afterNonce) {
      setNonceChanged(true);
    }
  };

  const handleCancel = () => {
    rejectApproval('User rejected the request.');
  };

  const { activeApprovalPopup } = useCommonPopupView();
  const invokeEnterPassphrase = useEnterPassphraseModal('address');

  const handleAllow = async () => {
    if (!selectedGas) {
      return;
    }

    if (!hasValidCustomNetworkGasFields(tx, support1559)) {
      return;
    }

    if (activeApprovalPopup()) {
      return;
    }

    if (currentAccount?.type === KEYRING_TYPE.HdKeyring) {
      await invokeEnterPassphrase(currentAccount.address);
    }

    const selected: ChainGas = {
      lastTimeSelect: selectedGas.level === 'custom' ? 'gasPrice' : 'gasLevel',
    };
    if (selectedGas.level === 'custom') {
      if (support1559) {
        selected.gasPrice = parseInt(tx.maxFeePerGas!, 16);
        selected.maxPriorityFee = parseInt(tx.maxPriorityFeePerGas!, 16);
      } else {
        selected.gasPrice = parseInt(tx.gasPrice!, 16);
        selected.maxPriorityFee = null;
      }
    } else {
      selected.gasLevel = selectedGas.level;
    }
    if (!isSpeedUp && !isCancel && !isSwap) {
      await updateLastTimeGasSelection(chainId, selected);
    }
    const transaction: Tx = {
      from: tx.from,
      to: tx.to,
      data: tx.data,
      nonce: tx.nonce,
      value: tx.value,
      chainId: tx.chainId,
      gas: '',
    };

    if (support1559) {
      transaction.maxFeePerGas = tx.maxFeePerGas;
      transaction.maxPriorityFeePerGas = tx.maxPriorityFeePerGas;
    } else {
      transaction.gasPrice = tx.gasPrice;
    }
    const approval = (await getApproval())!;

    approval?.signingTxId &&
      (await transactionHistoryServiceApi.updateSigningTx(
        approval.signingTxId,
        {
          rawTx: {
            nonce: realNonce || tx.nonce,
          },
        },
      ));

    if (currentAccount?.type && WaitingSignComponent[currentAccount.type]) {
      resolveApproval({
        ...transaction,
        isSend,
        nonce: realNonce || tx.nonce,
        gas: gasLimit,
        uiRequestComponent: WaitingSignComponent[currentAccount.type],
        $account: currentAccount,
        type: currentAccount.type,
        address: currentAccount.address,
        // traceId: txDetail?.trace_id,
        extra: {
          brandName: currentAccount.brandName,
        },
        $ctx: params.$ctx,
        signingTxId: approval.signingTxId,
        // pushType: pushInfo.type,
        // lowGasDeadline: pushInfo.lowGasDeadline,
        reqId,
      });

      return;
    }
    // if (isGnosisAccount || isCoboArugsAccount) {
    //   setDrawerVisible(true);
    //   return;
    // }

    resolveApproval({
      ...transaction,
      nonce: realNonce || tx.nonce,
      gas: gasLimit,
      isSend,
      signingTxId: approval.signingTxId,
      reqId,
    });
  };

  const checkErrors = useCheckGasAndNonce({
    recommendGasLimit: gasUsed || 0,
    recommendNonce: recommendNonce || '',
    gasLimit: Number(gasLimit),
    nonce: Number(realNonce || tx.nonce),
    maxGasCostAmount: new BigNumber(selectedGas?.price || 0)
      .multipliedBy(gasLimit || 0)
      .div(1e18),
    isSpeedUp,
    isCancel,
    tx,
    isGnosisAccount: isGnosisAccount || isCoboArugsAccount,
    nativeTokenBalance,
    recommendGasLimitRatio: 1.5,
  });
  const isWatchAddr = currentAccount.type === KEYRING_TYPE.WatchAddressKeyring;
  const forbiddenError = checkErrors.find(item => item.level === 'forbidden');
  const invalidGasFields =
    isReady && !hasValidCustomNetworkGasFields(tx, support1559);
  const signingError =
    (!canProcess && cantProcessReason) ||
    forbiddenError?.msg ||
    ((isGnosisAccount || isCoboArugsAccount) &&
      t('page.signTx.multiSigChainNotMatch')) ||
    ((!selectedGas || selectedGas.price < 0 || invalidGasFields) &&
      t('page.signTx.failToFetchGasCost')) ||
    undefined;

  const gasCostAmount = useMemo(
    () =>
      selectedGas
        ? getCustomNetworkGasCost({ gas: selectedGas, gasUsed, support1559 })
        : new BigNumber(0),
    [selectedGas, gasUsed, support1559],
  );
  const gasCalcMethod = useCallback(
    async (price: number, level?: GasLevel | null) => ({
      gasCostAmount: getCustomNetworkGasCost({
        gas: { ...(level || selectedGas), price },
        gasUsed,
        support1559,
      }),
      gasCostUsd: new BigNumber(0),
    }),
    [selectedGas, gasUsed, support1559],
  );

  if (!chain) {
    return null;
  }

  return (
    <View style={styles.wrapper}>
      <BottomSheetScrollView style={styles.approvalTx} nestedScrollEnabled>
        <View
          style={StyleSheet.flatten({
            rowGap: 12,
          })}>
          <TestnetActions
            account={currentAccount}
            isReady={isReady}
            chain={chain}
            raw={{
              ...tx,
              nonce: realNonce || tx.nonce,
              gas: gasLimit!,
            }}
            isSpeedUp={isSpeedUp}
            origin={origin}
            originLogo={site?.icon}
          />

          {isReady && !isViewGnosisSafe && (
            <SignAdvancedSettings
              minimumGasLimit={gasLimitFloor(tx, gasUsed)}
              isReady={isReady}
              gasLimit={gasLimit}
              recommendGasLimit={gasUsed || ''}
              recommendNonce={recommendNonce || ''}
              onChange={handleAdvancedSettingsChange}
              nonce={realNonce || tx.nonce}
              disableNonce={isSpeedUp || isCancel}
              manuallyChangeGasLimit={false}
            />
          )}
          {isReady && chain?.isTestnet ? (
            <TestnetTag
              style={{
                right: 0,
                bottom: 30,
              }}
            />
          ) : null}
        </View>

        <View style={styles.placeholder} />
      </BottomSheetScrollView>
      {isReady && (
        <FooterBar
          Header={
            <>
              <GasSelectorHeader
                tx={tx}
                disabled={isViewGnosisSafe}
                isReady={isReady}
                gasLimit={gasLimit}
                noUpdate={isCancel || isSpeedUp}
                gasList={gasList || []}
                selectedGas={selectedGas}
                version={'v0'}
                gas={{
                  error: null,
                  success: true,
                  gasCostUsd: 0,
                  gasCostAmount,
                }}
                gasCalcMethod={gasCalcMethod}
                recommendGasLimit={gasUsed || ''}
                recommendNonce={recommendNonce || ''}
                chainId={chainId}
                onChange={handleGasChange}
                nonce={realNonce || tx.nonce}
                disableNonce={isSpeedUp || isCancel}
                isSpeedUp={isSpeedUp}
                isCancel={isCancel}
                is1559={support1559}
                isHardware={isHardware}
                manuallyChangeGasLimit={false}
                errors={checkErrors}
                engineResults={[]}
                nativeTokenBalance={nativeTokenBalance}
                gasPriceMedian={null}
                account={currentAccount}
              />
              {!isWatchAddr && signingError && (
                <FooterTip message={signingError} showArrow={false} />
              )}
            </>
          }
          isWatchAddr={isWatchAddr}
          origin={origin}
          originLogo={site?.icon}
          gnosisAccount={isGnosis ? params.account : undefined}
          chain={chain}
          isTestnet={chain.isTestnet}
          onCancel={handleCancel}
          onSubmit={() => handleAllow()}
          onIgnoreAllRules={() => {}}
          enableTooltip={
            isWatchAddr || (checkErrors[0]?.code !== 3001 && !!signingError)
          }
          tooltipContent={
            isWatchAddr
              ? t('page.signTx.canOnlyUseImportedAddress')
              : checkErrors[0]?.code === 3001
              ? undefined
              : signingError
          }
          disabledProcess={
            !isReady ||
            isWatchAddr ||
            (selectedGas ? selectedGas.price < 0 : true) ||
            invalidGasFields ||
            isGnosisAccount ||
            isCoboArugsAccount ||
            !canProcess ||
            !!forbiddenError
          }
          account={currentAccount}
        />
      )}
    </View>
  );
};

export const getStyles = (colors2024: AppColors2024Variants) =>
  StyleSheet.create({
    wrapper: {
      backgroundColor: colors2024['neutral-bg-1'],
      height: '100%',
      position: 'relative',
    },
    approvalTx: {
      paddingHorizontal: 15,
      flex: 1,
    },
    placeholder: {
      height: 18,
    },
  });
