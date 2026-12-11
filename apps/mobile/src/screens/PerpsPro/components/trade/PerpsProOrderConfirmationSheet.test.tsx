import { PerpsProCheckboxIcon } from '../common/PerpsProCheckboxIcon';
import { ThemeColorsTurbo } from '@/constant/theme';
import { RoundedFontStyles } from '@/core/utils/fonts';
jest.mock('@/core/apis/autoLock', () => ({ uiRefreshTimeout: jest.fn() }));

import { fireEvent, render, screen } from '@testing-library/react-native';
import React from 'react';
import {
  StyleSheet,
  Text as NativeText,
  View as NativeView,
} from 'react-native';

jest.mock('@/assets2024/icons/perps/PerpsProInfoCheckboxChecked.svg', () => {
  const ReactModule = require('react');
  const { View } = require('react-native');
  return (props: object) => ReactModule.createElement(View, props);
});

jest.mock('@/components/AutoLockView', () => require('react-native').View);

jest.mock('@/components/customized/BottomSheet', () => {
  const ReactModule = require('react');
  const { View } = require('react-native');
  return {
    AppBottomSheetModal: ReactModule.forwardRef(
      (
        { children, ...props }: { children: React.ReactNode },
        ref: React.Ref<unknown>,
      ) => {
        ReactModule.useImperativeHandle(ref, () => ({
          close: jest.fn(),
          present: jest.fn(),
        }));
        return ReactModule.createElement(View, {
          ...props,
          children,
          testID: 'confirmation-sheet',
        });
      },
    ),
  };
});

jest.mock('@/components/Typography', () => ({
  Text: require('react-native').Text,
}));

jest.mock('@/components2024/Button', () => {
  const ReactModule = require('react');
  const { Pressable, Text } = require('react-native');
  return {
    Button: ({
      buttonStyle,
      height,
      onPress,
      title,
      type,
    }: {
      buttonStyle?: object;
      height: number;
      onPress: () => void;
      title: string;
      type: string;
    }) =>
      ReactModule.createElement(
        Pressable,
        {
          accessibilityRole: 'button',
          accessibilityValue: { text: `${height}:${type}` },
          onPress,
          style: buttonStyle,
          testID: 'confirm-button',
        },
        ReactModule.createElement(Text, null, title),
      ),
  };
});

jest.mock('@/components/GlobalBottomSheetModal/utils-help', () => ({
  makeBottomSheetProps: () => ({}),
}));

let mockIsLight = true;
let mockIsIOS = true;

jest.mock('@/core/native/utils', () => ({
  get IS_IOS() {
    return mockIsIOS;
  },
}));

jest.mock('@/hooks/theme', () => ({
  useThemeTurbo: ({ getStyle }: { getStyle: (input: object) => object }) => {
    const themeColors = require('@/constant/theme').ThemeColorsTurbo;
    const colorsTurbo = mockIsLight ? themeColors.light : themeColors.dark;
    return {
      colorsTurbo,
      isLight: mockIsLight,
      styles: getStyle({
        colorsTurbo,
        isLight: mockIsLight,
        safeAreaInsets: { bottom: 0 },
      }),
    };
  },
}));

jest.mock('@/utils/styles', () => ({
  createGetStylesTurbo: (getStyle: unknown) => getStyle,
}));

jest.mock('@gorhom/bottom-sheet', () => ({
  BottomSheetView: require('react-native').View,
}));

jest.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key: string) =>
      ({
        'page.perps.pro.trade.buy': 'Buy',
        'page.perps.pro.trade.confirmationReduceOnly': 'Reduce Only',
        'page.perps.pro.trade.long': 'Long',
        'page.perps.pro.trade.markPrice': 'Mark Price',
        'page.perps.pro.trade.market': 'Market',
        'page.perps.pro.trade.marketPrice': 'Market Price',
        'page.perps.pro.trade.no': 'No',
        'page.perps.pro.trade.sell': 'Sell',
        'page.perps.pro.trade.short': 'Short',
        'page.perps.pro.trade.yes': 'Yes',
      }[key] ??
      key.split('.').pop() ??
      key),
  }),
}));

