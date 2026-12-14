import { act, fireEvent, render, screen } from '@testing-library/react-native';
import React from 'react';
import { StyleSheet } from 'react-native';

let mockIsIOS = true;

jest.mock('@/core/native/utils', () => ({
  get IS_IOS() {
    return mockIsIOS;
  },
}));

jest.mock('@/assets2024/icons/perps/PerpsProFavoriteStar.svg', () => {
  const ReactModule = require('react');
  const { View } = require('react-native');
  return (props: object) =>
    ReactModule.createElement(View, {
      ...props,
      testID: 'favorite-star',
    });
});

jest.mock('@/assets2024/icons/perps/PerpsProFavoriteStarInactive.svg', () => {
  const ReactModule = require('react');
  const { View } = require('react-native');
  return (props: object) =>
    ReactModule.createElement(View, {
      ...props,
      testID: 'favorite-star-empty',
    });
});

jest.mock('./PerpsProMarketLogo', () => {
  const ReactModule = require('react');
  const { View } = require('react-native');
  return {
    PerpsProMarketLogo: ({
      logoUrl,
      marketKey,
      ...props
    }: {
      logoUrl: string;
      marketKey: string;
      [key: string]: unknown;
    }) =>
      ReactModule.createElement(View, {
        ...props,
        accessibilityLabel: `${marketKey}:${logoUrl}`,
        testID: 'market-logo',
      }),
  };
});

jest.mock('@/components/Typography', () => ({
  Text: require('react-native').Text,
}));

jest.mock('@/hooks/theme', () => ({
  useThemeTurbo: ({ getStyle }: { getStyle: (input: object) => object }) => {
    const colorsTurbo = new Proxy(
      {},
      {
        get: (_target, key) => String(key),
      },
    );
    return { colorsTurbo, isLight: true, styles: getStyle({ colorsTurbo }) };
  },
}));

jest.mock('@/utils/styles', () => ({
  createGetStylesTurbo: (getStyle: unknown) => getStyle,
}));

jest.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key: string, options?: { pair?: string }) =>
      `${key}:${options?.pair ?? ''}`,
  }),
}));

const { buildPerpsProMarketRowModel } =
  require('../../model/marketSelectorProjection') as typeof import('../../model/marketSelectorProjection');
const { RoundedFontStyles } =
  require('@/core/utils/fonts') as typeof import('@/core/utils/fonts');
const {
  PerpsProMarketRow,
}: typeof import('./PerpsProMarketRow') = require('./PerpsProMarketRow');
type MarketData = import('@/hooks/perps/usePerpsStore').MarketData;

const createMarketData = (
  name: string,
  overrides: Partial<MarketData> = {},
): MarketData => ({
  brief: `${name} full name`,
  dayBaseVlm: '1',
  dayNtlVlm: '1200000',
  dexId: '',
  displayName: name,
  funding: '0.0001',
  index: 0,
  logoUrl: `https://example.test/${name}.png`,
  markPx: '120',
  maxLeverage: 20,
  maxUsdValueSize: '1000000',
  midPx: '120',
  minLeverage: 1,
  name,
  openInterest: '1',
  oraclePx: '120',
  premium: '0',
  prevDayPx: '100',
  pxDecimals: 2,
  quoteAsset: 'USDC',
  szDecimals: 2,
  ...overrides,
});

