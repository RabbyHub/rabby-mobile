import React, {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  StyleSheet,
  View,
  TouchableWithoutFeedback,
  Keyboard,
  ScrollView,
} from 'react-native';
import { useTheme2024 } from '@/hooks/theme';
import {
  StackActions,
  useIsFocused,
  useNavigation,
  useRoute,
} from '@react-navigation/native';
import type { GetNestedScreenRouteProp } from '@/navigation-type';
import { RootNames } from '@/constant/layout';
import { SignatureInstanceProvider } from '@/components2024/MiniSignV2/state/SignatureInstanceContext';
import {
  apiSendToken,
  getSendChainToken,
  SendTokenRecipientController,
  SendTokenEvents,
  SendTokenInternalContextProvider,
  subscribeEvent,
  useSendTokenCanSubmit,
  useSendTokenForm,
  useSendTokenFormValuesShallowSelector,
  useSendTokenInternalSelector,
  useSendTokenInternalShallowSelector,
  useSendTokenScreenChainToken,
  useSendTokenScreenStateShallowSelector,
} from './hooks/useSendToken';
import { resolveSendAddressDesc } from './hooks/useSendTokenRisks';
import BottomArea from './components/BottomArea';
import {
  findChainByEnum,
  findChainByID,
  findChainByServerID,
  makeTokenFromChain,
} from '@/utils/chain';
import { getLastTimeSendToken } from '@/core/serviceApi/preference';
import type {
  TokenItem,
  TokenItemWithEntity,
} from '@rabby-wallet/rabby-api/dist/types';
import { apiPageStateCache } from '@/core/apis';
import { useLoadMatteredChainBalances } from '@/hooks/accountChainBalance';
import { redirectBackErrorHandler } from '@/utils/navigation';
import { BalanceSection } from './Section';
import { formatSendTokenBalanceText } from './utils';
import { createGetStyles2024 } from '@/utils/styles';
import { KeyboardAwareScrollView } from 'react-native-keyboard-aware-scroll-view';
import { toastLoading } from '@/components2024/Toast';
import {
  KeyboardAccessoryOverlay,
  useBlurKeyboardAccessoryOnRouteBlur,
  useKeyboardAccessoryInset,
} from '@/components/KeyboardAccessory';
import { SEND_AMOUNT_ACCESSORY_ID } from './components/SendAmountInput';
import { sleep } from '@/utils/async';
import { useBizMockAction } from '@/devtools/bizMock/useBizMockAction';
import { setBizMockScreenSnapshot } from '@/devtools/bizMock/screenSnapshots';
import BigNumber from 'bignumber.js';
import { AccountSwitcherModal } from '@/components/AccountSwitcher/Modal';
import NormalScreenContainer2024 from '@/components2024/ScreenContainer/NormalScreenContainer';
import type { PropsForAccountSwitchScreen } from '@/hooks/accountsSwitcher';
import {
  ScreenSceneAccountProvider,
  useSceneAccountInfo,
} from '@/hooks/accountsSwitcher';
import { useTranslation } from 'react-i18next';
import ToAddressControl2024 from './components/ToAddressControl2024';
import { TokenInfoPopup } from '../Swap/components/TokenInfoPopup';
import { BlockedAddressDialog } from '@/components/Dialogs/BlockedAddressDialog';
import { hasBlockedAddress } from '@/core/utils/blockedAddress';
import FromAddressControl2024 from './components/FromAddressControl';
import { getAddrDescWithCexLocalCacheSync } from '@/databases/hooks/cex';
import { getRecommendToken } from '@/utils/addressSupport';
import { lowcaseSame } from '@/utils/common';
import { ShowMoreOnSend } from './components/ShowMoreOnSend';
import { PendingTxItem } from '../Swap/components/PendingTxItem';
import type { SendTxHistoryItem } from '@/core/services/transactionHistory';
import { useRecentSendPendingTx } from './hooks/useRecentSend';
import { useClearMiniGasStateEffect } from '@/hooks/miniSignGasStore';
import { globalSupportCexList } from '@/hooks/useCexSupportList';
import { isValidHexAddress } from '@metamask/utils';
import { isValidAddress } from '@ethereumjs/util';
import { useStore } from 'zustand';
import { type ITokenCheck } from '@/components/Token/TokenSelectorSheetModal';
import { useRendererDetect } from '@/components/Perf/PerfDetector';
import { E2E_ID } from '@/constant/e2e';
import { isNonPublicProductionEnv } from '@/constant';
import { makeTestIDProps } from '@/utils/makeTestIDProps';
import Animated from 'react-native-reanimated';
import { markStartupPerf } from '@/core/utils/startupPerfMarks';
import {
  claimSendScreenSession,
  getSendScreenActivationPlan,
  isSendScreenSessionActive,
  releaseSendScreenSession,
  type SendScreenSession,
} from './sendScreenSession';
import { withWhitelistService } from '@/hooks/whitelistServiceDependencies';
import { useRegressionScenario } from '@/devtools/regressionScenarios/react';
import { useFeatureActivationDiagnostics } from '@/hooks/useFeatureActivationDiagnostics';
import {
  ensureFeatureActivation,
  markFeatureActivation,
} from '@/core/utils/featureActivationDiagnostics';
import {
  getInitialDisplayToken,
  getInitialSendTokenDisplaySnapshot,
} from './initialDisplayToken';

const AnimatedKeyboardAwareScrollView = Animated.createAnimatedComponent(
  KeyboardAwareScrollView,
);

const EMPTY_TOKEN_ITEM = {
  decimals: 18,
  logo_url: '',
  symbol: '',
  display_symbol: '',
  optimized_symbol: '',
  is_core: false,
  is_verified: null,
  is_wallet: false,
  is_scam: false,
  is_suspicious: false,
  name: '',
  time_at: 0,
  amount: 0,
  price: 0,
};

const SEND_SCREEN_RENDER_MARK_LIMIT = 20;
let nextSendScreenCycleId = 0;

