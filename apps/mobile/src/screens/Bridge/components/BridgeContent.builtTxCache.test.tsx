import React from 'react';
import { act, fireEvent, render } from '@testing-library/react-native';
import { CHAINS_ENUM } from '@/types/chain';
import type { TokenItem, Tx } from '@rabby-wallet/rabby-api/dist/types';
import { createBridgeQuoteListStore } from '../state/quoteListStore';
import type { SelectedBridgeQuote } from '../types';

const mockBuildBridgeTx = jest.fn();
const mockBuildBridgeToken = jest.fn();
const mockBridgeToken = jest.fn();
const mockPrefetchMiniSigner = jest.fn(() => Promise.resolve());
const mockOpenDirect = jest.fn(() => Promise.resolve(['0xbridgehash']));
const mockCloseMiniSigner = jest.fn();
const mockRefresh = jest.fn();
const mockToastInfo = jest.fn();

let mockBridgeState: any;

jest.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));
jest.mock('react-native-keyboard-aware-scroll-view', () => {
  const ReactModule = require('react');
  const RNView = require('react-native').View;
  return {
    KeyboardAwareScrollView: ReactModule.forwardRef(
      ({ children }: any, _ref: any) =>
        ReactModule.createElement(RNView, null, children),
    ),
  };
});
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));
jest.mock('@/components/ScreenContainer/NormalScreenContainer', () => {
  const ReactModule = require('react');
  const RNView = require('react-native').View;
  return ({ children }: any) =>
    ReactModule.createElement(RNView, null, children);
});
jest.mock('@/hooks/theme', () => ({
  useTheme2024: () => ({
    colors2024: {
      'neutral-bg-1': '#fff',
    },
    styles: {},
  }),
}));
jest.mock('@/utils/styles', () => ({
  createGetStyles2024: () => () => ({}),
}));
jest.mock('@/components/RabbyFeePopup', () => ({
  RabbyFeePopup: () => null,
}));
jest.mock('@/components/RabbyFeePopup/CompareFee', () => ({
  CompareFee: () => null,
}));
jest.mock('../hooks', () => ({
  useQuoteVisible: () => false,
  useRefreshId: () => 0,
  useSetQuoteVisible: () => jest.fn(),
  useSetRefreshId: () => mockRefresh,
}));
jest.mock('@/screens/Swap/components/TwoStepApproveModal', () => ({
  TwpStepApproveModal: () => null,
}));
jest.mock('./BridgeQuotes', () => ({
  QuoteList: () => null,
}));
jest.mock('@/hooks/storeActivity/useRenderActivityProbe', () => ({
  useRenderActivityProbe: () => undefined,
}));
jest.mock('@/core/request', () => ({
  openapi: {},
}));
jest.mock('p-retry', () => ({
  __esModule: true,
  default: (fn: () => unknown) => fn(),
  AbortError: Error,
}));
jest.mock('../hooks/bridge', () => ({
  bridgeToken: (...args: any[]) => mockBridgeToken(...args),
  buildBridgeToken: (...args: any[]) => mockBuildBridgeToken(...args),
}));
jest.mock('@/components2024/Toast', () => ({
  toast: { info: (...args: any[]) => mockToastInfo(...args) },
}));
jest.mock('@/components/KeyboardAccessory', () => ({
  KeyboardAccessoryOverlay: () => null,
  useBlurKeyboardAccessoryOnRouteBlur: () => undefined,
  useKeyboardAccessoryInset: () => 0,
}));
jest.mock('@/screens/SwapBridge/hooks/useAmountSliderPreview', () => ({
  useAmountSliderInput: () => ({}),
}));
jest.mock('./BridgeToken', () => () => null);
jest.mock('./BridgeSwitchBtn', () => () => null);
jest.mock('@/utils/chain', () => ({
  findChainByEnum: (chain: string) =>
    chain === 'ARBITRUM'
      ? {
          id: 42161,
          enum: 'ARBITRUM',
          serverId: 'arb',
          nativeTokenAddress: 'arb',
        }
      : { id: 1, enum: 'ETH', serverId: 'eth', nativeTokenAddress: 'eth' },
  findChainByServerID: (serverId: string) =>
    serverId === 'arb'
      ? {
          id: 42161,
          enum: 'ARBITRUM',
          serverId: 'arb',
          nativeTokenAddress: 'arb',
        }
      : { id: 1, enum: 'ETH', serverId: 'eth', nativeTokenAddress: 'eth' },
}));
jest.mock('./BridgeShowMore', () => () => null);
jest.mock('../hooks/token', () => ({
  useBridge: () => mockBridgeState,
}));
jest.mock('@/screens/Swap/hooks/fee', () => ({
  SWAP_FEE_RATE: { FREE: '0', HALF: '0.00125' },
}));
jest.mock('@/components2024/Button', () => {
  const ReactModule = require('react');
  const { Pressable: RNPressable } = require('react-native');
  return {
    Button: ({ onPress, disabled, title }: any) =>
      ReactModule.createElement(RNPressable, {
        testID: 'bridge-fallback-btn',
        onPress: disabled ? undefined : onPress,
        accessibilityLabel: title,
      }),
  };
});
jest.mock('@/databases/hooks/token', () => ({
  useSwitchSceneAccountOnSelectedTokenWithOwner: () => ({
    switchAccountOnSelectedToken: jest.fn(),
  }),
}));
jest.mock('@/components/ExternalSwapBridgeDappPopup/hook', () => ({
  useExternalSwapBridgeDapps: () => ({
    isSupportedChain: true,
    data: [],
    openTab: jest.fn(),
  }),
}));
jest.mock('@/components/ExternalSwapBridgeDappPopup', () => ({
  ExternalSwapBridgeDappTips: () => null,
  SwapBridgeDappPopup: () => null,
}));
jest.mock('@/components', () => ({
  Tip: ({ children }: any) => children,
}));
jest.mock('@/hooks/accountsSwitcher', () => ({
  useSceneAccountInfo: () => ({
    finalSceneCurrentAccount: {
      address: '0x1111111111111111111111111111111111111111',
      type: 'HD Key Tree',
    },
  }),
}));
jest.mock('@/utils/account', () => ({
  isAccountSupportMiniApproval: () => true,
}));
jest.mock('./PendingTxItem', () => ({
  BridgePendingTxItem: () => null,
}));
jest.mock('@/core/serviceApi/transactionHistory', () => ({
  transactionHistoryServiceApi: {
    addBridgeTxHistory: jest.fn(() => Promise.resolve()),
  },
}));
jest.mock('@/components2024/DirectSignBtn', () => {
  const ReactModule = require('react');
  const { Pressable: RNPressable } = require('react-native');
  return {
    DirectSignBtn: ReactModule.forwardRef(
      ({ onFinished, disabled }: any, ref: any) => {
        ReactModule.useImperativeHandle(ref, () => ({
          isAuthInProgress: () => false,
        }));
        return ReactModule.createElement(RNPressable, {
          testID: 'bridge-direct-sign-btn',
          onPress: disabled ? undefined : onFinished,
        });
      },
    ),
  };
});
jest.mock('@/hooks/useSigner', () => ({
  useMiniSigner: () => ({
    prefetch: mockPrefetchMiniSigner,
    openDirect: mockOpenDirect,
    close: mockCloseMiniSigner,
    instance: {},
  }),
}));
jest.mock('@/components2024/MiniSignV2/state/SignatureManager', () => ({
  MINI_SIGN_ERROR: {
    USER_CANCELLED: 'USER_CANCELLED',
    GAS_FEE_TOO_HIGH: 'GAS_FEE_TOO_HIGH',
    CANT_PROCESS: 'CANT_PROCESS',
  },
}));
jest.mock('@/components2024/MiniSignV2/state/SignatureInstanceContext', () => ({
  SignatureInstanceProvider: ({ children }: any) => children,
}));
jest.mock('@/components2024/MiniSignV2/state/useSignatureStore', () => ({
  useSignatureStoreOf: (_instance: any, selector: (state: any) => unknown) =>
    selector({}),
}));
jest.mock('@/components2024/MiniSignV2/state/signatureGuardFlags', () => ({
  canProcessSignature: () => true,
  isSignatureGasFeeTooHigh: () => false,
  selectSignatureGuardFlags: () => ({}),
}));
jest.mock('@/components2024/MiniSignV2/domain/ctx', () => ({
  buildFingerprint: (txs: Tx[]) => JSON.stringify(txs),
}));
jest.mock('../../SwapBridge/quoteConfirmation', () => ({
  ...jest.requireActual('../../SwapBridge/quoteConfirmation'),
  selectQuoteSignBlock: () => undefined,
}));
jest.mock('../../SwapBridge/QuoteEntry', () => ({
  QuoteEntry: () => null,
}));
jest.mock('../../SwapBridge/QuoteDetailSheet', () => ({
  QuoteDetailSheet: ({ renderFooter, children }: any) => {
    const ReactModule = require('react');
    const RNView = require('react-native').View;
    return ReactModule.createElement(
      RNView,
      null,
      children,
      renderFooter?.({ inSheet: false, active: true }),
    );
  },
  useQuoteActionRef: () => jest.fn(),
  useQuoteDetailSheet: () => ({ visible: false, open: jest.fn() }),
}));
jest.mock('@/components/Token/MarketClosedTip', () => ({
  MarketClosedTip: () => null,
}));
jest.mock('@/hooks/appSettings', () => ({
  storeApiExpSettingData: {
    getShouldBlockSubmitIfFormChangedOnAuth: () => false,
  },
}));
jest.mock('@rabby-wallet/rabby-bridge', () => ({
  buildTx: (...args: any[]) => mockBuildBridgeTx(...args),
}));
jest.mock('@/core/bridgeSdkReport', () => ({
  reportBridgeSdkError: jest.fn(),
  reportBridgeSdkException: jest.fn(),
  shouldStopBridgeBuildRetry: () => false,
}));
jest.mock('@/hooks/useMiniSignerEffectPause', () => ({
  useMiniSignerEffectPause: () => () => false,
}));
jest.mock('@/screens/SwapBridge/diagnostics/activation', () => ({
  BridgeActivationDataProbe: () => null,
}));
jest.mock('@/screens/SwapBridge/diagnostics/useBridgeFundedRegression', () => ({
  useBridgeRegressionAmount: () => false,
  useBridgeRegressionContext: () => ({}),
  useBridgeRegressionQuote: () => undefined,
}));

