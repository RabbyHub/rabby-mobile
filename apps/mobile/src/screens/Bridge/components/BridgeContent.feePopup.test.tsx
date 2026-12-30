import React from 'react';
import { View } from 'react-native';
import { act, fireEvent, render, within } from '@testing-library/react-native';
import { CHAINS_ENUM } from '@/types/chain';
import type { TokenItem, Tx } from '@rabby-wallet/rabby-api/dist/types';
import { createBridgeQuoteListStore } from '../state/quoteListStore';
import type { SelectedBridgeQuote } from '../types';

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
jest.mock('@/components/RabbyFeePopup', () => ({
  RabbyFeePopup: ({ visible, feeTier, onClose }: any) => {
    const ReactModule = require('react');
    const { Pressable: RNPressable, Text: RNText } = require('react-native');
    return ReactModule.createElement(
      RNPressable,
      {
        testID: 'bridge-fee-popup',
        onPress: onClose,
      },
      ReactModule.createElement(
        RNText,
        { testID: 'bridge-fee-popup-state' },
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
        testID: 'bridge-compare-fee-popup',
        onPress: onClose,
      },
      ReactModule.createElement(
        RNText,
        { testID: 'bridge-compare-fee-popup-state' },
        String(Boolean(visible)),
      ),
    );
  },
}));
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
jest.mock('../hooks', () => ({
  useRefreshId: () => 0,
  useSetRefreshId: () => jest.fn(),
}));
jest.mock('@/screens/Swap/components/TwoStepApproveModal', () => ({
  TwpStepApproveModal: () => null,
}));
jest.mock('./BridgeQuotes', () => ({
  QuoteList: ({ visible, onClose }: any) => {
    const ReactModule = require('react');
    const { Pressable: RNPressable, Text: RNText } = require('react-native');
    return ReactModule.createElement(
      RNPressable,
      {
        testID: 'bridge-quote-list',
        onPress: onClose,
      },
      ReactModule.createElement(
        RNText,
        { testID: 'bridge-quote-list-state' },
        String(Boolean(visible)),
      ),
    );
  },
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
  bridgeToken: jest.fn(),
  buildBridgeToken: jest.fn(),
}));
jest.mock('@/components2024/Toast', () => ({
  toast: { info: jest.fn() },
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
jest.mock('./BridgeShowMore', () => {
  const ReactModule = require('react');
  const { Pressable: RNPressable, View: RNView } = require('react-native');
  return ({ openFeePopup, openQuotesList }: any) =>
    ReactModule.createElement(
      RNView,
      null,
      ReactModule.createElement(RNPressable, {
        testID: 'open-bridge-fee-popup-btn',
        onPress: openFeePopup,
      }),
      ReactModule.createElement(RNPressable, {
        testID: 'open-bridge-quotes-btn',
        onPress: openQuotesList,
      }),
    );
});
jest.mock('../hooks/token', () => ({
  useBridge: () => mockBridgeState,
}));
jest.mock('@/screens/Swap/hooks/fee', () => ({
  SWAP_FEE_RATE: { FREE: '0', HALF: '0.12', DEFAULT: '0.25' },
}));
jest.mock('@/components2024/Button', () => ({
  Button: () => null,
}));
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
  return {
    DirectSignBtn: ReactModule.forwardRef(() => null),
  };
});
jest.mock('@/hooks/useSigner', () => ({
  useMiniSigner: () => ({
    prefetch: jest.fn(() => Promise.resolve()),
    openDirect: jest.fn(() => Promise.resolve(['0xbridgehash'])),
    close: jest.fn(),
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
  useQuoteDetailSheet: () => ({ visible: true, open: jest.fn() }),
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
  buildTx: jest.fn(),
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

function makeBridgeQuote(): SelectedBridgeQuote {
  return {
    aggregator: {
      id: 'aggA',
      name: 'aggA',
      logo_url: '',
    },
    bridge_id: 'bridgeA',
    approve_contract_id: '0xspender',
    to_token_amount: '10',
    to_token_raw_amount: '10000000',
    shouldApproveToken: false,
    shouldTwoStepApprove: false,
    duration: 60,
    rabby_fee: { usd_value: 0 },
    quote_key: { id: 'bridgeA' },
  } as unknown as SelectedBridgeQuote;
}

function createBridgeState(feeTier: 'default' | 'million') {
  const quoteListStore = createBridgeQuoteListStore();
  const quote = makeBridgeQuote();
  quoteListStore.setState({
    quoteList: [quote],
    quoteLoading: false,
    pending: false,
    bestQuoteId: { aggregatorId: 'aggA', bridgeId: 'bridgeA' },
    countdown: null,
  });

  return {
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
    feeRate: feeTier === 'default' ? '0.25' : '0',
    feeTier,
    inSufficient: false,
    quoteRequestId: 1,
    quoteListStore,
    setQuotesList: jest.fn(),
    selectedBridgeQuote: quote,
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
}

describe('BridgeContent fee popup isolation', () => {
  it('defers mounting and opens RabbyFeePopup only on the active Bridge instance', () => {
    mockBridgeState = createBridgeState('million');

    const view = render(
      <View>
        <View key="old" testID="old-bridge">
          <BridgeContent sceneActive={false} tabSelected />
        </View>
        <View key="new" testID="new-bridge">
          <BridgeContent sceneActive tabSelected />
        </View>
      </View>,
    );

    const oldBridge = within(view.getByTestId('old-bridge'));
    const newBridge = within(view.getByTestId('new-bridge'));

    expect(oldBridge.queryByTestId('bridge-fee-popup')).toBeNull();
    expect(newBridge.queryByTestId('bridge-fee-popup')).toBeNull();

    act(() => {
      fireEvent.press(newBridge.getByTestId('open-bridge-fee-popup-btn'));
    });

    expect(newBridge.getByTestId('bridge-fee-popup-state').props.children).toBe(
      'true:million',
    );
    expect(oldBridge.queryByTestId('bridge-fee-popup')).toBeNull();
    expect(view.getAllByTestId('bridge-fee-popup')).toHaveLength(1);

    act(() => {
      fireEvent.press(newBridge.getByTestId('bridge-fee-popup'));
    });

    expect(newBridge.getByTestId('bridge-fee-popup-state').props.children).toBe(
      'false:',
    );
  });

  it('opens CompareFee only on the active Bridge instance for default fee tier', () => {
    mockBridgeState = createBridgeState('default');

    const view = render(
      <View>
        <View key="old" testID="old-bridge">
          <BridgeContent sceneActive={false} tabSelected />
        </View>
        <View key="new" testID="new-bridge">
          <BridgeContent sceneActive tabSelected />
        </View>
      </View>,
    );

    const oldBridge = within(view.getByTestId('old-bridge'));
    const newBridge = within(view.getByTestId('new-bridge'));

    act(() => {
      fireEvent.press(newBridge.getByTestId('open-bridge-fee-popup-btn'));
    });

    expect(
      newBridge.getByTestId('bridge-compare-fee-popup-state').props.children,
    ).toBe('true');
    expect(oldBridge.queryByTestId('bridge-compare-fee-popup')).toBeNull();
    expect(view.getAllByTestId('bridge-compare-fee-popup')).toHaveLength(1);
  });

  it('closes the old Bridge fee popup on blur and keeps it closed when a newly stacked Bridge opens its own popup', () => {
    mockBridgeState = createBridgeState('million');

    const view = render(
      <View>
        <View key="old" testID="old-bridge">
          <BridgeContent sceneActive tabSelected />
        </View>
      </View>,
    );

    const oldBridge = within(view.getByTestId('old-bridge'));
    act(() => {
      fireEvent.press(oldBridge.getByTestId('open-bridge-fee-popup-btn'));
    });
    expect(oldBridge.getByTestId('bridge-fee-popup-state').props.children).toBe(
      'true:million',
    );

    act(() => {
      view.rerender(
        <View>
          <View key="old" testID="old-bridge">
            <BridgeContent sceneActive={false} tabSelected />
          </View>
          <View key="new" testID="new-bridge">
            <BridgeContent sceneActive tabSelected />
          </View>
        </View>,
      );
    });

    const newBridge = within(view.getByTestId('new-bridge'));
    expect(oldBridge.getByTestId('bridge-fee-popup-state').props.children).toBe(
      'false:',
    );

    act(() => {
      fireEvent.press(newBridge.getByTestId('open-bridge-fee-popup-btn'));
    });

    expect(newBridge.getByTestId('bridge-fee-popup-state').props.children).toBe(
      'true:million',
    );
    expect(oldBridge.getByTestId('bridge-fee-popup-state').props.children).toBe(
      'false:',
    );
  });

  it('opens the quote list only on the active Bridge instance when stacked', () => {
    mockBridgeState = createBridgeState('default');

    const view = render(
      <View>
        <View key="old" testID="old-bridge">
          <BridgeContent sceneActive={false} tabSelected />
        </View>
        <View key="new" testID="new-bridge">
          <BridgeContent sceneActive tabSelected />
        </View>
      </View>,
    );

    const oldBridge = within(view.getByTestId('old-bridge'));
    const newBridge = within(view.getByTestId('new-bridge'));

    expect(
      oldBridge.getByTestId('bridge-quote-list-state').props.children,
    ).toBe('false');
    expect(
      newBridge.getByTestId('bridge-quote-list-state').props.children,
    ).toBe('false');

    act(() => {
      fireEvent.press(newBridge.getByTestId('open-bridge-quotes-btn'));
    });

    expect(
      newBridge.getByTestId('bridge-quote-list-state').props.children,
    ).toBe('true');
    expect(
      oldBridge.getByTestId('bridge-quote-list-state').props.children,
    ).toBe('false');

    act(() => {
      fireEvent.press(newBridge.getByTestId('bridge-quote-list'));
    });

    expect(
      newBridge.getByTestId('bridge-quote-list-state').props.children,
    ).toBe('false');
  });
});