type SendInitialTokenLoadState = {
  status: 'idle' | 'running' | 'ready';
  initialAccountAddress: string;
  loadedAccountAddress: string;
  promise: Promise<void> | null;
};

function createInitialTokenLoadState(): SendInitialTokenLoadState {
  return {
    status: 'idle',
    initialAccountAddress: '',
    loadedAccountAddress: '',
    promise: null,
  };
}

function normalizeAccountAddress(address?: string) {
  return address?.toLowerCase() || '';
}

function formatSafeAddress(address: string) {
  if (!address) {
    return '';
  }
  return `${address.slice(0, 6)}...${address.slice(-4)}`;
}

function formatSafeHash(hash?: string) {
  if (!hash) {
    return '';
  }
  return `${hash.slice(0, 10)}...${hash.slice(-6)}`;
}

function isRegressionBroadcastRequested(
  params: Readonly<Record<string, string>>,
) {
  const value = params.broadcast;
  return !!value && ['1', 'true', 'yes', 'on'].includes(value.toLowerCase());
}

function markSendScreenPerf(event: string, data: Record<string, unknown> = {}) {
  markStartupPerf('sendScreen', event, data);
}

function markSendScreenRenderPerf(
  renderSeq: number,
  event: string,
  data: Record<string, unknown> = {},
) {
  if (renderSeq > SEND_SCREEN_RENDER_MARK_LIMIT) {
    return;
  }

  markSendScreenPerf(event, {
    renderSeq,
    ...data,
  });
}

markSendScreenPerf('module_loaded');

const SendPendingTxItem = React.memo(function SendPendingTxItem({
  clearLocalPendingTxData,
  isForMultipleAddress,
  localPendingTxData,
}: {
  clearLocalPendingTxData: () => void;
  isForMultipleAddress: boolean;
  localPendingTxData: SendTxHistoryItem | null;
}) {
  const canSubmit = useSendTokenCanSubmit();
  const { account } = useSendTokenInternalShallowSelector(ctx => ({
    account: ctx.computed.account,
  }));

  if (!localPendingTxData || canSubmit) {
    return null;
  }

  return (
    <PendingTxItem
      isForMultipleAddress={isForMultipleAddress}
      data={localPendingTxData}
      account={account}
      type="send"
      clearLocalPendingTxData={clearLocalPendingTxData}
    />
  );
});

function SendTransferRegressionProbe() {
  const regressionScenario = useRegressionScenario<'Send'>();
  const route =
    useRoute<
      GetNestedScreenRouteProp<
        'TransactionNavigatorParamList',
        'Send' | 'MultiSend'
      >
    >();
  const riskStore = useSendTokenInternalSelector(ctx => ctx.riskStore);
  const risksConfirmed = useStore(
    riskStore,
    state =>
      regressionScenario.active &&
      !!state.decision &&
      (!state.decision.warning ||
        state.decision.warning === state.acknowledged),
  );
  const canSubmit = useSendTokenCanSubmit() && risksConfirmed;
  const { chainItem, currentToken } = useSendTokenScreenChainToken();
  const { balanceError, initialTokenReady, isLoading } =
    useSendTokenScreenStateShallowSelector(state => ({
      balanceError: state.balanceError,
      initialTokenReady: state.initialTokenReady,
      isLoading: state.isLoading,
    }));
  const { amount, to } = useSendTokenFormValuesShallowSelector(values => ({
    amount: values.amount,
    to: values.to,
  }));
  const { sendTokenEvents, submitForm, saveCurrentFormValuesSnapshot } =
    useSendTokenInternalShallowSelector(ctx => ({
      sendTokenEvents: ctx.sendTokenEvents,
      submitForm: ctx.callbacks.submitForm,
      saveCurrentFormValuesSnapshot:
        ctx.callbacks.saveCurrentFormValuesSnapshot,
    }));
  const shouldBroadcast =
    regressionScenario.active &&
    regressionScenario.scenario === 'send-transfer' &&
    isRegressionBroadcastRequested(regressionScenario.params);
  const isRegressionRouteMatched =
    regressionScenario.active &&
    regressionScenario.scenario === 'send-transfer' &&
    route.params?.regressionRunId === regressionScenario.runId;

  useEffect(() => {
    if (
      !shouldBroadcast ||
      !isRegressionRouteMatched ||
      !regressionScenario.active ||
      regressionScenario.scenario !== 'send-transfer'
    ) {
      return;
    }

    return subscribeEvent(
      sendTokenEvents,
      SendTokenEvents.ON_SIGNED_SUCCESS,
      payload => {
        if (!regressionScenario.claimOnce('send-transfer-broadcast-success')) {
          return;
        }
        regressionScenario.report('assertion', {
          assertion: 'send-transfer-broadcast-success',
          passed: true,
          mode: 'broadcast',
          txHash: formatSafeHash(payload?.hash),
          chain: chainItem?.serverId,
          token: currentToken.symbol,
          tokenId: currentToken.id,
          amount,
          to: formatSafeAddress(String(to || '')),
        });
      },
    );
  }, [
    amount,
    chainItem?.serverId,
    currentToken.id,
    currentToken.symbol,
    regressionScenario,
    isRegressionRouteMatched,
    sendTokenEvents,
    shouldBroadcast,
    to,
  ]);

  useEffect(() => {
    if (
      !regressionScenario.active ||
      regressionScenario.scenario !== 'send-transfer' ||
      !isRegressionRouteMatched
    ) {
      return;
    }

    const requestedChain = (
      regressionScenario.params.chain || 'polygon'
    ).toLowerCase();
    const expectedServerId =
      requestedChain === 'polygon' ? 'matic' : requestedChain;
    const expectedTo = regressionScenario.params.toAddress || '';
    const chainReady =
      !expectedServerId || chainItem?.serverId === expectedServerId;
    const toReady =
      !expectedTo || lowcaseSame(String(to || ''), expectedTo || '');
    const amountReady = new BigNumber(amount || 0).gt(0);

    if (
      !canSubmit ||
      !initialTokenReady ||
      isLoading ||
      balanceError ||
      !chainReady ||
      !toReady ||
      !amountReady
    ) {
      return;
    }

    const assertion = shouldBroadcast
      ? 'send-transfer-submit-started'
      : 'send-transfer-dry-run-ready';
    if (!regressionScenario.claimOnce(assertion)) {
      return;
    }

    regressionScenario.report('assertion', {
      assertion,
      passed: true,
      mode: shouldBroadcast ? 'broadcast' : 'dry-run',
      chain: chainItem?.serverId,
      token: currentToken.symbol,
      tokenId: currentToken.id,
      amount,
      to: formatSafeAddress(String(to || '')),
      canSubmit,
    });

    if (shouldBroadcast) {
      saveCurrentFormValuesSnapshot();
      submitForm();
    }
  }, [
    amount,
    balanceError,
    canSubmit,
    chainItem?.serverId,
    currentToken.id,
    currentToken.symbol,
    initialTokenReady,
    isLoading,
    isRegressionRouteMatched,
    regressionScenario,
    saveCurrentFormValuesSnapshot,
    shouldBroadcast,
    submitForm,
    to,
  ]);

  return null;
}