const { BridgeContent } =
  require('./BridgeContent') as typeof import('./BridgeContent');

const FROM_TOKEN = {
  id: '0xfrom',
  chain: 'eth',
  symbol: 'USDC',
  decimals: 6,
  price: 1,
  amount: 100,
  raw_amount_hex_str: '0x5f5e100',
  logo_url: '',
} as unknown as TokenItem;

const TO_TOKEN = {
  id: '0xto',
  chain: 'arb',
  symbol: 'USDC',
  decimals: 6,
  price: 1,
  amount: 0,
  raw_amount_hex_str: '0x0',
  logo_url: '',
} as unknown as TokenItem;

function makeBridgeQuote(
  aggregatorId: string,
  bridgeId: string,
  toTokenAmount: string,
  toTokenRawAmount: string,
): SelectedBridgeQuote {
  return {
    aggregator: {
      id: aggregatorId,
      name: aggregatorId,
      logo_url: '',
    },
    bridge_id: bridgeId,
    approve_contract_id: '0xspender',
    to_token_amount: toTokenAmount,
    to_token_raw_amount: toTokenRawAmount,
    shouldApproveToken: false,
    shouldTwoStepApprove: false,
    duration: 60,
    rabby_fee: { usd_value: 0 },
    quote_key: { id: bridgeId },
  } as unknown as SelectedBridgeQuote;
}

