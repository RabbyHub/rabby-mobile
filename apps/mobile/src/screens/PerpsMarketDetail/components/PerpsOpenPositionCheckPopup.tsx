import { useWalletOrderActivity } from './walletFunding/walletOrderActivity';
import RcIconInfoCC from '@/assets2024/icons/perps/IconInfoCC.svg';
import { AssetAvatar } from '@/components';
import AutoLockView from '@/components/AutoLockView';
import { AppBottomSheetModal } from '@/components/customized/BottomSheet';
import AuthButton from '@/components2024/AuthButton';
import { Button } from '@/components2024/Button';
import { makeBottomSheetProps } from '@/components2024/GlobalBottomSheetModal/utils-help';
import { DepositGasRow } from '@/components2024/MiniSignV2/components/DepositGasRow';
import { MINI_SIGN_ERROR } from '@/components2024/MiniSignV2/state/SignatureManager';
import { toast } from '@/components2024/Toast';
import type { Account } from '@/core/startupServices/preference';
import { usePerpsDeposit } from '@/hooks/perps/funding/usePerpsDeposit';
import { useTheme2024 } from '@/hooks/theme';
import { useTipsPopup } from '@/hooks/useTipsPopup';
import { useTwoStepSwap } from '@/screens/Swap/hooks/twoStepSwap';
import type { ITokenItem } from '@/store/tokens';
import { CHAINS_ENUM } from '@/types/chain';
import {
  isAccountSupportDirectSign,
  isAccountSupportMiniApproval,
} from '@/utils/account';
import { findChainByServerID } from '@/utils/chain';
import {
  formatPerpsNumber,
  formatUsdValue,
  splitNumberByStep,
} from '@/utils/number';
import { PERPS_MINI_USD_VALUE, PerpsOpenOrderType } from '@/constant/perps';
import { formatPerpsCoin } from '@/utils/perps';
import { createGetStyles2024 } from '@/utils/styles';
import { getTokenSymbol } from '@/utils/token';
import { BottomSheetScrollView } from '@gorhom/bottom-sheet';
import type { Tx } from '@rabby-wallet/rabby-api/dist/types';
import { useLatest, useMemoizedFn, useUnmountedRef } from 'ahooks';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  Keyboard,
  TouchableOpacity,
  useWindowDimensions,
  View,
} from 'react-native';
import { Text } from '@/components/Typography';
import { MarketSlippage } from './MarketSlippage';
import { PerpsSheetTitleBar } from './PerpsSheetTitleBar';
import {
  BOTTOM_BUTTON_SINGLE_HEIGHT,
  BOTTOM_BUTTON_TITLE_STYLE,
  BOTTOM_BUTTON_WITH_ICON_TITLE_STYLE,
  BOTTOM_BUTTON_TOP_OFFSET,
  getBottomButtonBottomOffset,
} from '@/constant/layout';
import {
  buildPerpsWalletDepositTxs,
  computeSettledOpenPositionSize,
  isPerpsDirectDepositToken,
  isPerpsHypeDepositToken,
  resolveEstimatedDepositReceiveUsd,
  type WalletDepositBuildResult,
} from './walletFunding/depositBuilder';

const EMPTY_TXS: Tx[] = [];

export type WalletFundingCheckConfig = {
  account: Account;
  token: ITokenItem;
  depositUsdValue: number;
  baselineAvailableUsd: number;
  effectivePx: number;
  szDecimals: number;
  isNewAccount: boolean;
  onDepositAndOpen: (params: {
    broadcastDeposit: () => Promise<string | undefined>;
    expectedReceiveUsd: number;
    bridgeId?: string;
  }) => Promise<boolean>;
};

