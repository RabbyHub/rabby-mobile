import { useAmountSliderInput } from '@/screens/SwapBridge/hooks/useAmountSliderPreview';
import { AccountSwitcherModal } from '@/components/AccountSwitcher/Modal';
import {
  KeyboardAccessoryOverlay,
  useBlurKeyboardAccessoryOnRouteBlur,
  useKeyboardAccessoryInset,
} from '@/components/KeyboardAccessory';
import { RabbyFeePopup } from '@/components/RabbyFeePopup';
import { CompareFee } from '@/components/RabbyFeePopup/CompareFee';
import NormalScreenContainer2024 from '@/components2024/ScreenContainer/NormalScreenContainer';
import {
  BOTTOM_BUTTON_SINGLE_HEIGHT,
  BOTTOM_BUTTON_TOP_OFFSET,
  getBottomButtonBottomOffset,
  type RootNames,
} from '@/constant/layout';
import { DEX_WITH_WRAP, getChainDefaultToken } from '@/constant/swap';
import { swapServiceApi } from '@/core/serviceApi/swap';
import { transactionHistoryServiceApi } from '@/core/serviceApi/transactionHistory';
import { useTheme2024 } from '@/hooks/theme';
import { findChainByEnum, findChainByServerID } from '@/utils/chain';
import { createGetStyles2024 } from '@/utils/styles';
import { CHAINS_ENUM } from '@/types/chain';
import { DEX_ENUM, DEX_SPENDER_WHITELIST } from '@rabby-wallet/rabby-swap';
import type { TokenItem, Tx } from '@rabby-wallet/rabby-api/dist/types';
import type { CompositeScreenProps } from '@react-navigation/native';
import { useNavigation, useRoute } from '@react-navigation/native';
import { useMemoizedFn, useRequest } from 'ahooks';
import BigNumber from 'bignumber.js';
import { useAtomValue, useSetAtom } from 'jotai';
import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { useTranslation } from 'react-i18next';
import { Alert, View } from 'react-native';
import { KeyboardAwareScrollView } from 'react-native-keyboard-aware-scroll-view';
import { ChainInfo2024 } from '../Send/components/ChainInfo2024';
import { LowCreditModal } from '../Swap/components/LowCreditModal';
import { QuoteList, Quotes } from '../Swap/components/Quotes';
import {
  useSwapQuoteUiSelector,
  type SwapQuoteUiStore,
} from '../Swap/hooks/quoteUiStore';
import type { TDexQuoteData } from '../Swap/hooks/quote';
import { createSwapBuildTxStore } from '../Swap/state/buildTxStore';
import type { SwapBuildTxStore } from '../Swap/state/buildTxStore';
import { useStore } from 'zustand';
import { TwpStepApproveModal } from '../Swap/components/TwoStepApproveModal';
import {
  useDetectLoss,
  useSlippageStore,
  useSwapScreenRenderState,
  useSwapUnlimitedAllowance,
  useTokenPair,
  isMEVProtectionSupported,
  SWAP_FEE_RATE,
} from '../Swap/hooks';
import { refreshIdAtom, useRabbyFeeVisible } from '../Swap/hooks/atom';
import { buildDexSwap, dexSwap } from '../Swap/hooks/swap';
import { Button } from '@/components2024/Button';
import { SignRiskWarning } from '@/components/SignRiskWarning';
import type { PropsForAccountSwitchScreen } from '@/hooks/accountsSwitcher';
import {
  ScreenSceneAccountProvider,
  useSceneAccountInfo,
} from '@/hooks/accountsSwitcher';
import { useSafeSizes } from '@/hooks/useAppLayout';
import { useRenderActivityProbe } from '@/hooks/storeActivity/useRenderActivityProbe';
import {
  SwapPendingTransactionsController,
  type SwapPendingTransactionsControllerRef,
} from '../Swap/components/SwapPendingTransactionsController';
import {
  SwapTokenItem,
  SWAP_AMOUNT_ACCESSORY_ID,
} from '../Swap/components/Token';
import BridgeSwitchBtn from '../Bridge/components/BridgeSwitchBtn';
import BridgeShowMore from '../Bridge/components/BridgeShowMore';
import { useSwapRecentToTokens } from '../Swap/hooks/recent';
import { useSwitchSceneAccountOnSelectedTokenWithOwner } from '@/databases/hooks/token';
import type {
  GetNestedScreenRouteProp,
  RootStackParamsList,
  TransactionNavigatorParamList,
} from '@/navigation-type';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import {
  ExternalSwapBridgeDappTips,
  SwapBridgeDappPopup,
} from '@/components/ExternalSwapBridgeDappPopup';
import { useExternalSwapBridgeDapps } from '@/components/ExternalSwapBridgeDappPopup/hook';
import { Tip } from '@/components';
import { useMiniSigner } from '@/hooks/useSigner';
import { isAccountSupportMiniApproval } from '@/utils/account';
import { ApprovePendingTxItem } from '../Swap/components/PendingTxItem';
import { toast } from '@/components2024/Toast';
import { last } from 'lodash';
import type { SwapTxHistoryItem } from '@/core/services/transactionHistory';
import { useTwoStepSwap } from '../Swap/hooks/twoStepSwap';
import type { DirectSignBtnMethods } from '@/components2024/DirectSignBtn';
import { DirectSignBtn } from '@/components2024/DirectSignBtn';
import useDebounce from 'react-use/lib/useDebounce';
import { MINI_SIGN_ERROR } from '@/components2024/MiniSignV2/state/SignatureManager';
import { SignatureInstanceProvider } from '@/components2024/MiniSignV2/state/SignatureInstanceContext';
import { useSignatureStoreOf } from '@/components2024/MiniSignV2/state/useSignatureStore';
import {
  canProcessSignature,
  isSignatureGasFeeTooHigh,
  selectSignatureGuardFlags,
} from '@/components2024/MiniSignV2/state/signatureGuardFlags';
import { buildFingerprint } from '@/components2024/MiniSignV2/domain/ctx';
import { MarketClosedTip } from '@/components/Token/MarketClosedTip';
import { Text } from '@/components/Typography';
import { storeApiExpSettingData } from '@/hooks/appSettings';
import type { FormAmountMode } from '@/utils/form';
import { FormValuesOnSubmit, createAmountComparer } from '@/utils/form';
import { useMiniSignerEffectPause } from '@/hooks/useMiniSignerEffectPause';
import {
  hasQuotePollingPauseReason,
  type QuotePollingPauseReasonState,
  updateQuotePollingPauseReason,
} from '@/utils/quotePolling';
import ArrowDownSVG from '@/assets/icons/common/arrow-down-cc.svg';
import { shouldClearConsumedSwapNavigationParams } from './navigationParams';
import { SwapActivationDataProbe } from './diagnostics/activation';
import {
  useSwapFundedRegression,
  type SwapFundedBroadcastSuccessPayload,
} from './diagnostics/useSwapFundedRegression';

const BOTTOM_BUTTON_HORIZONTAL_PADDING = 20;
const SIGN_RISK_WARNING_RESERVE_HEIGHT = 26;
const BUILD_SWAP_TXS_DEBOUNCE_MS = 500;

type SwapRouteProps = CompositeScreenProps<
  NativeStackScreenProps<
    TransactionNavigatorParamList,
    typeof RootNames.SwapBridge
  >,
  NativeStackScreenProps<RootStackParamsList>
>;

type SwapProps = PropsForAccountSwitchScreen<{
  diagnosticActive?: boolean;
  sceneActive?: boolean;
  tabSelected?: boolean;
}>;

/** Leaf subscriptions for the high-frequency quote store. */
function SwapQuoteRowsScope({
  store,
  children,
}: {
  store: SwapQuoteUiStore;
  children: (quoteList: TDexQuoteData[]) => React.ReactNode;
}) {
  const quoteList = useStore(store, state => state.quoteList);
  return <>{children(quoteList)}</>;
}

function SwapPreviewScope({
  store,
  children,
}: {
  store: SwapQuoteUiStore;
  children: (state: {
    quoteLoading: boolean;
    bestQuoteDex: string;
  }) => React.ReactNode;
}) {
  const quoteLoading = useStore(store, state => state.quoteLoading);
  const bestQuoteDex = useStore(store, state => state.bestQuoteDex);
  return <>{children({ quoteLoading, bestQuoteDex })}</>;
}

function SwapSwitchBtnWithCountdown({
  store,
  enabled,
  ...props
}: Omit<React.ComponentProps<typeof BridgeSwitchBtn>, 'refreshCountdown'> & {
  store: SwapQuoteUiStore;
  enabled: boolean;
}) {
  const countdown = useStore(store, state => state.countdown);
  const loading = useStore(store, state => state.quoteLoading);
  return (
    <BridgeSwitchBtn
      {...props}
      loading={props.loading || loading}
      refreshCountdown={enabled ? countdown : null}
    />
  );
}

