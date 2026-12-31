import { render, screen } from '@testing-library/react-native';
import React from 'react';
import { PerpsHistoryAccountItem } from './PerpsHistoryAccountItem';

jest.mock('@/assets2024/icons/perps', () => ({
  RcIconDepositCC: () => null,
  RcIconTransferCC: () => null,
  RcIconWithdrawCC: () => null,
}));

jest.mock('@/assets2024/icons/history/IconPending.svg', () => {
  const ReactModule = require('react');
  const { View } = require('react-native');
  return (props: Record<string, unknown>) =>
    ReactModule.createElement(View, { ...props, testID: 'pending-icon' });
});

jest.mock('@/assets2024/icons/bridge/IconFailedCC.svg', () => {
  const ReactModule = require('react');
  const { View } = require('react-native');
  return (props: Record<string, unknown>) =>
    ReactModule.createElement(View, { ...props, testID: 'failed-icon' });
});

jest.mock('@/hooks/theme', () => ({
  useTheme2024: ({ getStyle }: { getStyle: (input: object) => object }) => {
    const colors2024 = new Proxy({}, { get: (_target, key) => String(key) });
    return {
      colors2024,
      isLight: true,
      styles: getStyle({ colors2024, isLight: true }),
    };
  },
}));

jest.mock('@/utils/styles', () => ({
  createGetStyles2024: (getStyle: unknown) => getStyle,
}));

jest.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));

jest.mock('@/components/Typography', () => ({
  Text: require('react-native').Text,
}));

jest.mock('@/utils/time', () => ({
  sinceTime: () => '2mins ago',
}));

jest.mock('@/utils/number', () => ({
  formatAssetUsdValue: (val: string) => `$${val}`,
  formatPerpsUsdValue: (val: string) => `$${val}`,
}));

describe('PerpsHistoryAccountItem', () => {
  it('renders failed deposit with failed status and icon instead of completed', () => {
    render(
      <PerpsHistoryAccountItem
        data={{
          hash: '0xfailed',
          type: 'receive',
          status: 'failed',
          usdValue: '4.97',
          time: 1700000000000,
        }}
      />,
    );

    expect(
      screen.getByText('page.perps.pro.history.status.failed'),
    ).toBeTruthy();
    expect(screen.getByTestId('failed-icon')).toBeTruthy();
    expect(
      screen.queryByText('page.perps.history.status.completed'),
    ).toBeNull();
    expect(screen.getByText('+$4.97')).toBeTruthy();
    expect(screen.getByText('2mins ago')).toBeTruthy();
  });

  it('renders pending deposit with pending status and icon', () => {
    render(
      <PerpsHistoryAccountItem
        data={{
          hash: '0xpending',
          type: 'receive',
          status: 'pending',
          usdValue: '4.97',
          time: 1700000000000,
        }}
      />,
    );

    expect(screen.getByText('page.perps.history.status.pending')).toBeTruthy();
    expect(screen.getByTestId('pending-icon')).toBeTruthy();
    expect(
      screen.queryByText('page.perps.history.status.completed'),
    ).toBeNull();
  });

  it('renders completed deposit with completed status and timestamp', () => {
    render(
      <PerpsHistoryAccountItem
        data={{
          hash: '0xsuccess',
          type: 'deposit',
          status: 'success',
          usdValue: '5.00',
          time: 1700000000000,
        }}
      />,
    );

    expect(
      screen.getByText('page.perps.history.status.completed'),
    ).toBeTruthy();
    expect(screen.getByText('+$5.00')).toBeTruthy();
    expect(screen.getByText('2mins ago')).toBeTruthy();
  });
});
