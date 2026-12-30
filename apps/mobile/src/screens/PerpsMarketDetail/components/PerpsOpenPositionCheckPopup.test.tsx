import React from 'react';
import { useWalletOrderActivity } from './walletFunding/walletOrderActivity';
import { act, fireEvent, render, waitFor } from '@testing-library/react-native';
import { MINI_SIGN_ERROR } from '@/components2024/MiniSignV2/state/SignatureManager';
import {
  ARB_USDC_TOKEN_ID,
  ARB_USDC_TOKEN_SERVER_CHAIN,
} from '@/constant/perps';
import { PerpsOpenPositionCheckPopup } from './PerpsOpenPositionCheckPopup';

const mockSubmitDeposit = jest.fn();
const mockBuildPerpsWalletDepositTxs = jest.fn();
const mockToastError = jest.fn();
const mockShowTipsPopup = jest.fn();

jest.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (key: string) => key }),
  initReactI18next: { type: '3rdParty', init: () => {} },
}));

jest.mock('@/components2024/MiniSignV2/state/SignatureManager', () => ({
  MINI_SIGN_ERROR: {
    USER_CANCELLED: 'USER_CANCELLED',
  },
}));

jest.mock('@/hooks/theme', () => ({
  useTheme2024: () => ({
    styles: new Proxy({}, { get: () => ({}) }),
    colors2024: new Proxy({}, { get: () => '#000' }),
    isLight: true,
  }),
}));

jest.mock('@/hooks/useTipsPopup', () => ({
  useTipsPopup: () => ({ showTipsPopup: mockShowTipsPopup }),
}));

jest.mock('@/components2024/Toast', () => ({
  toast: {
    error: (...args: any[]) => mockToastError(...args),
    success: jest.fn(),
    positions: { TOP: 20 },
  },
}));

jest.mock('@/components', () => ({
  AssetAvatar: () => null,
}));

jest.mock('@/components/AutoLockView', () => ({
  __esModule: true,
  default: ({ children }: React.PropsWithChildren) => children,
}));

jest.mock('@/components/customized/BottomSheet', () => {
  const React = require('react');
  const { View } = require('react-native');
  return {
    AppBottomSheetModal: React.forwardRef(
      ({ children }: React.PropsWithChildren, ref: any) => {
        React.useImperativeHandle(ref, () => ({
          present: jest.fn(),
          close: jest.fn(),
        }));
        return <View>{children}</View>;
      },
    ),
  };
});

jest.mock('@gorhom/bottom-sheet', () => {
  const { View } = require('react-native');
  return {
    BottomSheetScrollView: ({ children }: React.PropsWithChildren) => (
      <View>{children}</View>
    ),
  };
});

jest.mock('@/components2024/GlobalBottomSheetModal/utils-help', () => ({
  makeBottomSheetProps: () => ({}),
}));

jest.mock('@/components2024/MiniSignV2/components/DepositGasRow', () => ({
  DepositGasRow: () => null,
}));

jest.mock('@/components2024/Button', () => {
  const { Pressable, Text } = require('react-native');
  return {
    Button: ({ title, onPress, disabled }: any) => (
      <Pressable testID="confirm-button" disabled={disabled} onPress={onPress}>
        <Text>{title}</Text>
      </Pressable>
    ),
  };
});

jest.mock('@/components2024/AuthButton', () => {
  const { Pressable, Text } = require('react-native');
  return {
    __esModule: true,
    default: ({ title, onBeforeAuth, onFinished, disabled }: any) => (
      <Pressable
        testID="auth-submit-button"
        accessibilityState={{ disabled: !!disabled }}
        disabled={disabled}
        onPress={() => {
          if (disabled) {
            return;
          }
          onBeforeAuth?.();
          onFinished?.();
        }}>
        <Text>{title}</Text>
      </Pressable>
    ),
  };
});

jest.mock('./PerpsSheetTitleBar', () => ({
  PerpsSheetTitleBar: () => null,
}));

jest.mock('./MarketSlippage', () => ({
  MarketSlippage: () => null,
}));

jest.mock('@/components/Typography', () => ({
  Text: require('react-native').Text,
}));

