import { PERPS_PRO_DIALOG_TOKENS } from '../common/perpsProDialogVisual';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import React from 'react';
import { Keyboard, Platform, StyleSheet } from 'react-native';

const mockBlur = jest.fn();
const mockBottomSheetInputProps = jest.fn();
const mockClear = jest.fn();
const mockFocus = jest.fn();
const mockInputProps = jest.fn();
let mockIsLight = true;

jest.mock('@/assets/icons/common/next-search-cc.svg', () => {
  const ReactModule = require('react');
  const { View } = require('react-native');
  return (props: object) => ReactModule.createElement(View, props);
});

jest.mock('@/assets/icons/common/next-close-circle.svg', () => {
  const ReactModule = require('react');
  const { View } = require('react-native');
  return (props: object) => ReactModule.createElement(View, props);
});

jest.mock('@/assets/icons/common/next-close-circle-dark.svg', () => {
  const ReactModule = require('react');
  const { View } = require('react-native');
  return (props: object) => ReactModule.createElement(View, props);
});

jest.mock('@/components/Typography', () => {
  const ReactNative = require('react-native');
  return {
    Text: ReactNative.Text,
  };
});

jest.mock('./PerpsProNativeSearchInput', () => {
  const ReactModule = require('react');
  const ReactNative = require('react-native');
  return {
    PerpsProNativeSearchInput: ReactModule.forwardRef(
      (props: Record<string, unknown>, ref: React.Ref<unknown>) => {
        mockInputProps(props);
        ReactModule.useImperativeHandle(ref, () => ({
          blur: () => {
            mockBlur();
            (props.onBlur as (() => void) | undefined)?.();
          },
          clear: mockClear,
          focus: () => {
            mockFocus();
            (props.onFocus as (() => void) | undefined)?.();
          },
        }));
        return ReactModule.createElement(ReactNative.TextInput, props);
      },
    ),
  };
});

jest.mock('@/hooks/theme', () => ({
  useThemeTurbo: ({ getStyle }: { getStyle: (input: object) => object }) => {
    const colorsTurbo = new Proxy(
      {},
      {
        get: (_target, key) => String(key),
      },
    );
    return {
      colorsTurbo,
      isLight: mockIsLight,
      styles: getStyle({ colorsTurbo, isLight: mockIsLight }),
    };
  },
}));

jest.mock('@/utils/styles', () => ({
  createGetStylesTurbo: (getStyle: unknown) => getStyle,
}));

jest.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key: string) => (key === 'global.Cancel' ? 'Cancel' : key),
  }),
}));

jest.mock('../common/PerpsProBottomSheetTextInput', () => {
  const ReactModule = require('react');
  const { TextInput } = require('react-native');

  return {
    PerpsProBottomSheetTextInput: ReactModule.forwardRef(
      (props: Record<string, unknown>, ref: React.Ref<unknown>) => {
        mockBottomSheetInputProps(props);
        ReactModule.useImperativeHandle(ref, () => ({
          blur: () => {
            mockBlur();
            (props.onBlur as (() => void) | undefined)?.();
          },
          clear: mockClear,
          focus: () => {
            mockFocus();
            (props.onFocus as (() => void) | undefined)?.();
          },
        }));
        return ReactModule.createElement(TextInput, props);
      },
    ),
  };
});

const { PerpsProMarketSearchBar } =
  require('./PerpsProMarketSearchBar') as typeof import('./PerpsProMarketSearchBar');

const getLatestInputProps = () =>
  mockInputProps.mock.calls[mockInputProps.mock.calls.length - 1][0];