async function flushMicrotasks(steps = 8) {
  for (let i = 0; i < steps; i += 1) {
    await Promise.resolve();
  }
}

describe('BridgeContent built tx cache consistency', () => {
  beforeEach(() => {
    jest.useFakeTimers();
    jest.clearAllMocks();
    mockBuildBridgeTx.mockReset();
    mockBuildBridgeToken.mockReset();
    mockBridgeToken.mockReset();
    mockPrefetchMiniSigner.mockReset().mockResolvedValue(undefined);
    mockOpenDirect.mockReset().mockResolvedValue(['0xbridgehash']);
    mockToastInfo.mockReset();
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it('does not reuse stale quote A txs when quote B buildBridgeToken returns empty array in the same round', async () => {
    const quoteListStore = createBridgeQuoteListStore();
    const quoteA = makeBridgeQuote('aggA', 'bridgeA', '10', '10000000');
    const quoteB = makeBridgeQuote('aggB', 'bridgeB', '10.5', '10500000');
    const rawTxA = { to: '0xbridge', value: '0x0', data: '0xaaaa', chainId: 1 };
    const rawTxB = { to: '0xbridge', value: '0x0', data: '0xbbbb', chainId: 1 };
    const txA = { ...rawTxA } as Tx;
    const txB = { ...rawTxB } as Tx;

    let sliderBlocked = false;
    quoteListStore.setState({
      quoteList: [quoteA],
      quoteLoading: false,
      pending: true,
      bestQuoteId: { aggregatorId: 'aggA', bridgeId: 'bridgeA' },
      countdown: null,
    });

    mockBridgeState = {
      fromChain: CHAINS_ENUM.ETH,
      fromToken: FROM_TOKEN,
      setFromToken: jest.fn(),
      switchFromChain: jest.fn(),
      toChain: CHAINS_ENUM.ARBITRUM,
      toToken: TO_TOKEN,
      setToToken: jest.fn(),
      switchToChain: jest.fn(),
      switchToken: jest.fn(),
      amount: '10',
      handleAmountChange: jest.fn(),
      feeRate: '0',
      feeTier: 'default',
      inSufficient: false,
      openQuotesList: jest.fn(),
      quoteRequestId: 1,
      quoteListStore,
      setQuotesList: jest.fn(),
      selectedBridgeQuote: quoteA,
      setSelectedBridgeQuote: jest.fn(),
      slippage: '0.5',
      slippageState: '0.5',
      setSlippage: jest.fn(),
      isSlippageHigh: false,
      isSlippageLow: false,
      autoSlippage: false,
      isCustomSlippage: false,
      setAutoSlippage: jest.fn(),
      setIsCustomSlippage: jest.fn(),
      clearExpiredTimer: jest.fn(),
      setAutoQuoteRefreshPaused: jest.fn(),
      setReloadTxRefreshPaused: jest.fn(),
      gasList: [],
      passGasPrice: false,
      payTokenIsNativeToken: false,
      quoteBlockedByClosedMarket: false,
      amountSlider: { percent: 0, pending: false },
      dragging: false,
      isQuoteBlockedBySlider: () => sliderBlocked,
    };

    mockBuildBridgeTx.mockResolvedValueOnce(rawTxA);
    mockBuildBridgeToken.mockResolvedValueOnce([txA]);

    const view = render(<BridgeContent sceneActive tabSelected />);

    // 1. Quote A completes early auto pre-exec -> buildTxStore holds [txA].
    await act(async () => {
      jest.advanceTimersByTime(500);
      await flushMicrotasks();
    });
    expect(mockBuildBridgeToken).toHaveBeenCalledTimes(1);
    expect(mockPrefetchMiniSigner).toHaveBeenCalledWith(
      expect.objectContaining({ txs: [txA] }),
    );
    mockPrefetchMiniSigner.mockClear();

    // 2. Better quote B arrives in the same unfinished round (early already ran,
    //    so scheduleBridgeAutoPreExec exits without clearing buildTxStore).
    mockBridgeState = {
      ...mockBridgeState,
      selectedBridgeQuote: quoteB,
    };
    act(() => {
      quoteListStore.setState({
        quoteList: [quoteA, quoteB],
        bestQuoteId: { aggregatorId: 'aggB', bridgeId: 'bridgeB' },
      });
      view.rerender(<BridgeContent sceneActive tabSelected />);
    });

    // 3. User taps confirm for B, but buildBridgeToken catches and returns [].
    //    Block fallback gotoBridge when handleBridge reports "please retry"
    //    (after buildTxs has already finished) so cache stays intact.
    mockBuildBridgeTx.mockResolvedValueOnce(rawTxB);
    mockBuildBridgeToken.mockResolvedValueOnce([]);
    mockToastInfo.mockImplementationOnce(() => {
      sliderBlocked = true;
    });
    mockBridgeToken.mockImplementationOnce(() => {
      throw new Error('should not fall back to bridgeToken when slider blocks');
    });

    await act(async () => {
      fireEvent.press(view.getByTestId('bridge-direct-sign-btn'));
      await flushMicrotasks();
    });

    // 4. Re-enable submission and confirm again for B.
    //    If builtBridgeTxsKeyRef had been corrupted to keyB while buildTxStore
    //    still held [txA], handleBridge would mistakenly sign [txA].
    sliderBlocked = false;
    mockBuildBridgeTx.mockResolvedValueOnce(rawTxB);
    mockBuildBridgeToken.mockResolvedValueOnce([txB]);

    await act(async () => {
      fireEvent.press(view.getByTestId('bridge-direct-sign-btn'));
      await flushMicrotasks();
    });

    expect(mockOpenDirect).toHaveBeenCalledTimes(1);
    expect(mockOpenDirect).toHaveBeenCalledWith(
      expect.objectContaining({ txs: [txB] }),
      expect.any(Function),
    );
    expect(mockPrefetchMiniSigner).not.toHaveBeenCalledWith(
      expect.objectContaining({ txs: [txA] }),
    );
  });

  it('does not corrupt builtBridgeTxsKeyRef when build finishes after scene becomes inactive', async () => {
    const quoteListStore = createBridgeQuoteListStore();
    const quoteA = makeBridgeQuote('aggA', 'bridgeA', '10', '10000000');
    const quoteB = makeBridgeQuote('aggB', 'bridgeB', '10.5', '10500000');
    const rawTxA = { to: '0xbridge', value: '0x0', data: '0xaaaa', chainId: 1 };
    const rawTxB = { to: '0xbridge', value: '0x0', data: '0xbbbb', chainId: 1 };
    const txA = { ...rawTxA } as Tx;
    const txB = { ...rawTxB } as Tx;

    quoteListStore.setState({
      quoteList: [quoteA],
      quoteLoading: false,
      pending: true,
      bestQuoteId: { aggregatorId: 'aggA', bridgeId: 'bridgeA' },
      countdown: null,
    });

    mockBridgeState = {
      fromChain: CHAINS_ENUM.ETH,
      fromToken: FROM_TOKEN,
      setFromToken: jest.fn(),
      switchFromChain: jest.fn(),
      toChain: CHAINS_ENUM.ARBITRUM,
      toToken: TO_TOKEN,
      setToToken: jest.fn(),
      switchToChain: jest.fn(),
      switchToken: jest.fn(),
      amount: '10',
      handleAmountChange: jest.fn(),
      feeRate: '0',
      feeTier: 'default',
      inSufficient: false,
      openQuotesList: jest.fn(),
      quoteRequestId: 1,
      quoteListStore,
      setQuotesList: jest.fn(),
      selectedBridgeQuote: quoteA,
      setSelectedBridgeQuote: jest.fn(),
      slippage: '0.5',
      slippageState: '0.5',
      setSlippage: jest.fn(),
      isSlippageHigh: false,
      isSlippageLow: false,
      autoSlippage: false,
      isCustomSlippage: false,
      setAutoSlippage: jest.fn(),
      setIsCustomSlippage: jest.fn(),
      clearExpiredTimer: jest.fn(),
      setAutoQuoteRefreshPaused: jest.fn(),
      setReloadTxRefreshPaused: jest.fn(),
      gasList: [],
      passGasPrice: false,
      payTokenIsNativeToken: false,
      quoteBlockedByClosedMarket: false,
      amountSlider: { percent: 0, pending: false },
      dragging: false,
      isQuoteBlockedBySlider: () => false,
    };

    mockBuildBridgeTx.mockResolvedValueOnce(rawTxA);
    mockBuildBridgeToken.mockResolvedValueOnce([txA]);

    const view = render(<BridgeContent sceneActive tabSelected />);

    await act(async () => {
      jest.advanceTimersByTime(500);
      await flushMicrotasks();
    });
    expect(mockPrefetchMiniSigner).toHaveBeenCalledWith(
      expect.objectContaining({ txs: [txA] }),
    );
    mockPrefetchMiniSigner.mockClear();

    // Switch to quote B in the same unfinished round.
    mockBridgeState = {
      ...mockBridgeState,
      selectedBridgeQuote: quoteB,
    };
    act(() => {
      quoteListStore.setState({
        quoteList: [quoteA, quoteB],
        bestQuoteId: { aggregatorId: 'aggB', bridgeId: 'bridgeB' },
      });
      view.rerender(<BridgeContent sceneActive tabSelected />);
    });

    // Start building B, become inactive before buildBridgeToken resolves.
    let resolveBuildB!: (txs: Tx[]) => void;
    mockBuildBridgeTx.mockResolvedValueOnce(rawTxB);
    mockBuildBridgeToken.mockImplementationOnce(
      () =>
        new Promise<Tx[]>(resolve => {
          resolveBuildB = resolve;
        }),
    );

    await act(async () => {
      fireEvent.press(view.getByTestId('bridge-direct-sign-btn'));
      await flushMicrotasks();
    });

    act(() => {
      view.rerender(<BridgeContent sceneActive={false} tabSelected={false} />);
    });

    await act(async () => {
      resolveBuildB([txB]);
      await flushMicrotasks();
    });

    // Return to active scene and confirm B again -> must rebuild B, not reuse [txA].
    act(() => {
      view.rerender(<BridgeContent sceneActive tabSelected />);
    });

    mockBuildBridgeTx.mockResolvedValueOnce(rawTxB);
    mockBuildBridgeToken.mockResolvedValueOnce([txB]);

    await act(async () => {
      fireEvent.press(view.getByTestId('bridge-direct-sign-btn'));
      await flushMicrotasks();
    });

    expect(mockOpenDirect).toHaveBeenCalledTimes(1);
    expect(mockOpenDirect).toHaveBeenCalledWith(
      expect.objectContaining({ txs: [txB] }),
      expect.any(Function),
    );
  });
});
