import { useAmountSliderInput } from '@/screens/SwapBridge/hooks/useAmountSliderPreview';
import { SWAP_BRIDGE_TAG } from '@/constant/swapBridgeTag';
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
import { transactionHistoryServiceApi } from '@/core/serviceApi/transactionHistory';
import { useTheme2024 } from '@/hooks/theme';
import { findChainByEnum, findChainByServerID } from '@/utils/chain';
import { createGetStyles2024 } from '@/utils/styles';
import { CHAINS_ENUM } from '@/types/chain';
import { DEX_ENUM, DEX_SPENDER_WHITELIST } from '@rabby-wallet/rabby-swap';
import type { TokenItem, Tx } from '@rabby-wallet/rabby-api/dist/types';
import type { CompositeScreenProps } from '@react-navigation/native';
import { useNavigation, useRoute } from '@react-navigation/native';
import { useMemoizedFn } from 'ahooks';
import BigNumber from 'bignumber.js';
import { useSetAtom } from 'jotai';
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
import type { SwapQuoteUiStore } from '../Swap/hooks/quoteUiStore';
import type { TDexQuoteData } from '../Swap/hooks/quote';
import { useStore } from 'zustand';
import { TwpStepApproveModal } from '../Swap/components/TwoStepApproveModal';
import {
  useDetectLoss,
  useSlippageStore,
  useSwapScreenRenderState,
  useTokenPair,
  isMEVProtectionSupported,
  SWAP_FEE_RATE,
} from '../Swap/hooks';
import { refreshIdAtom, useRabbyFeeVisible } from '../Swap/hooks/atom';
import { buildDexSwap, dexSwap } from '../Swap/hooks/swap';
import { useSwapService } from '../Swap/swapServiceDependencies';
import { Button } from '@/components2024/Button';
import type { PropsForAccountSwitchScreen } from '@/hooks/accountsSwitcher';
import {
  ScreenSceneAccountProvider,
  useSceneAccountInfo,
} from '@/hooks/accountsSwitcher';
import { useDebouncedValue } from '@/hooks/common/delayLikeValue';
import { useSafeSizes } from '@/hooks/useAppLayout';
import { useRenderActivityProbe } from '@/hooks/storeActivity/useRenderActivityProbe';
import {
  SwapPendingTransactionsController,
  type SwapPendingTransactionsControllerRef,
} from '../Swap/components/SwapPendingTransactionsController';
import { SwapTokenItem } from '../Swap/components/Token';
import BridgeSwitchBtn from '../Bridge/components/BridgeSwitchBtn';
import {
  getQuoteConfirmReason,
  selectQuoteSignBlock,
} from './quoteConfirmation';
import { QuoteEntry } from './QuoteEntry';
import {
  QuoteDetailSheet,
  useQuoteActionRef,
  useQuoteDetailSheet,
} from './QuoteDetailSheet';
import { getQuoteStatus, getQuoteRisk, tokenPriceImpact } from './quoteDisplay';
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
import { useBizMockAction } from '@/devtools/bizMock/useBizMockAction';
import { isNonPublicProductionEnv } from '@/constant';
import {
  clearBizMockTokenBalances,
  setBizMockTokenBalance,
} from '@/devtools/bizMock/tokenBalanceOverrides';
import {
  clearBizMockScreenSnapshot,
  setBizMockScreenSnapshot,
} from '@/devtools/bizMock/screenSnapshots';
import { isAccountSupportMiniApproval } from '@/utils/account';
import { ApprovePendingTxItem } from '../Swap/components/PendingTxItem';
import { toast } from '@/components2024/Toast';
import { last } from 'lodash';
import type { SwapTxHistoryItem } from '@/core/services/transactionHistory';
import { twoStepChains, useTwoStepSwap } from '../Swap/hooks/twoStepSwap';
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

const EMPTY_SWAP_QUOTES: TDexQuoteData[] = [];