const SendBizMockObserverInner = React.memo(
  function SendBizMockObserverInner() {
    // Biz-mock: expose the real field/submit callbacks, never a test-only
    // re-implementation.
    const sendBizMockCallbacks = useSendTokenInternalShallowSelector(ctx => ({
      handleFieldChange: ctx.callbacks.handleFieldChange,
      submitForm: ctx.callbacks.submitForm,
      submitFormForConfirmation: ctx.callbacks.submitFormForConfirmation,
      saveCurrentFormValuesSnapshot:
        ctx.callbacks.saveCurrentFormValuesSnapshot,
      handleCurrentTokenChange: ctx.callbacks.handleCurrentTokenChange,
      handleClickMaxButton: ctx.callbacks.handleClickMaxButton,
    }));
    const sendTokenInfo = useSendTokenScreenChainToken();
    const sendFormValues = useSendTokenFormValuesShallowSelector(values => ({
      amount: values.amount,
      to: values.to,
    }));
    React.useEffect(() => {
      setBizMockScreenSnapshot('send', {
        tokenId: sendTokenInfo.currentToken?.id || null,
        symbol: sendTokenInfo.currentToken?.symbol || null,
        chain: sendTokenInfo.chainItem?.serverId || null,
        amount: sendFormValues.amount,
        to: sendFormValues.to,
      });
    }, [
      sendFormValues.amount,
      sendFormValues.to,
      sendTokenInfo.chainItem?.serverId,
      sendTokenInfo.currentToken?.id,
      sendTokenInfo.currentToken?.symbol,
    ]);
    useBizMockAction({
      id: 'send.selectToken',
      handler: (payload?: Record<string, unknown>) => {
        if (!payload || typeof payload.tokenId !== 'string') {
          return;
        }
        const token = {
          id: payload.tokenId,
          chain:
            (typeof payload.chain === 'string' && payload.chain) ||
            sendTokenInfo.chainItem?.serverId ||
            'eth',
          symbol:
            (typeof payload.symbol === 'string' && payload.symbol) ||
            payload.tokenId.slice(0, 8),
          decimals: Number(payload.decimals ?? 18),
        } as any;
        sendBizMockCallbacks.handleCurrentTokenChange(token);
      },
    });
    useBizMockAction({
      id: 'send.max',
      handler: () => sendBizMockCallbacks.handleClickMaxButton(),
    });
    useBizMockAction({
      id: 'send.form.set',
      testID: 'send-form',
      handler: (payload?: Record<string, unknown>) => {
        if (!payload) {
          return;
        }
        if (typeof payload.to === 'string' && payload.to) {
          sendBizMockCallbacks.handleFieldChange('to', payload.to as any);
        }
        if (payload.amount !== undefined) {
          sendBizMockCallbacks.handleFieldChange(
            'amount',
            String(payload.amount) as any,
          );
        }
      },
    });
    useBizMockAction({
      id: 'send.submit',
      testID: 'send-submit-button',
      handler: () => {
        sendBizMockCallbacks.saveCurrentFormValuesSnapshot();
        sendBizMockCallbacks.submitFormForConfirmation();
      },
    });

    return null;
  },
);

const SendBizMockObserver = React.memo(function SendBizMockObserver() {
  if (!isNonPublicProductionEnv) {
    return null;
  }
  return <SendBizMockObserverInner />;
});

