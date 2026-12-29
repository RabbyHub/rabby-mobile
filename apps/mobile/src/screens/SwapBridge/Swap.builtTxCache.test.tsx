import React from 'react';
import { act, fireEvent, render } from '@testing-library/react-native';
import { CHAINS_ENUM } from '@/types/chain';
import type { TokenItem, Tx } from '@rabby-wallet/rabby-api/dist/types';
import { createSwapQuoteUiStore } from '../Swap/hooks/quoteUiStore';
import type { QuoteProvider } from '../Swap/hooks/quote';

jest.mock('@rabby-wallet/rabby-swap', () => ({
  DEX_ENUM: {
    ONEINCH: '1inch',
    PARASWAP: 'ParaSwap',
    WRAPTOKEN: 'WrapToken',
  },
  DEX_SPENDER_WHITELIST: {
    '1inch': { ETH: '0xspender1' },
    ParaSwap: { ETH: '0xspender2' },
  },
}));
jest.mock('@/constant/swap', () => ({
  DEX_WITH_WRAP: {
    '1inch': { name: '1inch', logo: '' },
    ParaSwap: { name: 'ParaSwap', logo: '' },
  },
  getChainDefaultToken: () => ({ id: 'eth', chain: 'eth' }),
}));

const mockBuildDexSwap = jest.fn();
const mockDexSwap = jest.fn();
const mockPrefetchMiniSigner = jest.fn(() => Promise.resolve());
const mockOpenDirect = jest.fn(() => Promise.resolve(['0xhash']));
const mockCloseMiniSigner = jest.fn();
const mockRefresh = jest.fn();
const mockToastInfo = jest.fn();

let mockTokenPairState: any;

