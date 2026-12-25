import React from 'react';
import { StyleSheet } from 'react-native';
import { fireEvent, render, screen } from '@testing-library/react-native';
import type { KeyringAccountWithAlias } from '@/types/account';

const mockNavigateToHomeWithAccount = jest.fn();

const mockMoreIcon = jest.fn((_props: Record<string, unknown>) => null);
const mockShadowView = jest.fn(
  (props: { children: React.ReactNode; style?: unknown }) => props.children,
);
let mockIsLight = true;

jest.mock('@/assets2024/icons/common/more-cc.svg', () => ({
  __esModule: true,
  default: (props: Record<string, unknown>) => mockMoreIcon(props),
}));
jest.mock(
  '@/components/AccountSwitcher/icons/correct-cc.svg',
  () => () => null,
);

jest.mock('@/hooks/theme', () => ({
  useTheme2024: ({ getStyle }: { getStyle?: (ctx: any) => any } = {}) => {
    const colors2024 = new Proxy({}, { get: (_target, prop) => String(prop) });
    const ctx = { colors2024, isLight: mockIsLight };
    return {
      ...ctx,
      styles: getStyle ? getStyle(ctx) : {},
    };
  },
}));

jest.mock('@/hooks/homeNavigation', () => ({
  navigateToHomeWithAccount: (...args: unknown[]) =>
    mockNavigateToHomeWithAccount(...args),
}));

jest.mock('@/utils/styles', () => ({
  createGetStyles2024: (fn: unknown) => fn,
}));

jest.mock('@rabby-wallet/base-utils', () => ({
  addressUtils: {
    isSameAddress: (a: string, b: string) => a === b,
  },
}));

jest.mock('react-native-haptic-feedback', () => ({
  trigger: jest.fn(),
}));

jest.mock('./AddressItemContextMenu', () => ({
  AddressItemContextMenu: ({ children }: { children: React.ReactNode }) =>
    children,
}));

jest.mock('./AddressItemInner2024', () => ({
  AddressItemInner2024: ({ account }: { account: { address: string } }) => {
    const { Text } = require('react-native');
    return <Text>{account.address}</Text>;
  },
}));

jest.mock('./AddressItemShadowView', () => ({
  AddressItemShadowView: (props: {
    children: React.ReactNode;
    style?: unknown;
  }) => mockShadowView(props),
}));

jest.mock('./MultiAssets/hooks', () => ({
  isTabsSwiping: { value: false },
}));

const { AddressItemEntry } =
  require('./AddressItem') as typeof import('./AddressItem');