function SwapNoQuoteTip({
  store,
  enabled,
  children,
}: {
  store: SwapQuoteUiStore;
  enabled: boolean;
  children: React.ReactNode;
}) {
  const quoteLoading = useStore(store, state => state.quoteLoading);
  if (!enabled || quoteLoading) {
    return null;
  }
  return <>{children}</>;
}

function SwapSubmitScope({
  store,
  children,
}: {
  store: SwapQuoteUiStore;
  children: (quoteLoading: boolean) => React.ReactNode;
}) {
  const quoteLoading = useStore(store, state => state.quoteLoading);
  return <>{children(quoteLoading)}</>;
}

/** Leaf-only refresh-id subscription: it is only used for a remount key. */
function SwapRefreshKey({
  children,
}: {
  children: (refreshId: number) => React.ReactNode;
}) {
  const refreshId = useAtomValue(refreshIdAtom);
  return <>{children(refreshId)}</>;
}

const Swap = ({
  isForMultipleAddress = false,
  diagnosticActive = false,
  sceneActive = true,
  tabSelected = true,
}: SwapProps) => {
  useRenderActivityProbe('swap.page.render');
  /** Swap form snapshot for validation during auth */
  interface SwapFormSnapshot {
    amount: string;
    amountMode?: FormAmountMode;
  }

  // ===== 账户与场景 =====
  const formValuesRef = useRef(
    new FormValuesOnSubmit<SwapFormSnapshot>({
      comparers: {
        amount: createAmountComparer(),
      },
    }),
  );
  const { switchAccountOnSelectedToken } =
    useSwitchSceneAccountOnSelectedTokenWithOwner('MakeTransactionAbout');
  const { finalSceneCurrentAccount: currentAccount } = useSceneAccountInfo({
    forScene: 'MakeTransactionAbout',
  });
  const { t } = useTranslation();
  const { colors2024, styles } = useTheme2024({ getStyle });
  const { safeOffBottom } = useSafeSizes();
  const keyboardAwareRef = useRef<KeyboardAwareScrollView>(null);
  const accessoryInset = useKeyboardAccessoryInset();
  useBlurKeyboardAccessoryOnRouteBlur();
  const pendingTransactionsRef =
    useRef<SwapPendingTransactionsControllerRef>(null);
  const directSignBtnRef = useRef<DirectSignBtnMethods>(null);
  const userAddress = currentAccount?.address;
  const [hasSwapProgress, setHasSwapProgress] = useState(false);
  const [twoStepApproveModalVisible, setTwoStepApproveModalVisible] =
    useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [miniSignLoading, setMiniSignLoading] = useState(false);
  const [riskChecked, setRiskChecked] = useState(false);
  const [latestQuoteBtnText, setLatestQuoteBtnText] = useState('');
  const [swapDappOpen, setSwapDappOpen] = useState(false);
  const [unlimitedAllowance] = useSwapUnlimitedAllowance();

  // ===== 表单与报价 =====
  const {
    chain,
    markExplicitSwapSelection,
    switchChain,
    switchSwapAgain,

    payToken,
    setPayToken,
    receiveToken,
    setReceiveToken,
    exchangeToken,

    handleAmountChange,
    payAmount,
    isWrapToken,
    inSufficient,
    slippageChanged,
    slippageState,
    slippage: _slippage,
    setSlippage,
    payTokenIsNativeToken,
    isSlippageHigh,
    isSlippageLow,

    feeRate,
    feeTier,

    openQuotesList,
    closeQuotesList,
    quotesListVisible,
    quoteUiStore,
    setActiveProvider,
    slippageValidInfo,

    gasList,
    passGasPrice,
    amountSlider,
    isQuoteBlockedBySlider,

    lowCreditToken: _lowCreditToken,
    lowCreditVisible,
    setLowCreditToken,
    setLowCreditVisible,

    swapUseSlider,
    clearExpiredTimer,
    setAutoQuoteRefreshPaused,
    setReloadTxRefreshPaused,
    quoteBlockedByClosedMarket,
  } = useTokenPair({
    account: currentAccount!,
    active: sceneActive,
    tabSelected,
  });
  // Only the selected provider is structural page state (it changes at most a
  // couple of times per request). Rows, loading and request ids are consumed by
  // leaf selectors below.
  const activeProvider = useSwapQuoteUiSelector(
    quoteUiStore,
    state => state.activeProvider,
  );
  const autoSuggestSlippage = useSwapQuoteUiSelector(
    quoteUiStore,
    state => state.autoSuggestSlippage,
  );
  const quotePollingPauseReasonsRef = useRef<QuotePollingPauseReasonState>({});
  const setQuotePollingPauseReason = useCallback(
    (reason: string, paused: boolean) => {
      const wasPaused = hasQuotePollingPauseReason(
        quotePollingPauseReasonsRef.current,
      );

      quotePollingPauseReasonsRef.current = updateQuotePollingPauseReason({
        state: quotePollingPauseReasonsRef.current,
        reason,
        paused,
      });

      const isPaused = hasQuotePollingPauseReason(
        quotePollingPauseReasonsRef.current,
      );

      if (wasPaused !== isPaused) {
        setAutoQuoteRefreshPaused(isPaused);
      }
    },
    [setAutoQuoteRefreshPaused],
  );
  const setSlippageOptionsQuoteRefreshPaused = useCallback(
    (paused: boolean) => {
      setQuotePollingPauseReason('slippage-options', paused);
    },
    [setQuotePollingPauseReason],
  );
  const setGasSettingsQuoteRefreshPaused = useCallback(
    (paused: boolean) => {
      setQuotePollingPauseReason('gas-settings', paused);
    },
    [setQuotePollingPauseReason],
  );
  const setDepositQuoteRefreshPaused = useCallback(
    (paused: boolean) => {
      setQuotePollingPauseReason('gas-account-deposit', paused);
    },
    [setQuotePollingPauseReason],
  );

  useEffect(() => {
    setQuotePollingPauseReason('scene-inactive', !sceneActive);
  }, [sceneActive, setQuotePollingPauseReason]);

  const chainServerId = useMemo(() => {
    return findChainByEnum(chain)!.serverId;
  }, [chain]);
  const {
    autoSlippage,
    isCustomSlippage,
    setAutoSlippage,
    setIsCustomSlippage,
  } = useSlippageStore();
  const slippage = useMemo(
    () => (autoSlippage ? autoSuggestSlippage : _slippage),
    [_slippage, autoSlippage, autoSuggestSlippage],
  );
  const refresh = useSetAtom(refreshIdAtom);
  const [
    {
      visible: isShowRabbyFeePopup,
      compareVisible: isShowCompareFee,
      feeTier: popupFeeTier,
      dexName,
      dexFeeDesc,
    },
    setIsShowRabbyFeePopup,
  ] = useRabbyFeeVisible();
  const switchPreferMEV = useMemoizedFn((bool: boolean) => {
    swapServiceApi.setSwapPreferMEVGuarded(bool).catch(error => {
      console.error('[Swap] persist MEV preference failed', error);
    });
    mutateMEVProtection(bool);
  });
  const {
    data: storedMEVProtection,
    mutate: mutateMEVProtection,
    run: loadMEVProtection,
  } = useRequest(
    async () => {
      return swapServiceApi.getSwapPreferMEVGuarded();
    },
    { manual: true },
  );
  useEffect(() => {
    if (sceneActive) {
      loadMEVProtection();
    }
  }, [loadMEVProtection, sceneActive]);
  const mevProtection = storedMEVProtection ?? true;
  const preferMEVGuarded = useMemo(
    () => (isMEVProtectionSupported(chain) ? mevProtection : false),
    [chain, mevProtection],
  );
  const {
    isSupportedChain,
    data: externalDapps,
    openTab: _openTab,
  } = useExternalSwapBridgeDapps(chain, 'swap', sceneActive);
  const openTab = useMemoizedFn((url: string) => {
    _openTab(url);
  });

  // ===== 路由入参与场景初始化 =====
  const route =
    useRoute<
      GetNestedScreenRouteProp<
        'TransactionNavigatorParamList',
        typeof RootNames.SwapBridge | typeof RootNames.MultiSwapBridge
      >
    >();
  const navState = route.params;

  const initialActivationHandledRef = useRef(false);
  useEffect(() => {
    if (!sceneActive || initialActivationHandledRef.current) {
      return;
    }
    initialActivationHandledRef.current = true;

    if (!navState?.chainEnum) {
      return;
    }

    const chainItem = findChainByEnum(navState?.chainEnum, { fallback: true });

    if (navState.swapAgain) {
      switchSwapAgain(
        chainItem?.enum || CHAINS_ENUM.ETH,
        navState?.swapTokenId?.[0]!,
        navState?.swapTokenId?.[1]!,
      );
      return;
    }
  }, [
    navState?.chainEnum,
    navState?.swapAgain,
    navState?.swapTokenId,
    sceneActive,
    switchSwapAgain,
  ]);

  const navigation = useNavigation<SwapRouteProps['navigation']>();

  useEffect(() => {
    if (!sceneActive) {
      return;
    }
    const chainItem = findChainByEnum(navState?.chainEnum, { fallback: true });
    const isBuy = navState?.type === 'Buy';

    if (navState?.tokenId) {
      markExplicitSwapSelection();
    }

    if (navState?.isFromSwap) {
      if (navState?.tokenId && chainItem?.enum === chain) {
        if (
          (payToken && payToken.chain !== chainItem.serverId) ||
          (receiveToken && receiveToken.chain !== chainItem.serverId)
        ) {
          switchChain(chainItem?.enum || CHAINS_ENUM.ETH, {
            payTokenId: navState?.tokenId,
            changeTo: isBuy,
          });
          return;
        }
        if (isBuy) {
          setReceiveToken({
            ...getChainDefaultToken(chainItem?.enum || CHAINS_ENUM.ETH),
            id: navState?.tokenId,
          });
        } else {
          setPayToken({
            ...getChainDefaultToken(chainItem?.enum || CHAINS_ENUM.ETH),
            id: navState?.tokenId,
          });
        }
        return;
      }
    } else {
      if (navState?.tokenId) {
        switchChain(chainItem?.enum || CHAINS_ENUM.ETH, {
          payTokenId: navState?.tokenId,
          changeTo: isBuy,
          payUseBaseToken: navState?.isFromCopyTrading,
        });
      }
    }
    if (shouldClearConsumedSwapNavigationParams(navState)) {
      navigation.setParams({
        ...navState,
        isSwapToTokenDetail: false,
        isFromSwap: false,
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    navState?.chainEnum,
    navState?.isSwapToTokenDetail,
    navState?.tokenId,
    navState?.type,
    sceneActive,
  ]);

  // ===== 表单交互 =====
  useEffect(() => {
    setIsSubmitting(false);
    if (!payAmount) {
      setLatestQuoteBtnText('');
    }
  }, [payAmount, payToken?.id, receiveToken?.id, chain]);
  const handlePayAmountChange = useMemoizedFn((value: string) => {
    if (directSignBtnRef.current?.isAuthInProgress()) {
      return;
    }
    handleAmountChange(value);
  });
  const handlePayTokenChange = useMemoizedFn((token: TokenItem) => {
    const chainItem = findChainByServerID(token.chain);
    const normalSetChainToken = () => {
      if (chainItem?.enum !== chain) {
        switchChain(chainItem?.enum || CHAINS_ENUM.ETH);
        setReceiveToken(undefined);
      }
      setPayToken(token, token.amount ? userAddress : undefined);
    };

    if (!isForMultipleAddress) {
      normalSetChainToken();
      return;
    }

    switchAccountOnSelectedToken({
      token,
      currentAccount,
    });
    normalSetChainToken();
  });
  const handleReceiveTokenChange = useMemoizedFn((token: TokenItem) => {
    const chainItem = findChainByServerID(token.chain);
    if (chainItem?.enum !== chain) {
      switchChain(chainItem?.enum || CHAINS_ENUM.ETH);
      setPayToken(undefined);
    }
    setReceiveToken(token);

    if (token.low_credit_score) {
      setLowCreditToken(token);
      setLowCreditVisible(true);
    }
  });
  const payTokenExcludes = useMemo(
    () => (receiveToken?.id ? [receiveToken.id] : undefined),
    [receiveToken?.id],
  );
  const receiveTokenExcludes = useMemo(
    () => (payToken?.id ? [payToken.id] : undefined),
    [payToken?.id],
  );
  const buildFormSnapshot = useCallback(
    (): SwapFormSnapshot => ({
      amount: payAmount || '',
      amountMode: amountSlider.percent === 100 ? 'max' : 'exact',
    }),
    [payAmount, amountSlider.percent],
  );

  // ===== 签名与提交 =====
  const {
    prefetch: prefetchMiniSigner,
    openDirect,
    close: closeMiniSigner,
    instance,
  } = useMiniSigner({
    account: currentAccount!,
    chainServerId,
    autoResetGasStoreOnChainChange: true,
  });
  const signatureGuardFlags = useSignatureStoreOf(
    instance,
    selectSignatureGuardFlags,
  );
  const miniSignGasFeeTooHigh = isSignatureGasFeeTooHigh(signatureGuardFlags);
  const canDirectSign = canProcessSignature(signatureGuardFlags);
  const miniSignGa = useMemo(
    () => ({
      category: 'Swap',
      source: 'swap',
      swapUseSlider,
    }),
    [swapUseSlider],
  );
  const checkGasFeeTooHighRef = useRef(true);
  const onChangeCheckGasFeeTooHigh = useCallback((b: boolean) => {
    checkGasFeeTooHighRef.current = b;
  }, []);

  // ===== 交易构建 =====
  const gotoSwap = useMemoizedFn(async () => {
    if (
      !isQuoteBlockedBySlider() &&
      !inSufficient &&
      payToken &&
      receiveToken &&
      activeProvider?.quote
    ) {
      try {
        setIsSubmitting(true);
        setReloadTxRefreshPaused(true);
        const receive_token_amount = new BigNumber(
          activeProvider?.quote.toTokenAmount,
        )
          .div(
            10 **
              (activeProvider?.quote.toTokenDecimals || receiveToken.decimals),
          )
          .toNumber();
        const addSwapTxHistoryObj = {
          chainId: findChainByEnum(chain)?.id || 0,
          address: currentAccount?.address!,
          fromToken: payToken,
          toToken: receiveToken,
          slippage: new BigNumber(slippage).div(100).toNumber(),
          fromAmount: Number(payAmount),
          toAmount: receive_token_amount,
          dexId: activeProvider?.name || 'WrapToken',
          createdAt: Date.now(),
          status: 'pending' as SwapTxHistoryItem['status'],
        };
        await dexSwap(
          {
            swapPreferMEVGuarded: !!preferMEVGuarded,
            chain,
            quote: activeProvider?.quote,
            needApprove: activeProvider.shouldApproveToken,
            spender:
              activeProvider?.name === DEX_ENUM.WRAPTOKEN
                ? ''
                : DEX_SPENDER_WHITELIST[activeProvider.name][chain],
            pay_token_id: payToken.id,
            unlimited: unlimitedAllowance,
            shouldTwoStepApprove: activeProvider.shouldTwoStepApprove,
            gasPrice:
              payTokenIsNativeToken && passGasPrice
                ? gasList?.find(e => e.level === 'normal')?.price
                : undefined,
            postSwapParams: {
              quote: {
                pay_token_id: payToken.id,
                pay_token_amount: Number(payAmount),
                receive_token_id: receiveToken!.id,
                receive_token_amount: receive_token_amount,
                slippage: new BigNumber(slippage).div(100).toNumber(),
              },
              dex_id: activeProvider?.name || 'WrapToken',
              fee_rate: Number(feeRate),
            },
            account: currentAccount!,
          },
          {
            ga: {
              category: 'Swap',
              source: 'swap',
              trigger: 'home',
              swapUseSlider,
            },
          },
          addSwapTxHistoryObj,
        );
        if (!isQuoteBlockedBySlider()) {
          handleAmountChange('');
        }
        pendingTransactionsRef.current?.refreshLocal();
      } catch (error) {
        console.error(error);
      } finally {
        setIsSubmitting(false);
        setReloadTxRefreshPaused(false);
        if (!isQuoteBlockedBySlider()) {
          refresh(e => e + 1);
        }
      }
    }
  });

  const activeProviderBuildKey = useMemo(() => {
    if (!activeProvider?.quote || !payToken || !receiveToken) {
      return '';
    }

    const gasPrice =
      payTokenIsNativeToken && passGasPrice
        ? gasList?.find(e => e.level === 'normal')?.price
        : '';

    return [
      chain,
      payToken.id,
      receiveToken.id,
      payAmount,
      slippage,
      preferMEVGuarded ? '1' : '0',
      unlimitedAllowance ? '1' : '0',
      activeProvider.name,
      activeProvider.shouldApproveToken ? '1' : '0',
      activeProvider.shouldTwoStepApprove ? '1' : '0',
      activeProvider.quote.toTokenAmount,
      activeProvider.quote.toTokenDecimals || '',
      activeProvider.quote.tx?.to || '',
      activeProvider.quote.tx?.value || '',
      activeProvider.quote.tx?.data || '',
      gasPrice || '',
    ].join('|');
  }, [
    activeProvider?.name,
    activeProvider?.quote,
    activeProvider?.shouldApproveToken,
    activeProvider?.shouldTwoStepApprove,
    chain,
    gasList,
    passGasPrice,
    payAmount,
    payToken,
    payTokenIsNativeToken,
    preferMEVGuarded,
    receiveToken,
    slippage,
    unlimitedAllowance,
  ]);
  const activeProviderBuildKeyRef = useRef(activeProviderBuildKey);

  useEffect(() => {
    activeProviderBuildKeyRef.current = activeProviderBuildKey;
  }, [activeProviderBuildKey]);

  const activeProviderIsManualQuote = !!activeProvider?.manualClick;
  const builtSwapTxsKeyRef = useRef('');
  const prefetchedSwapTxsKeyRef = useRef('');

  const buildSwapTxs = useMemoizedFn(async (expectedBuildKey?: string) => {
    if (!inSufficient && payToken && receiveToken && activeProvider?.quote) {
      const buildKey = expectedBuildKey || activeProviderBuildKeyRef.current;
      const buildIsStale = () =>
        isQuoteBlockedBySlider() ||
        (!!expectedBuildKey && buildKey !== activeProviderBuildKeyRef.current);
      if (buildIsStale()) {
        return;
      }

      try {
        const result = await buildDexSwap(
          {
            swapPreferMEVGuarded: !!preferMEVGuarded,
            chain,
            quote: activeProvider?.quote,
            needApprove: activeProvider.shouldApproveToken,
            spender:
              activeProvider?.name === DEX_ENUM.WRAPTOKEN
                ? ''
                : DEX_SPENDER_WHITELIST[activeProvider.name][chain],
            pay_token_id: payToken.id,
            unlimited: unlimitedAllowance,
            shouldTwoStepApprove: activeProvider.shouldTwoStepApprove,
            gasPrice:
              payTokenIsNativeToken && passGasPrice
                ? gasList?.find(e => e.level === 'normal')?.price
                : undefined,
            postSwapParams: {
              quote: {
                pay_token_id: payToken.id,
                pay_token_amount: Number(payAmount),
                receive_token_id: receiveToken!.id,
                receive_token_amount: new BigNumber(
                  activeProvider?.quote.toTokenAmount,
                )
                  .div(
                    10 **
                      (activeProvider?.quote.toTokenDecimals ||
                        receiveToken.decimals),
                  )
                  .toNumber(),
                slippage: new BigNumber(slippage).div(100).toNumber(),
              },
              dex_id: activeProvider?.name || 'WrapToken',
              fee_rate: Number(feeRate),
            },
            account: currentAccount!,
          },
          {
            ga: {
              category: 'Swap',
              source: 'swap',
              trigger: 'home',
              swapUseSlider,
            },
          },
        );
        if (buildIsStale()) {
          return;
        }
        builtSwapTxsKeyRef.current = buildKey;
        return result;
      } catch (error) {
        console.error(error);
      }
    }
  });

  // `useRequest` kept `loading`/`data` in page state, so every auto pre-exec
  // re-rendered the whole screen (loading start/end + data). Keep only the
  // built array and commit it only when it actually changes.
  const [txs, setTxsState] = useState<Tx[] | undefined>(undefined);
  const txsRef = useRef<Tx[] | undefined>(undefined);
  const setTxsIfChanged = useMemoizedFn((next: Tx[] | undefined) => {
    const previous = txsRef.current;
    if (previous === next) {
      return;
    }
    if (previous?.length === 0 && next?.length === 0) {
      return;
    }
    txsRef.current = next;
    setTxsState(next);
  });
  const clearTxs = useMemoizedFn(() => setTxsIfChanged(undefined));
  const runBuildSwapTxs = useMemoizedFn(async (expectedBuildKey?: string) => {
    const result = await buildSwapTxs(expectedBuildKey);
    if (result?.length) {
      setTxsIfChanged(result);
    }
    return result;
  });
  const runBuildSwapTxsRef = useRef<
    ReturnType<typeof runBuildSwapTxs> | undefined
  >(undefined);
  const runBuildSwapTxsKeyRef = useRef('');
  const buildSwapTxsTimerRef = useRef<ReturnType<typeof setTimeout> | null>(
    null,
  );
  const swapAutoPreExecRef = useRef({
    requestId: 0,
    earlyBuildKey: '',
    finalBuildKey: '',
    manualBuildKey: '',
  });
  const requestIdRef = useRef(quoteUiStore.getState().quoteRequestId);
  useEffect(() => {
    return quoteUiStore.subscribe(state => {
      if (state.quoteRequestId === requestIdRef.current) {
        return;
      }
      requestIdRef.current = state.quoteRequestId;
      swapAutoPreExecRef.current = {
        requestId: state.quoteRequestId,
        earlyBuildKey: '',
        finalBuildKey: '',
        manualBuildKey: '',
      };
      builtSwapTxsKeyRef.current = '';
      prefetchedSwapTxsKeyRef.current = '';
      clearTxs();
      runBuildSwapTxsRef.current = undefined;
      runBuildSwapTxsKeyRef.current = '';
      if (buildSwapTxsTimerRef.current) {
        clearTimeout(buildSwapTxsTimerRef.current);
        buildSwapTxsTimerRef.current = null;
      }
    });
  }, [clearTxs, quoteUiStore]);

  const runBuildSwapTxsForKey = useMemoizedFn((buildKey: string) => {
    const buildPromise = runBuildSwapTxs(buildKey);
    runBuildSwapTxsRef.current = buildPromise;
    runBuildSwapTxsKeyRef.current = buildKey;
    buildPromise.finally(() => {
      if (runBuildSwapTxsRef.current === buildPromise) {
        runBuildSwapTxsRef.current = undefined;
        runBuildSwapTxsKeyRef.current = '';
      }
    });
    return buildPromise;
  });

  const [_, setRecentSwapToToken] = useSwapRecentToTokens();

  const {
    shouldTwoStep: shouldTwoStepSwap,
    currentTxs,
    next,
    isApprove,
    approvePending: approveTxPending,
    setApprovePending,
    approveHash,
  } = useTwoStepSwap({
    txs,
    chain,
    enable:
      !!currentAccount?.type &&
      isAccountSupportMiniApproval(currentAccount?.type),
    type: 'approveSwap',
  });
  const sliderDisabled = !userAddress || isSubmitting || miniSignLoading;
  const sliderInput = useAmountSliderInput(
    amountSlider,
    sliderDisabled,
    () => !directSignBtnRef.current?.isAuthInProgress(),
  );

  const miniSignNextStep = async (hash: string) => {
    if (isApprove) {
      await transactionHistoryServiceApi.addApproveSwapTokenTxHistory({
        address: currentAccount?.address!,
        chainId: currentTxs![0]!.chainId,
        amount: Number(payAmount),
        token: payToken!,
        status: 'pending',
        createdAt: Date.now(),
        hash,
      });
      setApprovePending(true);
    }
    next(hash);
    setMiniSignLoading(false);
  };

  // ===== 弹窗与辅助 =====
  const lowCreditInit = useRef(false);
  const lowCreditToken = useMemo(() => {
    if (!navState) {
      return _lowCreditToken;
    }
    const isCopyTrading =
      navState?.isFromCopyTrading &&
      _lowCreditToken?.id === navState?.tokenId &&
      _lowCreditToken?.chain === findChainByEnum(navState.chainEnum)?.serverId;
    if (isCopyTrading) {
      return undefined;
    }
    return _lowCreditToken;
  }, [_lowCreditToken, navState]);

  useEffect(() => {
    const clearFeePopups = () => {
      setIsShowRabbyFeePopup(prev =>
        prev.visible || prev.compareVisible || prev.feeTier
          ? { visible: false, compareVisible: false }
          : prev,
      );
    };
    if (!sceneActive) {
      clearFeePopups();
    }
    return clearFeePopups;
  }, [sceneActive, setIsShowRabbyFeePopup]);

  const openFeePopup = useCallback(() => {
    setIsShowRabbyFeePopup({
      visible: feeTier !== 'default',
      compareVisible: feeTier === 'default',
      feeTier,
      dexName: activeProvider?.name || undefined,
      dexFeeDesc: activeProvider?.quote?.dexFeeDesc || undefined,
    });
  }, [
    feeTier,
    activeProvider?.name,
    activeProvider?.quote?.dexFeeDesc,
    setIsShowRabbyFeePopup,
  ]);

  const showLoss = useDetectLoss({
    payToken,
    receiveToken,
    receiveRawAmount: activeProvider?.actualReceiveAmount || 0,
    payAmount,
  });

  // ===== UI 渲染派生 =====
  const {
    canShowDirectSubmit,
    swapBtnDisabled,
    isPreviewVisible,
    noQuote,
    showClosedMarketTip,
    showRiskTips,
    showRiskConfirm,
    showTwoStepApproveProgress,
    showMEVGuardedSwitch,
    showPendingSwapProgress,
  } = useSwapScreenRenderState({
    form: {
      payAmount,
      payToken,
      receiveToken,
      inSufficient,
      quoteBlockedByClosedMarket,
    },
    quote: {
      // Loading is applied by the submit leaf so background quote cycles do
      // not re-render the page.
      loading: false,
      activeProvider,
      isSubmitting,
    },
    page: {
      chain,
      isSupportedChain,
    },
    risk: {
      isSlippageLow,
      isSlippageHigh,
      showLoss,
      gasFeeTooHigh: miniSignGasFeeTooHigh,
    },
    directSign: {
      accountType: currentAccount?.type,
    },
    twoStep: {
      shouldTwoStep: shouldTwoStepSwap,
      approveHash,
      currentTxChainId: currentTxs?.[0]?.chainId,
      hasCurrentAccount: !!currentAccount?.address,
    },
    pending: {
      hasSwapProgress,
      approveHash,
    },
  });

  const [sourceName, sourceLogo] = useMemo(() => {
    if (activeProvider?.name) {
      if (isWrapToken) {
        return [t('page.swap.wrap-contract'), receiveToken?.logo_url];
      }
      const currentDex = DEX_WITH_WRAP[activeProvider.name];
      return [currentDex.name, currentDex.logo];
    }
    return ['', ''];
  }, [activeProvider?.name, isWrapToken, t, receiveToken?.logo_url]);

  const riskConfirmKey = useMemo(
    () =>
      [
        showRiskConfirm,
        chain,
        payToken?.chain,
        payToken?.id,
        receiveToken?.chain,
        receiveToken?.id,
        payAmount,
        activeProvider?.name,
        activeProvider?.actualReceiveAmount,
        activeProvider?.quote?.tx?.data,
        isApprove,
        isSlippageLow,
        isSlippageHigh,
        showLoss,
        miniSignGasFeeTooHigh,
      ].join('|'),
    [
      showRiskConfirm,
      chain,
      payToken?.chain,
      payToken?.id,
      receiveToken?.chain,
      receiveToken?.id,
      payAmount,
      activeProvider?.name,
      activeProvider?.actualReceiveAmount,
      activeProvider?.quote?.tx?.data,
      isApprove,
      isSlippageLow,
      isSlippageHigh,
      showLoss,
      miniSignGasFeeTooHigh,
    ],
  );
  const riskConfirmDisabled = showRiskConfirm && !riskChecked;

  useEffect(() => {
    setRiskChecked(false);
  }, [riskConfirmKey]);

  const reportBroadcastSuccessRef = useRef<
    (payload: SwapFundedBroadcastSuccessPayload) => void
  >(() => undefined);

  const handleSwap = useMemoizedFn(async (p?: { ignoreGasFee?: boolean }) => {
    if (storeApiExpSettingData.getShouldBlockSubmitIfFormChangedOnAuth()) {
      const snapshot = formValuesRef.current.getSnapshot();

      if (!snapshot) {
        toast.info(t('page.bridge.formChangedAmount'));
        return;
      }

      // Check if amount changed during authentication
      const comparison = formValuesRef.current.compare({
        amount: payAmount || '',
      });

      // If amount changed during authentication, close modal and alert user
      if (comparison.isChanged) {
        formValuesRef.current.clear();
        closeMiniSigner();
        Alert.alert(
          t('page.bridge.formChangedTitle') || 'Form Changed',
          t('page.bridge.formChangedAmount'),
          [{ text: t('global.ok') || 'OK' }],
        );
        refresh(e => e + 1);
        builtSwapTxsKeyRef.current = '';
        prefetchedSwapTxsKeyRef.current = '';
        runBuildSwapTxsRef.current = undefined;
        runBuildSwapTxsKeyRef.current = '';
        clearTxs();
        return;
      }
    }

    // Clear snapshot after validation
    formValuesRef.current.clear();

    if (isSubmitting || isQuoteBlockedBySlider()) {
      return;
    }
    if (receiveToken) {
      setRecentSwapToToken(receiveToken);
    }
    if (canShowDirectSubmit) {
      try {
        setIsSubmitting(true);
        setReloadTxRefreshPaused(true);

        if (buildSwapTxsTimerRef.current) {
          clearTimeout(buildSwapTxsTimerRef.current);
          buildSwapTxsTimerRef.current = null;
        }

        const currentBuildKey = activeProviderBuildKeyRef.current;
        const canReuseCurrentTxs =
          !!currentBuildKey &&
          builtSwapTxsKeyRef.current === currentBuildKey &&
          !!currentTxs?.length;
        let txsForSigning = canReuseCurrentTxs ? currentTxs : undefined;

        if (!txsForSigning?.length && currentBuildKey) {
          const reusableBuildPromise =
            runBuildSwapTxsKeyRef.current === currentBuildKey
              ? runBuildSwapTxsRef.current
              : undefined;
          const buildPromise =
            reusableBuildPromise || runBuildSwapTxsForKey(currentBuildKey);
          const rebuiltTxs = await buildPromise;
          if (rebuiltTxs?.length) {
            txsForSigning = rebuiltTxs;
          }
        }

        if (isQuoteBlockedBySlider()) {
          return;
        }
        if (!txsForSigning?.length) {
          toast.info('please retry');
          throw new Error('no txs');
        }

        let txHash = '';

        clearExpiredTimer();
        setMiniSignLoading(true);

        const res = await openDirect({
          txs: txsForSigning,
          ga: miniSignGa,
          checkGasFeeTooHigh: checkGasFeeTooHighRef.current,
          ignoreGasFeeTooHigh: p?.ignoreGasFee || false,
        });
        txHash = last(res) || '';

        await miniSignNextStep(txHash);

        if (!isApprove) {
          builtSwapTxsKeyRef.current = '';
          prefetchedSwapTxsKeyRef.current = '';
          clearTxs();
          const createdAt = Date.now();
          await transactionHistoryServiceApi.addSwapTxHistory({
            hash: txHash,
            chainId: findChainByEnum(chain)?.id || 0,
            address: currentAccount?.address!,
            fromToken: payToken!,
            toToken: receiveToken!,
            slippage: new BigNumber(slippage).div(100).toNumber(),
            fromAmount: Number(payAmount),
            toAmount: new BigNumber(activeProvider?.quote?.toTokenAmount!)
              .div(
                10 **
                  (activeProvider?.quote?.toTokenDecimals ||
                    receiveToken!.decimals),
              )
              .toNumber(),
            dexId: activeProvider?.name || 'WrapToken',
            createdAt,
            status: 'pending',
          });
          reportBroadcastSuccessRef.current({
            txHash,
            chainServerId,
            payToken,
            receiveToken,
            payAmount,
            provider: activeProvider?.name,
          });
          handleAmountChange('');
          pendingTransactionsRef.current?.refreshLocal();
        }
      } catch (error: any) {
        console.log('swap mini sign error', error);
        if (error === MINI_SIGN_ERROR.USER_CANCELLED) {
          refresh(e => e + 1);
          builtSwapTxsKeyRef.current = '';
          prefetchedSwapTxsKeyRef.current = '';
          clearTxs();
        } else if (
          [
            MINI_SIGN_ERROR.GAS_FEE_TOO_HIGH,
            MINI_SIGN_ERROR.CANT_PROCESS,
          ].includes(error)
        ) {
        } else if (!isQuoteBlockedBySlider()) {
          await gotoSwap();
        }
      } finally {
        setReloadTxRefreshPaused(false);
        setIsSubmitting(false);
        setMiniSignLoading(false);
      }
    } else {
      gotoSwap();
    }
  });
  const saveSwapFormSnapshot = useMemoizedFn(() => {
    formValuesRef.current.save(buildFormSnapshot());
  });

  const { reportBroadcastSuccess } = useSwapFundedRegression({
    sceneActive,
    chain,
    chainServerId,
    payAmount,
    payToken,
    receiveToken,
    quoteLoading: quoteUiStore.getState().quoteLoading,
    inSufficient,
    slippageChanged,
    activeProvider,
    quoteListLength: quoteUiStore.getState().quoteList.length,
    swapBtnDisabled,
    canShowDirectSubmit,
    shouldTwoStepSwap,
    showRiskConfirm,
    riskChecked,
    riskConfirmDisabled,
    handleAmountChange,
    switchChain,
    setReceiveToken,
    setRiskChecked,
    refresh,
    handleSwap,
    saveFormSnapshot: saveSwapFormSnapshot,
  });
  reportBroadcastSuccessRef.current = reportBroadcastSuccess;

  const swapPreviewInfo = isPreviewVisible ? (
    <SwapPreviewScope store={quoteUiStore}>
      {({ quoteLoading, bestQuoteDex }) => (
        <BridgeShowMore
          insufficient={inSufficient}
          autoSuggestSlippage={autoSuggestSlippage}
          supportDirectSign={canShowDirectSubmit}
          openFeePopup={openFeePopup}
          sourceName={sourceName}
          sourceLogo={sourceLogo}
          slippage={slippageState}
          displaySlippage={slippage}
          onSlippageChange={setSlippage}
          fromToken={payToken}
          toToken={receiveToken}
          amount={payAmount}
          toAmount={
            isWrapToken ? payAmount : activeProvider?.actualReceiveAmount || 0
          }
          openQuotesList={openQuotesList}
          quoteLoading={quoteLoading}
          slippageError={isSlippageHigh || isSlippageLow}
          autoSlippage={!!autoSlippage}
          isCustomSlippage={isCustomSlippage}
          setAutoSlippage={setAutoSlippage}
          setIsCustomSlippage={setIsCustomSlippage}
          type="swap"
          isWrapToken={isWrapToken}
          isRabbyFeeFree={feeRate === SWAP_FEE_RATE.FREE}
          isRabbyFeeHalf={feeRate === SWAP_FEE_RATE.HALF}
          isBestQuote={
            !!activeProvider &&
            !!bestQuoteDex &&
            bestQuoteDex === activeProvider?.name
          }
          showMEVGuardedSwitch={showMEVGuardedSwitch}
          originPreferMEVGuarded={mevProtection}
          switchPreferMEV={switchPreferMEV}
          recommendValue={
            slippageValidInfo?.is_valid
              ? undefined
              : slippageValidInfo?.suggest_slippage
          }
          onDepositPopupVisibleChange={setDepositQuoteRefreshPaused}
          onSlippageOptionsOpenChange={setSlippageOptionsQuoteRefreshPaused}
          onGasSettingsOpenChange={setGasSettingsQuoteRefreshPaused}
          renderSwapQuotes={onSelect =>
            userAddress && payToken && receiveToken && chain ? (
              <SwapQuoteRowsScope store={quoteUiStore}>
                {quoteList => (
                  <Quotes
                    list={quoteList}
                    onClose={() => undefined}
                    chain={chain}
                    payToken={payToken}
                    payAmount={payAmount}
                    receiveToken={receiveToken}
                    inSufficient={inSufficient}
                    setActiveProvider={setActiveProvider}
                    currentProvider={activeProvider}
                    onSelect={onSelect}
                    noPadding
                  />
                )}
              </SwapQuoteRowsScope>
            ) : null
          }
          onRefreshSwapQuotes={() => refresh(e => e + 1)}
          swapQuotesLoading={quoteLoading}
        />
      )}
    </SwapPreviewScope>
  ) : null;

  // ===== 直连预构建 =====
  const shouldPauseMiniSignerEffects =
    useMiniSignerEffectPause(miniSignLoading);

  useEffect(() => {
    if (!sceneActive) {
      closeMiniSigner();
      return;
    }
    if (shouldPauseMiniSignerEffects()) {
      return;
    }
    if (!canShowDirectSubmit || !currentAccount?.address) {
      closeMiniSigner();
      return;
    }
    if (!currentTxs?.length) {
      closeMiniSigner({ preserveManualGasMethod: true });
      return;
    }
    const bestQuoteDex = quoteUiStore.getState().bestQuoteDex;
    const activeProviderCanAutoPreExec =
      activeProviderIsManualQuote ||
      (!!activeProvider &&
        !!bestQuoteDex &&
        activeProvider.name === bestQuoteDex);
    const canPrefetchCurrentTxs =
      canShowDirectSubmit &&
      activeProviderCanAutoPreExec &&
      !!builtSwapTxsKeyRef.current &&
      builtSwapTxsKeyRef.current === activeProviderBuildKeyRef.current;
    if (!canPrefetchCurrentTxs) {
      return;
    }
    const prefetchKey = [
      builtSwapTxsKeyRef.current,
      buildFingerprint(currentTxs || []),
    ].join('|');
    if (prefetchedSwapTxsKeyRef.current === prefetchKey) {
      return;
    }
    prefetchedSwapTxsKeyRef.current = prefetchKey;
    onChangeCheckGasFeeTooHigh(true);
    prefetchMiniSigner({
      txs: currentTxs,
      ga: miniSignGa,
      checkGasFeeTooHigh: true,
      synGasHeaderInfo: true,
    }).catch(error => {
      if (prefetchedSwapTxsKeyRef.current === prefetchKey) {
        prefetchedSwapTxsKeyRef.current = '';
      }
      console.error('swap mini signer prefetch failed', error);
    });
  }, [
    activeProviderBuildKey,
    activeProviderIsManualQuote,
    activeProvider,
    onChangeCheckGasFeeTooHigh,
    sceneActive,
    canShowDirectSubmit,
    currentAccount?.address,
    currentTxs,
    prefetchMiniSigner,
    closeMiniSigner,
    miniSignGa,
    shouldPauseMiniSignerEffects,
    quoteUiStore,
  ]);

  useEffect(() => {
    if (shouldPauseMiniSignerEffects()) {
      return;
    }
    if (!activeProvider) {
      if (buildSwapTxsTimerRef.current) {
        clearTimeout(buildSwapTxsTimerRef.current);
        buildSwapTxsTimerRef.current = null;
      }
      builtSwapTxsKeyRef.current = '';
      prefetchedSwapTxsKeyRef.current = '';
      runBuildSwapTxsRef.current = undefined;
      runBuildSwapTxsKeyRef.current = '';
      clearTxs();
    }
  }, [activeProvider, clearTxs, shouldPauseMiniSignerEffects]);

  const clearBuildTimer = useMemoizedFn(() => {
    if (buildSwapTxsTimerRef.current) {
      clearTimeout(buildSwapTxsTimerRef.current);
      buildSwapTxsTimerRef.current = null;
    }
  });

  const scheduleSwapAutoPreExec = useMemoizedFn(() => {
    clearBuildTimer();
    if (!sceneActive || shouldPauseMiniSignerEffects()) {
      return;
    }

    const state = quoteUiStore.getState();
    const requestFinished = !state.quoteLoading && state.quoteRequestFinished;
    const swapBtnDisabledNow = swapBtnDisabled || state.quoteLoading;
    const activeProviderCanAutoPreExecNow =
      activeProviderIsManualQuote ||
      (!!activeProvider &&
        !!state.bestQuoteDex &&
        state.bestQuoteDex === activeProvider.name);
    if (
      swapBtnDisabledNow ||
      !canShowDirectSubmit ||
      !activeProviderBuildKey ||
      !activeProviderCanAutoPreExecNow
    ) {
      return;
    }

    const quoteRequestId = state.quoteRequestId;
    const tracker = swapAutoPreExecRef.current;
    if (tracker.requestId !== quoteRequestId) {
      tracker.requestId = quoteRequestId;
      tracker.earlyBuildKey = '';
      tracker.finalBuildKey = '';
      tracker.manualBuildKey = '';
    }

    const phase = requestFinished ? 'final' : 'early';
    if (activeProviderIsManualQuote) {
      if (tracker.manualBuildKey === activeProviderBuildKey) {
        return;
      }
    } else {
      if (!requestFinished && tracker.earlyBuildKey) {
        return;
      }
      if (requestFinished) {
        if (
          tracker.finalBuildKey === activeProviderBuildKey ||
          tracker.earlyBuildKey === activeProviderBuildKey
        ) {
          tracker.finalBuildKey = activeProviderBuildKey;
          return;
        }
      }
    }

    builtSwapTxsKeyRef.current = '';
    prefetchedSwapTxsKeyRef.current = '';
    clearTxs();
    runBuildSwapTxsRef.current = undefined;
    runBuildSwapTxsKeyRef.current = '';

    const scheduledBuildKey = activeProviderBuildKey;
    const scheduledQuoteRequestId = quoteRequestId;
    const scheduledIsManualQuote = activeProviderIsManualQuote;
    buildSwapTxsTimerRef.current = setTimeout(() => {
      buildSwapTxsTimerRef.current = null;
      const latestState = quoteUiStore.getState();
      const latestFinished =
        !latestState.quoteLoading && latestState.quoteRequestFinished;
      const latestTracker = swapAutoPreExecRef.current;
      if (
        latestState.quoteRequestId !== scheduledQuoteRequestId ||
        latestTracker.requestId !== scheduledQuoteRequestId ||
        activeProviderBuildKeyRef.current !== scheduledBuildKey
      ) {
        return;
      }

      if (scheduledIsManualQuote) {
        if (latestTracker.manualBuildKey === scheduledBuildKey) {
          return;
        }
        latestTracker.manualBuildKey = scheduledBuildKey;
      } else if (phase === 'early') {
        if (latestFinished || latestTracker.earlyBuildKey) {
          return;
        }
        latestTracker.earlyBuildKey = scheduledBuildKey;
      } else {
        if (
          !latestFinished ||
          latestTracker.finalBuildKey === scheduledBuildKey
        ) {
          return;
        }
        latestTracker.finalBuildKey = scheduledBuildKey;
      }

      runBuildSwapTxsForKey(scheduledBuildKey);
    }, BUILD_SWAP_TXS_DEBOUNCE_MS);
  });

  useEffect(() => {
    scheduleSwapAutoPreExec();
    return clearBuildTimer;
  }, [
    activeProviderBuildKey,
    activeProviderIsManualQuote,
    canShowDirectSubmit,
    sceneActive,
    swapBtnDisabled,
    scheduleSwapAutoPreExec,
    clearBuildTimer,
  ]);

  const wasQuoteLoadingRef = useRef(false);
  useEffect(() => {
    return quoteUiStore.subscribe(state => {
      if (wasQuoteLoadingRef.current && !state.quoteLoading) {
        scheduleSwapAutoPreExec();
      }
      wasQuoteLoadingRef.current = state.quoteLoading;
    });
  }, [scheduleSwapAutoPreExec, quoteUiStore]);

  useEffect(
    () => () => {
      closeMiniSigner();
    },
    [closeMiniSigner],
  );

  useEffect(() => {
    if (!sceneActive) {
      lowCreditInit.current = false;
    } else if (
      receiveToken &&
      receiveToken?.low_credit_score &&
      !lowCreditInit.current &&
      navState?.type !== 'Sell'
    ) {
      if (navState?.type === 'Buy' && navState?.tokenId !== receiveToken.id) {
        return;
      }
      setLowCreditToken(receiveToken);
      setLowCreditVisible(true);
      lowCreditInit.current = true;
    }
  }, [
    sceneActive,
    receiveToken,
    setLowCreditToken,
    setLowCreditVisible,
    navState,
  ]);

  // ===== 底部按钮 =====
  const originBtnText = useMemo(() => {
    if (!isSupportedChain) {
      return t('component.externalSwapBrideDappPopup.swapOnDapp');
    }

    if (shouldTwoStepSwap) {
      if (!isApprove && !approveTxPending) {
        return t('page.swap.title');
      }
      return t('page.swap.approve');
    }

    if (canShowDirectSubmit) {
      return t('global.Confirm');
    }

    if (activeProvider?.shouldApproveToken) {
      return t('page.swap.approve-swap');
    }

    return t('page.swap.title');
  }, [
    activeProvider?.shouldApproveToken,
    approveTxPending,
    canShowDirectSubmit,
    isApprove,
    isSupportedChain,
    shouldTwoStepSwap,
    t,
  ]);

  const btnText = latestQuoteBtnText || originBtnText;

  useDebounce(
    () => {
      if (
        originBtnText &&
        activeProvider &&
        !quoteUiStore.getState().quoteLoading
      ) {
        setLatestQuoteBtnText(originBtnText);
      }
    },
    300,
    [originBtnText, activeProvider],
  );

  useDebounce(
    () => {
      setLatestQuoteBtnText(originBtnText);
    },
    300,
    [chain, payToken?.id, receiveToken?.id],
  );

  const footerBottomOffset = getBottomButtonBottomOffset(safeOffBottom);
  const footerReserveHeight =
    BOTTOM_BUTTON_TOP_OFFSET +
    BOTTOM_BUTTON_SINGLE_HEIGHT +
    footerBottomOffset +
    (showRiskConfirm ? SIGN_RISK_WARNING_RESERVE_HEIGHT : 0);

  return (
    <SignatureInstanceProvider instance={instance}>
      <NormalScreenContainer2024 type="bg1">
        {diagnosticActive ? (
          <SwapActivationDataProbe
            currentAddress={currentAccount?.address}
            payTokenChain={payToken?.chain}
            payTokenId={payToken?.id}
            receiveTokenChain={receiveToken?.chain}
            receiveTokenId={receiveToken?.id}
          />
        ) : null}
        <KeyboardAwareScrollView
          style={[
            styles.container,
            {
              marginBottom: footerReserveHeight,
            },
          ]}
          contentContainerStyle={{ paddingBottom: accessoryInset }}
          ref={keyboardAwareRef}
          // contentContainerStyle={styles.container}
          enableOnAndroid
          extraHeight={200}
          keyboardOpeningTime={0}>
          <View style={styles.content}>
            <Text style={[styles.label, styles.labelWithBottomSpacing]}>
              {t('page.swap.chain')}
            </Text>
            <ChainInfo2024
              chainEnum={chain}
              onChange={switchChain}
              // supportChains={SWAP_SUPPORT_CHAINS}
              hideTestnetTab
              account={currentAccount!}
              rightArrowIcon={
                <View style={styles.chainArrowIconContainer}>
                  <ArrowDownSVG
                    width={16}
                    height={16}
                    color={colors2024['neutral-body']}
                  />
                </View>
              }
            />
            <View style={styles.swapContainer}>
              <View style={styles.flex1}>
                <Text style={styles.label}>{t('page.swap.token')}</Text>
              </View>
            </View>
            <View style={styles.swapTokenContainer}>
              <View style={styles.swapTokenCard}>
                <SwapTokenItem
                  disabled={!isSupportedChain}
                  sceneActive={sceneActive}
                  inSufficient={inSufficient}
                  slider={sliderInput}
                  value={payAmount}
                  onValueChange={handlePayAmountChange}
                  token={payToken}
                  onTokenChange={handlePayTokenChange}
                  account={currentAccount}
                  chainId={chainServerId}
                  type={'from'}
                  excludeTokens={payTokenExcludes}
                />
              </View>

              <SwapSubmitScope store={quoteUiStore}>
                {quoteLoading => (
                  <>
                    <View style={styles.swapTokenCard}>
                      <SwapTokenItem
                        valueLoading={quoteLoading}
                        token={receiveToken}
                        onTokenChange={handleReceiveTokenChange}
                        value={
                          !activeProvider
                            ? ''
                            : activeProvider?.actualReceiveAmount
                            ? activeProvider?.actualReceiveAmount + ''
                            : isWrapToken
                            ? payAmount
                            : '0'
                        }
                        account={currentAccount}
                        chainId={chainServerId}
                        type={'to'}
                        currentQuote={activeProvider}
                        // placeholder={t('page.swap.search-by-name-address')}
                        excludeTokens={receiveTokenExcludes}
                      />
                    </View>
                    <SwapSwitchBtnWithCountdown
                      store={quoteUiStore}
                      enabled={sceneActive && !!activeProvider}
                      onPress={exchangeToken}
                      style={styles.arrowWrapper}
                    />
                  </>
                )}
              </SwapSubmitScope>
            </View>

            {showClosedMarketTip ? (
              <MarketClosedTip />
            ) : (
              <SwapNoQuoteTip store={quoteUiStore} enabled={noQuote}>
                <Text style={styles.errorTip}>
                  {t('page.swap.no-quote-found')}
                </Text>
              </SwapNoQuoteTip>
            )}

            {!showTwoStepApproveProgress ? (
              <View style={styles.previewInfoBleed}>{swapPreviewInfo}</View>
            ) : (
              <View style={styles.twoStepApproveSection}>
                <ApprovePendingTxItem
                  type="approveSwap"
                  isForMultipleAddress={isForMultipleAddress}
                  address={currentAccount!.address}
                  hash={approveHash}
                  chainId={currentTxs![0]!.chainId}
                  showHeaderDivider={false}
                  showFooterDivider
                />
                <View style={styles.previewInfoBleed}>{swapPreviewInfo}</View>
              </View>
            )}

            <SwapPendingTransactionsController
              ref={pendingTransactionsRef}
              enabled={sceneActive}
              isForMultipleAddress={isForMultipleAddress}
              showPendingTransaction={showPendingSwapProgress}
              onProgressChange={setHasSwapProgress}
            />

            {!isSupportedChain ? (
              <>
                <ExternalSwapBridgeDappTips
                  dappsAvailable={externalDapps.length > 0}
                />
                <SwapBridgeDappPopup
                  visible={swapDappOpen}
                  onClose={() => {
                    setSwapDappOpen(false);
                  }}
                  dappList={externalDapps}
                  openTab={openTab}
                />
              </>
            ) : null}
          </View>
        </KeyboardAwareScrollView>
        <KeyboardAccessoryOverlay />
        <View
          style={[
            styles.buttonContainer,
            {
              paddingBottom: footerBottomOffset,
            },
          ]}>
          <Tip
            content={
              !isSupportedChain && externalDapps.length < 1
                ? t('component.externalSwapBrideDappPopup.noDapps')
                : undefined
            }>
            <View>
              <SwapSubmitScope store={quoteUiStore}>
                {quoteLoading => {
                  const swapBtnDisabledNow = swapBtnDisabled || quoteLoading;
                  const showRiskConfirmNow =
                    showRiskTips && !swapBtnDisabledNow;
                  const riskConfirmDisabledNow =
                    showRiskConfirmNow && !riskChecked;
                  return (
                    <>
                      {showRiskConfirmNow ? (
                        <SignRiskWarning
                          style={styles.riskWarning}
                          checked={riskChecked}
                          onToggle={() => setRiskChecked(checked => !checked)}
                        />
                      ) : null}
                      {canShowDirectSubmit ? (
                        <SwapRefreshKey>
                          {refreshId => (
                            <DirectSignBtn
                              ref={directSignBtnRef}
                              // refresh  risk check
                              key={`${refreshId}-${chain}-${payToken?.id}-${receiveToken?.id}-${payAmount}-${activeProvider?.quote?.tx?.data}-${isApprove}`}
                              height={BOTTOM_BUTTON_SINGLE_HEIGHT}
                              loading={miniSignLoading}
                              loadingType="circle"
                              showTextOnLoading
                              authTitle={t('page.whitelist.confirmPassword')}
                              title={btnText}
                              onFinished={() =>
                                handleSwap({ ignoreGasFee: riskChecked })
                              }
                              disabled={
                                swapBtnDisabledNow ||
                                !canDirectSign ||
                                miniSignLoading ||
                                approveTxPending ||
                                riskConfirmDisabledNow
                              }
                              type={'primary'}
                              syncUnlockTime
                              onBeforeAuth={() => {
                                clearExpiredTimer();
                                formValuesRef.current.save(buildFormSnapshot());
                              }}
                              onCancel={() => {
                                formValuesRef.current.clear();
                                refresh(e => e + 1);
                              }}
                              onAuthModalDismiss={() => {
                                formValuesRef.current.clear();
                              }}
                              account={currentAccount}
                              showHardWalletProcess
                            />
                          )}
                        </SwapRefreshKey>
                      ) : (
                        <Button
                          height={BOTTOM_BUTTON_SINGLE_HEIGHT}
                          onPress={() => {
                            if (!isSupportedChain && !externalDapps.length) {
                              return;
                            }
                            if (!isSupportedChain && externalDapps.length > 0) {
                              setSwapDappOpen(true);
                              return;
                            }
                            if (!activeProvider || slippageChanged) {
                              refresh(e => e + 1);

                              return;
                            }
                            if (activeProvider?.shouldTwoStepApprove) {
                              setTwoStepApproveModalVisible(true);
                              return;
                            }
                            // gotoSwap();
                            handleSwap({ ignoreGasFee: riskChecked });
                          }}
                          title={btnText}
                          disabled={
                            isSupportedChain
                              ? swapBtnDisabledNow || riskConfirmDisabledNow
                              : externalDapps.length > 0
                              ? riskConfirmDisabledNow
                              : true
                          }
                        />
                      )}
                    </>
                  );
                }}
              </SwapSubmitScope>
            </View>
          </Tip>
        </View>
        <TwpStepApproveModal
          open={twoStepApproveModalVisible}
          onCancel={() => {
            setTwoStepApproveModalVisible(false);
          }}
          onConfirm={() => handleSwap({ ignoreGasFee: riskChecked })}
        />

        {userAddress && payToken && receiveToken && chain ? (
          <SwapQuoteRowsScope store={quoteUiStore}>
            {quoteList => (
              <QuoteList
                list={quoteList}
                visible={quotesListVisible}
                onClose={closeQuotesList}
                chain={chain}
                payToken={payToken}
                payAmount={payAmount}
                receiveToken={receiveToken}
                inSufficient={inSufficient}
                setActiveProvider={setActiveProvider}
                currentProvider={activeProvider}
              />
            )}
          </SwapQuoteRowsScope>
        ) : null}
        <RabbyFeePopup
          type="swap"
          feeTier={popupFeeTier}
          visible={isShowRabbyFeePopup}
          dexName={dexName}
          dexFeeDesc={dexFeeDesc}
          onClose={() =>
            setIsShowRabbyFeePopup(prev =>
              prev.visible ? { visible: false, compareVisible: false } : prev,
            )
          }
        />

        <CompareFee
          type="swap"
          visible={isShowCompareFee}
          dexName={dexName}
          dexFeeDesc={dexFeeDesc}
          onClose={() =>
            setIsShowRabbyFeePopup(prev =>
              prev.compareVisible
                ? { visible: false, compareVisible: false }
                : prev,
            )
          }
        />

        <LowCreditModal
          token={lowCreditToken}
          visible={lowCreditVisible}
          onCancel={() => setLowCreditVisible(false)}
        />
      </NormalScreenContainer2024>
    </SignatureInstanceProvider>
  );
};

const ForMultipleAddress = (
  props: Omit<
    React.ComponentProps<typeof Swap>,
    keyof PropsForAccountSwitchScreen
  >,
) => {
  const { sceneCurrentAccountDepKey } = useSceneAccountInfo({
    forScene: 'MakeTransactionAbout',
  });
  return (
    <ScreenSceneAccountProvider
      value={{
        forScene: 'MakeTransactionAbout',
        ofScreen: 'MultiSwapBridge',
        sceneScreenRenderId: `${sceneCurrentAccountDepKey}-MultiSwapBridge`,
      }}>
      <Swap {...props} isForMultipleAddress />
    </ScreenSceneAccountProvider>
  );
};

Swap.ForMultipleAddress = ForMultipleAddress;

const getStyle = createGetStyles2024(({ colors2024, isLight }) => ({
  container: {
    flex: 1,
  },
  content: {
    minHeight: 300,
    paddingVertical: 12,
    paddingHorizontal: 24,
    borderRadius: 8,
    borderCurve: 'continuous',
    paddingBottom: 30,
  },
  label: {
    fontSize: 15,
    lineHeight: 18,
    fontWeight: '700',
    fontFamily: 'SF Pro Rounded',
    color: colors2024['neutral-title-1'],
  },
  labelWithBottomSpacing: {
    marginBottom: 12,
  },
  previewInfoBleed: {
    marginHorizontal: -24,
  },
  twoStepApproveSection: {
    marginTop: 16,
  },
  chainArrowIconContainer: {
    width: 26,
    height: 26,
    justifyContent: 'center',
    alignItems: 'center',
    borderRadius: 100,
    borderCurve: 'continuous',
    backgroundColor: isLight
      ? 'rgba(0, 0, 0, 0.1)'
      : colors2024['neutral-line'],
  },
  balanceText: {
    color: colors2024['neutral-foot'],
    fontSize: 14,
    fontWeight: '400',
    lineHeight: 18,
    fontFamily: 'SF Pro Rounded',
  },
  errorTip: {
    marginTop: 16,
    color: colors2024['red-default'],
    fontFamily: 'SF Pro Rounded',
    fontSize: 14,
  },
  rowView: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    width: '100%',
  },
  flexRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  swapContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    width: '100%',
    marginTop: 16,
    marginBottom: 12,
  },
  flex1: {
    width: 128,
  },
  swapTokenContainer: {
    position: 'relative',
    gap: 10,
  },
  swapTokenCard: {
    borderRadius: 16,
    borderCurve: 'continuous',
    backgroundColor: colors2024['neutral-bg-2'],
    overflow: 'hidden',
  },
  arrowWrapper: {
    position: 'absolute',
    left: '50%',
    top: '50%',
    zIndex: 1,
    transform: [{ translateX: -18 }, { translateY: -18 }],
  },
  amountInContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    width: '100%',
    marginTop: 20,
    marginBottom: 8,
    justifyContent: 'space-between',
  },

  inputContainer: {
    flexDirection: 'column',
    height: 98,
    paddingLeft: 13,
    paddingTop: 4,
    paddingBottom: 16,
    borderRadius: 30,
    borderCurve: 'continuous',
    justifyContent: 'space-between',
    backgroundColor: colors2024['neutral-bg-2'],
  },
  inputWrapper: {
    height: 60,
    flexDirection: 'row',
    justifyContent: 'center',
    paddingVertical: 0,
  },
  input: {
    flex: 1,
    fontSize: 28,
    lineHeight: 36,
    paddingVertical: 0,
    paddingBottom: 0,
    textAlignVertical: 'center',
    justifyContent: 'center',
    fontWeight: '700',
    fontFamily: 'SF Pro Rounded',
    color: colors2024['neutral-title-1'],
  },
  inputUsdValue: {
    fontSize: 14,
    lineHeight: 18,
    height: 18,
    fontWeight: '400',
    fontFamily: 'SF Pro Rounded',
    color: colors2024['neutral-info'],
  },
  loadingQuoteContainer: {
    borderWidth: 1,
    paddingBottom: 16,
    borderColor: colors2024['neutral-line'],
    borderRadius: 24,
    borderCurve: 'continuous',
    marginTop: 24,
    backgroundColor: colors2024['neutral-bg-1'],
  },

  afterWrapper: {
    marginTop: 20,
    gap: 20,
  },
  afterLabel: {
    fontSize: 14,
    fontFamily: 'SF Pro Rounded',
    color: colors2024['neutral-body'],
  },
  afterValue: {
    fontSize: 14,
    fontWeight: '500',
    fontFamily: 'SF Pro Rounded',
    color: colors2024['neutral-title-1'],
  },
  inSufficient: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 26,
    marginHorizontal: 20,
  },
  inSufficientText: {
    color: colors2024['red-default'],
    fontSize: 15,
    fontWeight: '500',
  },

  buttonContainer: {
    position: 'absolute',
    left: 0,
    bottom: 0,
    paddingHorizontal: BOTTOM_BUTTON_HORIZONTAL_PADDING,
    backgroundColor: colors2024['neutral-bg-1'],
    width: '100%',
  },
  riskWarning: {
    marginTop: 12,
    marginBottom: 12,
  },
  approveContainer: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 16,
  },
  approveSwitchContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  unlimitedText: {
    fontSize: 13,
    fontWeight: '500',
    color: colors2024['neutral-foot'],
  },
  maxBtn: {
    marginLeft: 12,
    padding: 4,
    backgroundColor: colors2024['brand-light-1'],
    borderRadius: 8,
    borderCurve: 'continuous',
  },
  maxButtonText: {
    color: colors2024['brand-default'],
    fontSize: 14,
    fontWeight: '700',
    lineHeight: 18,
    fontFamily: 'SF Pro Rounded',
  },
}));

export default Swap;
