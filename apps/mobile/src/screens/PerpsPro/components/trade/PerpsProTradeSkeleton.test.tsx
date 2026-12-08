import { render, screen } from '@testing-library/react-native';
import React from 'react';
import { Platform, StyleSheet } from 'react-native';

jest.mock('react-native-haptic-feedback', () => ({
  trigger: jest.fn(),
}));

jest.mock('@/assets2024/icons/perps/PerpsProTradeAmountSliderThumb.svg', () => {
  const ReactModule = require('react');
  return (props: object) =>
    ReactModule.createElement(require('react-native').View, props);
});

jest.mock('@/assets2024/icons/perps/PerpsProAvailableAdd.svg', () => {
  const ReactModule = require('react');
  const { View } = require('react-native');
  return (props: object) => ReactModule.createElement(View, props);
});

jest.mock('@/assets2024/icons/perps/PerpsProAmountUnitSwitch.svg', () => {
  const ReactModule = require('react');
  const { View } = require('react-native');
  return (props: object) => ReactModule.createElement(View, props);
});

jest.mock('@/assets2024/icons/common/checkbox-empty-cc.svg', () => {
  const ReactModule = require('react');
  const { View } = require('react-native');
  return (props: object) => ReactModule.createElement(View, props);
});

jest.mock('@/assets2024/icons/common/checkbox-filled-brand.svg', () => {
  const ReactModule = require('react');
  const { View } = require('react-native');
  return (props: object) => ReactModule.createElement(View, props);
});

jest.mock('@/assets2024/icons/perps/PerpsProPrecisionCaret.svg', () => {
  const ReactModule = require('react');
  const { View } = require('react-native');
  return (props: object) => ReactModule.createElement(View, props);
});

jest.mock('@/components/Typography', () => ({
  Text: require('react-native').Text,
  TextInput: require('react-native').TextInput,
}));

jest.mock('@/hooks/theme', () => ({
  useThemeTurbo: ({ getStyle }: { getStyle: (input: object) => object }) => {
    const colorsTurbo = new Proxy({}, { get: (_target, key) => String(key) });
    return { colorsTurbo, styles: getStyle({ colorsTurbo }) };
  },
}));

jest.mock('@/utils/styles', () => ({
  createGetStylesTurbo: (getStyle: unknown) => getStyle,
}));

jest.mock('react-native-reanimated', () => ({
  __esModule: true,
  default: { View: require('react-native').View },
  useAnimatedStyle: (factory: () => object) => factory(),
  useSharedValue: (value: number) => ({ value }),
}));

jest.mock('@/components/perps/PerpsGestureSlider', () => ({
  PerpsGestureSlider: (props: object) => {
    const ReactModule = require('react');
    const { View } = require('react-native');
    return ReactModule.createElement(View, {
      ...props,
      testID: 'rne-slider',
    });
  },
}));

jest.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key: string) =>
      ({
        'page.perps.pro.positions.cross': 'Cross',
        'page.perps.pro.trade.amount': 'Amount',
        'page.perps.pro.trade.available': 'Available',
        'page.perps.pro.trade.buyLong': 'Buy/Long',
        'page.perps.pro.trade.cost': 'Cost',
        'page.perps.pro.trade.disabledFrame': 'Disabled trade frame',
        'page.perps.pro.trade.isolated': 'Isolated',
        'page.perps.pro.trade.market': 'Market',
        'page.perps.pro.trade.max': 'Max',
        'page.perps.pro.trade.reduceOnly': 'Reduce Only',
        'page.perps.pro.trade.sellShort': 'Sell/Short',
      }[key] || key),
  }),
}));

jest.mock('../common/PerpsProDottedUnderlineText', () => {
  const ReactModule = require('react');
  const { Text } = require('react-native');
  return {
    PerpsProDottedUnderlineText: ({ children, style }: any) =>
      ReactModule.createElement(
        Text,
        { style, testID: `dotted-${String(children)}` },
        children,
      ),
  };
});

import { PerpsProTradeSkeleton } from './PerpsProTradeSkeleton';
import { getPerpsProTradeSelectFontStyle } from './PerpsProTradePrimitives';