describe('PerpsProMarketSearchBar', () => {
  it.each([
    ['ios', true],
    ['ios', false],
    ['android', true],
    ['android', false],
  ] as const)(
    'uses mint for %s search with isLight=%s',
    (platform, isLight) => {
      const previousPlatform = Platform.OS;
      mockIsLight = isLight;
      Object.defineProperty(Platform, 'OS', {
        configurable: true,
        value: platform,
      });
      try {
        const view = render(
          <PerpsProMarketSearchBar
            onChangeText={jest.fn()}
            onFocusChange={jest.fn()}
            placeholder="Search Token"
            value="ETH"
          />,
        );
        expect(screen.getByTestId('market-search').props).toMatchObject({
          cursorColor: PERPS_PRO_DIALOG_TOKENS.actionBackground,
          selectionColor: PERPS_PRO_DIALOG_TOKENS.actionBackground,
        });
        view.unmount();
      } finally {
        Object.defineProperty(Platform, 'OS', {
          configurable: true,
          value: previousPlatform,
        });
      }
    },
  );

  beforeEach(() => {
    jest.clearAllMocks();
    mockIsLight = true;
  });

  it('matches the 46px resting design without a native placeholder', () => {
    const onFocusChange = jest.fn();
    render(
      <PerpsProMarketSearchBar
        onChangeText={jest.fn()}
        onFocusChange={onFocusChange}
        placeholder="Search Token"
        value=""
      />,
    );

    const containerStyle = StyleSheet.flatten(
      screen.getByTestId('perps-pro-market-search-input-container').props.style,
    );
    expect(containerStyle).toEqual(
      expect.objectContaining({
        backgroundColor: 'neutral-bg-5',
        borderRadius: 12,
        gap: 16,
        height: 46,
        marginRight: 4,
        paddingHorizontal: 16,
      }),
    );
    expect(screen.getByText('Search Token').props.style).toEqual(
      expect.objectContaining({
        color: 'neutral-secondary',
        fontFamily: 'SF Pro Rounded',
        fontSize: 16,
        fontWeight: '500',
        lineHeight: 20,
      }),
    );

    const restingInputStyle = StyleSheet.flatten(getLatestInputProps().style);
    expect(getLatestInputProps().defaultValue).toBe('');
    expect(getLatestInputProps().placeholder).toBeUndefined();
    expect(getLatestInputProps().value).toBeUndefined();
    expect(mockBottomSheetInputProps).not.toHaveBeenCalled();
    expect(restingInputStyle).toEqual(
      expect.objectContaining({
        fontFamily: 'SF Pro Rounded',
        fontSize: 16,
        fontWeight: '700',
        height: 20,
        includeFontPadding: false,
        lineHeight: 20,
        paddingVertical: 0,
      }),
    );

    fireEvent.press(screen.getByTestId('perps-pro-market-search-focus-mask'));
    expect(mockFocus).toHaveBeenCalledTimes(1);
    expect(onFocusChange).toHaveBeenCalledWith(true);
    const cancel = screen.getByTestId('market-search-cancel');
    expect(StyleSheet.flatten(cancel.props.style)).toMatchObject({
      flexShrink: 0,
      minWidth: 49,
    });
    expect(StyleSheet.flatten(cancel.props.style).width).toBeUndefined();
    expect(
      cancel.findAll(node => node.props.numberOfLines === 1).length,
    ).toBeGreaterThan(0);
    expect(
      screen.getByTestId('perps-pro-market-search-active-placeholder'),
    ).toBeTruthy();
    expect(getLatestInputProps().selection).toBeUndefined();
    expect(StyleSheet.flatten(getLatestInputProps().style)).toEqual(
      restingInputStyle,
    );
  });

  it('keeps clear focused and makes Cancel clear, blur, and dismiss the keyboard', () => {
    const keyboardDismissSpy = jest
      .spyOn(Keyboard, 'dismiss')
      .mockImplementation(jest.fn());
    const onChangeText = jest.fn();
    const onFocusChange = jest.fn();
    const { rerender } = render(
      <PerpsProMarketSearchBar
        onChangeText={onChangeText}
        onFocusChange={onFocusChange}
        placeholder="Search Token"
        value=""
      />,
    );

    fireEvent.press(screen.getByTestId('perps-pro-market-search-focus-mask'));
    fireEvent.changeText(screen.getByTestId('market-search'), '中文');
    expect(onChangeText).toHaveBeenLastCalledWith('中文');
    rerender(
      <PerpsProMarketSearchBar
        onChangeText={onChangeText}
        onFocusChange={onFocusChange}
        placeholder="Search Token"
        value="中文"
      />,
    );

    expect(getLatestInputProps().defaultValue).toBe('');
    expect(getLatestInputProps().selection).toBeUndefined();
    expect(getLatestInputProps().value).toBeUndefined();
    expect(
      screen.getByTestId('perps-pro-market-search-clear-light'),
    ).toBeTruthy();
    fireEvent.press(screen.getByTestId('market-search-clear'));
    expect(onChangeText).toHaveBeenLastCalledWith('');
    expect(mockClear).toHaveBeenCalledTimes(1);
    expect(mockBlur).not.toHaveBeenCalled();

    act(() => {
      fireEvent.press(screen.getByTestId('market-search-cancel'));
    });
    expect(onChangeText).toHaveBeenLastCalledWith('');
    expect(mockBlur).toHaveBeenCalledTimes(1);
    expect(mockClear).toHaveBeenCalledTimes(2);
    expect(onFocusChange).toHaveBeenLastCalledWith(false);
    expect(keyboardDismissSpy).toHaveBeenCalledTimes(1);
    keyboardDismissSpy.mockRestore();
  });

  it('uses the dark clear asset without changing active geometry', () => {
    mockIsLight = false;
    render(
      <PerpsProMarketSearchBar
        onChangeText={jest.fn()}
        onFocusChange={jest.fn()}
        placeholder="Search Token"
        value="ETH"
      />,
    );

    expect(
      screen.getByTestId('perps-pro-market-search-clear-dark'),
    ).toBeTruthy();
    expect(
      StyleSheet.flatten(
        screen.getByTestId('perps-pro-market-search-input-container').props
          .style,
      ),
    ).toEqual(
      expect.objectContaining({
        backgroundColor: 'neutral-bg-2',
        borderRadius: 12,
        height: 46,
        paddingHorizontal: 16,
      }),
    );
    expect(StyleSheet.flatten(getLatestInputProps().style)).toEqual(
      expect.objectContaining({ color: 'neutral-title-1' }),
    );
  });

  it('keeps Android on the Bottom Sheet managed input path', () => {
    const originalPlatform = Platform.OS;
    Object.defineProperty(Platform, 'OS', {
      configurable: true,
      value: 'android',
    });

    try {
      render(
        <PerpsProMarketSearchBar
          onChangeText={jest.fn()}
          onFocusChange={jest.fn()}
          placeholder="Search Token"
          value="ETH"
        />,
      );

      expect(mockBottomSheetInputProps).toHaveBeenCalled();
      expect(mockInputProps).not.toHaveBeenCalled();
      expect(
        mockBottomSheetInputProps.mock.calls[
          mockBottomSheetInputProps.mock.calls.length - 1
        ][0].value,
      ).toBe('ETH');
    } finally {
      Object.defineProperty(Platform, 'OS', {
        configurable: true,
        value: originalPlatform,
      });
    }
  });
});
