import { act, fireEvent, render, within } from '@testing-library/react-native';
import React from 'react';
import { UserAbstractionResp } from '@rabby-wallet/hyperliquid-sdk';

import { perpsStore } from '@/hooks/perps/usePerpsStore';
import { StoreActivityBoundary } from '@/hooks/storeActivity/StoreActivityBoundary';
import { PerpsSpotSwapPopup } from './PerpsSpotSwapPopup';

type MockSpotBalance = {
  coin: string;
  available: string;
  total: string;
};

type MockPerpsStoreState = {
  userAbstraction: UserAbstractionResp;
  currentClearinghouseState: {
    marginSummary: { accountValue: string };
    withdrawable: string;
    crossMaintenanceMarginUsed: string;
  } | null;
  spotState: {
    accountValue: string;
    balances: MockSpotBalance[];
    balancesMap: Record<string, MockSpotBalance>;
    tokenToAvailableAfterMaintenance: [number, string][];
  };
  currentPerpsAccount: { address: string } | null;
  userAbstractionReady: boolean;
  userAbstractionCachedAddress: string | null;
  isSpotStateReady: boolean;
  isUserDataReady: boolean;
};

const createSpotBalancesState = (
  address: string,
  balances: Record<string, string>,
): MockPerpsStoreState => {
  const entries = Object.entries(balances).map(([coin, available]) => ({
    coin,
    available,
    total: available,
  }));
  const balancesMap: Record<string, MockSpotBalance> = {};
  for (const entry of entries) {
    balancesMap[entry.coin] = entry;
  }
  return {
    userAbstraction: UserAbstractionResp.unifiedAccount,
    currentClearinghouseState: {
      marginSummary: { accountValue: '0' },
      withdrawable: '0',
      crossMaintenanceMarginUsed: '0',
    },
    spotState: {
      accountValue: '1000',
      balances: entries,
      balancesMap,
      tokenToAvailableAfterMaintenance: [],
    },
    currentPerpsAccount: { address },
    userAbstractionReady: true,
    userAbstractionCachedAddress: address,
    isSpotStateReady: true,
    isUserDataReady: true,
  };
};

jest.mock('@/hooks/perps/usePerpsStore', () => {
  const { create } = require('zustand');
  const store = create(() => ({
    userAbstraction: 'unifiedAccount',
    currentClearinghouseState: {
      marginSummary: { accountValue: '0' },
      withdrawable: '0',
      crossMaintenanceMarginUsed: '0',
    },
    spotState: {
      accountValue: '1000',
      balances: [],
      balancesMap: {},
      tokenToAvailableAfterMaintenance: [],
    },
    currentPerpsAccount: null,
    userAbstractionReady: true,
    userAbstractionCachedAddress: null,
    isSpotStateReady: true,
    isUserDataReady: true,
  }));
  return { perpsStore: store };
});

jest.mock('@/utils/perps', () => ({
  getSpotBalanceKey: (coin: string) => (coin === 'USDT' ? 'USDT0' : coin),
}));

jest.mock('@/core/apis', () => ({
  apisPerps: {
    getPerpsSDK: () => ({
      info: {
        getAllMids: jest.fn(async () => ({
          '@166': '1.0',
          '@230': '1.0',
          '@235': '1.0',
        })),
      },
    }),
  },
}));

jest.mock('@/hooks/theme', () => ({
  useTheme2024: () => ({
    colors2024: {
      'brand-default': '#7084ff',
      'neutral-bg-1': '#ffffff',
      'neutral-bg-2': '#f5f6fa',
      'neutral-body': '#3e495e',
      'neutral-foot': '#6a7587',
      'neutral-info': '#9aa3b2',
      'neutral-line': '#e5e9ef',
      'neutral-title-1': '#192945',
      'red-default': '#e34935',
    },
    styles: new Proxy(
      {},
      {
        get: () => ({}),
      },
    ),
  }),
}));

jest.mock('@/utils/styles', () => ({
  createGetStyles2024: (fn: unknown) => fn,
}));

jest.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));

jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ bottom: 0, left: 0, right: 0, top: 0 }),
}));

jest.mock('@/components/customized/BottomSheet', () => {
  const ReactModule = require('react');
  const { View } = require('react-native');
  return {
    AppBottomSheetModal: ReactModule.forwardRef(
      ({ children }: { children?: React.ReactNode }, ref: any) => {
        ReactModule.useImperativeHandle(ref, () => ({
          present: jest.fn(),
          dismiss: jest.fn(),
          close: jest.fn(),
        }));
        return ReactModule.createElement(View, null, children);
      },
    ),
  };
});

jest.mock('@gorhom/bottom-sheet', () => {
  const ReactModule = require('react');
  const { TextInput, View } = require('react-native');
  return {
    BottomSheetTextInput: ReactModule.forwardRef((props: any, ref: any) =>
      ReactModule.createElement(TextInput, { ...props, ref }),
    ),
    BottomSheetView: ({ children, ...rest }: any) =>
      ReactModule.createElement(View, rest, children),
  };
});

jest.mock('@/components2024/Button', () => ({
  Button: () => null,
}));

jest.mock('@/components2024/GlobalBottomSheetModal/utils-help', () => ({
  makeBottomSheetProps: () => ({}),
}));

