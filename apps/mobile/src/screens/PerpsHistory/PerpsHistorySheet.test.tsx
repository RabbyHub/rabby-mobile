import { act, fireEvent, render, screen } from '@testing-library/react-native';
import React, { useState } from 'react';
import { BackHandler, Pressable, StyleSheet, Text } from 'react-native';

const mockPresent = jest.fn();
const mockDismiss = jest.fn();
const mockSheetProps = jest.fn();
const mockNavigation = {
  addListener: jest.fn(() => jest.fn()),
  setOptions: jest.fn(),
};
let mockFocused = true;
let mockLight = true;
let mockHeight = 852;
const mockState = {
  userFills: [
    { hash: 'btc-old', coin: 'BTC', time: 10, oid: 1 },
    { hash: 'eth-new', coin: 'ETH', time: 40, oid: 2 },
    { hash: 'btc-new', coin: 'BTC', time: 30, oid: 3 },
  ],
  localLoadingHistory: [{ hash: 'pending', usdValue: '5', time: 50 }],
  userAccountHistory: [{ hash: 'transfer', usdValue: '3', time: 20 }],
  marketDataMap: {},
  fillsOrderTpOrSl: {},
};
const mockTips = { visible: false };
const mockHideTips = jest.fn(() => {
  mockTips.visible = false;
});

jest.mock('@react-navigation/native', () => ({
  useIsFocused: () => mockFocused,
}));
jest.mock('@/hooks/navigation', () => ({
  useRabbyAppNavigation: () => mockNavigation,
}));
jest.mock('@/core/dimensions', () => ({
  useWindowDimensions: () => ({ height: mockHeight, width: 382 }),
}));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 47, bottom: 34 }),
}));
jest.mock('@/hooks/perps/usePerpsStore', () => ({
  perpsStore: (selector: (state: typeof mockState) => unknown) =>
    selector(mockState),
}));
jest.mock('@/hooks/useTipsPopup', () => ({
  useTipsPopup: () => ({
    state: mockTips,
    hideTipsPopupIfCurrent: mockHideTips,
  }),
}));
jest.mock('@/hooks/theme', () => ({
  useThemeTurbo: ({ getStyle }: { getStyle: (input: object) => object }) => {
    const colorsTurbo = new Proxy({}, { get: (_target, key) => String(key) });
    return {
      colorsTurbo,
      isLight: mockLight,
      styles: getStyle({
        colorsTurbo,
        isLight: mockLight,
        safeAreaInsets: { bottom: 34 },
      }),
    };
  },
}));
jest.mock('@/utils/styles', () => ({
  createGetStylesTurbo: (getStyle: unknown) => getStyle,
}));
jest.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));
jest.mock('@/components/Typography', () => ({
  Text: require('react-native').Text,
}));
jest.mock('@/components/customized/BottomSheetHandle', () => ({
  BottomSheetHandlableView: require('react-native').View,
}));
jest.mock('@/components/GlobalBottomSheetModal/utils-help', () => ({
  makeBottomSheetProps: () => ({}),
}));
jest.mock('@gorhom/bottom-sheet', () => ({
  BottomSheetFlatList: require('react-native').FlatList,
}));
jest.mock('@/components/customized/BottomSheet', () => {
  const ReactModule = require('react');
  return {
    AppBottomSheetModal: ReactModule.forwardRef(
      (
        { children, ...props }: React.PropsWithChildren,
        ref: React.Ref<unknown>,
      ) => {
        mockSheetProps(props);
        ReactModule.useImperativeHandle(ref, () => ({
          present: mockPresent,
          dismiss: mockDismiss,
        }));
        return ReactModule.createElement(
          require('react-native').View,
          null,
          children,
        );
      },
    ),
  };
});

// Keep the real list and its detail-selection state; native detail contents are
// outside this component test's back-stack and filtering contract.
jest.mock('../Perps/components/PerpsHistorySection/PerpsHistoryItem', () => ({
  PerpsHistoryItem: ({ fill, onPress }: any) => {
    const {
      Pressable: NativePressable,
      Text: NativeText,
    } = require('react-native');
    return require('react').createElement(
      NativePressable,
      { onPress: () => onPress(fill) },
      require('react').createElement(NativeText, null, fill.hash),
    );
  },
}));
jest.mock(
  '../Perps/components/PerpsHistorySection/PerpsHistoryAccountItem',
  () => ({
    PerpsHistoryAccountItem: ({ data, onPress }: any) => {
      const {
        Pressable: NativePressable,
        Text: NativeText,
      } = require('react-native');
      return require('react').createElement(
        NativePressable,
        { onPress: () => onPress(data) },
        require('react').createElement(NativeText, null, data.hash),
      );
    },
  }),
);
jest.mock(
  '../Perps/components/PerpsHistorySection/PerpsHistoryDetailPopup',
  () => ({
    PerpsHistoryDetailPopup: ({ visible }: { visible: boolean }) =>
      visible
        ? require('react').createElement(
            require('react-native').Text,
            null,
            'fill-detail',
          )
        : null,
  }),
);
jest.mock(
  '../Perps/components/PerpsHistorySection/PerpsHistoryTransferPopup',
  () => ({
    PerpsHistoryTransferPopup: ({ visible }: { visible: boolean }) =>
      visible
        ? require('react').createElement(
            require('react-native').Text,
            null,
            'transfer-detail',
          )
        : null,
  }),
);
jest.mock('../Perps/components/PerpsHistorySection/PerpsHistoryEmpty', () => ({
  PerpsHistoryEmpty: () => null,
}));

