import { ThemeColorsTurbo } from '@/constant/theme';
let mockIsLight = true;
import { fireEvent, render, screen } from '@testing-library/react-native';
import React from 'react';
import { StyleSheet } from 'react-native';

jest.mock('@/components/Typography', () => ({
  Text: require('react-native').Text,
}));

jest.mock('@/hooks/theme', () => ({
  useThemeTurbo: ({ getStyle }: { getStyle: (input: object) => object }) => {
    const colorsTurbo =
      require('@/constant/theme').ThemeColorsTurbo[
        mockIsLight ? 'light' : 'dark'
      ];
    return { styles: getStyle({ colorsTurbo, isLight: mockIsLight }) };
  },
}));

jest.mock('@/utils/styles', () => ({
  createGetStylesTurbo: (getStyle: unknown) => getStyle,
}));

jest.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key: string) =>
      ({
        'page.perps.pro.openOrders.basic': 'Basic',
        'page.perps.pro.openOrders.cancelAll': 'Cancel All',
        'page.perps.pro.openOrders.conditional': 'Conditional',
      }[key] || key),
  }),
}));

jest.mock('../info/PerpsProInfoControls', () => {
  const ReactModule = require('react');
  const { View } = require('react-native');
  return {
    PerpsProInfoControls: ({ testID }: { testID: string }) =>
      ReactModule.createElement(View, { testID }),
  };
});

import { PerpsProOpenOrdersControls } from './PerpsProOpenOrdersControls';

describe('PerpsProOpenOrdersControls', () => {
  it('renders the Hide/Cancel controls before the Basic/Conditional tabs', () => {
    const rendered = render(
      <PerpsProOpenOrdersControls
        basicCount={2}
        category="basic"
        conditionalCount={1}
        hideOtherSymbols={false}
        isCancelAllPending={false}
        onCancelAll={jest.fn()}
        onSetCategory={jest.fn()}
        onToggleHideOtherSymbols={jest.fn()}
      />,
    );

    expect(rendered.toJSON()).toMatchObject({
      children: [
        { props: { testID: 'perps-pro-open-orders-controls' } },
        { props: { testID: 'perps-pro-open-orders-tabs' } },
      ],
    });
  });

  it.each([true, false])(
    'uses theme-aware 30px tabs and preserves category changes (light=%s)',
    isLight => {
      mockIsLight = isLight;
      const colors = ThemeColorsTurbo[isLight ? 'light' : 'dark'];
      const onSetCategory = jest.fn();
      render(
        <PerpsProOpenOrdersControls
          basicCount={2}
          category="basic"
          conditionalCount={1}
          hideOtherSymbols={false}
          isCancelAllPending={false}
          onCancelAll={jest.fn()}
          onSetCategory={onSetCategory}
          onToggleHideOtherSymbols={jest.fn()}
        />,
      );

      expect(
        StyleSheet.flatten(
          screen.getByTestId('perps-pro-open-orders-tab-basic').props.style,
        ),
      ).toMatchObject({
        backgroundColor: isLight
          ? ThemeColorsTurbo.dark['neutral-bg-0']
          : colors['neutral-bg-2'],
        borderRadius: 8,
        height: 30,
        paddingHorizontal: 12,
      });
      expect(screen.getByText('Basic  2').props.style).toMatchObject({
        // Dark keeps the Light selected copy (Figma 87900:97310).
        color: ThemeColorsTurbo.dark['neutral-title-1'],
        fontFamily: 'SF Pro Rounded',
        fontSize: 14,
        fontWeight: '700',
        lineHeight: 18,
      });
      expect(
        StyleSheet.flatten(
          screen.getByTestId('perps-pro-open-orders-tab-conditional').props
            .style,
        ),
      ).toMatchObject({
        borderRadius: 8,
        height: 30,
        paddingHorizontal: 12,
      });
      expect(screen.getByText('Conditional  1').props.style).toMatchObject({
        color: colors['neutral-secondary'],
        fontFamily: 'SF Pro Rounded',
        fontSize: 14,
        fontWeight: '500',
        lineHeight: 18,
      });

      fireEvent.press(
        screen.getByTestId('perps-pro-open-orders-tab-conditional'),
      );
      expect(onSetCategory).toHaveBeenCalledWith('conditional');
    },
  );
});