jest.mock('@/components/Tip', () => ({
  Tip: ({ children }: { children?: React.ReactNode }) => children ?? null,
}));

jest.mock('@/components/Typography', () => {
  const ReactModule = require('react');
  const { Text } = require('react-native');
  return {
    Text: (props: any) => ReactModule.createElement(Text, props),
  };
});

jest.mock(
  '@/screens/PerpsPro/components/common/PerpsProInputAccessory',
  () => ({
    PerpsProInputAccessory: () => null,
  }),
);

jest.mock(
  '@/screens/PerpsPro/components/common/usePerpsProKeyboardInput',
  () => ({
    usePerpsProKeyboardInput: () => ({ inputAccessoryViewID: 'test-id' }),
  }),
);

jest.mock('@/assets2024/icons/perps/IconUSDC.svg', () => () => null);
jest.mock('@/assets2024/icons/perps/IconUSDT.svg', () => () => null);
jest.mock('@/assets2024/icons/perps/IconUSDH.svg', () => () => null);
jest.mock('@/assets2024/icons/perps/IconUSDE.svg', () => () => null);
jest.mock('@/assets2024/icons/perps/IconSwapDeposit.svg', () => () => null);
jest.mock('@/assets/icons/swap', () => ({
  RcIconSwapBottomArrow: () => null,
}));
jest.mock('@/assets/icons/common', () => ({
  RcIconInfoFill1CC: () => null,
}));

describe('PerpsSpotSwapPopup with real StoreActivityBoundary', () => {
  beforeEach(() => {
    (perpsStore as any).setState(
      createSpotBalancesState('0x1111111111111111111111111111111111111111', {
        USDC: '500',
        USDT0: '10',
      }),
      true,
    );
  });

  const renderBoundedPopup = (visible: boolean) => (
    <StoreActivityBoundary active={visible} label="perps-simple-swap-popup">
      <PerpsSpotSwapPopup visible={visible} onClose={jest.fn()} />
    </StoreActivityBoundary>
  );

  it('re-initializes the default swap pair from the latest snapshot after close -> account/balance change -> reopen', async () => {
    const screen = render(renderBoundedPopup(true));
    await act(async () => {
      await Promise.resolve();
    });

    // Initial open on USDC-heavy account -> from=USDC, to=USDT
    expect(
      within(screen.getByTestId('perps-spot-swap-from-pill')).getByText('USDC'),
    ).toBeOnTheScreen();
    expect(
      within(screen.getByTestId('perps-spot-swap-to-pill')).getByText('USDT'),
    ).toBeOnTheScreen();
    expect(
      screen.getByText('page.perps.PerpsSpotSwap.balance: 500.00'),
    ).toBeOnTheScreen();

    // Close popup: StoreActivityBoundary becomes inactive
    screen.rerender(renderBoundedPopup(false));

    // Switch to USDT-heavy account while closed
    act(() => {
      (perpsStore as any).setState(
        createSpotBalancesState('0x2222222222222222222222222222222222222222', {
          USDC: '5',
          USDT0: '800',
        }),
        true,
      );
    });

    // Reopen popup: both balance display and default pair must converge to the new account
    screen.rerender(renderBoundedPopup(true));
    await act(async () => {
      await Promise.resolve();
    });

    expect(
      within(screen.getByTestId('perps-spot-swap-from-pill')).getByText('USDT'),
    ).toBeOnTheScreen();
    expect(
      within(screen.getByTestId('perps-spot-swap-to-pill')).getByText('USDC'),
    ).toBeOnTheScreen();
    expect(
      screen.getByText('page.perps.PerpsSpotSwap.balance: 800.00'),
    ).toBeOnTheScreen();
  });

  it('does not reset a user-edited pair when balances update while open', async () => {
    const screen = render(renderBoundedPopup(true));
    await act(async () => {
      await Promise.resolve();
    });

    // Initial pair on USDC-heavy account: from=USDC, to=USDT
    expect(
      within(screen.getByTestId('perps-spot-swap-to-pill')).getByText('USDT'),
    ).toBeOnTheScreen();

    // User switches "to" coin to USDH
    fireEvent.press(screen.getByTestId('perps-spot-swap-to-pill'));
    fireEvent.press(screen.getByText('USDH'));

    expect(
      within(screen.getByTestId('perps-spot-swap-from-pill')).getByText('USDC'),
    ).toBeOnTheScreen();
    expect(
      within(screen.getByTestId('perps-spot-swap-to-pill')).getByText('USDH'),
    ).toBeOnTheScreen();

    // Balance update arrives while open (now USDT-heavy) -> must keep user's edited pair
    act(() => {
      (perpsStore as any).setState(
        createSpotBalancesState('0x1111111111111111111111111111111111111111', {
          USDC: '10',
          USDT0: '900',
        }),
        true,
      );
    });

    expect(
      within(screen.getByTestId('perps-spot-swap-from-pill')).getByText('USDC'),
    ).toBeOnTheScreen();
    expect(
      within(screen.getByTestId('perps-spot-swap-to-pill')).getByText('USDH'),
    ).toBeOnTheScreen();
    expect(
      screen.getByText('page.perps.PerpsSpotSwap.balance: 10.00'),
    ).toBeOnTheScreen();
  });
});