jest.mock('@/screens/Swap/hooks/twoStepSwap', () => ({
  useTwoStepSwap: () => ({
    shouldTwoStep: false,
    currentTxs: undefined,
    next: jest.fn(),
    isApprove: false,
    approvePending: false,
  }),
}));

jest.mock('@/hooks/perps/funding/usePerpsDeposit', () => ({
  usePerpsDeposit: () => ({
    handleDeposit: (...args: any[]) => mockSubmitDeposit(...args),
    signer: {
      supported: true,
      disabled: false,
      hasCurrentGasResult: true,
      instance: {},
      retry: jest.fn(),
    },
  }),
}));

jest.mock('@/utils/account', () => ({
  isAccountSupportDirectSign: () => true,
  isAccountSupportMiniApproval: () => true,
}));

jest.mock('@/utils/chain', () => ({
  findChainByServerID: () => ({ enum: 'ARBITRUM', id: 42161 }),
}));

jest.mock('@/utils/token', () => ({
  getTokenSymbol: (token: { symbol?: string }) => token.symbol || 'USDC',
}));

jest.mock('@/utils/perps', () => ({
  formatPerpsCoin: (coin: string) => coin,
}));

jest.mock('@/assets2024/icons/perps/IconInfoCC.svg', () => () => null);

jest.mock('./walletFunding/depositBuilder', () => ({
  ...jest.requireActual('./walletFunding/walletFundingMath'),
  buildPerpsWalletDepositTxs: (...args: any[]) =>
    mockBuildPerpsWalletDepositTxs(...args),
}));