/** Leaf subscriptions for the high-frequency quote store. */
function SwapQuoteRowsScope({
  store,
  visible,
  children,
}: {
  store: SwapQuoteUiStore;
  visible: boolean;
  children: (quoteList: TDexQuoteData[]) => React.ReactNode;
}) {
  const quoteList = useStore(store, state =>
    visible ? state.quoteList : EMPTY_SWAP_QUOTES,
  );
  return <>{children(quoteList)}</>;
}

function SwapPreviewScope({
  store,
  noQuoteEnabled = false,
  children,
}: {
  store: SwapQuoteUiStore;
  noQuoteEnabled?: boolean;
  children: (state: {
    quoteLoading: boolean;
    bestQuoteDex: string;
    noQuote: boolean;
  }) => React.ReactNode;
}) {
  const quoteLoading = useStore(store, state => state.quoteLoading);
  const bestQuoteDex = useStore(store, state => state.bestQuoteDex);
  const noQuote = useDebouncedValue(noQuoteEnabled && !quoteLoading, 10);
  return <>{children({ quoteLoading, bestQuoteDex, noQuote })}</>;
}

function SwapSwitchBtnWithCountdown({
  store,
  sceneActive,
  enabled,
  ...props
}: Omit<React.ComponentProps<typeof BridgeSwitchBtn>, 'refreshCountdown'> & {
  store: SwapQuoteUiStore;
  sceneActive: boolean;
  enabled: boolean;
}) {
  const countdown = useStore(store, state => state.countdown);
  const loading = useStore(store, state => state.quoteLoading);
  return (
    <BridgeSwitchBtn
      {...props}
      loading={sceneActive && (props.loading || loading)}
      refreshCountdown={enabled ? countdown : null}
    />
  );
}