import {
  getPerpsHistorySheetHeight,
  PerpsHistorySheet,
} from './PerpsHistorySheet';

const Harness = ({ coin }: { coin?: string }) => {
  const [visible, setVisible] = useState(false);
  return (
    <>
      <Pressable onPress={() => setVisible(true)}>
        <Text>Open history</Text>
      </Pressable>
      {visible && (
        <PerpsHistorySheet coin={coin} onClose={() => setVisible(false)} />
      )}
    </>
  );
};
const latestSheetProps = () => mockSheetProps.mock.calls.at(-1)![0];

describe('simple Perps history sheet', () => {
  let back: () => boolean | null | undefined;
  const removeBack = jest.fn();
  beforeEach(() => {
    jest.clearAllMocks();
    mockFocused = true;
    mockLight = true;
    mockHeight = 852;
    mockTips.visible = false;
    jest
      .spyOn(BackHandler, 'addEventListener')
      .mockImplementation((_event, handler) => {
        back = handler;
        return { remove: removeBack };
      });
  });
  afterEach(() => jest.restoreAllMocks());

  it('opens mixed history in time order and closes tips, details, then history', () => {
    render(<Harness />);
    expect(mockPresent).not.toHaveBeenCalled();
    fireEvent.press(screen.getByText('Open history'));
    expect(mockPresent).toHaveBeenCalledTimes(1);
    expect(latestSheetProps().snapPoints).toEqual([748]);
    expect(
      screen
        .getAllByText(/^(pending|transfer|btc-|eth-)/)
        .map(node => node.props.children),
    ).toEqual(['pending', 'eth-new', 'btc-new', 'transfer', 'btc-old']);
    expect(
      StyleSheet.flatten(screen.getByTestId('perps-history-sheet').props.style)
        .backgroundColor,
    ).toBe('neutral-bg-0');

    fireEvent.press(screen.getByText('btc-new'));
    expect(screen.getByText('fill-detail')).toBeTruthy();
    mockTips.visible = true;
    act(() => {
      expect(back()).toBe(true);
    });
    expect(mockHideTips).toHaveBeenCalledWith(mockTips);
    expect(screen.getByText('fill-detail')).toBeTruthy();
    act(() => {
      back();
    });
    expect(screen.queryByText('fill-detail')).toBeNull();
    expect(mockDismiss).not.toHaveBeenCalled();

    fireEvent.press(screen.getByText('transfer'));
    act(() => {
      back();
    });
    expect(screen.queryByText('transfer-detail')).toBeNull();
    act(() => {
      back();
    });
    expect(mockDismiss).toHaveBeenCalledTimes(1);
    act(() => latestSheetProps().onDismiss());
    expect(screen.queryByTestId('perps-history-sheet')).toBeNull();
    expect(removeBack).toHaveBeenCalled();
    fireEvent.press(screen.getByText('Open history'));
    expect(mockPresent).toHaveBeenCalledTimes(2);
  });

  it('keeps coin filtering, short-screen height, and dark background local to the sheet', () => {
    mockLight = false;
    mockHeight = 667;
    render(<Harness coin="BTC" />);
    fireEvent.press(screen.getByText('Open history'));
    expect(screen.queryByText('pending')).toBeNull();
    expect(screen.queryByText('eth-new')).toBeNull();
    expect(
      screen.getAllByText(/^btc-/).map(node => node.props.children),
    ).toEqual(['btc-new', 'btc-old']);
    expect(mockState.userFills.map(fill => fill.hash)).toEqual([
      'btc-old',
      'eth-new',
      'btc-new',
    ]);
    expect(latestSheetProps().snapPoints).toEqual([604]);
    expect(getPerpsHistorySheetHeight(667, 44)).toBe(607);
    expect(
      StyleSheet.flatten(screen.getByTestId('perps-history-sheet').props.style)
        .backgroundColor,
    ).toBe('neutral-bg-1');
  });

  it('unmounts the history session when its source screen loses focus', () => {
    const view = render(<Harness />);
    fireEvent.press(screen.getByText('Open history'));
    mockFocused = false;
    view.rerender(<Harness />);
    expect(screen.queryByTestId('perps-history-sheet')).toBeNull();
    expect(mockDismiss).toHaveBeenCalled();
    expect(removeBack).toHaveBeenCalled();
  });
});