export const PerpsOpenPositionCheckPopup: React.FC<{
  visible?: boolean;
  onClose?(): void;
  onConfirm?(): Promise<void>;
  slippage?: number;
  depthInsufficient?: boolean;
  slippageReady?: boolean;
  /** Sticky visibility from useMarketSlippage: stays true once slippage exceeded the display threshold. */
  shouldShowSlippage?: boolean;
  onSwitchToLimit?: () => void;
  walletFunding?: WalletFundingCheckConfig | null;
  summary: {
    coin: string;
    coinLogo?: string;
    margin: string;
    direction: 'Long' | 'Short';
    leverage: number;
    tradeAmount: number;
    tradeSize: string;
    markPrice: number;
    providerFee: number;
    bothFee: number;
    tpTriggerPx: string;
    slTriggerPx: string;
    selectedMarginMode: 'cross' | 'isolated';
    estimatedLiquidationPrice: string | number;
    quoteAsset?: string;
    orderType?: PerpsOpenOrderType;
    limitPx?: string;
    isMarketable?: boolean;
  };
}> = ({
  visible,
  onClose,
  summary,
  onConfirm,
  slippage = 0,
  depthInsufficient,
  slippageReady,
  shouldShowSlippage,
  onSwitchToLimit,
  walletFunding,
}) => {
  const modalRef = useRef<AppBottomSheetModal>(null);
  const [loading, setLoading] = React.useState<boolean>(false);
  const { styles, colors2024, isLight } = useTheme2024({
    getStyle: getStyle,
  });

  const { showTipsPopup } = useTipsPopup();
  const unmounted = useUnmountedRef();

  const isWalletMode = !!walletFunding;
  const walletToken = walletFunding?.token;
  const walletAccount = walletFunding?.account;
  const walletDepositUsd = walletFunding?.depositUsdValue || 0;
  const walletIsNewAccount = !!walletFunding?.isNewAccount;
  const isDirectDeposit = isPerpsDirectDepositToken(walletToken);
  const isHypeDeposit = isPerpsHypeDepositToken(walletToken);
  const walletChainInfo = useMemo(
    () =>
      walletToken?.chain
        ? findChainByServerID(walletToken.chain) || null
        : null,
    [walletToken?.chain],
  );

  const [built, setBuilt] = useState<
    (WalletDepositBuildResult & { key: string }) | null
  >(null);

  const buildKey =
    visible &&
    isWalletMode &&
    walletAccount &&
    walletToken &&
    walletDepositUsd > 0
      ? JSON.stringify([
          walletAccount.address,
          walletAccount.type,
          walletToken.chain,
          walletToken.id,
          walletToken.decimals,
          walletToken.price,
          walletDepositUsd,
        ])
      : '';

  useEffect(() => {
    setBuilt(null);
    if (!buildKey || !walletAccount || !walletToken) {
      return;
    }
    const controller = new AbortController();
    (async () => {
      try {
        const result = await buildPerpsWalletDepositTxs({
          account: walletAccount,
          token: walletToken,
          usdValue: walletDepositUsd,
          signal: controller.signal,
        });
        if (!controller.signal.aborted) {
          setBuilt({ key: buildKey, ...result });
        }
      } catch (error) {
        if (controller.signal.aborted) {
          return;
        }
        console.error('[perpsWalletOpen] build deposit txs failed', error);
        setBuilt({ key: buildKey, txs: [] });
      }
    })();
    return () => {
      controller.abort();
    };
  }, [buildKey, walletAccount, walletToken, walletDepositUsd]);

  const currentBuild = buildKey && built?.key === buildKey ? built : null;
  const quoteLoading = !!buildKey && !currentBuild;
  const quoteError = !!currentBuild && !currentBuild.txs.length ? true : false;
  const rawTxs = currentBuild?.txs ?? EMPTY_TXS;

  const {
    shouldTwoStep,
    currentTxs: twoStepCurrentTxs,
    next: twoStepNext,
    isApprove: twoStepIsApprove,
    approvePending: twoStepApprovePending,
  } = useTwoStepSwap({
    chain: (walletChainInfo?.enum || '') as CHAINS_ENUM,
    txs: rawTxs.length > 0 ? rawTxs : undefined,
    enable:
      isWalletMode &&
      isHypeDeposit &&
      isAccountSupportMiniApproval(walletAccount?.type),
    type: 'approveDeposit',
  });

  const txsToSign = (shouldTwoStep ? twoStepCurrentTxs : rawTxs) ?? EMPTY_TXS;
  const hasBatch =
    !!visible && isWalletMode && !!txsToSign.length && !twoStepApprovePending;

  const { handleDeposit: submitDeposit, signer } = usePerpsDeposit({
    currentPerpsAccount: isWalletMode ? walletAccount : null,
    txs: txsToSign,
    active: hasBatch,
    chainServerId: visible && isWalletMode ? walletToken?.chain : undefined,
    onHardwareSignFailure: () => onClose?.(),
  });

  const estReceiveUsd = useMemo(() => {
    if (!walletToken) {
      return 0;
    }
    return resolveEstimatedDepositReceiveUsd({
      token: walletToken,
      depositUsdValue: walletDepositUsd,
      bridgeQuote: currentBuild?.quote,
      isNewAccount: walletIsNewAccount,
    });
  }, [walletToken, walletDepositUsd, currentBuild?.quote, walletIsNewAccount]);

  const liveTradeSize = useMemo(() => {
    if (!isWalletMode || !walletFunding) {
      return summary.tradeSize;
    }
    return computeSettledOpenPositionSize({
      targetMargin: Math.min(Number(summary.margin) || 0, estReceiveUsd),
      settledAvailable: walletFunding.baselineAvailableUsd + estReceiveUsd,
      leverage: summary.leverage,
      bothFee: summary.bothFee,
      effectivePx: walletFunding.effectivePx,
      szDecimals: walletFunding.szDecimals,
    });
  }, [
    isWalletMode,
    walletFunding,
    estReceiveUsd,
    summary.tradeSize,
    summary.margin,
    summary.leverage,
    summary.bothFee,
  ]);

  const liveTradeAmount = useMemo(() => {
    if (!isWalletMode || !walletFunding) {
      return summary.tradeAmount;
    }
    return Number(liveTradeSize) * walletFunding.effectivePx;
  }, [isWalletMode, walletFunding, liveTradeSize, summary.tradeAmount]);

  const isBelowMinOrderNotional =
    isWalletMode &&
    !quoteLoading &&
    !quoteError &&
    liveTradeAmount < PERPS_MINI_USD_VALUE;

  const canShowDirectSubmit =
    isWalletMode && isAccountSupportDirectSign(walletAccount?.type);
  const walletOrderBusy = useWalletOrderActivity(
    state => !!visible && isWalletMode && state.busy,
  );
  const walletPreparing =
    isWalletMode &&
    signer.supported &&
    (quoteLoading || (hasBatch && !signer.hasCurrentGasResult));
  const walletSubmitDisabled =
    walletOrderBusy ||
    !hasBatch ||
    isBelowMinOrderNotional ||
    (signer.supported && signer.disabled);
  const authenticatingBatch = useRef<Tx[] | undefined>(undefined);
  const latestBatch = useLatest(txsToSign);
  const latestVisible = useLatest(!!visible);
  const confirmSessionRef = useRef(0);
  const submittingRef = useRef(false);

  const handleWalletConfirm = useMemoizedFn(async () => {
    if (
      !walletFunding ||
      !walletToken ||
      submittingRef.current ||
      walletSubmitDisabled
    ) {
      return;
    }
    if (canShowDirectSubmit && authenticatingBatch.current !== txsToSign) {
      return;
    }
    authenticatingBatch.current = undefined;
    submittingRef.current = true;
    setLoading(true);
    Keyboard.dismiss();

    const authenticatedBatch = txsToSign;
    const confirmSessionId = confirmSessionRef.current;
    const isApproveStep = shouldTwoStep && twoStepIsApprove;
    const bridgeHistory = isDirectDeposit ? undefined : currentBuild?.history;
    const receiveAmountStr = isDirectDeposit
      ? walletDepositUsd.toString()
      : estReceiveUsd.toString();

    const runDepositBroadcast = () => {
      if (
        unmounted.current ||
        !latestVisible.current ||
        confirmSessionRef.current !== confirmSessionId ||
        latestBatch.current !== authenticatedBatch
      ) {
        throw MINI_SIGN_ERROR.USER_CANCELLED;
      }
      return submitDeposit(receiveAmountStr, bridgeHistory, {
        history: {
          amount: isDirectDeposit
            ? walletDepositUsd.toString()
            : String(bridgeHistory?.from_token_amount ?? ''),
          asset: getTokenSymbol(walletToken),
          settlementAmount: receiveAmountStr,
          sourceChainId: walletToken.chain,
          sourceTokenId: walletToken.id,
        },
        skipHistory: isApproveStep,
        isHypeDeposit,
      });
    };

    try {
      if (isApproveStep) {
        const hash = await runDepositBroadcast();
        if (hash && !unmounted.current && latestBatch.current === txsToSign) {
          twoStepNext(hash);
        }
        return;
      }

      await walletFunding.onDepositAndOpen({
        broadcastDeposit: runDepositBroadcast,
        expectedReceiveUsd: estReceiveUsd,
        bridgeId: currentBuild?.quote?.bridge_id,
      });
    } catch (error) {
      if (
        !unmounted.current &&
        error !== MINI_SIGN_ERROR.USER_CANCELLED &&
        (error as { code?: number } | null)?.code !== 4001 &&
        latestBatch.current === txsToSign
      ) {
        toast.error(
          error instanceof Error
            ? error.message
            : typeof error === 'string'
            ? error
            : t('page.convertDust.failReason.transactionFailed'),
        );
      }
    } finally {
      submittingRef.current = false;
      if (!unmounted.current) {
        setLoading(false);
      }
    }
  });

  const {
    coin: coin,
    coinLogo,
    margin,
    direction,
    leverage,
    markPrice,
    providerFee,
    bothFee,
    estimatedLiquidationPrice,
    tpTriggerPx,
    slTriggerPx,
    selectedMarginMode,
    orderType = 'market',
    limitPx,
    isMarketable = false,
  } = summary;

  const { t } = useTranslation();

  const { height } = useWindowDimensions();
  const maxHeight = useMemo(() => {
    return height - 100;
  }, [height]);

  useEffect(() => {
    confirmSessionRef.current += 1;
    if (visible) {
      modalRef.current?.present();
      setLoading(false);
    } else {
      authenticatingBatch.current = undefined;
      modalRef.current?.close();
    }
  }, [visible]);

  return (
    <AppBottomSheetModal
      ref={modalRef}
      // snapPoints={snapPoints}
      {...makeBottomSheetProps({
        colors: colors2024,
        linearGradientType: isLight ? 'bg0' : 'bg1',
      })}
      onDismiss={onClose}
      snapPoints={[maxHeight]}>
      <AutoLockView style={[styles.container]}>
        <View style={styles.header}>
          <PerpsSheetTitleBar
            title={
              orderType === 'limit'
                ? t('page.perpsDetail.PerpsOpenPositionCheckPopup.limitTitle')
                : t('page.perpsDetail.PerpsOpenPositionCheckPopup.marketTitle')
            }
            onBack={() => onClose?.()}
            backDisabled={loading}
          />
        </View>
        <BottomSheetScrollView contentContainerStyle={styles.scrollViewContent}>
          <View style={styles.list}>
            <View style={styles.listItem}>
              <View style={styles.listItemMain}>
                <Text style={styles.label}>
                  {t('page.perpsDetail.PerpsOpenPositionCheckPopup.perps')}
                </Text>
              </View>
              <View style={styles.coinContainer}>
                <AssetAvatar
                  size={24}
                  logo={coinLogo}
                  logoStyle={styles.coinIcon}
                />
                <Text style={styles.value}>
                  {formatPerpsCoin(coin)}-{summary.quoteAsset || 'USDC'}
                </Text>
                {/* <Text style={styles.quote}>
                  /{summary.quoteAsset || 'USDC'}
                </Text> */}
              </View>
            </View>
            <View style={styles.listItem}>
              <View style={styles.listItemMain}>
                <Text style={styles.label}>
                  {t(
                    selectedMarginMode === 'cross'
                      ? 'page.perpsDetail.PerpsOpenPositionCheckPopup.marginCross'
                      : 'page.perpsDetail.PerpsOpenPositionCheckPopup.margin',
                  )}
                </Text>
              </View>
              <View>
                <Text style={styles.value}>
                  {formatUsdValue(Number(margin))}
                </Text>
              </View>
            </View>
            {isWalletMode && walletToken ? (
              <View style={styles.listItem}>
                {!isDirectDeposit && walletIsNewAccount ? (
                  <TouchableOpacity
                    testID="pay-with-activation-fee-info"
                    onPress={() => {
                      showTipsPopup({
                        title: t(
                          'page.perpsDetail.PerpsPayWithPopup.activationFeeTipTitle',
                        ),
                        desc: t(
                          'page.perpsDetail.PerpsPayWithPopup.activationFeeIncludedNote',
                        ),
                        buttonType: 'hyperliquid',
                      });
                    }}>
                    <View style={styles.listItemMain}>
                      <Text style={styles.label}>
                        {t('page.perpsDetail.PerpsPayWithPopup.title')}
                      </Text>
                      <RcIconInfoCC
                        width={18}
                        height={18}
                        color={colors2024['neutral-info']}
                      />
                    </View>
                  </TouchableOpacity>
                ) : (
                  <View style={styles.listItemMain}>
                    <Text style={styles.label}>
                      {t('page.perpsDetail.PerpsPayWithPopup.title')}
                    </Text>
                  </View>
                )}
                <View style={styles.coinContainer}>
                  <AssetAvatar
                    size={20}
                    chain={walletToken.chain}
                    logo={walletToken.logo_url}
                    chainSize={10}
                  />
                  <Text style={styles.value}>
                    {formatUsdValue(walletDepositUsd)}{' '}
                    {getTokenSymbol(walletToken)}
                  </Text>
                </View>
              </View>
            ) : null}
            <View style={styles.listItem}>
              <View style={styles.listItemMain}>
                <Text style={styles.label}>
                  {t('page.perpsDetail.PerpsOpenPositionCheckPopup.direction')}
                </Text>
              </View>
              <View>
                <Text style={styles.value}>
                  {direction} {leverage}x
                </Text>
              </View>
            </View>
            <View style={styles.listItem}>
              <View style={styles.listItemMain}>
                <Text style={styles.label}>
                  {t('page.perpsDetail.PerpsOpenPositionCheckPopup.size')}
                </Text>
              </View>
              <View>
                <Text style={styles.value}>
                  {liveTradeSize} {formatPerpsCoin(coin)}
                </Text>
              </View>
            </View>
            <View style={styles.listItem}>
              <TouchableOpacity
                onPress={() => {
                  showTipsPopup({
                    title: t('page.perps.historyDetail.tradeValue'),
                    desc: t(
                      'page.perpsDetail.PerpsOpenPositionCheckPopup.sizeTips',
                    ),
                    buttonType: 'hyperliquid',
                  });
                }}>
                <View style={styles.listItemMain}>
                  <Text style={styles.label}>
                    {t('page.perps.historyDetail.tradeValue')}
                  </Text>
                  <RcIconInfoCC
                    width={18}
                    height={18}
                    color={colors2024['neutral-info']}
                  />
                </View>
              </TouchableOpacity>
              <View>
                <Text style={styles.value}>
                  {formatPerpsNumber(Number(liveTradeAmount))}{' '}
                  {summary.quoteAsset || 'USDC'}
                </Text>
              </View>
            </View>
            {tpTriggerPx ? (
              <View style={styles.listItem}>
                <View style={styles.listItemMain}>
                  <Text style={styles.label}>
                    {t('page.perpsDetail.PerpsPosition.tpPrice')}
                  </Text>
                </View>
                <View>
                  <Text style={styles.value}>
                    ${splitNumberByStep(Number(tpTriggerPx))}
                  </Text>
                </View>
              </View>
            ) : null}
            {slTriggerPx ? (
              <View style={styles.listItem}>
                <View style={styles.listItemMain}>
                  <Text style={styles.label}>
                    {t('page.perpsDetail.PerpsPosition.slPrice')}
                  </Text>
                </View>
                <View>
                  <Text style={styles.value}>
                    ${splitNumberByStep(Number(slTriggerPx))}
                  </Text>
                </View>
              </View>
            ) : null}
          </View>
          <View style={styles.list}>
            <View style={styles.listItem}>
              <View style={styles.listItemMain}>
                <Text style={styles.label}>
                  {formatPerpsCoin(coin)}-{summary.quoteAsset || 'USDC'}{' '}
                  {t('page.perpsDetail.PerpsOpenPositionCheckPopup.price')}
                </Text>
              </View>
              <View>
                <Text style={styles.value}>
                  ${splitNumberByStep(markPrice)}
                </Text>
              </View>
            </View>
            {orderType === 'limit' && limitPx ? (
              <View style={styles.listItem}>
                <View style={styles.listItemMain}>
                  <Text style={styles.label}>
                    {t(
                      'page.perpsDetail.PerpsOpenPositionCheckPopup.limitPrice',
                    )}
                  </Text>
                </View>
                <View>
                  <Text style={styles.value}>
                    @ ${splitNumberByStep(limitPx)}
                  </Text>
                </View>
              </View>
            ) : null}
            <View style={styles.listItem}>
              <TouchableOpacity
                onPress={() => {
                  showTipsPopup({
                    title: t(
                      'page.perpsDetail.PerpsOpenPositionCheckPopup.estLqPrice',
                    ),
                    desc: t(
                      'page.perpsDetail.PerpsOpenPositionCheckPopup.liquidationPriceTips',
                    ),
                    buttonType: 'hyperliquid',
                  });
                }}>
                <View style={styles.listItemMain}>
                  <Text style={styles.label}>
                    {t(
                      'page.perpsDetail.PerpsOpenPositionCheckPopup.estLqPrice',
                    )}
                  </Text>
                  <RcIconInfoCC
                    width={18}
                    height={18}
                    color={colors2024['neutral-info']}
                  />
                </View>
              </TouchableOpacity>
              <View>
                <Text style={styles.value}>
                  {Number(estimatedLiquidationPrice) <= 0
                    ? '-'
                    : `$${splitNumberByStep(
                        Number(estimatedLiquidationPrice),
                      )}`}
                </Text>
              </View>
            </View>
          </View>
          {orderType === 'market' &&
          slippageReady &&
          Number(liveTradeSize) > 0 &&
          shouldShowSlippage ? (
            <View style={styles.list}>
              <MarketSlippage
                slippage={slippage}
                depthInsufficient={depthInsufficient}
                onSwitchToLimit={onSwitchToLimit}
                rowStyle={styles.listItem}
              />
            </View>
          ) : null}
        </BottomSheetScrollView>
        <View style={styles.footer}>
          {isWalletMode && visible ? (
            <>
              {quoteError ? (
                <Text style={[styles.quoteErrorText, styles.gasRow]}>
                  {t('page.perps.PerpsDepositPopup.fetchQuoteFailed')}
                </Text>
              ) : isBelowMinOrderNotional ? (
                <Text style={[styles.quoteErrorText, styles.gasRow]}>
                  {t(
                    'page.perpsDetail.PerpsOpenPositionPopup.minimumOrderSize',
                  )}
                </Text>
              ) : (
                // Security exception (skills/rabby-mobile-security/SKILL.md rule 4.1),
                // human-approved by @jinming0618 on PR #2694:
                // Product intentionally omits the normal deposit gas row in the
                // Perps wallet-funded Check Order sheet to keep the order
                // confirmation uncluttered (most deposits are sponsored/gasless).
                // Mitigation: `errorsOnly` still runs full MiniSignV2 simulation,
                // security checks, and biometric/password auth, and blocks
                // submission with an inline error whenever gas/balance is
                // insufficient, simulation fails, or the tx is blocked.
                <DepositGasRow
                  errorsOnly
                  style={styles.gasRow}
                  loading={walletPreparing}
                  instance={signer.instance}
                  hasCurrentGasResult={signer.hasCurrentGasResult}
                  onRetry={signer.retry}
                />
              )}
            </>
          ) : null}
          {isMarketable ? (
            <Text style={styles.marketableWarning}>
              {t(
                'page.perpsDetail.PerpsOpenPositionCheckPopup.mayExecuteImmediately',
              )}
            </Text>
          ) : null}
          {isWalletMode ? (
            canShowDirectSubmit ? (
              <AuthButton
                authTitle={t('page.whitelist.confirmPassword')}
                title={
                  shouldTwoStep && twoStepIsApprove
                    ? t('page.swap.approve')
                    : orderType === 'limit'
                    ? t(
                        'page.perpsDetail.PerpsOpenPositionCheckPopup.setLimitOrderBtn',
                      )
                    : direction === 'Long'
                    ? t('page.perpsDetail.action.long')
                    : t('page.perpsDetail.action.short')
                }
                onFinished={handleWalletConfirm}
                disabled={walletSubmitDisabled || loading}
                loading={
                  loading ||
                  walletOrderBusy ||
                  twoStepApprovePending ||
                  walletPreparing
                }
                type={'hyperliquid'}
                iconColor={'#040601'}
                height={BOTTOM_BUTTON_SINGLE_HEIGHT}
                titleStyle={[
                  BOTTOM_BUTTON_WITH_ICON_TITLE_STYLE,
                  { color: '#040601' },
                ]}
                syncUnlockTime
                onBeforeAuth={() => {
                  authenticatingBatch.current = txsToSign;
                  Keyboard.dismiss();
                }}
              />
            ) : (
              <Button
                type="hyperliquid"
                height={BOTTOM_BUTTON_SINGLE_HEIGHT}
                titleStyle={BOTTOM_BUTTON_TITLE_STYLE}
                title={
                  shouldTwoStep && twoStepIsApprove
                    ? t('page.swap.approve')
                    : orderType === 'limit'
                    ? t(
                        'page.perpsDetail.PerpsOpenPositionCheckPopup.setLimitOrderBtn',
                      )
                    : direction === 'Long'
                    ? t('page.perpsDetail.action.long')
                    : t('page.perpsDetail.action.short')
                }
                onPress={handleWalletConfirm}
                disabled={walletSubmitDisabled || loading}
                loading={
                  loading ||
                  walletOrderBusy ||
                  twoStepApprovePending ||
                  walletPreparing
                }
              />
            )
          ) : (
            <Button
              type="hyperliquid"
              height={BOTTOM_BUTTON_SINGLE_HEIGHT}
              titleStyle={BOTTOM_BUTTON_TITLE_STYLE}
              title={
                orderType === 'limit'
                  ? t(
                      'page.perpsDetail.PerpsOpenPositionCheckPopup.setLimitOrderBtn',
                    )
                  : direction === 'Long'
                  ? t('page.perpsDetail.action.long')
                  : t('page.perpsDetail.action.short')
              }
              onPress={async () => {
                setLoading(true);
                try {
                  await onConfirm?.();
                } finally {
                  setLoading(false);
                }
              }}
              loading={loading}
            />
          )}
        </View>
      </AutoLockView>
    </AppBottomSheetModal>
  );
};