function SwapSubmitScope({
  store,
  noQuoteEnabled = false,
  children,
}: {
  store: SwapQuoteUiStore;
  noQuoteEnabled?: boolean;
  children: (state: {
    quoteLoading: boolean;
    noQuote: boolean;
  }) => React.ReactNode;
}) {
  const quoteLoading = useStore(store, state => state.quoteLoading);
  const noQuote = useDebouncedValue(noQuoteEnabled && !quoteLoading, 10);
  return <>{children({ quoteLoading, noQuote })}</>;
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
  const bindDirectSignBtn = useQuoteActionRef(directSignBtnRef);
  const userAddress = currentAccount?.address;
  const [hasSwapProgress, setHasSwapProgress] = useState(false);
  const [twoStepApproveModalVisible, setTwoStepApproveModalVisible] =
    useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [miniSignLoading, setMiniSignLoading] = useState(false);
  const [riskChecked, setRiskChecked] = useState(false);
  const [latestQuoteBtnText, setLatestQuoteBtnText] = useState('');
  const [swapDappOpen, setSwapDappOpen] = useState(false);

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
    quoteRequestId,
    currentProvider: activeProvider,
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
    autoSuggestSlippage,
  } = useTokenPair({
    account: currentAccount!,
    active: sceneActive,
    tabSelected,
  });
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
  const [hasOpenedQuotesList, setHasOpenedQuotesList] =
    useState(quotesListVisible);
  const [hasOpenedFeePopup, setHasOpenedFeePopup] =
    useState(isShowRabbyFeePopup);
  const [hasOpenedCompareFee, setHasOpenedCompareFee] =
    useState(isShowCompareFee);

  useEffect(() => {
    if (quotesListVisible) {
      setHasOpenedQuotesList(true);
    }
  }, [quotesListVisible]);

  useEffect(() => {
    if (isShowRabbyFeePopup) {
      setHasOpenedFeePopup(true);
    }
  }, [isShowRabbyFeePopup]);

  useEffect(() => {
    if (isShowCompareFee) {
      setHasOpenedCompareFee(true);
    }
  }, [isShowCompareFee]);
  const swapService = useSwapService();
  const [mevProtection, setMEVProtection] = useState<boolean>(() =>
    swapService.getSwapPreferMEVGuarded(),
  );
  const switchPreferMEV = useMemoizedFn((bool: boolean) => {
    swapService.setSwapPreferMEVGuarded(bool);
    setMEVProtection(bool);
  });
  useEffect(() => {
    if (sceneActive) {
      const stored = swapService.getSwapPreferMEVGuarded();
      setMEVProtection(prev => (prev === stored ? prev : stored));
    }
  }, [sceneActive, swapService]);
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
  const signBlock = useSignatureStoreOf(instance, selectQuoteSignBlock);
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
              tag: SWAP_BRIDGE_TAG.Swap,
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
      const requestId = quoteRequestIdRef.current;
      const buildIsStale = () => {
        const isQuoteRoundChanged = requestId !== quoteRequestIdRef.current;
        const isQuoteKeyChanged =
          !!expectedBuildKey && buildKey !== activeProviderBuildKeyRef.current;
        return (
          isQuoteBlockedBySlider() || isQuoteRoundChanged || isQuoteKeyChanged
        );
      };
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
              tag: SWAP_BRIDGE_TAG.Swap,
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
  // re-rendered the whole screen (loading start/end + data). Keep built `txs`
  // in a ref and mirror them into React state only for chains that step
  // through multi-tx approvals (`twoStepChains`).
  const [twoStepTxs, setTwoStepTxs] = useState<Tx[] | undefined>(undefined);
  const txsRef = useRef<Tx[] | undefined>(undefined);
  const chainRef = useRef(chain);
  chainRef.current = chain;
  // 跟踪当前页面是否仍挂载且处于激活态，防止退出后迟到的构建结果继续进入签名
  const isActiveRef = useRef(sceneActive);
  isActiveRef.current = sceneActive;
  const attemptPrefetchBuiltTxsRef = useRef<() => void>(() => {});
  const setTxsIfChanged = useMemoizedFn((next: Tx[] | undefined) => {
    const previous = txsRef.current;
    if (previous === next) {
      return;
    }
    if (previous?.length === 0 && next?.length === 0) {
      return;
    }
    txsRef.current = next;
    if (twoStepChains.includes(chainRef.current)) {
      setTwoStepTxs(next);
    } else {
      setTwoStepTxs(prev => (prev === undefined ? prev : undefined));
      attemptPrefetchBuiltTxsRef.current();
    }
  });
  useEffect(() => {
    if (!twoStepChains.includes(chain)) {
      setTwoStepTxs(prev => (prev === undefined ? prev : undefined));
    }
  }, [chain]);
  const clearTxs = useMemoizedFn(() => setTxsIfChanged(undefined));
  const runBuildSwapTxs = useMemoizedFn(async (expectedBuildKey?: string) => {
    const result = await buildSwapTxs(expectedBuildKey);
    const isSceneInactive = !isActiveRef.current;
    if (isSceneInactive) {
      return undefined;
    }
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
  const quoteRequestIdRef = useRef(quoteRequestId);
  quoteRequestIdRef.current = quoteRequestId;
  useEffect(() => {
    swapAutoPreExecRef.current = {
      requestId: quoteRequestId,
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
  }, [clearTxs, quoteRequestId]);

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
    txs: twoStepTxs,
    chain,
    enable:
      !!currentAccount?.type &&
      isAccountSupportMiniApproval(currentAccount?.type),
    type: 'approveSwap',
  });
  const shouldTwoStepSwapRef = useRef(shouldTwoStepSwap);
  shouldTwoStepSwapRef.current = shouldTwoStepSwap;
  const currentTxsRef = useRef(currentTxs);
  currentTxsRef.current = currentTxs;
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
    hasPayTokenBalance,
    hasUserInputAmount,
    isSameTokenPair,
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

  const handleSwap = useMemoizedFn(
    async (p?: { ignoreGasFee?: boolean; forceConfirmation?: boolean }) => {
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
      // Biz-mock/regression harnesses must stop at the normal confirmation
      // surface. Never let an automated submit enter the direct-sign path.
      if (canShowDirectSubmit && !p?.forceConfirmation) {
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
    },
  );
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
    quoteUiStore,
    inSufficient,
    activeProvider,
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
    handleSwap,
    saveFormSnapshot: saveSwapFormSnapshot,
  });
  reportBroadcastSuccessRef.current = reportBroadcastSuccess;

  // Biz-mock: expose the real amount/submit handlers, never a test-only
  // re-implementation. Both are no-ops outside non-production builds.
  useBizMockAction({
    id: 'swap.amount.set',
    testID: 'swap-amount-input',
    handler: (payload?: Record<string, unknown>) => {
      const nextAmount =
        payload && typeof payload.amount === 'string' ? payload.amount : '';
      // Product handler (includes the auth-in-progress guard).
      handlePayAmountChange(nextAmount);
    },
  });
  useBizMockAction({
    id: 'swap.submit',
    testID: 'swap-submit-button',
    handler: () => handleSwap({ forceConfirmation: true }),
  });
  useBizMockAction({
    id: 'swap.openQuotesList',
    handler: () => openQuotesList(),
  });
  useBizMockAction({
    id: 'swap.mockPayBalance',
    handler: (payload?: Record<string, unknown>) => {
      const requested =
        payload && typeof payload.amount === 'string' ? payload.amount : '1';
      setBizMockTokenBalance(payToken?.id, requested, payToken?.decimals || 18);
    },
  });
  useBizMockAction({
    id: 'swap.clearMockBalance',
    handler: () => clearBizMockTokenBalances(),
  });
  useBizMockAction({
    id: 'swap.selectChain',
    handler: (payload?: Record<string, unknown>) => {
      const requested =
        payload && typeof payload.chain === 'string' ? payload.chain : 'ETH';
      switchChain(String(requested).toUpperCase() as any, {
        changeTo: false,
        markExplicitSelection: true,
      });
    },
  });
  const buildBizMockToken = (payload: Record<string, unknown>) => {
    const tokenId = typeof payload.tokenId === 'string' ? payload.tokenId : '';
    if (!tokenId) {
      return null;
    }
    return {
      id: tokenId,
      chain:
        (typeof payload.chain === 'string' && payload.chain) ||
        findChainByEnum(chain)?.serverId ||
        'eth',
      symbol:
        (typeof payload.symbol === 'string' && payload.symbol) ||
        tokenId.slice(0, 8),
      decimals: Number(payload.decimals ?? 18),
      price: Number(payload.price ?? 0),
      logo_url: '',
    } as any;
  };
  // Product actions: the same handlers passed to the token selectors.
  useBizMockAction({
    id: 'swap.fromToken.select',
    handler: (payload?: Record<string, unknown>) => {
      const token = payload ? buildBizMockToken(payload) : null;
      if (token) {
        handlePayTokenChange(token);
      }
    },
  });
  useBizMockAction({
    id: 'swap.toToken.select',
    handler: (payload?: Record<string, unknown>) => {
      const token = payload ? buildBizMockToken(payload) : null;
      if (token) {
        handleReceiveTokenChange(token);
      }
    },
  });
  // Data/context injection only: writes the swap store directly. Never use
  // this to claim product token-selection behavior.
  useBizMockAction({
    id: 'swap.setContextToken',
    handler: (payload?: Record<string, unknown>) => {
      if (!payload) {
        return;
      }
      const tokenId =
        typeof payload.tokenId === 'string' ? payload.tokenId : '';
      if (!tokenId) {
        return;
      }
      const token = {
        id: tokenId,
        chain:
          (typeof payload.chain === 'string' && payload.chain) ||
          findChainByEnum(chain)?.serverId ||
          'eth',
        symbol:
          (typeof payload.symbol === 'string' && payload.symbol) ||
          tokenId.slice(0, 8),
        decimals: Number(payload.decimals ?? 18),
        price: Number(payload.price ?? 0),
        logo_url: '',
      } as any;
      markExplicitSwapSelection();
      if (payload.type === 'to') {
        setReceiveToken(token);
      } else {
        setPayToken(token);
      }
    },
  });
  React.useEffect(() => {
    // Keep the test-only projection (and its quote mapping) off the
    // production update path entirely.
    if (!isNonPublicProductionEnv) {
      return;
    }
    const quoteState = quoteUiStore.getState();
    const quoteList = quoteState.quoteList;
    const quoteLoading = quoteState.quoteLoading;
    const allQuotesLoaded = quoteState.quoteRequestFinished;
    setBizMockScreenSnapshot('swap', {
      chain: chain ? findChainByEnum(chain)?.serverId || chain : null,
      payTokenId: payToken?.id || null,
      receiveTokenId: receiveToken?.id || null,
      payAmount,
      quoteLoading,
      quoteReady: Boolean(activeProvider?.quote) && !quoteLoading,
      provider: activeProvider?.name || null,
      toTokenAmount: activeProvider?.quote?.toTokenAmount || null,
      feeRate: feeRate || null,
      inSufficient,
      allQuotesLoaded,
      quoteCount: (quoteList || []).length,
      quotes: (quoteList || []).map(item => ({
        name: item.name,
        loading: Boolean(item.loading),
        hasData: Boolean(item.data),
        hasError: Boolean((item as any).error),
      })),
      payTokenPrice: payToken?.price ?? null,
      receiveTokenPrice: receiveToken?.price ?? null,
    });
  }, [
    activeProvider?.name,
    activeProvider?.quote,
    chain,
    feeRate,
    payAmount,
    payToken?.id,
    payToken?.price,
    quoteRequestId,
    quoteUiStore,
    receiveToken?.id,
    receiveToken?.price,
    inSufficient,
  ]);
  React.useEffect(() => () => clearBizMockScreenSnapshot('swap'), []);

  const detailTitle = t('page.swap.priceDetail');
  const details = useQuoteDetailSheet(
    sceneActive &&
      isPreviewVisible &&
      !showClosedMarketTip &&
      !inSufficient &&
      Number(payAmount) > 0,
    setRiskChecked,
  );
  const receiveAmount = isWrapToken
    ? payAmount
    : activeProvider?.actualReceiveAmount;
  const rawImpact = useMemo(
    () =>
      activeProvider
        ? tokenPriceImpact(payToken, receiveToken, payAmount, receiveAmount)
        : undefined,
    [activeProvider, payToken, receiveToken, payAmount, receiveAmount],
  );

  const deriveSwapQuoteUiState = ({
    quoteLoading,
    noQuote: noQuoteNow,
  }: {
    quoteLoading: boolean;
    noQuote: boolean;
  }) => {
    const swapBtnDisabledNow = swapBtnDisabled || quoteLoading;
    const showRiskConfirmNow = showRiskTips && !swapBtnDisabledNow;
    const riskConfirmDisabledNow = showRiskConfirmNow && !riskChecked;
    const quoteStatus = getQuoteStatus({
      hasAmount:
        isPreviewVisible &&
        !showClosedMarketTip &&
        Number(payAmount) > 0 &&
        !isSubmitting &&
        !miniSignLoading &&
        !approveTxPending,
      loading: quoteLoading || amountSlider.pending,
      insufficient: inSufficient,
      noQuote: noQuoteNow,
      ready: !swapBtnDisabledNow,
    });
    const confirmDisabled = canShowDirectSubmit
      ? swapBtnDisabledNow ||
        !canDirectSign ||
        miniSignLoading ||
        approveTxPending ||
        riskConfirmDisabledNow
      : isSupportedChain
      ? swapBtnDisabledNow || riskConfirmDisabledNow
      : !externalDapps.length || riskConfirmDisabledNow;
    const confirmReason = getQuoteConfirmReason({
      disabled: confirmDisabled,
      submitting: isSubmitting || (canShowDirectSubmit && miniSignLoading),
      approving: canShowDirectSubmit && approveTxPending,
      noDapps: !isSupportedChain && !externalDapps.length,
      marketClosed: showClosedMarketTip,
      hasTokens: !!payToken && !!receiveToken,
      sameToken: isSameTokenPair,
      hasAmount: hasUserInputAmount,
      insufficient: inSufficient || !hasPayTokenBalance,
      status: quoteStatus,
      hasQuote: !!activeProvider,
      signBlock: canShowDirectSubmit ? signBlock : undefined,
    });
    const risk = showRiskConfirmNow
      ? getQuoteRisk({
          showLoss,
          gasFeeTooHigh: miniSignGasFeeTooHigh,
          isSlippageLow,
          isSlippageHigh,
        })
      : undefined;
    const impact = quoteLoading ? undefined : rawImpact;

    return {
      swapBtnDisabledNow,
      showRiskConfirmNow,
      quoteStatus,
      confirmDisabled,
      confirmReason,
      risk,
      impact,
    };
  };

  const renderSwapPreviewInfo = ({
    quoteLoading,
    bestQuoteDex,
    confirmReason,
    risk,
    impact,
  }: {
    quoteLoading: boolean;
    bestQuoteDex: string;
    confirmReason: ReturnType<typeof getQuoteConfirmReason>;
    risk: ReturnType<typeof getQuoteRisk>;
    impact: ReturnType<typeof tokenPriceImpact>;
  }) =>
    isPreviewVisible ? (
      <BridgeShowMore
        insufficient={inSufficient}
        autoSuggestSlippage={autoSuggestSlippage}
        supportDirectSign={canShowDirectSubmit}
        confirmReason={confirmReason}
        openFeePopup={openFeePopup}
        sourceName={sourceName}
        sourceLogo={sourceLogo}
        slippage={slippageState}
        displaySlippage={slippage}
        onSlippageChange={setSlippage}
        fromToken={payToken}
        impact={impact}
        visible={details.visible}
        risk={risk}
        openQuotesList={openQuotesList}
        quoteLoading={quoteLoading}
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
            <SwapQuoteRowsScope store={quoteUiStore} visible={sceneActive}>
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
    ) : null;

  // ===== 直连预构建 =====
  const shouldPauseMiniSignerEffects =
    useMiniSignerEffectPause(miniSignLoading);

  const attemptPrefetchBuiltTxs = useMemoizedFn(() => {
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
    const activeTxs = shouldTwoStepSwapRef.current
      ? currentTxsRef.current
      : txsRef.current;
    if (!activeTxs?.length) {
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
      buildFingerprint(activeTxs || []),
    ].join('|');
    if (prefetchedSwapTxsKeyRef.current === prefetchKey) {
      return;
    }
    prefetchedSwapTxsKeyRef.current = prefetchKey;
    onChangeCheckGasFeeTooHigh(true);
    prefetchMiniSigner({
      txs: activeTxs,
      ga: miniSignGa,
      checkGasFeeTooHigh: true,
      synGasHeaderInfo: true,
    }).catch(error => {
      if (prefetchedSwapTxsKeyRef.current === prefetchKey) {
        prefetchedSwapTxsKeyRef.current = '';
      }
      console.error('swap mini signer prefetch failed', error);
    });
  });
  attemptPrefetchBuiltTxsRef.current = attemptPrefetchBuiltTxs;

  useEffect(() => {
    attemptPrefetchBuiltTxs();
  }, [
    activeProviderBuildKey,
    activeProviderIsManualQuote,
    activeProvider,
    attemptPrefetchBuiltTxs,
    sceneActive,
    canShowDirectSubmit,
    currentAccount?.address,
    currentTxs,
    shouldPauseMiniSignerEffects,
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
        quoteRequestIdRef.current !== scheduledQuoteRequestId ||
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
    quoteRequestId,
    sceneActive,
    swapBtnDisabled,
    scheduleSwapAutoPreExec,
    clearBuildTimer,
  ]);

  const prevQuotePreExecStateRef = useRef({
    quoteLoading: false,
    quoteRequestFinished: true,
    bestQuoteDex: '',
  });
  useEffect(() => {
    return quoteUiStore.subscribe(state => {
      const prev = prevQuotePreExecStateRef.current;
      const loadingSettled = prev.quoteLoading && !state.quoteLoading;
      const requestSettled =
        !prev.quoteRequestFinished && state.quoteRequestFinished;
      const bestChanged =
        !!state.bestQuoteDex && prev.bestQuoteDex !== state.bestQuoteDex;
      prevQuotePreExecStateRef.current = {
        quoteLoading: state.quoteLoading,
        quoteRequestFinished: state.quoteRequestFinished,
        bestQuoteDex: state.bestQuoteDex,
      };
      if (loadingSettled || requestSettled || bestChanged) {
        scheduleSwapAutoPreExec();
      }
    });
  }, [scheduleSwapAutoPreExec, quoteUiStore]);

  useEffect(
    () => () => {
      isActiveRef.current = false;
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

  const syncLatestQuoteBtnText = useMemoizedFn(() => {
    if (
      originBtnText &&
      activeProvider &&
      !quoteUiStore.getState().quoteLoading
    ) {
      setLatestQuoteBtnText(originBtnText);
    }
  });

  useDebounce(syncLatestQuoteBtnText, 300, [originBtnText, activeProvider]);

  useEffect(() => {
    let wasLoading = quoteUiStore.getState().quoteLoading;
    return quoteUiStore.subscribe(state => {
      if (wasLoading && !state.quoteLoading) {
        syncLatestQuoteBtnText();
      }
      wasLoading = state.quoteLoading;
    });
  }, [quoteUiStore, syncLatestQuoteBtnText]);

  useDebounce(
    () => {
      setLatestQuoteBtnText(originBtnText);
    },
    300,
    [chain, payToken?.id, receiveToken?.id],
  );

  const footerBottomOffset = getBottomButtonBottomOffset(safeOffBottom);
  const footerReserveHeight =
    BOTTOM_BUTTON_TOP_OFFSET + BOTTOM_BUTTON_SINGLE_HEIGHT + footerBottomOffset;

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
          enableOnAndroid
          extraHeight={200}
          keyboardOpeningTime={0}>
          <View style={styles.content}>
            <ChainInfo2024
              style={styles.chainSelector}
              chainEnum={chain}
              onChange={switchChain}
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
                />
              </View>

              <SwapSubmitScope store={quoteUiStore} noQuoteEnabled={noQuote}>
                {({ quoteLoading, noQuote: noQuoteNow }) => {
                  const { quoteStatus, risk, impact } = deriveSwapQuoteUiState({
                    quoteLoading,
                    noQuote: noQuoteNow,
                  });
                  return (
                    <View style={styles.swapTokenCard}>
                      <SwapTokenItem
                        valueLoading={quoteLoading}
                        noQuote={quoteStatus === 'noQuote'}
                        impact={
                          risk === 'price' ? impact?.displayDiff : undefined
                        }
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
                      />
                    </View>
                  );
                }}
              </SwapSubmitScope>
              <SwapSwitchBtnWithCountdown
                store={quoteUiStore}
                sceneActive={sceneActive}
                enabled={sceneActive && !!activeProvider}
                onPress={exchangeToken}
                style={styles.arrowWrapper}
              />
            </View>

            {showTwoStepApproveProgress && (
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
              </View>
            )}
            {showClosedMarketTip ? (
              <MarketClosedTip />
            ) : (
              <SwapSubmitScope store={quoteUiStore} noQuoteEnabled={noQuote}>
                {({ quoteLoading, noQuote: noQuoteNow }) => {
                  const { quoteStatus, confirmReason, risk, impact } =
                    deriveSwapQuoteUiState({
                      quoteLoading,
                      noQuote: noQuoteNow,
                    });
                  return (
                    <QuoteEntry
                      status={quoteStatus}
                      confirmReason={confirmReason}
                      title={detailTitle}
                      risk={risk}
                      impact={impact?.displayDiff}
                      slippage={slippage}
                      onOpen={details.open}
                      onRetry={() => refresh(e => e + 1)}
                    />
                  );
                }}
              </SwapSubmitScope>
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
        <SwapPreviewScope store={quoteUiStore} noQuoteEnabled={noQuote}>
          {({ quoteLoading, bestQuoteDex, noQuote: noQuoteNow }) => {
            const {
              showRiskConfirmNow,
              quoteStatus,
              confirmDisabled,
              confirmReason,
              risk,
              impact,
            } = deriveSwapQuoteUiState({
              quoteLoading,
              noQuote: noQuoteNow,
            });
            return (
              <QuoteDetailSheet
                sheet={details}
                title={detailTitle}
                footerHeight={footerReserveHeight}
                confirmReason={confirmReason}
                showRisk={showRiskConfirmNow}
                checked={riskChecked}
                onToggle={() => setRiskChecked(checked => !checked)}
                renderFooter={({ inSheet, active }) => (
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
                        {showRiskConfirmNow &&
                        quoteStatus === 'ready' &&
                        !inSheet ? (
                          <Button
                            height={BOTTOM_BUTTON_SINGLE_HEIGHT}
                            title={t('global.Confirm')}
                            onPress={details.open}
                          />
                        ) : canShowDirectSubmit ? (
                          <DirectSignBtn
                            ref={active ? bindDirectSignBtn : undefined}
                            // refresh  risk check
                            key={`${quoteRequestId}-${chain}-${payToken?.id}-${receiveToken?.id}-${payAmount}-${activeProvider?.quote?.tx?.data}-${isApprove}`}
                            height={BOTTOM_BUTTON_SINGLE_HEIGHT}
                            loading={miniSignLoading}
                            loadingType="circle"
                            showTextOnLoading
                            authTitle={t('page.whitelist.confirmPassword')}
                            title={btnText}
                            onFinished={() =>
                              handleSwap({ ignoreGasFee: riskChecked })
                            }
                            disabled={confirmDisabled}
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
                        ) : (
                          <Button
                            height={BOTTOM_BUTTON_SINGLE_HEIGHT}
                            onPress={() => {
                              if (!isSupportedChain && !externalDapps.length) {
                                return;
                              }
                              if (
                                !isSupportedChain &&
                                externalDapps.length > 0
                              ) {
                                setSwapDappOpen(true);
                                return;
                              }
                              if (!activeProvider) {
                                refresh(e => e + 1);

                                return;
                              }
                              if (activeProvider?.shouldTwoStepApprove) {
                                setTwoStepApproveModalVisible(true);
                                return;
                              }
                              handleSwap({ ignoreGasFee: riskChecked });
                            }}
                            title={btnText}
                            disabled={confirmDisabled}
                          />
                        )}
                      </View>
                    </Tip>
                  </View>
                )}>
                {renderSwapPreviewInfo({
                  quoteLoading,
                  bestQuoteDex,
                  confirmReason,
                  risk,
                  impact,
                })}
              </QuoteDetailSheet>
            );
          }}
        </SwapPreviewScope>
        <TwpStepApproveModal
          open={twoStepApproveModalVisible}
          onCancel={() => {
            setTwoStepApproveModalVisible(false);
          }}
          onConfirm={() => handleSwap({ ignoreGasFee: riskChecked })}
        />

        {userAddress &&
        payToken &&
        receiveToken &&
        chain &&
        (hasOpenedQuotesList || quotesListVisible) ? (
          <SwapQuoteRowsScope store={quoteUiStore} visible={quotesListVisible}>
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
        {hasOpenedFeePopup || isShowRabbyFeePopup ? (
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
        ) : null}

        {hasOpenedCompareFee || isShowCompareFee ? (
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
        ) : null}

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
    paddingHorizontal: 20,
    paddingBottom: 30,
  },
  chainSelector: {
    height: 52,
    paddingVertical: 0,
    marginBottom: 10,
    borderRadius: 14,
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
  buttonContainer: {
    paddingHorizontal: BOTTOM_BUTTON_HORIZONTAL_PADDING,
    paddingTop: BOTTOM_BUTTON_TOP_OFFSET,
    backgroundColor: colors2024['neutral-bg-1'],
  },
}));

export default Swap;
