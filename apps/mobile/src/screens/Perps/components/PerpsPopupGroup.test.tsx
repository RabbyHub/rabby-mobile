import { act, fireEvent, render } from '@testing-library/react-native';
import React from 'react';
import { UserAbstractionResp } from '@rabby-wallet/hyperliquid-sdk';

import { PerpsPopupGroup } from './PerpsPopupGroup';

type PopupState = {
  isShowLoginPopup: boolean;
  isShowLogoutPopup: boolean;
  isShowGuidePopup: boolean;
  isShowDepositPopup: boolean;
  isShowWithdrawPopup: boolean;
  isShowSwapPopup: boolean;
  isShowDeleteAgentPopup: boolean;
};

let mockPopupState: PopupState;
const mockPopupListeners = new Set<() => void>();
const emitPopupState = (
  updater: PopupState | ((prev: PopupState) => PopupState),
) => {
  mockPopupState =
    typeof updater === 'function' ? updater(mockPopupState) : updater;
  mockPopupListeners.forEach(listener => listener());
};
const mockSetPopupState = jest.fn(emitPopupState);

const mockStoreState = {
  userAbstraction: UserAbstractionResp.default,
  marketDataMap: {
    BTC: { markPx: '100000', pxDecimals: 2 },
  },
  currentClearinghouseState: {
    assetPositions: [
      {
        position: {
          coin: 'BTC',
          liquidationPx: '80000',
          leverage: { type: 'cross' },
          szi: '1',
        },
      },
    ],
  },
};

jest.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));

jest.mock('ahooks', () => ({
  useMemoizedFn: (fn: unknown) => fn,
}));

jest.mock('@/core/apis', () => ({
  apisPerps: {
    setHasDoneNewUserProcess: jest.fn(),
  },
}));

jest.mock('@/hooks/perps/usePerpsStore', () => {
  const perpsStore = (selector: (state: typeof mockStoreState) => unknown) =>
    selector(mockStoreState);
  perpsStore.getState = () => mockStoreState;
  return { perpsStore };
});

jest.mock('@/hooks/storeActivity/StoreActivityBoundary', () => {
  const ReactModule = require('react');
  const { View } = require('react-native');
  return {
    StoreActivityBoundary: ({
      active,
      children,
      label,
    }: {
      active: boolean;
      children: React.ReactNode;
      label?: string;
    }) =>
      ReactModule.createElement(
        View,
        {
          accessibilityState: { disabled: !active },
          testID: `activity-boundary-${label}`,
        },
        children,
      ),
  };
});

jest.mock('../hooks/usePerpsPopupState', () => {
  const ReactModule = require('react');
  return {
    usePerpsPopupState: () => {
      const state = ReactModule.useSyncExternalStore(
        (listener: () => void) => {
          mockPopupListeners.add(listener);
          return () => mockPopupListeners.delete(listener);
        },
        () => mockPopupState,
      );
      return [state, mockSetPopupState];
    },
  };
});

jest.mock('./PerpsAccountSelectorPopup', () => {
  const ReactModule = require('react');
  const { View } = require('react-native');
  return {
    PerpsAccountSelectorPopup: ({ visible }: { visible?: boolean }) =>
      ReactModule.createElement(View, {
        accessibilityLabel: String(!!visible),
        testID: 'popup-login',
      }),
  };
});

jest.mock('./PerpsAccountLogoutPopup', () => {
  const ReactModule = require('react');
  const { View } = require('react-native');
  return {
    PerpsAccountLogoutPopup: ({ visible }: { visible?: boolean }) =>
      ReactModule.createElement(View, {
        accessibilityLabel: String(!!visible),
        testID: 'popup-logout',
      }),
  };
});

jest.mock('./PerpsAgentsLimitModal', () => {
  const ReactModule = require('react');
  const { View } = require('react-native');
  return {
    PerpsAgentsLimitModal: ({ visible }: { visible?: boolean }) =>
      ReactModule.createElement(View, {
        accessibilityLabel: String(!!visible),
        testID: 'popup-agents-limit',
      }),
  };
});

jest.mock('./PerpsGuidePopup', () => {
  const ReactModule = require('react');
  const { View } = require('react-native');
  return {
    PerpsGuidePopup: ({ visible }: { visible?: boolean }) =>
      ReactModule.createElement(View, {
        accessibilityLabel: String(!!visible),
        testID: 'popup-guide',
      }),
  };
});

jest.mock('./PerpsDepositPopup', () => {
  const ReactModule = require('react');
  const { View } = require('react-native');
  return {
    PerpsDepositPopup: ({ visible }: { visible?: boolean }) =>
      ReactModule.createElement(View, {
        accessibilityLabel: String(!!visible),
        testID: 'popup-deposit',
      }),
  };
});

jest.mock('./PerpsWithdrawPopup', () => {
  const ReactModule = require('react');
  const { View } = require('react-native');
  return {
    PerpsWithdrawPopup: ({ visible }: { visible?: boolean }) =>
      ReactModule.createElement(View, {
        accessibilityLabel: String(!!visible),
        testID: 'popup-withdraw',
      }),
  };
});