import type { PerpsProOpenOrderCommand } from '../../actions/openOrder';
import type { PerpsProAttachedTpSlCommand } from '../../actions/openOrderWithAttachedTpSl';
import type { PerpsProMarket } from '../../model/market';
import type { PerpsProOrderReviewFacts } from '../../model/orderReview';
import { PerpsProOrderConfirmationSheet } from './PerpsProOrderConfirmationSheet';

const reviewFacts: PerpsProOrderReviewFacts = {
  amountUnit: 'quote',
  displayBase: 'BTC',
  displayPair: 'BTCUSDC',
  formRevision: 1,
  generatedAt: 1,
  leverage: 10,
  marginMode: 'isolated',
  markPrice: '100',
  marketFillRiskEntryPrice: null,
  maxLeverage: 20,
  midPrice: '100',
  pxDecimals: 2,
  quoteAsset: 'USDC',
  sourceTag: 'xyz',
  szDecimals: 2,
};

const parent: PerpsProOpenOrderCommand = {
  account: { address: '0x1', type: 'watch' },
  baseSize: '1',
  coin: 'BTC',
  dexId: '',
  execution: { kind: 'limit', limitPrice: '100', tif: 'Gtc' },
  marketKey: 'hyperliquid::BTC',
  orderType: 'limit',
  quoteAmount: '100',
  reduceOnly: false,
  reviewFacts,
  side: 'buy',
  type: 'openOrder',
};

const attached: PerpsProAttachedTpSlCommand = {
  accountRuntimeGeneration: 1,
  attached: {
    errors: [],
    expectedEntryPrice: '100',
    liquidationPrice: '50',
    normalizedBaseSize: '1',
    side: 'buy',
    sl: {
      estimatedPnl: '-10',
      estimatedRoi: '-100',
      kind: 'sl',
      mode: 'price',
      rawMagnitude: '90',
      triggerPrice: '90',
    },
    tp: {
      estimatedPnl: '10',
      estimatedRoi: '100',
      kind: 'tp',
      mode: 'price',
      rawMagnitude: '110',
      triggerPrice: '110',
    },
  },
  cloids: {
    parent: '0x11111111111111111111111111111111',
    stopLoss: '0x33333333333333333333333333333333',
    takeProfit: '0x22222222222222222222222222222222',
  },
  commandId: 'command-1',
  marketSnapshot: {
    entrySource: 'limit',
    expectedEntryPrice: '100',
    normalizedBaseSize: '1',
  },
  parent,
  parentFingerprint: 'parent-1',
  reviewFacts: {
    ...reviewFacts,
    expectedEntryPrice: '100',
    liquidationGap: -0.5,
    liquidationPrice: '50',
  },
  runtimeGeneration: 1,
  runtimeIdentity: '0x1::watch',
  type: 'openOrderWithAttachedTpSl',
};

const market = {
  displayBase: 'BTC',
  displayPair: 'BTCUSDC',
  marketData: { markPx: '105', pxDecimals: 2, szDecimals: 2 },
  marketKey: 'hyperliquid::BTC',
  quoteAsset: 'USDC',
} as PerpsProMarket;

const renderSheet = (
  command: PerpsProAttachedTpSlCommand | PerpsProOpenOrderCommand,
  overrides: Partial<
    React.ComponentProps<typeof PerpsProOrderConfirmationSheet>
  > = {},
) =>
  render(
    <PerpsProOrderConfirmationSheet
      command={command}
      estimatedLiquidation={{ gap: -0.4, price: '55' }}
      market={market}
      onClose={jest.fn()}
      onConfirm={jest.fn()}
      onToggleSkip={jest.fn()}
      pending={false}
      skipConfirmation={false}
      {...overrides}
    />,
  );

