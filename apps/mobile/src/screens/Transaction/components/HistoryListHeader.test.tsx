import React from 'react';
import { render, screen } from '@testing-library/react-native';

import type { AbstractPortfolioToken } from '@/screens/Home/types';
import { HistoryListHeader } from './HistoryListHeader';

let mockColumnInset = { left: 0, right: 0 };

jest.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (_key: string, opts?: { defaultValue?: string }) =>
      opts?.defaultValue ?? 'Transactions',
  }),
}));

jest.mock('@/hooks/theme', () => ({
  useTheme2024: ({ getStyle }: { getStyle: (ctx: object) => object }) => {
    const colors2024 = {
      'neutral-title-1': '#192945',
    };
    return {
      colors2024,
      isLight: true,
      styles: getStyle({ colors2024, isLight: true }),
    };
  },
}));

jest.mock('@/utils/styles', () => ({
  createGetStyles2024: (fn: unknown) => fn,
}));

jest.mock('@/hooks/useAppLayout', () => ({
  useCustomHeaderTop: () => 47,
}));

jest.mock('@/components/SafeWindowFrame/backdrop', () => ({
  useSystemColumnInset: () => mockColumnInset,
}));

jest.mock('@/constant/layout', () => ({
  ScreenLayouts: { headerAreaHeight: 52 },
  makeTxPageBackgroundColors: () => '#f2f4f7',
}));

jest.mock('@/components/Typography', () => ({
  Text: require('react-native').Text,
}));

jest.mock('@/components/NavigationHeaderBack', () => ({
  HeaderBackButton: () =>
    require('react').createElement(require('react-native').View, {
      testID: 'history-list-header-back',
    }),
}));

jest.mock('@/components/AssetAvatar', () => ({
  AssetAvatar: (props: Record<string, unknown>) =>
    require('react').createElement(require('react-native').View, {
      ...props,
      testID: 'history-list-header-token-avatar',
    }),
}));

jest.mock('@/components/AccountSwitcher/SceneAccountHeaderPill', () => ({
  SceneAccountHeaderPill: (props: Record<string, unknown>) =>
    require('react').createElement(require('react-native').View, {
      ...props,
      testID: props.testID ?? 'history-list-header-account',
    }),
}));

jest.mock('./HistoryFilterMenu', () => ({
  HistoryFilterMenu: (props: Record<string, unknown>) =>
    require('react').createElement(require('react-native').View, {
      ...props,
      testID: 'history-list-header-filter',
    }),
}));

describe('HistoryListHeader', () => {
  beforeEach(() => {
    mockColumnInset = { left: 0, right: 0 };
  });

  it('renders left title, scam filter, and compact MultiHistory account pill on multi-address screen', () => {
    const onChangeShowAll = jest.fn();
    render(
      <HistoryListHeader
        isForMultipleAddress
        headerIsSupportAccount
        isShowAll={false}
        onChangeShowAll={onChangeShowAll}
      />,
    );

    expect(screen.getByTestId('history-list-header-back')).toBeTruthy();
    expect(screen.getByText('Transactions')).toBeTruthy();

    const filter = screen.getByTestId('history-list-header-filter');
    expect(filter.props.isShowAll).toBe(false);
    filter.props.setIsShowAll((prev: boolean) => !prev);
    expect(onChangeShowAll).toHaveBeenCalledWith(true);

    const pill = screen.getByTestId('history-list-header-account');
    expect(pill.props.forScene).toBe('MultiHistory');
    expect(pill.props.variant).toBe('compact');
  });

  it('hides filter when account does not support DB filter and switches to static pill for single-address route', () => {
    render(
      <HistoryListHeader
        isForMultipleAddress={false}
        headerIsSupportAccount={false}
        onChangeShowAll={jest.fn()}
      />,
    );

    expect(screen.queryByTestId('history-list-header-filter')).toBeNull();
    const pill = screen.getByTestId('history-list-header-account');
    expect(pill.props.forScene).toBe('History');
    expect(pill.props.variant).toBe('static');
    expect(pill.props.maxWidth).toBe(110);
  });

  it('renders token avatar and symbol when opened from token detail and applies Duo column inset', () => {
    mockColumnInset = { left: 0, right: 84 };
    const tokenItem = {
      symbol: 'ETH',
      logo_url: 'https://example.com/eth.png',
      chain: 'eth',
    } as AbstractPortfolioToken;

    render(
      <HistoryListHeader
        isForMultipleAddress
        isInTokenDetail
        tokenItem={tokenItem}
        onChangeShowAll={jest.fn()}
      />,
    );

    expect(screen.getByTestId('history-list-header-token-avatar')).toBeTruthy();
    expect(screen.getByText('ETH Transactions')).toBeTruthy();
    expect(screen.getByTestId('history-list-header-row')).toHaveStyle({
      paddingLeft: 16,
      paddingRight: 100,
    });
  });
});