const getStyle = createGetStyles2024(ctx => {
  const { colors2024, isLight, safeAreaInsets } = ctx;
  return {
    feeContainer: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 4,
      marginBottom: 20,
    },
    fee: {
      fontSize: 14,
      lineHeight: 18,
      fontWeight: '400',
      fontFamily: 'SF Pro Rounded',
      color: colors2024['neutral-foot'],
    },
    container: {
      height: '100%',
      // paddingBottom: 56,
      // paddingHorizontal: 20,
      // minHeight: 544,
    },
    scrollViewContent: {
      paddingHorizontal: 20,
    },
    footer: {
      backgroundColor: colors2024['neutral-bg-1'],
      paddingTop: BOTTOM_BUTTON_TOP_OFFSET,
      paddingHorizontal: 16,
      paddingBottom: getBottomButtonBottomOffset(safeAreaInsets.bottom),
    },
    gasRow: {
      marginBottom: 12,
      gap: 6,
    },
    quoteErrorText: {
      fontFamily: 'SF Pro Rounded',
      fontSize: 13,
      lineHeight: 18,
      fontWeight: '500',
      color: colors2024['red-default'],
    },
    marketableWarning: {
      fontFamily: 'SF Pro Rounded',
      fontSize: 14,
      lineHeight: 18,
      fontWeight: '500',
      color: colors2024['orange-default'],
      textAlign: 'center',
      marginBottom: 12,
      paddingHorizontal: 20,
    },
    header: { paddingHorizontal: 20, paddingBottom: 16 },
    list: {
      borderRadius: 16,
      borderCurve: 'continuous',
      backgroundColor: isLight
        ? colors2024['neutral-bg-1']
        : colors2024['neutral-bg-2'],
      marginBottom: 12,
    },
    listItemContainer: {
      padding: 16,
    },
    listItem: {
      display: 'flex',
      flexDirection: 'row',
      alignItems: 'center',
      padding: 16,
      justifyContent: 'space-between',
    },
    listItemRow: {
      display: 'flex',
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
    },
    listSub: {
      padding: 12,
      backgroundColor: colors2024['neutral-bg-2'],
      borderRadius: 6,
      borderCurve: 'continuous',
      marginTop: 12,
    },
    listSubItem: {
      display: 'flex',
      flexDirection: 'row',
      alignItems: 'center',
      minHeight: 28,
    },
    listSubItemLabel: {
      flex: 1,
      fontFamily: 'SF Pro Rounded',
      fontSize: 14,
      lineHeight: 18,
      fontWeight: '500',
      color: colors2024['neutral-foot'],
    },
    listItemMain: {
      flex: 1,
      display: 'flex',
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
      minHeight: 20,
    },
    label: {
      fontFamily: 'SF Pro Rounded',
      fontSize: 14,
      lineHeight: 18,
      fontWeight: '500',
      color: colors2024['neutral-foot'],
    },
    labelInfo: {
      color: colors2024['neutral-info'],
    },
    value: {
      marginLeft: 6,
      fontFamily: 'SF Pro Rounded',
      fontSize: 14,
      lineHeight: 18,
      fontWeight: '700',
      color: colors2024['neutral-title-1'],
    },
    quote: {
      fontFamily: 'SF Pro Rounded',
      fontSize: 14,
      lineHeight: 18,
      fontWeight: '700',
      color: colors2024['neutral-info'],
    },
    coinContainer: {
      display: 'flex',
      flexDirection: 'row',
      alignItems: 'center',
      // gap: 6,
    },
    coinIcon: {
      backgroundColor: 'white',
    },
    tagContainer: {
      paddingVertical: 2,
      paddingHorizontal: 6,
      backgroundColor: colors2024['brand-light-1'],
      borderRadius: 4,
      borderCurve: 'continuous',
    },
    listTagRow: {
      display: 'flex',
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
    },
    tagText: {
      fontFamily: 'SF Pro Rounded',
      fontSize: 12,
      lineHeight: 16,
      fontWeight: '500',
      color: colors2024['brand-default'],
    },
  };
});