const SendScreenBody = React.memo(function SendScreenBody({
  clearLocalPendingTxData,
  isForMultipleAddress,
  isShowBlockedTransactionDialog,
  localPendingTxData,
}: {
  clearLocalPendingTxData: () => void;
  isForMultipleAddress: boolean;
  isShowBlockedTransactionDialog: boolean;
  localPendingTxData: SendTxHistoryItem | null;
}) {
  const { t } = useTranslation();
  const navigation = useNavigation();
  const { styles } = useTheme2024({ getStyle });
  const { scrollViewRef, scrollViewStyle, sendTokenEvents } =
    useSendTokenInternalShallowSelector(ctx => ({
      scrollViewRef: ctx.scrollViewRef,
      scrollViewStyle: ctx.scrollViewStyle,
      sendTokenEvents: ctx.sendTokenEvents,
    }));

  const toAddressControlStyle = useMemo(
    () => ({
      marginTop: 16,
      marginBottom: 0,
    }),
    [],
  );

  const accessoryInset = useKeyboardAccessoryInset();
  useBlurKeyboardAccessoryOnRouteBlur();
  const mainContentStyle = useMemo(
    () => [
      styles.mainContent,
      scrollViewStyle,
      { paddingBottom: accessoryInset },
    ],
    [accessoryInset, scrollViewStyle, styles.mainContent],
  );

  const handlePressDismiss = useCallback(() => {
    sendTokenEvents.emit(SendTokenEvents.ON_PRESS_DISMISS);
    Keyboard.dismiss();
  }, [sendTokenEvents]);

  const handleScrollViewRef = useCallback(
    (instance: any) => {
      scrollViewRef.current = instance as unknown as KeyboardAwareScrollView;
    },
    [scrollViewRef],
  );

  const handleBlockedTransactionConfirm = useCallback(() => {
    navigation.dispatch(
      StackActions.replace(RootNames.StackRoot, {
        screen: RootNames.Home,
      }),
    );
  }, [navigation]);

  return (
    <View style={styles.screenRoot} {...makeTestIDProps(E2E_ID.send.screen)}>
      <SendBizMockObserver />
      <NormalScreenContainer2024
        type="bg1"
        // overwriteStyle={styles.screenContainer}
      >
        <AccountSwitcherModal
          forScene="MakeTransactionAbout"
          inScreen
          title={t('component.AccountSelector.selectWalletToSend')}
        />
        <TouchableWithoutFeedback onPress={handlePressDismiss}>
          <ScrollView contentContainerStyle={styles.sendScreen}>
            <AnimatedKeyboardAwareScrollView
              innerRef={handleScrollViewRef}
              contentContainerStyle={mainContentStyle}>
              <View>
                <FromAddressControl2024 disableSwitch={false} />
                <ToAddressControl2024
                  style={toAddressControlStyle}
                  // brandName={navParams?.addressBrandName}
                />
                <BalanceSection style={styles.balance} />
                <ShowMoreOnSend />
              </View>
              <SendPendingTxItem
                clearLocalPendingTxData={clearLocalPendingTxData}
                isForMultipleAddress={isForMultipleAddress}
                localPendingTxData={localPendingTxData}
              />
            </AnimatedKeyboardAwareScrollView>
            <BottomArea />
          </ScrollView>
        </TouchableWithoutFeedback>
        <KeyboardAccessoryOverlay />
        <TokenInfoPopup />
        <BlockedAddressDialog
          visible={isShowBlockedTransactionDialog}
          onConfirm={handleBlockedTransactionConfirm}
        />
      </NormalScreenContainer2024>
    </View>
  );
});