jest.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));
jest.mock('jotai', () => ({
  ...jest.requireActual('jotai'),
  useSetAtom: () => mockRefresh,
}));
jest.mock('@react-navigation/native', () => ({
  useRoute: () => ({ params: undefined }),
  useNavigation: () => ({ setParams: jest.fn() }),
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
jest.mock('@/screens/SwapBridge/hooks/useAmountSliderPreview', () => ({
  useAmountSliderInput: () => ({}),
}));
jest.mock('@/components/KeyboardAccessory', () => ({
  KeyboardAccessoryOverlay: () => null,
  useBlurKeyboardAccessoryOnRouteBlur: () => undefined,
  useKeyboardAccessoryInset: () => 0,
}));
jest.mock('@/components/RabbyFeePopup', () => ({
  RabbyFeePopup: () => null,
}));
jest.mock('@/components/RabbyFeePopup/CompareFee', () => ({
  CompareFee: () => null,
}));
jest.mock('@/components2024/ScreenContainer/NormalScreenContainer', () => {
  const ReactModule = require('react');
  const RNView = require('react-native').View;
  return ({ children }: any) =>
    ReactModule.createElement(RNView, null, children);
});
jest.mock('@/core/serviceApi/transactionHistory', () => ({
  transactionHistoryServiceApi: {
    addSwapTxHistory: jest.fn(() => Promise.resolve()),
    addApproveSwapTokenTxHistory: jest.fn(() => Promise.resolve()),
  },
}));
jest.mock('@/hooks/theme', () => ({
  useTheme2024: () => ({
    colors2024: {
      'neutral-body': '#000',
      'neutral-bg-2': '#fff',
      'neutral-line': '#eee',
    },
    styles: {},
  }),
}));
jest.mock('@/utils/styles', () => ({
  createGetStyles2024: () => () => ({}),
}));
jest.mock('@/utils/chain', () => ({
  findChainByEnum: () => ({
    id: 1,
    enum: 'ETH',
    serverId: 'eth',
    nativeTokenAddress: 'eth',
  }),
  findChainByServerID: () => ({
    id: 1,
    enum: 'ETH',
    serverId: 'eth',
    nativeTokenAddress: 'eth',
  }),
}));
jest.mock('../Send/components/ChainInfo2024', () => ({
  ChainInfo2024: () => null,
}));
jest.mock('../Swap/components/LowCreditModal', () => ({
  LowCreditModal: () => null,
}));
jest.mock('../Swap/components/Quotes', () => ({
  QuoteList: () => null,
  Quotes: () => null,
}));
jest.mock('../Swap/components/TwoStepApproveModal', () => ({
  TwpStepApproveModal: () => null,
}));
jest.mock('../Swap/hooks', () => {
  const renderMod = jest.requireActual('../Swap/hooks/render');
  return {
    useDetectLoss: () => false,
    useSlippageStore: () => ({
      autoSlippage: false,
      isCustomSlippage: false,
      setAutoSlippage: jest.fn(),
      setIsCustomSlippage: jest.fn(),
    }),
    useSwapScreenRenderState: renderMod.useSwapScreenRenderState,
    useTokenPair: () => mockTokenPairState,
    isMEVProtectionSupported: renderMod.isMEVProtectionSupported,
    SWAP_FEE_RATE: { FREE: '0', HALF: '0.00125' },
  };
});
jest.mock('../Swap/hooks/atom', () => ({
  refreshIdAtom: {},
  useRabbyFeeVisible: () => [
    { visible: false, compareVisible: false },
    jest.fn(),
  ],
}));
jest.mock('../Swap/hooks/swap', () => ({
  buildDexSwap: (...args: any[]) => mockBuildDexSwap(...args),
  dexSwap: (...args: any[]) => mockDexSwap(...args),
}));
jest.mock('../Swap/swapServiceDependencies', () => ({
  useSwapService: () => ({
    getSwapPreferMEVGuarded: () => false,
    setSwapPreferMEVGuarded: jest.fn(),
  }),
}));
jest.mock('@/components2024/Button', () => {
  const ReactModule = require('react');
  const { Pressable: RNPressable } = require('react-native');
  return {
    Button: ({ onPress, disabled, title }: any) =>
      ReactModule.createElement(RNPressable, {
        testID: 'fallback-btn',
        onPress: disabled ? undefined : onPress,
        accessibilityLabel: title,
      }),
  };
});
jest.mock('@/hooks/accountsSwitcher', () => {
  return {
    ScreenSceneAccountProvider: ({ children }: any) => children,
    useSceneAccountInfo: () => ({
      finalSceneCurrentAccount: {
        address: '0x1111111111111111111111111111111111111111',
        type: 'HD Key Tree',
      },
      sceneCurrentAccountDepKey: 'acc-1',
    }),
  };
});
jest.mock('@/hooks/useAppLayout', () => ({
  useSafeSizes: () => ({ safeOffBottom: 0 }),
}));
jest.mock('@/hooks/storeActivity/useRenderActivityProbe', () => ({
  useRenderActivityProbe: () => undefined,
}));
jest.mock('../Swap/components/SwapPendingTransactionsController', () => {
  const ReactModule = require('react');
  return {
    SwapPendingTransactionsController: ReactModule.forwardRef(() => null),
  };
});
jest.mock('../Swap/components/Token', () => ({
  SwapTokenItem: () => null,
}));
jest.mock('../Bridge/components/BridgeSwitchBtn', () => () => null);
jest.mock('./QuoteEntry', () => ({
  QuoteEntry: () => null,
}));
jest.mock('./QuoteDetailSheet', () => ({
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
jest.mock('../Bridge/components/BridgeShowMore', () => () => null);
jest.mock('../Swap/hooks/recent', () => ({
  useSwapRecentToTokens: () => [[], jest.fn()],
}));
jest.mock('@/databases/hooks/token', () => ({
  useSwitchSceneAccountOnSelectedTokenWithOwner: () => ({
    switchAccountOnSelectedToken: jest.fn(),
  }),
}));
jest.mock('@/components/ExternalSwapBridgeDappPopup', () => ({
  ExternalSwapBridgeDappTips: () => null,
  SwapBridgeDappPopup: () => null,
}));
jest.mock('@/components/ExternalSwapBridgeDappPopup/hook', () => ({
  useExternalSwapBridgeDapps: () => ({
    isSupportedChain: true,
    data: [],
    openTab: jest.fn(),
  }),
}));
jest.mock('@/components', () => ({
  Tip: ({ children }: any) => children,
}));
jest.mock('@/hooks/useSigner', () => ({
  useMiniSigner: () => ({
    prefetch: mockPrefetchMiniSigner,
    openDirect: mockOpenDirect,
    close: mockCloseMiniSigner,
    instance: {},
  }),
}));
jest.mock('@/devtools/bizMock/useBizMockAction', () => ({
  useBizMockAction: () => undefined,
}));
jest.mock('@/constant', () => ({
  isNonPublicProductionEnv: false,
}));
jest.mock('@/devtools/bizMock/tokenBalanceOverrides', () => ({
  clearBizMockTokenBalances: jest.fn(),
  setBizMockTokenBalance: jest.fn(),
}));
jest.mock('@/devtools/bizMock/screenSnapshots', () => ({
  clearBizMockScreenSnapshot: jest.fn(),
  setBizMockScreenSnapshot: jest.fn(),
}));
jest.mock('@/utils/account', () => ({
  isAccountSupportMiniApproval: () => true,
}));
jest.mock('../Swap/components/PendingTxItem', () => ({
  ApprovePendingTxItem: () => null,
}));
jest.mock('@/components2024/Toast', () => ({
  toast: { info: (...args: any[]) => mockToastInfo(...args) },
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
          testID: 'direct-sign-btn',
          onPress: disabled ? undefined : onFinished,
        });
      },
    ),
  };
});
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
  useSignatureStoreOf: (_instance: any, selector: Function) => selector({}),
}));
jest.mock('@/components2024/MiniSignV2/state/signatureGuardFlags', () => ({
  canProcessSignature: () => true,
  isSignatureGasFeeTooHigh: () => false,
  selectSignatureGuardFlags: () => ({}),
}));
jest.mock('@/components2024/MiniSignV2/domain/ctx', () => ({
  buildFingerprint: (txs: Tx[]) => JSON.stringify(txs),
}));
jest.mock('./quoteConfirmation', () => ({
  ...jest.requireActual('./quoteConfirmation'),
  selectQuoteSignBlock: () => undefined,
}));
jest.mock('@/components/Token/MarketClosedTip', () => ({
  MarketClosedTip: () => null,
}));
jest.mock('@/hooks/appSettings', () => ({
  storeApiExpSettingData: {
    getShouldBlockSubmitIfFormChangedOnAuth: () => false,
  },
}));
jest.mock('@/hooks/useMiniSignerEffectPause', () => ({
  useMiniSignerEffectPause: () => () => false,
}));
jest.mock('@/assets/icons/common/arrow-down-cc.svg', () => () => null);
jest.mock('./diagnostics/activation', () => ({
  SwapActivationDataProbe: () => null,
}));
jest.mock('./diagnostics/useSwapFundedRegression', () => ({
  useSwapFundedRegression: () => ({ reportBroadcastSuccess: jest.fn() }),
}));