describe.each([true, false])('PerpsProMarketRow (iOS=%s)', isIOS => {
  beforeEach(() => {
    mockIsIOS = isIOS;
  });

  it.each([
    ['111111.11', 2, '111,111.11'],
    ['0.00000123', 8, '0.00000123'],
  ])(
    'keeps %s at 16pt beside a long market name',
    (markPx, pxDecimals, price) => {
      const model = buildPerpsProMarketRowModel(
        createMarketData('xyz:LONGMARKETNAME', {
          dexId: 'xyz',
          displayName: 'LONGMARKETNAME',
          markPx,
          pxDecimals,
        }),
      );
      render(
        <PerpsProMarketRow
          favorite={false}
          model={model}
          onSelect={jest.fn()}
          onToggleFavorite={jest.fn()}
          selected={false}
        />,
      );
      const text = screen.getByText(price);
      const style = StyleSheet.flatten(text.props.style);
      expect(text.props.adjustsFontSizeToFit).toBeUndefined();
      expect(text.props.numberOfLines).toBe(1);
      expect(style).toMatchObject({
        fontSize: 16,
        lineHeight: 20,
        fontVariant: ['tabular-nums'],
      });
      expect(style.maxWidth).toBeUndefined();
      expect(style.flexShrink).toBeUndefined();
    },
  );

  it('matches the approved 60px row geometry and typography', () => {
    const model = buildPerpsProMarketRowModel(
      createMarketData('xyz:ALPHA', {
        brief: 'Alpha',
        dexId: 'xyz',
        displayName: 'ALPHA',
      }),
    );
    render(
      <PerpsProMarketRow
        favorite={false}
        model={model}
        onSelect={jest.fn()}
        onToggleFavorite={jest.fn()}
        selected={false}
      />,
    );

    expect(
      StyleSheet.flatten(
        screen.getByLabelText('page.perps.pro.marketSelector.select:ALPHAUSDC')
          .props.style,
      ),
    ).toEqual(
      expect.objectContaining({
        alignItems: 'center',
        height: 60,
        paddingHorizontal: 20,
        paddingVertical: 10,
      }),
    );
    expect(
      StyleSheet.flatten(
        screen.getByLabelText(
          'page.perps.pro.marketSelector.addFavorite:ALPHAUSDC',
        ).props.style,
      ),
    ).toEqual(
      expect.objectContaining({ height: 32, marginLeft: 8, width: 16 }),
    );
    expect(screen.getByTestId('favorite-star-empty').props).toEqual(
      expect.objectContaining({
        color: 'neutral-line',
        height: 12.9,
        width: 13,
      }),
    );
    expect(screen.getByTestId('market-logo').props).toEqual(
      expect.objectContaining({ size: 32 }),
    );
    expect(
      StyleSheet.flatten(screen.getByTestId('market-logo').props.style),
    ).toEqual(
      expect.objectContaining({ borderRadius: 16, height: 32, width: 32 }),
    );
    expect(screen.getByText('ALPHAUSDC').props.style).toEqual(
      expect.objectContaining({
        fontFamily: 'SF Pro Rounded',
        fontSize: 15,
        fontWeight: '700',
        lineHeight: 20,
      }),
    );
    expect(screen.getByText('120').props.style).toEqual(
      expect.objectContaining({
        fontFamily: 'SF Pro Rounded',
        fontSize: 16,
        fontWeight: '500',
        lineHeight: 20,
      }),
    );
    const source = screen.getByText('xyz');
    const { overflow, ...sourceStyle } = StyleSheet.flatten(source.props.style);
    expect(overflow).toBe(isIOS ? 'hidden' : undefined);
    expect(source.props.numberOfLines).toBe(1);
    expect(source.props.adjustsFontSizeToFit).toBeUndefined();
    expect(sourceStyle).toEqual({
      backgroundColor: 'neutral-bg-5',
      borderCurve: 'continuous',
      borderRadius: 4,
      color: 'neutral-foot',
      ...RoundedFontStyles.medium,
      fontSize: 12,
      lineHeight: 16,
      maxWidth: 52,
      paddingHorizontal: 4,
      paddingVertical: 1,
    });
    expect(sourceStyle.borderColor).toBeUndefined();
    expect(sourceStyle.borderWidth).toBeUndefined();
    expect(sourceStyle.fontVariant).toBeUndefined();
    expect(screen.getByText('Alpha').props.style).toEqual(
      expect.objectContaining({
        flexShrink: 1,
        fontSize: 13,
        fontWeight: '500',
        lineHeight: 16,
      }),
    );
    expect(screen.getByText('1.20M').props.style).toEqual(
      expect.objectContaining({
        flexShrink: 0,
        fontSize: 13,
        fontWeight: '500',
        lineHeight: 16,
      }),
    );
    expect(screen.getByText('+20.00%').props.style).toEqual(
      expect.objectContaining({
        flexShrink: 0,
        fontSize: 12,
        fontWeight: '500',
        lineHeight: 16,
        marginLeft: 20,
      }),
    );
  });

  it('keeps volume visible without a backend full name', () => {
    const model = buildPerpsProMarketRowModel(
      createMarketData('BTC', { brief: '   ' }),
    );

    render(
      <PerpsProMarketRow
        favorite={false}
        model={model}
        onSelect={jest.fn()}
        onToggleFavorite={jest.fn()}
        selected={false}
      />,
    );

    expect(model.fullName).toBeNull();
    expect(screen.queryByText('BTC full name')).toBeNull();
    expect(screen.getByText('1.20M')).toBeTruthy();
  });

  it('updates every market-bound field and handler when business identity changes', () => {
    const first = buildPerpsProMarketRowModel(createMarketData('ALPHA'));
    const second = buildPerpsProMarketRowModel(
      createMarketData('BETA', {
        dayNtlVlm: '2500000',
        markPx: '80',
        prevDayPx: '100',
      }),
    );
    const onSelect = jest.fn();
    const onPrefetch = jest.fn();
    const onToggleFavorite = jest.fn();
    const { rerender } = render(
      <PerpsProMarketRow
        favorite={false}
        model={first}
        onPrefetch={onPrefetch}
        onSelect={onSelect}
        onToggleFavorite={onToggleFavorite}
        selected={false}
      />,
    );

    expect(screen.getByText('ALPHAUSDC')).toBeTruthy();
    expect(screen.getByText('120')).toBeTruthy();
    expect(screen.getByText('+20.00%')).toBeTruthy();
    expect(
      screen.getByLabelText(
        'hyperliquid::ALPHA:https://example.test/ALPHA.png',
      ),
    ).toBeTruthy();
    const inactiveStar = screen.getByTestId('favorite-star-empty');
    const inactiveStarStyle = StyleSheet.flatten(inactiveStar.props.style);
    expect(inactiveStarStyle).toMatchObject({ left: 1.5, top: 1.9 });
    const inactiveStarCenter =
      inactiveStarStyle.left + inactiveStar.props.width / 2;
    expect(inactiveStarCenter).toBe(8);

    rerender(
      <PerpsProMarketRow
        favorite
        model={second}
        onPrefetch={onPrefetch}
        onSelect={onSelect}
        onToggleFavorite={onToggleFavorite}
        selected
      />,
    );

    expect(screen.queryByText('ALPHAUSDC')).toBeNull();
    expect(screen.getByText('BETAUSDC')).toBeTruthy();
    expect(screen.getByText('80')).toBeTruthy();
    expect(screen.getByText('-20.00%')).toBeTruthy();
    expect(
      screen.getByLabelText('hyperliquid::BETA:https://example.test/BETA.png'),
    ).toBeTruthy();
    expect(screen.getByTestId('favorite-star').props).toMatchObject({
      color: 'orange-default',
      height: 13.5,
      width: 13.6,
    });
    const activeStar = screen.getByTestId('favorite-star');
    const activeStarStyle = StyleSheet.flatten(activeStar.props.style);
    expect(activeStarStyle).toMatchObject({ left: 1.2, top: 1.5 });
    expect(activeStarStyle.left + activeStar.props.width / 2).toBe(
      inactiveStarCenter,
    );
    expect(
      screen.getByLabelText('page.perps.pro.marketSelector.select:BETAUSDC')
        .props.accessibilityState,
    ).toEqual({ selected: true });

    fireEvent(
      screen.getByLabelText('page.perps.pro.marketSelector.select:BETAUSDC'),
      'pressIn',
    );
    expect(onPrefetch).toHaveBeenCalledTimes(1);
    fireEvent.press(
      screen.getByLabelText('page.perps.pro.marketSelector.select:BETAUSDC'),
    );
    expect(onSelect).toHaveBeenCalledWith('hyperliquid::BETA');

    const stopPropagation = jest.fn();
    fireEvent.press(
      screen.getByLabelText(
        'page.perps.pro.marketSelector.removeFavorite:BETAUSDC',
      ),
      { stopPropagation },
    );
    expect(stopPropagation).toHaveBeenCalledTimes(1);
    expect(onToggleFavorite).toHaveBeenCalledWith('hyperliquid::BETA');
  });

  it('cancels a touch when its physical slot changes business identity', () => {
    const first = buildPerpsProMarketRowModel(createMarketData('ALPHA'));
    const second = buildPerpsProMarketRowModel(createMarketData('BETA'));
    const onSelect = jest.fn();
    const onToggleFavorite = jest.fn();
    const { rerender } = render(
      <PerpsProMarketRow
        favorite={false}
        model={first}
        onSelect={onSelect}
        onToggleFavorite={onToggleFavorite}
        selected={false}
      />,
    );

    fireEvent(
      screen.getByLabelText('page.perps.pro.marketSelector.select:ALPHAUSDC'),
      'pressIn',
    );
    fireEvent(
      screen.getByLabelText(
        'page.perps.pro.marketSelector.addFavorite:ALPHAUSDC',
      ),
      'pressIn',
    );
    rerender(
      <PerpsProMarketRow
        favorite={false}
        model={second}
        onSelect={onSelect}
        onToggleFavorite={onToggleFavorite}
        selected={false}
      />,
    );
    fireEvent.press(
      screen.getByLabelText('page.perps.pro.marketSelector.select:BETAUSDC'),
    );
    expect(onSelect).not.toHaveBeenCalled();
    fireEvent.press(
      screen.getByLabelText(
        'page.perps.pro.marketSelector.addFavorite:BETAUSDC',
      ),
      { stopPropagation: jest.fn() },
    );
    expect(onToggleFavorite).not.toHaveBeenCalled();

    fireEvent(
      screen.getByLabelText('page.perps.pro.marketSelector.select:BETAUSDC'),
      'pressIn',
    );
    fireEvent.press(
      screen.getByLabelText('page.perps.pro.marketSelector.select:BETAUSDC'),
    );
    expect(onSelect).toHaveBeenCalledWith('hyperliquid::BETA');

    fireEvent(
      screen.getByLabelText(
        'page.perps.pro.marketSelector.addFavorite:BETAUSDC',
      ),
      'pressIn',
    );
    fireEvent.press(
      screen.getByLabelText(
        'page.perps.pro.marketSelector.addFavorite:BETAUSDC',
      ),
      { stopPropagation: jest.fn() },
    );
    expect(onToggleFavorite).toHaveBeenCalledWith('hyperliquid::BETA');
  });

  it('starts realtime only on touch and defers PressOut cancellation for onPress handoff', () => {
    jest.useFakeTimers();
    const model = buildPerpsProMarketRowModel(createMarketData('ALPHA'));
    const onRealtimeIntentCancel = jest.fn();
    const onRealtimeIntentStart = jest.fn();
    const onSelect = jest.fn();
    render(
      <PerpsProMarketRow
        favorite={false}
        model={model}
        onRealtimeIntentCancel={onRealtimeIntentCancel}
        onRealtimeIntentStart={onRealtimeIntentStart}
        onSelect={onSelect}
        onToggleFavorite={jest.fn()}
        selected={false}
      />,
    );
    const row = screen.getByLabelText(
      'page.perps.pro.marketSelector.select:ALPHAUSDC',
    );

    fireEvent(row, 'pressIn');
    fireEvent(row, 'pressOut');
    fireEvent.press(row);
    act(() => jest.runOnlyPendingTimers());
    expect(onRealtimeIntentStart).toHaveBeenCalledWith('hyperliquid::ALPHA');
    expect(onSelect).toHaveBeenCalledWith('hyperliquid::ALPHA');
    expect(onRealtimeIntentCancel).not.toHaveBeenCalled();

    fireEvent(row, 'pressIn');
    fireEvent(row, 'pressOut');
    act(() => jest.runOnlyPendingTimers());
    expect(onRealtimeIntentCancel).toHaveBeenCalledWith('hyperliquid::ALPHA');
    jest.useRealTimers();
  });
});