describe('AddressItemEntry', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockIsLight = true;
  });

  it('keeps wallet selection and address management as separate press targets', () => {
    const account = {
      address: '0x1234',
      type: 'Simple Key Pair',
      brandName: 'Rabby',
    } satisfies KeyringAccountWithAlias;
    const onManage = jest.fn();

    render(
      <AddressItemEntry
        account={account}
        onManage={onManage}
        manageAccessibilityLabel="Manage wallet"
      />,
    );

    fireEvent.press(screen.getByLabelText('Manage wallet'));

    expect(mockMoreIcon).toHaveBeenCalledWith(
      expect.objectContaining({ width: 18, height: 18 }),
    );
    expect(onManage).toHaveBeenCalledTimes(1);
    expect(mockNavigateToHomeWithAccount).not.toHaveBeenCalled();

    fireEvent.press(screen.getByText(account.address));

    expect(mockNavigateToHomeWithAccount).toHaveBeenCalledWith(account);
    expect(onManage).toHaveBeenCalledTimes(1);
  });

  it('uses neutral-bg-5 border in dark mode and neutral-bg-1 border in light mode', () => {
    const account = {
      address: '0x1234',
      type: 'Simple Key Pair',
      brandName: 'Rabby',
    } satisfies KeyringAccountWithAlias;

    mockIsLight = true;
    const view = render(<AddressItemEntry account={account} />);
    const lightShadowStyle = StyleSheet.flatten(
      mockShadowView.mock.calls[0]?.[0]?.style as any,
    );
    expect(lightShadowStyle).toMatchObject({
      backgroundColor: 'neutral-bg-1',
      borderColor: 'neutral-bg-1',
    });

    mockShadowView.mockClear();
    mockIsLight = false;
    view.rerender(<AddressItemEntry account={account} />);
    const darkShadowStyle = StyleSheet.flatten(
      mockShadowView.mock.calls[0]?.[0]?.style as any,
    );
    expect(darkShadowStyle).toMatchObject({
      backgroundColor: 'neutral-bg-2',
      borderColor: 'neutral-bg-5',
    });
  });

  it('guards the manage button against long presses and long-press release leaks', async () => {
    jest.useFakeTimers();
    try {
      const account = {
        address: '0x1234',
        type: 'Simple Key Pair',
        brandName: 'Rabby',
      } satisfies KeyringAccountWithAlias;
      const onManage = jest.fn();

      render(
        <AddressItemEntry
          account={account}
          onManage={onManage}
          manageAccessibilityLabel="Manage wallet"
        />,
      );

      const manageButton = screen.getByLabelText('Manage wallet');
      const pressabilityConfig =
        manageButton.props.onStartShouldSetResponder?.testOnly_pressabilityConfig?.();
      expect(pressabilityConfig?.delayLongPress).toBe(200);
      expect(typeof pressabilityConfig?.onLongPress).toBe('function');

      // 1. Long press recognized on the manage button should not trigger onManage
      fireEvent(manageButton, 'pressIn');
      jest.advanceTimersByTime(200);
      fireEvent(manageButton, 'longPress');
      fireEvent(manageButton, 'pressOut');
      fireEvent.press(manageButton);
      expect(onManage).not.toHaveBeenCalled();

      // 2. Long press whose onLongPress was cancelled (e.g. slight finger jitter > 10pt)
      //    must still block the trailing press after >= 200ms hold
      fireEvent(manageButton, 'pressIn');
      jest.advanceTimersByTime(260);
      fireEvent(manageButton, 'pressOut');
      fireEvent.press(manageButton);
      expect(onManage).not.toHaveBeenCalled();

      // 3. After a terminated press (e.g. native context menu opens and cancels touch),
      //    subsequent short taps and accessibility presses still work
      fireEvent(manageButton, 'pressIn');
      jest.advanceTimersByTime(350);
      fireEvent(manageButton, 'pressOut');
      await Promise.resolve();

      fireEvent(manageButton, 'pressIn');
      jest.advanceTimersByTime(80);
      fireEvent(manageButton, 'pressOut');
      fireEvent.press(manageButton);
      expect(onManage).toHaveBeenCalledTimes(1);

      await Promise.resolve();
      fireEvent.press(manageButton);
      expect(onManage).toHaveBeenCalledTimes(2);
    } finally {
      jest.useRealTimers();
    }
  });

  it('blocks row press when a long press leaks without firing onLongPress', async () => {
    jest.useFakeTimers();
    try {
      const account = {
        address: '0x1234',
        type: 'Simple Key Pair',
        brandName: 'Rabby',
      } satisfies KeyringAccountWithAlias;
      const onSelect = jest.fn();

      render(<AddressItemEntry account={account} onSelect={onSelect} />);

      const row = screen.getByText(account.address);

      fireEvent(row, 'pressIn');
      jest.advanceTimersByTime(250);
      fireEvent(row, 'pressOut');
      fireEvent.press(row);

      expect(onSelect).not.toHaveBeenCalled();
      expect(mockNavigateToHomeWithAccount).not.toHaveBeenCalled();

      await Promise.resolve();

      fireEvent(row, 'pressIn');
      jest.advanceTimersByTime(60);
      fireEvent(row, 'pressOut');
      fireEvent.press(row);

      expect(onSelect).toHaveBeenCalledTimes(1);
      expect(mockNavigateToHomeWithAccount).toHaveBeenCalledWith(account);
    } finally {
      jest.useRealTimers();
    }
  });

  it('keeps the initial press start time when a touch leaves and re-enters PressRect', () => {
    jest.useFakeTimers();
    try {
      const account = {
        address: '0x1234',
        type: 'Simple Key Pair',
        brandName: 'Rabby',
      } satisfies KeyringAccountWithAlias;
      const onManage = jest.fn();

      render(
        <AddressItemEntry
          account={account}
          onManage={onManage}
          manageAccessibilityLabel="Manage wallet"
        />,
      );

      const manageButton = screen.getByLabelText('Manage wallet');
      const target = {
        measure: (
          cb: (
            x: number,
            y: number,
            width: number,
            height: number,
            pageX: number,
            pageY: number,
          ) => void,
        ) => cb(0, 0, 30, 30, 100, 100),
      };
      const createResponderEvent = (
        registrationName: string,
        pageX: number,
        pageY: number,
      ) => ({
        currentTarget: target,
        target,
        dispatchConfig: { registrationName },
        persist: jest.fn(),
        stopPropagation: jest.fn(),
        nativeEvent: {
          pageX,
          pageY,
          touches: [{ pageX, pageY }],
          changedTouches: [{ pageX, pageY }],
        },
      });

      // Scenario 1: 0ms down -> 150ms leave -> 300ms re-enter -> 360ms release
      fireEvent(
        manageButton,
        'responderGrant',
        createResponderEvent('onResponderGrant', 110, 110),
      );
      jest.advanceTimersByTime(150);
      fireEvent(
        manageButton,
        'responderMove',
        createResponderEvent('onResponderMove', 300, 300),
      );
      jest.advanceTimersByTime(150);
      fireEvent(
        manageButton,
        'responderMove',
        createResponderEvent('onResponderMove', 110, 110),
      );
      jest.advanceTimersByTime(60);
      fireEvent(
        manageButton,
        'responderRelease',
        createResponderEvent('onResponderRelease', 110, 110),
      );
      expect(onManage).not.toHaveBeenCalled();

      // Scenario 2: 0ms down -> 50ms leave (triggers delayed onPressOut at 130ms)
      // -> 100ms re-enter -> 250ms release must still be blocked
      fireEvent(
        manageButton,
        'responderGrant',
        createResponderEvent('onResponderGrant', 110, 110),
      );
      jest.advanceTimersByTime(50);
      fireEvent(
        manageButton,
        'responderMove',
        createResponderEvent('onResponderMove', 300, 300),
      );
      jest.advanceTimersByTime(50);
      fireEvent(
        manageButton,
        'responderMove',
        createResponderEvent('onResponderMove', 110, 110),
      );
      jest.advanceTimersByTime(150);
      fireEvent(
        manageButton,
        'responderRelease',
        createResponderEvent('onResponderRelease', 110, 110),
      );
      expect(onManage).not.toHaveBeenCalled();

      // Scenario 3: leave and release outside, then accessibility onClick still works
      fireEvent(
        manageButton,
        'responderGrant',
        createResponderEvent('onResponderGrant', 110, 110),
      );
      jest.advanceTimersByTime(150);
      fireEvent(
        manageButton,
        'responderMove',
        createResponderEvent('onResponderMove', 300, 300),
      );
      jest.advanceTimersByTime(100);
      fireEvent(
        manageButton,
        'responderRelease',
        createResponderEvent('onResponderRelease', 300, 300),
      );
      expect(onManage).not.toHaveBeenCalled();

      jest.advanceTimersByTime(250);
      fireEvent(manageButton, 'click', {
        currentTarget: target,
        target,
        dispatchConfig: { phasedRegistrationNames: { bubbled: 'onClick' } },
        stopPropagation: jest.fn(),
        nativeEvent: {},
      });
      expect(onManage).toHaveBeenCalledTimes(1);
    } finally {
      jest.useRealTimers();
    }
  });
});
