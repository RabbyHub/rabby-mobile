import React from 'react';
import { View } from 'react-native';
import { act, fireEvent, render, within } from '@testing-library/react-native';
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

let mockTokenPairState: any;

jest.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (key: string) => key }),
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
  RabbyFeePopup: ({ visible, feeTier, onClose }: any) => {
    const ReactModule = require('react');
    const { Pressable: RNPressable, Text: RNText } = require('react-native');
    return ReactModule.createElement(
      RNPressable,
      {
        testID: 'rabby-fee-popup',
        accessibilityState: { expanded: Boolean(visible) },
        onPress: onClose,
      },
      ReactModule.createElement(
        RNText,
        { testID: 'rabby-fee-popup-state' },
        `${String(Boolean(visible))}:${feeTier ?? ''}`,
      ),
    );
  },
}));
jest.mock('@/components/RabbyFeePopup/CompareFee', () => ({
  CompareFee: ({ visible, onClose }: any) => {
    const ReactModule = require('react');
    const { Pressable: RNPressable, Text: RNText } = require('react-native');
    return ReactModule.createElement(
      RNPressable,
      {
        testID: 'compare-fee-popup',
        accessibilityState: { expanded: Boolean(visible) },
        onPress: onClose,
      },
      ReactModule.createElement(
        RNText,
        { testID: 'compare-fee-popup-state' },
        String(Boolean(visible)),
      ),
    );
  },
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
    SWAP_FEE_RATE: { FREE: '0', HALF: '0.12', DEFAULT: '0.25' },
  };
});
jest.mock('../Swap/hooks/swap', () => ({
  buildDexSwap: jest.fn(),
  dexSwap: jest.fn(),
}));
jest.mock('../Swap/swapServiceDependencies', () => ({
  useSwapService: () => ({
    getSwapPreferMEVGuarded: () => false,
    setSwapPreferMEVGuarded: jest.fn(),
  }),
}));
jest.mock('@/components2024/Button', () => ({
  Button: () => null,
}));
jest.mock('@/hooks/accountsSwitcher', () => ({
  ScreenSceneAccountProvider: ({ children }: any) => children,
  useSceneAccountInfo: () => ({
    finalSceneCurrentAccount: {
      address: '0x1111111111111111111111111111111111111111',
      type: 'HD Key Tree',
    },
    sceneCurrentAccountDepKey: 'acc-1',
  }),
}));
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
  useQuoteDetailSheet: () => ({ visible: true, open: jest.fn() }),
}));
jest.mock('../Bridge/components/BridgeShowMore', () => {
  const ReactModule = require('react');
  const { Pressable: RNPressable } = require('react-native');
  return ({ openFeePopup }: any) =>
    ReactModule.createElement(RNPressable, {
      testID: 'open-fee-popup-btn',
      onPress: openFeePopup,
    });
});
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
    prefetch: jest.fn(() => Promise.resolve()),
    openDirect: jest.fn(() => Promise.resolve(['0xhash'])),
    close: jest.fn(),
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
  toast: { info: jest.fn() },
}));
jest.mock('@/components2024/DirectSignBtn', () => {
  const ReactModule = require('react');
  return {
    DirectSignBtn: ReactModule.forwardRef(() => null),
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

function makeProvider(): QuoteProvider {
  return {
    name: '1inch',
    actualReceiveAmount: '2000',
    shouldApproveToken: false,
    shouldTwoStepApprove: false,
    quote: {
      toTokenAmount: '2000',
      fromTokenAmount: '1',
      tx: {
        from: '0x1111111111111111111111111111111111111111',
        to: '0xrouter',
        data: '0x1111',
        value: '0',
      },
    } as any,
    error: false,
    halfBetterRate: '',
    quoteWarning: undefined,
    gasPrice: 1e9,
    gasUsed: 100000,
    gasUsd: '1',
    preExecResult: {
      pre_exec: { success: true },
      balance_change: { success: true },
    } as any,
    isBest: true,
    isDEX: true,
  } as unknown as QuoteProvider;
}

function createTokenPairState(feeTier: 'default' | 'stablecoins') {
  const quoteUiStore = createSwapQuoteUiStore();
  quoteUiStore.setState({
    quoteLoading: false,
    quoteList: [],
    bestQuoteDex: '1inch',
  });
  return {
    bestQuoteDex: '1inch',
    chain: CHAINS_ENUM.ETH,
    switchChain: jest.fn(),
    gasLevel: 'normal',
    changeGasPrice: jest.fn(),
    gasList: [{ level: 'normal', price: 1e9 }],
    passGasPrice: false,
    payToken: PAY_TOKEN,
    setPayToken: jest.fn(),
    receiveToken: RECEIVE_TOKEN,
    setReceiveToken: jest.fn(),
    exchangeToken: jest.fn(),
    payAmount: '1',
    handleAmountChange: jest.fn(),
    setPayAmount: jest.fn(),
    isWrapToken: false,
    inSufficient: false,
    slippageState: '0.5',
    slippage: '0.5',
    setSlippage: jest.fn(),
    feeRate: feeTier === 'default' ? '0.25' : '0',
    feeTier,
    openQuotesList: jest.fn(),
    closeQuotesList: jest.fn(),
    quoteUiStore,
    quotesListVisible: false,
    currentProvider: makeProvider(),
    setActiveProvider: jest.fn(),
    quoteRequestId: 1,
    slippageValidInfo: { is_valid: true },
    isSlippageHigh: false,
    isSlippageLow: false,
    amountSlider: {
      key: 'slider',
      percent: 0,
      pending: false,
      start: () => true,
      finish: jest.fn(),
      previewAmount: () => '1',
    },
    isQuoteBlockedBySlider: () => false,
    payTokenIsNativeToken: true,
    switchSwapAgain: jest.fn(),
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
}

describe('Swap fee popup isolation across stacked Swap instances', () => {
  it('opens RabbyFeePopup only on the active Swap instance when another Swap stays mounted in the stack', () => {
    mockTokenPairState = createTokenPairState('stablecoins');

    const view = render(
      <>
        <View testID="old-swap">
          <Swap sceneActive={false} tabSelected />
        </View>
        <View testID="new-swap">
          <Swap sceneActive tabSelected />
        </View>
      </>,
    );

    const oldSwap = within(view.getByTestId('old-swap'));
    const newSwap = within(view.getByTestId('new-swap'));

    expect(oldSwap.queryByTestId('rabby-fee-popup')).toBeNull();
    expect(newSwap.queryByTestId('rabby-fee-popup')).toBeNull();

    act(() => {
      fireEvent.press(newSwap.getByTestId('open-fee-popup-btn'));
    });

    expect(newSwap.getByTestId('rabby-fee-popup-state').props.children).toBe(
      'true:stablecoins',
    );
    expect(oldSwap.queryByTestId('rabby-fee-popup')).toBeNull();
    expect(view.getAllByTestId('rabby-fee-popup')).toHaveLength(1);

    act(() => {
      fireEvent.press(newSwap.getByTestId('rabby-fee-popup'));
    });

    expect(newSwap.getByTestId('rabby-fee-popup-state').props.children).toBe(
      'false:',
    );
  });

  it('opens CompareFee only on the active Swap instance for default fee tier', () => {
    mockTokenPairState = createTokenPairState('default');

    const view = render(
      <>
        <View testID="old-swap">
          <Swap sceneActive={false} tabSelected />
        </View>
        <View testID="new-swap">
          <Swap sceneActive tabSelected />
        </View>
      </>,
    );

    const oldSwap = within(view.getByTestId('old-swap'));
    const newSwap = within(view.getByTestId('new-swap'));

    act(() => {
      fireEvent.press(newSwap.getByTestId('open-fee-popup-btn'));
    });

    expect(newSwap.getByTestId('compare-fee-popup-state').props.children).toBe(
      'true',
    );
    expect(oldSwap.queryByTestId('compare-fee-popup')).toBeNull();
    expect(view.getAllByTestId('compare-fee-popup')).toHaveLength(1);
  });

  it('closes the old Swap fee popup on blur and keeps it closed when a newly stacked Swap opens its own popup', () => {
    mockTokenPairState = createTokenPairState('stablecoins');

    const view = render(
      <View>
        <View key="old" testID="old-swap">
          <Swap sceneActive tabSelected />
        </View>
      </View>,
    );

    const oldSwap = within(view.getByTestId('old-swap'));
    act(() => {
      fireEvent.press(oldSwap.getByTestId('open-fee-popup-btn'));
    });
    expect(oldSwap.getByTestId('rabby-fee-popup-state').props.children).toBe(
      'true:stablecoins',
    );

    // Swap Again pushes a new Swap route while the previous one blurs in stack.
    act(() => {
      view.rerender(
        <View>
          <View key="old" testID="old-swap">
            <Swap sceneActive={false} tabSelected />
          </View>
          <View key="new" testID="new-swap">
            <Swap sceneActive tabSelected />
          </View>
        </View>,
      );
    });

    const newSwap = within(view.getByTestId('new-swap'));
    expect(oldSwap.getByTestId('rabby-fee-popup-state').props.children).toBe(
      'false:',
    );

    act(() => {
      fireEvent.press(newSwap.getByTestId('open-fee-popup-btn'));
    });

    expect(newSwap.getByTestId('rabby-fee-popup-state').props.children).toBe(
      'true:stablecoins',
    );
    expect(oldSwap.getByTestId('rabby-fee-popup-state').props.children).toBe(
      'false:',
    );
  });
});