describe('PerpsProTradeSkeleton', () => {
  it('uses the three approved sections and centered field typography', () => {
    render(
      <PerpsProTradeSkeleton
        leverage={25}
        marginMode="isolated"
        quoteAsset="USDT"
      />,
    );

    expect(
      StyleSheet.flatten(
        screen.getByTestId('perps-pro-trade-skeleton').props.style,
      ),
    ).toMatchObject({ gap: 16, minHeight: 416 });
    expect(
      StyleSheet.flatten(
        screen.getByTestId('perps-pro-trade-input-group').props.style,
      ),
    ).toMatchObject({ gap: 8 });
    expect(
      StyleSheet.flatten(
        screen.getByTestId('perps-pro-trade-options-group').props.style,
      ),
    ).toMatchObject({ gap: 8 });
    expect(
      StyleSheet.flatten(
        screen.getByTestId('perps-pro-trade-order-groups').props.style,
      ),
    ).toMatchObject({ gap: 16 });
    const sharedSelectorStyle = {
      ...getPerpsProTradeSelectFontStyle(Platform.OS),
      fontSize: 14,
      lineHeight: 18,
      textAlign: 'center',
    };
    const isolatedStyle = StyleSheet.flatten(
      screen.getByText('Isolated').props.style,
    );
    const leverageStyle = StyleSheet.flatten(
      screen.getByText('25x').props.style,
    );
    expect(isolatedStyle).toMatchObject(sharedSelectorStyle);
    expect(leverageStyle).toMatchObject(sharedSelectorStyle);
    expect(isolatedStyle.fontVariant).toBeUndefined();
    expect(leverageStyle.fontVariant).toEqual(['tabular-nums']);
    expect(screen.getAllByTestId('perps-pro-trade-select-caret')).toHaveLength(
      1,
    );
  });

  it('renders the Trade-only five-point slider and amount field geometry', () => {
    render(<PerpsProTradeSkeleton quoteAsset="USDC" />);

    expect(
      screen.getAllByTestId('perps-pro-trade-amount-slider-point'),
    ).toHaveLength(5);
    expect(
      StyleSheet.flatten(screen.getByTestId('rne-slider').props.thumbStyle),
    ).toMatchObject({
      backgroundColor: 'transparent',
      borderRadius: 0,
      borderWidth: 0,
      height: 12,
      width: 12,
    });
    expect(
      screen.getByTestId('perps-pro-trade-amount-slider-thumb').props,
    ).toMatchObject({
      fill: 'neutral-bg-1',
      stroke: 'neutral-title-1',
      height: 12,
      width: 12,
    });
    expect(
      StyleSheet.flatten(
        screen.getAllByTestId('perps-pro-trade-amount-slider-point-active')[0]
          .props.style,
      ),
    ).toMatchObject({
      backgroundColor: 'neutral-bg-1',
      borderColor: 'neutral-title-1',
      opacity: 1,
      borderWidth: 1,
      height: 8,
      width: 8,
    });
    expect(screen.getByLabelText('Amount(USDC)')).toBeTruthy();
    expect(screen.queryByTestId('perps-pro-trade-amount-minus')).toBeNull();
    expect(screen.queryByTestId('perps-pro-trade-amount-plus')).toBeNull();
    const unitAreaStyle = StyleSheet.flatten(
      screen.getByTestId('perps-pro-trade-amount-unit').props.style,
    );
    expect(unitAreaStyle).toMatchObject({
      borderLeftWidth: 1,
      flexShrink: 0,
      height: 26,
      maxWidth: 72,
      minWidth: 63,
      paddingLeft: 10,
    });
    expect(unitAreaStyle.width).toBeUndefined();
    const unitStyle = StyleSheet.flatten(screen.getByText('USDC').props.style);
    expect(unitStyle).toMatchObject({
      flexShrink: 1,
      fontSize: 14,
      lineHeight: 18,
      minWidth: 34,
    });
    expect(unitStyle.width).toBeUndefined();
    expect(
      screen.getByTestId('perps-pro-trade-amount-unit-switch').props,
    ).toMatchObject({ height: 10, width: 10 });
  });

  it('adds the Available action and dotted explanatory labels', () => {
    render(<PerpsProTradeSkeleton quoteAsset="USDT" />);

    expect(screen.getByTestId('perps-pro-trade-available-add')).toBeTruthy();
    expect(screen.getByTestId('dotted-TP/SL')).toBeTruthy();
    expect(screen.getByTestId('dotted-Reduce Only')).toBeTruthy();
    expect(screen.getAllByTestId('dotted-Cost')).toHaveLength(2);
  });
});