function SendScreen({
  isForMultipleAddress = false,
}: PropsForAccountSwitchScreen): JSX.Element {
  const activationCycleId = ensureFeatureActivation(
    'send',
    'send_content_render_fallback',
  );
  markFeatureActivation('send', 'content-render-start', {
    cycleId: activationCycleId,
    reason: 'send_screen_render_started',
  });
  useFeatureActivationDiagnostics('send');

  const cycleIdRef = useRef(0);
  const renderSeqRef = useRef(0);
  if (!cycleIdRef.current) {
    cycleIdRef.current = ++nextSendScreenCycleId;
  }
  const cycleId = cycleIdRef.current;
  const renderSeq = ++renderSeqRef.current;
  markSendScreenRenderPerf(renderSeq, 'render_start', {
    cycleId,
    isForMultipleAddress,
  });

  const navigation = useNavigation();
  const { t } = useTranslation();
  const [isShowBlockedTransactionDialog, setIsShowBlockedTransactionDialog] =
    useState(false);
  const { finalSceneCurrentAccount: currentAccount } = useSceneAccountInfo({
    forScene: 'MakeTransactionAbout',
  });
  markSendScreenRenderPerf(renderSeq, 'scene_account_hook_end', {
    hasCurrentAccount: !!currentAccount,
    accountType: currentAccount?.type,
    brandName: currentAccount?.brandName,
  });

  const {
    localPendingTxData,
    clearLocalPendingTxData,
    runFetchLocalPendingTx,
  } = useRecentSendPendingTx(currentAccount?.address);
  markSendScreenRenderPerf(renderSeq, 'recent_pending_tx_hook_end', {
    hasLocalPendingTx: !!localPendingTxData,
  });

  useRendererDetect({ name: 'SendScreen' });

  useEffect(() => {
    markSendScreenPerf('mounted', {
      cycleId,
      isForMultipleAddress,
    });

    return () => {
      markSendScreenPerf('unmounted', {
        cycleId,
        isForMultipleAddress,
      });
    };
  }, [cycleId, isForMultipleAddress]);

  const route =
    useRoute<
      GetNestedScreenRouteProp<
        'TransactionNavigatorParamList',
        'Send' | 'MultiSend'
      >
    >();
  const navParams = route.params;
  const isFocused = useIsFocused();
  const currentAccountAddress = normalizeAccountAddress(
    currentAccount?.address,
  );
  const currentAccountAddressRef = useRef(currentAccountAddress);
  currentAccountAddressRef.current = currentAccountAddress;
  const initialTokenLoadRef = useRef<SendInitialTokenLoadState>(
    createInitialTokenLoadState(),
  );
  const initialTokenCommitGuardRef = useRef<() => boolean>(() => true);
  const sendScreenSessionRef = useRef<SendScreenSession | null>(null);
  const hasClaimedSendScreenSessionRef = useRef(false);

  const { chainItem, currentToken } = useSendTokenScreenChainToken();
  markSendScreenRenderPerf(renderSeq, 'route_and_chain_hook_end', {
    hasNavParams: !!navParams,
    chain: chainItem?.serverId,
    tokenChain: currentToken.chain,
    tokenId: currentToken.id,
  });

  const screenState = useSendTokenScreenStateShallowSelector(state => ({
    clickedMax: state.clickedMax,
    inited: state.inited,
    selectedGasLevel: state.selectedGasLevel,
    toAddrDesc: state.toAddrDesc,
  }));
  markSendScreenRenderPerf(renderSeq, 'screen_state_selector_end', {
    inited: screenState.inited,
    hasToAddrDesc: !!screenState.toAddrDesc,
    clickedMax: screenState.clickedMax,
    hasSelectedGasLevel: !!screenState.selectedGasLevel,
  });

  useLayoutEffect(() => {
    if (!currentAccount || !isFocused) {
      return;
    }

    const hadClaimedSession = hasClaimedSendScreenSessionRef.current;
    const { ownerChanged, session } = claimSendScreenSession(route.key);
    sendScreenSessionRef.current = session;
    hasClaimedSendScreenSessionRef.current = true;
    const activationPlan = getSendScreenActivationPlan({
      hadClaimedSession,
      ownerChanged,
      screenStateInited: screenState.inited,
    });

    if (activationPlan.restartInitialization) {
      initialTokenLoadRef.current = createInitialTokenLoadState();
    }
    if (activationPlan.resetSharedState) {
      apiSendToken.resetScreenState();
    }

    apiSendToken.putScreenState({ inited: true });
    markSendScreenPerf('screen_inited_set');
  }, [currentAccount, isFocused, route.key, screenState.inited]);

  const disableItemCheck = useCallback<ITokenCheck>(
    (token: TokenItemWithEntity) => {
      if (!screenState.toAddrDesc) {
        return {
          disable: false,
          simpleReason: '',
          reason: '',
        };
      }
      const toCexId = screenState.toAddrDesc?.cex?.id;
      const isSupportCEX = globalSupportCexList.find(cex => cex.id === toCexId);
      if (toCexId && isSupportCEX) {
        const cex_ids =
          token.cex_ids || token.identity?.cex_list.map(item => item.id);
        const noSupportToken = cex_ids?.every?.(
          id => id.toLowerCase() !== toCexId.toLowerCase(),
        );
        if (!cex_ids?.length || noSupportToken) {
          return {
            disable: true,
            simpleReason: t('page.sendToken.noSupportTokenReason.forDexSimple'),
            reason: t('page.sendToken.noSupportTokenReason.forDex'),
          };
        }
      } else {
        const safeChains = Object.entries(
          screenState.toAddrDesc?.contract || {},
        )
          .filter(([, contract]) => {
            return contract.multisig;
          })
          .map(([chain]) => chain?.toLowerCase());
        if (
          safeChains.length > 0 &&
          !safeChains.includes(token?.chain?.toLowerCase())
        ) {
          return {
            disable: true,
            simpleReason: t(
              'page.sendToken.noSupportTokenReason.forSafeSimple',
            ),
            reason: t('page.sendToken.noSupportTokenReason.forSafe'),
          };
        }
        const contactChains = Object.entries(
          screenState.toAddrDesc?.contract || {},
        ).map(([chain]) => chain?.toLowerCase());
        if (
          contactChains.length > 0 &&
          !contactChains.includes(token?.chain?.toLowerCase())
        ) {
          return {
            disable: true,
            simpleReason: t('page.sendToken.noSupportTokenReason.forChain'),
            reason: t('page.sendToken.noSupportTokenReason.forChain'),
          };
        }
      }
      return {
        disable: false,
        simpleReason: '',
        reason: '',
      };
    },
    [screenState.toAddrDesc, t],
  );

  const {
    sendTokenEvents,
    formValues,
    submitForm,
    submitFormForConfirmation,
    handleFieldChange,
    handleClickMaxButton,
    onChangeSlider,
    setSlider,
    handleGasLevelChanged,
    handleIgnoreGasFeeChange,
    setReloadTxRefreshPaused,
    onBottomAreaLayout,
    scrollViewRef,
    scrollViewStyle,
    scrollToBottom,

    checkCexSupport,
    loadCurrentToken,
    refreshCurrentTokenBalance,
    handleCurrentTokenChange,

    directSignBtnRef,
    formValuesRef,
    formValuesStore,
    riskStore,
    saveCurrentFormValuesSnapshot,

    computed: { canDirectSign },
    miniSignInstance,
  } = useSendTokenForm({
    toAddress: navParams?.toAddress,
    isForMultipleAddress: isForMultipleAddress,
    disableItemCheck,
    currentAccount,
    runFetchLocalPendingTx,
  });
  markSendScreenRenderPerf(renderSeq, 'send_token_form_hook_end', {
    hasTo: !!formValues.to,
    hasMiniSignInstance: !!miniSignInstance,
    canDirectSign,
    hasCurrentAccount: !!currentAccount,
  });

  useEffect(() => {
    const session = sendScreenSessionRef.current;
    if (
      !currentAccountAddress ||
      !isFocused ||
      !session ||
      !isSendScreenSessionActive(session)
    ) {
      return;
    }

    let disposed = false;

    apiSendToken.putScreenState({ toAddrDesc: null, toAddrDescFor: '' });
    if (!isValidAddress(formValues.to)) {
      return;
    }
    markSendScreenPerf('to_addr_desc_start');
    resolveSendAddressDesc(
      getAddrDescWithCexLocalCacheSync(formValues.to),
    ).then(res => {
      if (disposed || !isSendScreenSessionActive(session)) {
        return;
      }
      markSendScreenPerf('to_addr_desc_end', {
        hasCex: !!res?.cex,
        contractChainCount: Object.keys(res?.contract || {}).length,
      });
      apiSendToken.putScreenState({
        toAddrDesc: res ?? null,
        toAddrDescFor: formValues.to.toLowerCase(),
      });
    });

    return () => {
      disposed = true;
    };
  }, [currentAccountAddress, formValues.to, isFocused]);

  const { fetchOrderedChainList } = useLoadMatteredChainBalances({
    account: currentAccount,
  });
  const initByCache = useCallback(async () => {
    const startedAt = Date.now();
    markSendScreenPerf('init_by_cache_start', {
      hasNavParams: !!navParams,
      hasCurrentAccount: !!currentAccount,
      isForMultipleAddress,
    });
    const session = sendScreenSessionRef.current;
    if (!session) return;
    const isSessionActive = () =>
      isSendScreenSessionActive(session) &&
      initialTokenCommitGuardRef.current();
    if (!isSessionActive()) return;

    const { chainItem: latestChainItem, currentToken } = getSendChainToken();
    let targetToken = getInitialSendTokenDisplaySnapshot({
      accountAddress: currentAccount?.address || '',
      params: navParams,
      fallbackToken: currentToken,
    });
    markSendScreenPerf('initial_display_token_snapshot', {
      available: !!targetToken,
    });

    if (
      navParams &&
      'safeInfo' in navParams &&
      typeof navParams.safeInfo === 'object'
    ) {
      const safeInfo = navParams.safeInfo;
      const target = findChainByID(safeInfo.chainId);
      apiSendToken.putScreenState({
        safeInfo: safeInfo,
      });

      targetToken = {
        id: target ? target?.nativeTokenAddress : currentToken.id,
        chain: target ? target?.serverId : currentToken.chain,
        ...EMPTY_TOKEN_ITEM,
      };
      target?.enum && apiSendToken.setChainEnum(target.enum);
    } else if (
      navParams &&
      'chainEnum' in navParams &&
      navParams?.chainEnum &&
      navParams?.tokenId
    ) {
      const target = findChainByEnum(navParams.chainEnum);

      targetToken = {
        chain: target ? target?.serverId : currentToken.chain,
        id: target ? navParams.tokenId : currentToken.id,
        ...EMPTY_TOKEN_ITEM,
      };
      target && apiSendToken.setChainEnum(target.enum);
    } else if (!targetToken) {
      if (currentAccount?.address) {
        const lastTokenStartedAt = Date.now();
        markSendScreenPerf('last_time_send_token_start');
        targetToken =
          (await getLastTimeSendToken(currentAccount?.address)) ?? null;
        markSendScreenPerf('last_time_send_token_end', {
          elapsedMs: Date.now() - lastTokenStartedAt,
          hasToken: !!targetToken,
          chain: targetToken?.chain,
          tokenId: targetToken?.id,
        });
        if (!isSessionActive()) return;
        if (targetToken && !findChainByServerID(targetToken.chain)) {
          targetToken = null;
        }
      }
      if (!targetToken) {
        const orderedChainStartedAt = Date.now();
        markSendScreenPerf('fetch_ordered_chain_list_start', {
          hasAddress: !!currentAccount?.address,
        });
        const { firstChain } = await fetchOrderedChainList({
          address: currentAccount?.address,
          supportChains: undefined,
        });
        markSendScreenPerf('fetch_ordered_chain_list_end', {
          elapsedMs: Date.now() - orderedChainStartedAt,
          hasFirstChain: !!firstChain,
          firstChain: firstChain?.serverId,
        });
        if (!isSessionActive()) return;
        targetToken = firstChain ? makeTokenFromChain(firstChain) : null;
      }
      if (!targetToken) {
        targetToken = currentToken;
      }
    }

    if (navParams?.toAddress && currentAccount?.address) {
      const recommendStartedAt = Date.now();
      markSendScreenPerf('recommend_token_start', {
        chain: targetToken.chain,
        tokenId: targetToken.id,
      });
      const res = await getRecommendToken({
        from: currentAccount?.address,
        to: navParams?.toAddress || '',
        tokenId: targetToken.id,
        chain: targetToken.chain,
      });
      markSendScreenPerf('recommend_token_end', {
        elapsedMs: Date.now() - recommendStartedAt,
        chain: res.chain,
        tokenId: res.tokenId,
      });
      if (!isSessionActive()) return;
      if (
        !lowcaseSame(res.chain, targetToken.chain) ||
        !lowcaseSame(res.tokenId, targetToken.id)
      ) {
        targetToken = {
          chain: res.chain,
          id: res.tokenId,
          ...EMPTY_TOKEN_ITEM,
        };
      }
    }
    if (!isSessionActive()) return;
    if (latestChainItem && targetToken.chain !== latestChainItem.serverId) {
      const target = findChainByServerID(targetToken.chain);
      if (target?.enum) {
        apiSendToken.setChainEnum(target.enum);
      }
    }
    const initialDisplayToken = getInitialDisplayToken(targetToken);
    if (initialDisplayToken) {
      markSendScreenPerf('initial_display_token_apply', {
        chain: initialDisplayToken.chain,
        tokenId: initialDisplayToken.id,
        hasSymbol: !!(
          initialDisplayToken.optimized_symbol ||
          initialDisplayToken.display_symbol ||
          initialDisplayToken.symbol
        ),
      });
      apiSendToken.putChainToken({ currentToken: initialDisplayToken });
      if (currentAccount?.address) {
        apiSendToken.markBalanceLoading({
          tokenId: targetToken.id,
          chainId: targetToken.chain,
          currentAddress: currentAccount.address,
        });
      }
      apiSendToken.putScreenState({ initialTokenIdentityReady: true });
    }

    const loadCurrentTokenStartedAt = Date.now();
    markSendScreenPerf('load_current_token_start', {
      enabled: !!currentAccount?.address,
      chain: targetToken.chain,
      tokenId: targetToken.id,
    });
    const loadedTokenPromise = currentAccount?.address
      ? loadCurrentToken(
          targetToken.id,
          targetToken.chain,
          currentAccount.address,
          false,
          isSessionActive,
        )
          .then(loadedToken => {
            markSendScreenPerf('load_current_token_end', {
              elapsedMs: Date.now() - loadCurrentTokenStartedAt,
              hasLoadedToken: !!loadedToken,
            });
            return loadedToken;
          })
          .catch(error => {
            markSendScreenPerf('load_current_token_error', {
              elapsedMs: Date.now() - loadCurrentTokenStartedAt,
              error: error instanceof Error ? error.message : String(error),
            });
            console.error('SendScreen loadCurrentToken error', error);
            return null;
          })
      : Promise.resolve(null).then(value => {
          markSendScreenPerf('load_current_token_skip', {
            elapsedMs: Date.now() - loadCurrentTokenStartedAt,
          });
          return value;
        });

    if (!initialDisplayToken) {
      void loadedTokenPromise.then(loadedToken => {
        if (loadedToken && isSessionActive()) {
          apiSendToken.putScreenState({ initialTokenIdentityReady: true });
        }
      });
    }

    await Promise.race([loadedTokenPromise, sleep(5000)]);
    markSendScreenPerf('init_by_cache_end', {
      elapsedMs: Date.now() - startedAt,
      hasInitialDisplayToken: !!initialDisplayToken,
      chain: targetToken.chain,
      tokenId: targetToken.id,
    });
  }, [
    navParams,
    currentAccount,
    fetchOrderedChainList,
    loadCurrentToken,
    isForMultipleAddress,
  ]);

  const checkIsAddressBlocked = useCallback(async (to?: string) => {
    if (!to) return;

    try {
      const startedAt = Date.now();
      markSendScreenPerf('blocked_address_check_start');
      const is_blocked = await hasBlockedAddress([to]);
      markSendScreenPerf('blocked_address_check_end', {
        elapsedMs: Date.now() - startedAt,
        isBlocked: is_blocked,
      });
      if (is_blocked) {
        apiPageStateCache.clearPageStateCache();
        setIsShowBlockedTransactionDialog(true);
      }
    } catch (e) {
      markSendScreenPerf('blocked_address_check_error', {
        error: e instanceof Error ? e.message : String(e),
      });
      console.error('checkIsAddressBlocked error', e);
    }
  }, []);

  // The receiver can also change in-screen, and an ERC-20 receiver sits in
  // calldata, where the sign-time from/to check never sees it.
  useEffect(() => {
    if (!isFocused || !isValidHexAddress(formValues.to as `0x${string}`)) {
      return;
    }
    checkIsAddressBlocked(formValues.to);
  }, [isFocused, formValues.to, checkIsAddressBlocked]);

  // Commit an already-known token identity before the first visible frame.
  // Missing metadata/recipient recommendations still follow the async path;
  // no balance, gas, or submission-readiness gate is bypassed.
  useLayoutEffect(() => {
    const loadState = initialTokenLoadRef.current;
    markSendScreenPerf('init_effect_commit', {
      inited: screenState.inited,
      hasToAddress: !!navParams?.toAddress,
      initializationStatus: loadState.status,
    });

    if (screenState.inited && isFocused) {
      const session = sendScreenSessionRef.current;
      if (!session || !isSendScreenSessionActive(session)) {
        return;
      }

      if (loadState.status !== 'idle') {
        return;
      }

      const initialAccountAddress = currentAccountAddress;
      const shouldCommit = () =>
        isSendScreenSessionActive(session) &&
        currentAccountAddressRef.current === initialAccountAddress;
      loadState.status = 'running';
      loadState.initialAccountAddress = initialAccountAddress;
      initialTokenCommitGuardRef.current = shouldCommit;
      const initializationPromise = (async () => {
        try {
          await initByCache();
        } catch (e) {
          markSendScreenPerf('init_by_cache_error', {
            error: e instanceof Error ? e.message : String(e),
          });
          console.error('SendScreen initByCache error', e);
        } finally {
          if (shouldCommit()) {
            loadState.status = 'ready';
            loadState.loadedAccountAddress = initialAccountAddress;
            apiSendToken.putScreenState({ initialTokenReady: true });
            markSendScreenPerf('initial_token_ready_set');
          } else {
            loadState.status = 'idle';
          }
          loadState.promise = null;
        }
      })();
      loadState.promise = initializationPromise;
      checkIsAddressBlocked(navParams?.toAddress);
    }
  }, [
    screenState.inited,
    isFocused,
    currentAccountAddress,
    initByCache,
    checkIsAddressBlocked,
    navParams?.toAddress,
  ]);

  useEffect(() => {
    if (!screenState.inited || !isFocused || !currentAccountAddress) {
      return;
    }

    const loadState = initialTokenLoadRef.current;
    if (
      loadState.status === 'running' &&
      loadState.initialAccountAddress === currentAccountAddress
    ) {
      return;
    }
    if (loadState.loadedAccountAddress === currentAccountAddress) {
      return;
    }

    let disposed = false;
    const refreshForCurrentAccount = async () => {
      const session = sendScreenSessionRef.current;
      if (!session || !isSendScreenSessionActive(session)) return;
      const pendingInitialization = loadState.promise;
      if (pendingInitialization) {
        await pendingInitialization;
      }

      const shouldCommit = () =>
        !disposed &&
        isSendScreenSessionActive(session) &&
        currentAccountAddressRef.current === currentAccountAddress;
      if (!shouldCommit()) {
        return;
      }

      const startedAt = Date.now();
      markSendScreenPerf('refresh_current_token_balance_start');
      try {
        await refreshCurrentTokenBalance(shouldCommit);
        if (!shouldCommit()) {
          return;
        }
        loadState.status = 'ready';
        loadState.loadedAccountAddress = currentAccountAddress;
        apiSendToken.putScreenState({
          initialTokenIdentityReady: true,
          initialTokenReady: true,
        });
        markSendScreenPerf('refresh_current_token_balance_end', {
          elapsedMs: Date.now() - startedAt,
        });
      } catch (error) {
        markSendScreenPerf('refresh_current_token_balance_error', {
          elapsedMs: Date.now() - startedAt,
          error: error instanceof Error ? error.message : String(error),
        });
        throw error;
      }
    };

    refreshForCurrentAccount().catch(error => {
      console.error('SendScreen refresh account token error', error);
    });
    return () => {
      disposed = true;
    };
  }, [
    currentAccountAddress,
    isFocused,
    refreshCurrentTokenBalance,
    screenState.inited,
  ]);

  useEffect(() => {
    markSendScreenPerf('account_ready_effect_commit', {
      hasCurrentAccount: !!currentAccount,
    });

    if (!currentAccount) {
      if (isFocused) {
        redirectBackErrorHandler(navigation);
      }
    }
  }, [currentAccount, isFocused, navigation]);

  useEffect(() => {
    if (!currentAccount) return;
    return () => {
      apiPageStateCache.clearPageStateCache();
      markSendScreenPerf('page_state_cache_clear_on_account_effect_cleanup');
    };
  }, [currentAccount]);

  useLayoutEffect(() => {
    return () => {
      const session = sendScreenSessionRef.current;
      if (session && releaseSendScreenSession(session)) {
        markSendScreenPerf('layout_cleanup_reset_screen_state');
        apiSendToken.resetScreenState();
      }
    };
  }, []);

  const { balanceNumText } = React.useMemo(() => {
    const balanceNum = new BigNumber(currentToken.raw_amount_hex_str || 0).div(
      10 ** currentToken.decimals,
    );
    const decimalPlaces =
      screenState.clickedMax || screenState.selectedGasLevel ? 8 : 4;

    return {
      balanceNumText: formatSendTokenBalanceText(balanceNum, decimalPlaces),
    };
  }, [
    currentToken.raw_amount_hex_str,
    currentToken.decimals,
    screenState.clickedMax,
    screenState.selectedGasLevel,
  ]);

  useClearMiniGasStateEffect({
    chainServerId: chainItem?.serverId || '',
  });

  const sendTokenInternalValue = useMemo(
    () => ({
      computed: {
        account: currentAccount || null,
        fromAddress: currentAccount?.address || '',
        toAccount: null,
        toAddressIsCex: false,
        whitelistEnabled: false,
        toAddressInContactBook: false,
        toAddressPositiveTips: null,
        canDirectSign,
        toAddrCex: null,

        chainItem,
        currentToken,
        currentTokenBalance: balanceNumText,
      },
      sendTokenEvents,
      scrollViewRef,
      scrollViewStyle,
      fns: {
        fetchContactAccounts: () => {},
        disableItemCheck,
      },

      directSignBtnRef,
      formValuesRef,
      formValuesStore,
      riskStore,
      callbacks: {
        handleCurrentTokenChange,
        submitForm,
        submitFormForConfirmation,
        handleFieldChange,
        checkCexSupport,
        handleClickMaxButton,
        onChangeSlider,
        setSlider,
        handleGasLevelChanged,
        handleIgnoreGasFeeChange,
        saveCurrentFormValuesSnapshot,
        setReloadTxRefreshPaused,
        onBottomAreaLayout,
        onGasInfoDebouncedLoaded: scrollToBottom,
      },
    }),
    [
      balanceNumText,
      canDirectSign,
      chainItem,
      checkCexSupport,
      currentAccount,
      currentToken,
      directSignBtnRef,
      disableItemCheck,
      formValuesRef,
      formValuesStore,
      riskStore,
      handleClickMaxButton,
      handleCurrentTokenChange,
      submitForm,
      submitFormForConfirmation,
      handleFieldChange,
      handleGasLevelChanged,
      handleIgnoreGasFeeChange,
      onBottomAreaLayout,
      onChangeSlider,
      setSlider,
      scrollToBottom,
      scrollViewRef,
      scrollViewStyle,
      saveCurrentFormValuesSnapshot,
      sendTokenEvents,
      setReloadTxRefreshPaused,
    ],
  );

  markSendScreenRenderPerf(renderSeq, 'render_end', {
    inited: screenState.inited,
    hasCurrentAccount: !!currentAccount,
    chain: chainItem?.serverId,
    tokenChain: currentToken.chain,
    tokenId: currentToken.id,
    hasTo: !!formValues.to,
  });

  return (
    <SignatureInstanceProvider instance={miniSignInstance}>
      <SendTokenInternalContextProvider value={sendTokenInternalValue}>
        <SendTokenRecipientController
          toAddressBrandName={navParams?.addressBrandName}
        />
        <SendTransferRegressionProbe />
        <SendScreenBody
          clearLocalPendingTxData={clearLocalPendingTxData}
          isForMultipleAddress={isForMultipleAddress}
          isShowBlockedTransactionDialog={isShowBlockedTransactionDialog}
          localPendingTxData={localPendingTxData}
        />
      </SendTokenInternalContextProvider>
    </SignatureInstanceProvider>
  );
}