describe.each(['light', 'dark'] as const)(
  'PerpsProOrderConfirmationSheet (%s)',
  mode => {
    const colors = ThemeColorsTurbo[mode];
    beforeEach(() => {
      mockIsLight = mode === 'light';
      mockIsIOS = true;
    });
    it.each([
      [true, 'isolated', 'xyz', 3],
      [true, 'cross', 'long-source-tag', 20],
      [true, 'cross', null, 100],
      [false, 'isolated', 'xyz', 3],
      [false, 'cross', 'long-source-tag', 20],
      [false, 'cross', null, 100],
    ] as const)(
      'clips metadata only on iOS (%s, %s, source=%s, leverage=%s)',
      (isIOS, marginMode, sourceTag, leverage) => {
        mockIsIOS = isIOS;
        renderSheet({
          ...parent,
          reviewFacts: { ...reviewFacts, marginMode, sourceTag, leverage },
        });

        const marginTag = screen.getByTestId(
          'perps-pro-order-confirmation-margin-mode-tag',
        );
        const source = screen.queryByTestId(
          'perps-pro-order-confirmation-source-tag',
        );
        expect(marginTag).toHaveTextContent(
          `${marginMode === 'cross' ? 'Cross' : 'Isolated'} ${leverage}x`,
        );
        if (sourceTag) {
          expect(source).toHaveTextContent(sourceTag);
        } else {
          expect(source).toBeNull();
        }
        for (const tag of source ? [source, marginTag] : [marginTag]) {
          const { overflow, ...style } = StyleSheet.flatten(tag.props.style);
          expect(overflow).toBe(isIOS ? 'hidden' : undefined);
          expect(tag.props.numberOfLines).toBe(1);
          expect(tag.props.adjustsFontSizeToFit).toBeUndefined();
          expect(style).toEqual({
            backgroundColor: colors['neutral-bg-5'],
            borderCurve: 'continuous',
            borderRadius: 4,
            color: colors['neutral-foot'],
            ...RoundedFontStyles.medium,
            fontSize: 12,
            lineHeight: 16,
            maxWidth: 100,
            paddingHorizontal: 4,
            paddingVertical: 1,
          });
        }
      },
    );

    it('uses the Pro layout, live risk fields and Mark Price TP/SL conditions', () => {
      renderSheet(attached);

      const details = screen.getByTestId(
        'perps-pro-order-confirmation-details',
      );
      const tpSlDetails = screen
        .UNSAFE_getAllByType(NativeView)
        .find(
          node =>
            StyleSheet.flatten(node.props.style)?.marginTop === 8 &&
            node.findAllByProps({ children: 'Mark Price ≥ 110 USDC' }).length >
              0,
        );
      expect(tpSlDetails).toBeDefined();
      for (const card of [details, tpSlDetails]) {
        const background = StyleSheet.flatten(
          card?.props.style,
        ).backgroundColor;
        expect(background).toBe(
          colors[mode === 'light' ? 'neutral-bg-1' : 'neutral-bg-3'],
        );
        expect(background).not.toBe(
          StyleSheet.flatten(
            screen.getByTestId('confirmation-sheet').props.backgroundStyle,
          ).backgroundColor,
        );
      }

      expect(screen.getByText('BTCUSDC')).toBeTruthy();
      expect(screen.getByText('xyz')).toBeTruthy();
      expect(screen.getByText('Isolated 10x')).toBeTruthy();
      expect(
        StyleSheet.flatten(screen.getByText('Buy / Long').props.style),
      ).toMatchObject({
        color: colors['green-default'],
        fontSize: 12,
        lineHeight: 16,
        fontWeight: '700',
      });
      expect(
        StyleSheet.flatten(
          screen.getByTestId('perps-pro-order-confirmation-source-tag').props
            .style,
        ),
      ).toMatchObject({
        backgroundColor: colors['neutral-bg-5'],
        borderRadius: 4,
        color: colors['neutral-foot'],
        ...RoundedFontStyles.medium,
        fontSize: 12,
        lineHeight: 16,
        paddingHorizontal: 4,
        paddingVertical: 1,
      });
      expect(
        StyleSheet.flatten(
          screen.getByTestId('perps-pro-order-confirmation-source-tag').props
            .style,
        ).borderColor,
      ).toBeUndefined();
      expect(
        StyleSheet.flatten(
          screen.getByTestId('perps-pro-order-confirmation-source-tag').props
            .style,
        ).borderWidth,
      ).toBeUndefined();
      const marginModeTagStyle = StyleSheet.flatten(
        screen.getByTestId('perps-pro-order-confirmation-margin-mode-tag').props
          .style,
      );
      expect(marginModeTagStyle).toMatchObject({
        backgroundColor: colors['neutral-bg-5'],
        borderRadius: 4,
        color: colors['neutral-foot'],
        fontSize: 12,
        ...RoundedFontStyles.medium,
        lineHeight: 16,
        paddingHorizontal: 4,
        paddingVertical: 1,
      });
      expect(marginModeTagStyle.borderColor).toBeUndefined();
      expect(marginModeTagStyle.borderWidth).toBeUndefined();
      expect(marginModeTagStyle.fontVariant).toBeUndefined();
      expect(screen.getByText('No')).toBeTruthy();
      expect(screen.getByText('105.00 USDC')).toBeTruthy();
      expect(screen.getByText('55.00 USDC (-40.00%)')).toBeTruthy();
      expect(screen.getByText('Mark Price ≥ 110 USDC')).toBeTruthy();
      expect(screen.getByText('Mark Price ≤ 90 USDC')).toBeTruthy();
      expect(screen.getByText('skipConfirmation')).toBeTruthy();
      expect(screen.queryByText('confirmAttachedTpSl')).toBeNull();
      expect(screen.queryByText('tpSlFullFillWarning')).toBeNull();
      expect(screen.queryByText('estimatedTpPnlRoi')).toBeNull();
      expect(
        screen.getByTestId('confirmation-sheet').props.enableDynamicSizing,
      ).toBe(true);
      expect(
        screen.getByTestId('confirmation-sheet').props.snapPoints,
      ).toBeUndefined();
      expect(
        StyleSheet.flatten(
          screen.getByTestId('perps-pro-order-confirmation-footer').props.style,
        ),
      ).toMatchObject({ paddingBottom: 36, paddingTop: 12 });
      expect(
        StyleSheet.flatten(screen.getByText('Isolated 10x').props.style),
      ).not.toHaveProperty('fontVariant');
      expect(
        StyleSheet.flatten(
          screen.getByTestId('perps-pro-order-confirmation-footer').props.style,
        ).marginTop,
      ).toBeUndefined();
      expect(
        StyleSheet.flatten(
          screen.getByTestId('confirmation-sheet').props.handleIndicatorStyle,
        ),
      ).toMatchObject({ height: 6, width: 50 });
      expect(
        screen.getByTestId('confirm-button').props.accessibilityValue,
      ).toEqual({ text: '52:primary' });
      expect(
        StyleSheet.flatten(screen.getByTestId('confirm-button').props.style),
      ).toMatchObject({ borderRadius: 12 });
    });

    it.each(['plain', 'attached'] as const)(
      'preserves the parent sell direction for a %s order',
      kind => {
        renderSheet(
          kind === 'plain'
            ? { ...parent, side: 'sell' }
            : { ...attached, parent: { ...parent, side: 'sell' } },
        );
        expect(
          StyleSheet.flatten(screen.getByText('Sell / Short').props.style),
        ).toMatchObject({
          color: colors['red-default'],
          fontSize: 12,
          lineHeight: 16,
          fontWeight: '700',
        });
        expect(screen.queryByText('Buy / Long')).toBeNull();
      },
    );

    it('omits only the source metadata tag when the reviewed market is native', () => {
      renderSheet({
        ...parent,
        reviewFacts: { ...reviewFacts, sourceTag: null },
      });

      expect(
        screen.queryByTestId('perps-pro-order-confirmation-source-tag'),
      ).toBeNull();
      expect(
        screen.getByTestId('perps-pro-order-confirmation-margin-mode-tag'),
      ).toBeTruthy();
      expect(screen.getByText('Isolated 10x')).toBeTruthy();
    });

    it('renders unavailable liquidation as a double dash', () => {
      renderSheet(parent, { estimatedLiquidation: null });

      const detailTexts = screen
        .getByTestId('perps-pro-order-confirmation-details')
        .findAllByType(NativeText)
        .map(node => node.props.children);
      expect(detailTexts).toContain('--');
      expect(detailTexts).not.toContain('-');
    });

    it.each([false, true])(
      'keeps the Pro checkbox on the same skip preference control (checked=%s)',
      skipConfirmation => {
        const onToggleSkip = jest.fn();
        renderSheet(attached, { onToggleSkip, skipConfirmation });

        expect(
          screen.UNSAFE_getByType(PerpsProCheckboxIcon).props,
        ).toMatchObject({
          checked: skipConfirmation,
          checkColor: colors['neutral-InvertHighlight'],
        });
        expect(screen.getByRole('checkbox').props.accessibilityState).toEqual({
          checked: skipConfirmation,
        });

        fireEvent.press(screen.getByRole('checkbox'));
        expect(onToggleSkip).toHaveBeenCalledTimes(1);
      },
    );

    it('renders a six-digit integer attached TP trigger without truncation', () => {
      renderSheet({
        ...attached,
        attached: {
          ...attached.attached,
          tp: {
            ...attached.attached.tp!,
            rawMagnitude: '111111',
            triggerPrice: '111111',
          },
        },
      });

      expect(screen.getByText('Mark Price ≥ 111,111 USDC')).toBeTruthy();
    });

    it('shows the reviewed Reduce Only value', () => {
      renderSheet({ ...parent, reduceOnly: true });

      expect(screen.getByText('Reduce Only')).toBeTruthy();
      expect(screen.getByText('Yes')).toBeTruthy();

      const detailTexts = screen
        .getByTestId('perps-pro-order-confirmation-details')
        .findAllByType(NativeText)
        .map(node => node.props.children);
      expect(detailTexts).toEqual([
        'direction',
        ['Buy', ' / ', 'Long'],
        'price',
        '100 USDC',
        'amount',
        '100.00 USDC',
        'Mark Price',
        '105.00 USDC',
        'estimatedLiquidationPrice',
        '55.00 USDC (-40.00%)',
        'Reduce Only',
        'Yes',
      ]);
    });

    it('renders Conditional Trigger Price and fixed Limit Price without Order Type', () => {
      renderSheet({
        ...parent,
        execution: {
          kind: 'conditionalLimit',
          limitPrice: '102',
          referencePrice: '100',
          tpsl: 'tp',
          triggerPrice: '110',
        },
        orderType: 'conditional',
      });

      expect(screen.getByText('triggerPrice')).toBeTruthy();
      expect(screen.getByText('110 USDC')).toBeTruthy();
      expect(screen.getByText('102 USDC')).toBeTruthy();
      expect(screen.queryByText('orderType')).toBeNull();
    });

    it('keeps meaningful frozen command decimals without market padding', () => {
      renderSheet({
        ...parent,
        execution: {
          kind: 'conditionalLimit',
          limitPrice: '123.4',
          referencePrice: '100',
          tpsl: 'tp',
          triggerPrice: '0.12345',
        },
        orderType: 'conditional',
      });

      expect(screen.getByText('0.12345 USDC')).toBeTruthy();
      expect(screen.getByText('123.4 USDC')).toBeTruthy();
      expect(screen.queryByText('123.40 USDC')).toBeNull();
    });

    it('shows the BBO level instead of freezing a reviewed numeric price', () => {
      renderSheet({
        ...parent,
        bboSessionKey: 'BTC:1',
        execution: { kind: 'bboLimit', strategy: 'cp1' },
      });

      expect(screen.getByText('Counterparty 1')).toBeTruthy();
      expect(screen.getAllByText('100.00 USDC')).toHaveLength(1);
    });
  },
);