describe('PerpsOpenPositionCheckPopup batch binding across async baseline fetch', () => {
  const account = {
    address: '0x1111111111111111111111111111111111111111',
    type: 'HD Key Tree',
    brandName: 'HD Key Tree',
  } as any;

  const arbUsdcToken = {
    chain: ARB_USDC_TOKEN_SERVER_CHAIN,
    id: ARB_USDC_TOKEN_ID,
    symbol: 'USDC',
    decimals: 6,
    amount: 100,
    price: 1,
    is_core: true,
    owner_addr: account.address.toLowerCase(),
  } as any;

  const baseSummary = {
    coin: 'ETH',
    margin: '10',
    direction: 'Long' as const,
    leverage: 10,
    tradeAmount: 100,
    tradeSize: '0.0495',
    markPrice: 2000,
    providerFee: 0.0003,
    bothFee: 0.0008,
    tpTriggerPx: '',
    slTriggerPx: '',
    selectedMarginMode: 'isolated' as const,
    estimatedLiquidationPrice: '1850',
    quoteAsset: 'USDC',
  };

  beforeEach(() => {
    jest.clearAllMocks();
    mockSubmitDeposit.mockResolvedValue('0xtxhash');
  });

  it('disables wallet confirmation only while another wallet order is active', async () => {
    mockBuildPerpsWalletDepositTxs.mockResolvedValueOnce({
      txs: [{ chainId: 42161, to: ARB_USDC_TOKEN_ID, data: '0xaaaa' }],
    });
    const onDepositAndOpen = jest.fn();
    const view = render(
      <PerpsOpenPositionCheckPopup
        visible
        summary={baseSummary}
        walletFunding={{
          account,
          token: arbUsdcToken,
          depositUsdValue: 10,
          baselineAvailableUsd: 0,
          effectivePx: 2000,
          szDecimals: 4,
          isNewAccount: false,
          onDepositAndOpen,
        }}
      />,
    );
    const button = () => view.getByTestId('auth-submit-button');
    await waitFor(() =>
      expect(button().props.accessibilityState.disabled).toBe(false),
    );
    act(() => useWalletOrderActivity.setState({ busy: true }));
    try {
      expect(button().props.accessibilityState.disabled).toBe(true);
      fireEvent.press(button());
      expect(onDepositAndOpen).not.toHaveBeenCalled();
    } finally {
      act(() => useWalletOrderActivity.setState({ busy: false }));
    }
    expect(button().props.accessibilityState.disabled).toBe(false);
  });

  it('refuses to sign when the batch is replaced while the pre-broadcast baseline request is pending', async () => {
    const batchA = [{ chainId: 42161, to: ARB_USDC_TOKEN_ID, data: '0xaaaa' }];
    const batchB = [{ chainId: 42161, to: ARB_USDC_TOKEN_ID, data: '0xbbbb' }];

    mockBuildPerpsWalletDepositTxs.mockImplementation(
      async ({ usdValue }: { usdValue: number }) => ({
        txs: usdValue === 10 ? batchA : batchB,
      }),
    );

    let resolveBaseline!: () => void;
    let broadcastError: unknown;
    const onDepositAndOpen = jest.fn(async ({ broadcastDeposit }) => {
      await new Promise<void>(resolve => {
        resolveBaseline = resolve;
      });
      try {
        await broadcastDeposit();
        return true;
      } catch (err) {
        broadcastError = err;
        throw err;
      }
    });

    const view = render(
      <PerpsOpenPositionCheckPopup
        visible
        summary={baseSummary}
        walletFunding={{
          account,
          token: arbUsdcToken,
          depositUsdValue: 10,
          baselineAvailableUsd: 0,
          effectivePx: 2000,
          szDecimals: 4,
          isNewAccount: false,
          onDepositAndOpen,
        }}
      />,
    );

    await waitFor(() => {
      expect(
        view.getByTestId('auth-submit-button').props.accessibilityState
          ?.disabled,
      ).toBe(false);
    });

    // User authenticates and confirms batchA; baseline fetch is now pending.
    fireEvent.press(view.getByTestId('auth-submit-button'));
    await waitFor(() => {
      expect(onDepositAndOpen).toHaveBeenCalledTimes(1);
    });

    // Replace the batch with batchB while the baseline request is still in flight.
    view.rerender(
      <PerpsOpenPositionCheckPopup
        visible
        summary={{ ...baseSummary, margin: '20', tradeAmount: 200 }}
        walletFunding={{
          account,
          token: arbUsdcToken,
          depositUsdValue: 20,
          baselineAvailableUsd: 0,
          effectivePx: 2000,
          szDecimals: 4,
          isNewAccount: false,
          onDepositAndOpen,
        }}
      />,
    );

    await waitFor(() => {
      expect(mockBuildPerpsWalletDepositTxs).toHaveBeenCalledTimes(2);
    });

    // Complete baseline request; broadcast must abort instead of signing batchB.
    await act(async () => {
      resolveBaseline();
    });

    expect(broadcastError).toBe(MINI_SIGN_ERROR.USER_CANCELLED);
    expect(mockSubmitDeposit).not.toHaveBeenCalled();
    expect(mockToastError).not.toHaveBeenCalled();
  });

  it('signs and broadcasts when the authenticated batch remains unchanged across the baseline request', async () => {
    const batchA = [{ chainId: 42161, to: ARB_USDC_TOKEN_ID, data: '0xaaaa' }];
    mockBuildPerpsWalletDepositTxs.mockResolvedValue({ txs: batchA });

    let resolveBaseline!: () => void;
    let txHash: string | undefined;
    const onDepositAndOpen = jest.fn(async ({ broadcastDeposit }) => {
      await new Promise<void>(resolve => {
        resolveBaseline = resolve;
      });
      txHash = await broadcastDeposit();
      return !!txHash;
    });

    const view = render(
      <PerpsOpenPositionCheckPopup
        visible
        summary={baseSummary}
        walletFunding={{
          account,
          token: arbUsdcToken,
          depositUsdValue: 10,
          baselineAvailableUsd: 0,
          effectivePx: 2000,
          szDecimals: 4,
          isNewAccount: false,
          onDepositAndOpen,
        }}
      />,
    );

    await waitFor(() => {
      expect(
        view.getByTestId('auth-submit-button').props.accessibilityState
          ?.disabled,
      ).toBe(false);
    });

    fireEvent.press(view.getByTestId('auth-submit-button'));
    await waitFor(() => {
      expect(onDepositAndOpen).toHaveBeenCalledTimes(1);
    });

    await act(async () => {
      resolveBaseline();
    });

    expect(mockSubmitDeposit).toHaveBeenCalledTimes(1);
    expect(txHash).toBe('0xtxhash');
  });

  it('refuses to sign when the sheet is dismissed while the pre-broadcast baseline request is pending', async () => {
    const batchA = [{ chainId: 42161, to: ARB_USDC_TOKEN_ID, data: '0xaaaa' }];
    mockBuildPerpsWalletDepositTxs.mockResolvedValue({ txs: batchA });

    let resolveBaseline!: () => void;
    let broadcastError: unknown;
    const onDepositAndOpen = jest.fn(async ({ broadcastDeposit }) => {
      await new Promise<void>(resolve => {
        resolveBaseline = resolve;
      });
      try {
        await broadcastDeposit();
        return true;
      } catch (err) {
        broadcastError = err;
        throw err;
      }
    });

    const props = {
      summary: baseSummary,
      walletFunding: {
        account,
        token: arbUsdcToken,
        depositUsdValue: 10,
        baselineAvailableUsd: 0,
        effectivePx: 2000,
        szDecimals: 4,
        isNewAccount: false,
        onDepositAndOpen,
      },
    };

    const view = render(<PerpsOpenPositionCheckPopup visible {...props} />);
    await waitFor(() => {
      expect(
        view.getByTestId('auth-submit-button').props.accessibilityState
          ?.disabled,
      ).toBe(false);
    });

    fireEvent.press(view.getByTestId('auth-submit-button'));
    await waitFor(() => {
      expect(onDepositAndOpen).toHaveBeenCalledTimes(1);
    });

    // User dismisses the confirmation sheet while baseline request is still pending.
    view.rerender(<PerpsOpenPositionCheckPopup visible={false} {...props} />);

    await act(async () => {
      resolveBaseline();
    });

    expect(broadcastError).toBe(MINI_SIGN_ERROR.USER_CANCELLED);
    expect(mockSubmitDeposit).not.toHaveBeenCalled();
  });

  it('shows activation fee info icon next to Pay with only for new-account bridge deposits', async () => {
    mockBuildPerpsWalletDepositTxs.mockResolvedValue({
      txs: [{ chainId: 56, to: '0x1234', data: '0x1111' }],
    });

    const bscUsdtToken = {
      id: '0x55d398326f99059ff775485246999027b3197955',
      chain: 'bsc',
      symbol: 'USDT',
      display_symbol: 'USDT',
      amount: 50,
      price: 1,
      decimals: 18,
    } as any;

    const bridgeNewView = render(
      <PerpsOpenPositionCheckPopup
        visible
        summary={baseSummary}
        walletFunding={{
          account,
          token: bscUsdtToken,
          depositUsdValue: 10,
          baselineAvailableUsd: 0,
          effectivePx: 2000,
          szDecimals: 4,
          isNewAccount: true,
          onDepositAndOpen: jest.fn(async () => true),
        }}
      />,
    );

    const infoTrigger = bridgeNewView.getByTestId(
      'pay-with-activation-fee-info',
    );
    fireEvent.press(infoTrigger);
    expect(mockShowTipsPopup).toHaveBeenCalledWith({
      title: 'page.perpsDetail.PerpsPayWithPopup.activationFeeTipTitle',
      desc: 'page.perpsDetail.PerpsPayWithPopup.activationFeeIncludedNote',
      buttonType: 'hyperliquid',
    });

    // Direct deposit (Arbitrum USDC) should not show the activation fee info icon
    const directNewView = render(
      <PerpsOpenPositionCheckPopup
        visible
        summary={baseSummary}
        walletFunding={{
          account,
          token: arbUsdcToken,
          depositUsdValue: 10,
          baselineAvailableUsd: 0,
          effectivePx: 2000,
          szDecimals: 4,
          isNewAccount: true,
          onDepositAndOpen: jest.fn(async () => true),
        }}
      />,
    );
    expect(
      directNewView.queryByTestId('pay-with-activation-fee-info'),
    ).toBeNull();

    // Existing account bridge deposit should not show the activation fee info icon
    const bridgeExistingView = render(
      <PerpsOpenPositionCheckPopup
        visible
        summary={baseSummary}
        walletFunding={{
          account,
          token: bscUsdtToken,
          depositUsdValue: 10,
          baselineAvailableUsd: 0,
          effectivePx: 2000,
          szDecimals: 4,
          isNewAccount: false,
          onDepositAndOpen: jest.fn(async () => true),
        }}
      />,
    );
    expect(
      bridgeExistingView.queryByTestId('pay-with-activation-fee-info'),
    ).toBeNull();
  });
});