/** @deprecated */
const ForMultipleAddress = (
  props: Omit<
    React.ComponentProps<typeof SendScreen>,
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
        ofScreen: 'MultiSend',
        sceneScreenRenderId: `${sceneCurrentAccountDepKey}-MultiSend`,
      }}>
      <SendScreen {...props} isForMultipleAddress />
    </ScreenSceneAccountProvider>
  );
};

const getStyle = createGetStyles2024(({ colors2024 }) =>
  StyleSheet.create({
    chainSection: {
      marginTop: 8,
    },
    sendScreen: {
      flexDirection: 'column',
      justifyContent: 'space-between',
      flex: 1,
      paddingTop: 4,
      position: 'relative',
      height: '100%',
    },
    mainContent: {
      paddingHorizontal: 20,
      paddingBottom: 280,
    },
    balance: {
      marginTop: 16,
    },
    screenRoot: {
      flex: 1,
    },
    buttonContainer: {
      width: '100%',
      height: 52,
    },
    button: {
      backgroundColor: colors2024['blue-default'],
    },
  }),
);
const SendScreenWithWhitelist = withWhitelistService(SendScreen);
const ForMultipleAddressWithWhitelist =
  withWhitelistService(ForMultipleAddress);

function SendScreenRouteEntry(
  props: React.ComponentProps<typeof SendScreenWithWhitelist>,
) {
  const cycleId = ensureFeatureActivation('send', 'send_route_render_fallback');
  markFeatureActivation('send', 'route-render-start', {
    cycleId,
    reason: 'send_route_render_started',
  });
  return <SendScreenWithWhitelist {...props} />;
}

function ForMultipleAddressRouteEntry(
  props: React.ComponentProps<typeof ForMultipleAddressWithWhitelist>,
) {
  const cycleId = ensureFeatureActivation(
    'send',
    'multi_send_route_render_fallback',
  );
  markFeatureActivation('send', 'route-render-start', {
    cycleId,
    reason: 'multi_send_route_render_started',
  });
  return <ForMultipleAddressWithWhitelist {...props} />;
}

export const SendScreenForMultipleAddress = ForMultipleAddressRouteEntry;

export default Object.assign(SendScreenRouteEntry, {
  ForMultipleAddress: ForMultipleAddressRouteEntry,
});