const Swap = require('./Swap').default as typeof import('./Swap').default;

const PAY_TOKEN = {
  id: '0xpay',
  chain: 'eth',
  symbol: 'ETH',
  decimals: 18,
  price: 2000,
  amount: 2,
  raw_amount_hex_str: '0x1bc16d674ec80000',
  logo_url: '',
} as unknown as TokenItem;

const RECEIVE_TOKEN = {
  id: '0xrecv',
  chain: 'eth',
  symbol: 'USDC',
  decimals: 6,
  price: 1,
  amount: 0,
  raw_amount_hex_str: '0x0',
  logo_url: '',
} as unknown as TokenItem;

function makeProvider(
  name: string,
  data: string,
  toTokenAmount: string,
): QuoteProvider {
  return {
    name,
    actualReceiveAmount: toTokenAmount,
    shouldApproveToken: false,
    shouldTwoStepApprove: false,
    quote: {
      fromTokenAmount: '1000000000000000000',
      toTokenAmount,
      toTokenDecimals: 6,
      tx: {
        from: '0x1111111111111111111111111111111111111111',
        to: '0xrouter',
        value: '0',
        data,
      },
    },
  } as unknown as QuoteProvider;
}

describe('Swap built tx cache consistency', () => {
  beforeEach(() => {
    jest.useFakeTimers();
    jest.clearAllMocks();
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it('does not reuse stale quote A txs when quote B build returns undefined in the same round', async () => {
    const quoteUiStore = createSwapQuoteUiStore();
    const providerA = makeProvider('1inch', '0xaaaa', '1000000');
    const providerB = makeProvider('ParaSwap', '0xbbbb', '1050000');
    const txA = {
      to: '0xrouter',
      data: '0xaaaa',
      value: '0x0',
      chainId: 1,
    } as Tx;
    const txB = {
      to: '0xrouter',
      data: '0xbbbb',
      value: '0x0',
      chainId: 1,
    } as Tx;

    let sliderBlocked = false;
    quoteUiStore.setState({
      quoteLoading: false,
      quoteRequestFinished: false,
      bestQuoteDex: '1inch',
      quoteList: [],
      countdown: null,
    });

    mockTokenPairState = {
      chain: CHAINS_ENUM.ETH,
      markExplicitSwapSelection: jest.fn(),
      switchChain: jest.fn(),
      switchSwapAgain: jest.fn(),
      payToken: PAY_TOKEN,
      setPayToken: jest.fn(),
      receiveToken: RECEIVE_TOKEN,
      setReceiveToken: jest.fn(),
      exchangeToken: jest.fn(),
      handleAmountChange: jest.fn(),
      payAmount: '1',
      isWrapToken: false,
      inSufficient: false,
      slippageState: '0.5',
      slippage: '0.5',
      setSlippage: jest.fn(),
      payTokenIsNativeToken: false,
      isSlippageHigh: false,
      isSlippageLow: false,
      feeRate: '0',
      feeTier: 'default',
      openQuotesList: jest.fn(),
      closeQuotesList: jest.fn(),
      quotesListVisible: false,
      quoteUiStore,
      quoteRequestId: 1,
      currentProvider: providerA,
      setActiveProvider: jest.fn(),
      slippageValidInfo: { is_valid: true },
      gasList: [],
      passGasPrice: false,
      amountSlider: { percent: 0, pending: false },
      isQuoteBlockedBySlider: () => sliderBlocked,
      lowCreditToken: undefined,
      lowCreditVisible: false,
      setLowCreditToken: jest.fn(),
      setLowCreditVisible: jest.fn(),
      swapUseSlider: false,
      clearExpiredTimer: jest.fn(),
      setAutoQuoteRefreshPaused: jest.fn(),
      setReloadTxRefreshPaused: jest.fn(),
      quoteBlockedByClosedMarket: false,
      autoSuggestSlippage: '0.5',
    };

    mockBuildDexSwap.mockResolvedValueOnce([txA]);

    const view = render(<Swap sceneActive tabSelected />);

    // 1. Quote A completes early auto pre-exec -> txsRef holds [txA].
    await act(async () => {
      jest.advanceTimersByTime(500);
      await Promise.resolve();
    });
    expect(mockBuildDexSwap).toHaveBeenCalledTimes(1);
    expect(mockPrefetchMiniSigner).toHaveBeenCalledWith(
      expect.objectContaining({ txs: [txA] }),
    );
    mockPrefetchMiniSigner.mockClear();

    // 2. Better quote B arrives in the same unfinished round (early already ran,
    //    so scheduleSwapAutoPreExec exits early without clearing txsRef).
    mockTokenPairState = {
      ...mockTokenPairState,
      currentProvider: providerB,
    };
    act(() => {
      quoteUiStore.setState({ bestQuoteDex: 'ParaSwap' });
      view.rerender(<Swap sceneActive tabSelected />);
    });

    // 3. User taps confirm for B, but buildDexSwap returns undefined (swallowed error).
    //    Block fallback gotoSwap when handleSwap reports "please retry"
    //    (after buildSwapTxs has already finished) so cache stays intact.
    mockBuildDexSwap.mockResolvedValueOnce(undefined);
    mockToastInfo.mockImplementationOnce(() => {
      sliderBlocked = true;
    });
    mockDexSwap.mockImplementationOnce(() => {
      throw new Error('should not fall back to dexSwap when slider blocks');
    });

    await act(async () => {
      fireEvent.press(view.getByTestId('direct-sign-btn'));
      await Promise.resolve();
      await Promise.resolve();
      await Promise.resolve();
      await Promise.resolve();
    });

    // 4. Re-enable submission and confirm again for B.
    //    If builtSwapTxsKeyRef had been corrupted to keyB while txsRef still held txA,
    //    handleSwap would mistakenly sign [txA] without rebuilding B.
    sliderBlocked = false;
    mockBuildDexSwap.mockResolvedValueOnce([txB]);

    await act(async () => {
      fireEvent.press(view.getByTestId('direct-sign-btn'));
      await Promise.resolve();
      await Promise.resolve();
    });

    expect(mockOpenDirect).toHaveBeenCalledTimes(1);
    expect(mockOpenDirect).toHaveBeenCalledWith(
      expect.objectContaining({ txs: [txB] }),
    );
    expect(mockPrefetchMiniSigner).not.toHaveBeenCalledWith(
      expect.objectContaining({ txs: [txA] }),
    );
  });
});