jest.mock('./PerpsSpotSwapPopup', () => {
  const ReactModule = require('react');
  const { Pressable } = require('react-native');
  return {
    PerpsSpotSwapPopup: ({
      onDepositPress,
      visible,
    }: {
      onDepositPress?: () => void;
      visible?: boolean;
    }) =>
      ReactModule.createElement(Pressable, {
        accessibilityLabel: String(!!visible),
        onPress: onDepositPress,
        testID: 'popup-swap',
      }),
  };
});

jest.mock('./PerpsPositionSection/PerpsRiskLevelPopup', () => {
  const ReactModule = require('react');
  const { View } = require('react-native');
  return {
    PerpsRiskLevelPopup: ({
      currentPrice,
      direction,
    }: {
      currentPrice: number;
      direction: string;
    }) =>
      ReactModule.createElement(View, {
        accessibilityLabel: `${direction}:${currentPrice}`,
        testID: 'popup-risk',
      }),
  };
});

jest.mock('./PerpsInvitePopup', () => {
  const ReactModule = require('react');
  const { View } = require('react-native');
  return {
    PerpsInvitePopup: ({ visible }: { visible?: boolean }) =>
      ReactModule.createElement(View, {
        accessibilityLabel: String(!!visible),
        testID: 'popup-invite',
      }),
  };
});

const createBaseProps = () => ({
  currentPerpsAccount: null,
  onLogin: jest.fn(async () => undefined),
  onLogout: jest.fn(),
  onDeleteAgent: jest.fn(async () => undefined),
  onWithdraw: jest.fn(async () => true),
  onSpotOrder: jest.fn(),
  onApproveStatus: jest.fn(async () => undefined),
  onSafeSetReference: jest.fn(async () => undefined),
  selectedRiskCoin: null as string | null,
  onCloseRiskPopup: jest.fn(),
  isShowInvite: false,
  setIsShowInvite: jest.fn(),
});

describe('PerpsPopupGroup', () => {
  beforeEach(() => {
    mockPopupState = {
      isShowLoginPopup: false,
      isShowLogoutPopup: false,
      isShowGuidePopup: false,
      isShowDepositPopup: false,
      isShowWithdrawPopup: false,
      isShowSwapPopup: false,
      isShowDeleteAgentPopup: false,
    };
    mockSetPopupState.mockClear();
  });

  it('does not mount closed bottom-sheet popups on initial render', () => {
    const screen = render(<PerpsPopupGroup {...createBaseProps()} />);

    expect(screen.queryByTestId('popup-login')).toBeNull();
    expect(screen.queryByTestId('popup-logout')).toBeNull();
    expect(screen.queryByTestId('popup-guide')).toBeNull();
    expect(screen.queryByTestId('popup-deposit')).toBeNull();
    expect(screen.queryByTestId('popup-withdraw')).toBeNull();
    expect(screen.queryByTestId('popup-swap')).toBeNull();
    expect(screen.queryByTestId('popup-invite')).toBeNull();
    expect(screen.queryByTestId('popup-risk')).toBeNull();
    expect(screen.getByTestId('popup-agents-limit')).toBeOnTheScreen();
  });

  it('mounts funding popups on first open, keeps them mounted on close, and toggles StoreActivityBoundary', () => {
    const props = createBaseProps();
    const screen = render(<PerpsPopupGroup {...props} />);

    act(() => {
      emitPopupState(prev => ({ ...prev, isShowDepositPopup: true }));
    });

    expect(screen.getByTestId('popup-deposit').props.accessibilityLabel).toBe(
      'true',
    );
    expect(
      screen.getByTestId('activity-boundary-perps-simple-deposit-popup').props
        .accessibilityState.disabled,
    ).toBe(false);

    act(() => {
      emitPopupState(prev => ({ ...prev, isShowDepositPopup: false }));
    });

    // Remains mounted so programmatic close animations can complete.
    expect(screen.getByTestId('popup-deposit').props.accessibilityLabel).toBe(
      'false',
    );
    expect(
      screen.getByTestId('activity-boundary-perps-simple-deposit-popup').props
        .accessibilityState.disabled,
    ).toBe(true);
  });

  it('keeps swap mounted underneath when deposit opens from swap', () => {
    const props = createBaseProps();
    mockPopupState = { ...mockPopupState, isShowSwapPopup: true };
    const screen = render(<PerpsPopupGroup {...props} />);

    fireEvent.press(screen.getByTestId('popup-swap'));

    expect(screen.getByTestId('popup-swap').props.accessibilityLabel).toBe(
      'true',
    );
    expect(screen.getByTestId('popup-deposit').props.accessibilityLabel).toBe(
      'true',
    );
  });

  it('mounts risk level popup only when a risk coin is selected', () => {
    const props = createBaseProps();
    const screen = render(<PerpsPopupGroup {...props} />);
    expect(screen.queryByTestId('popup-risk')).toBeNull();

    screen.rerender(<PerpsPopupGroup {...props} selectedRiskCoin="BTC" />);
    expect(screen.getByTestId('popup-risk').props.accessibilityLabel).toBe(
      'Long:100000',
    );

    screen.rerender(<PerpsPopupGroup {...props} selectedRiskCoin={null} />);
    expect(screen.queryByTestId('popup-risk')).toBeNull();
  });
});
