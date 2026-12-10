import React from 'react';
import { render, screen } from '@testing-library/react-native';
import type { Chain } from '@/constant/chains';
import DeployContract from './DeployContract';

jest.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key: string, options?: { symbol?: string }) =>
      options?.symbol ? `${key}:${options.symbol}` : key,
  }),
}));

jest.mock('@/components/Typography', () => ({
  Text: require('react-native').Text,
}));

jest.mock('../../hooks/useCommonStyle', () => ({
  __esModule: true,
  default: () => ({
    primaryText: {},
    rowTitleText: {},
  }),
}));

jest.mock('./components/Table', () => {
  const React = require('react');
  const { View } = require('react-native');

  return {
    Table: ({ children }: { children: React.ReactNode }) => (
      <View>{children}</View>
    ),
    Col: ({ children }: { children: React.ReactNode }) => (
      <View>{children}</View>
    ),
    Row: ({ children }: { children: React.ReactNode }) => (
      <View>{children}</View>
    ),
  };
});

const chain = {
  nativeTokenSymbol: 'ETH',
  nativeTokenDecimals: 18,
} as Chain;

describe('DeployContract', () => {
  it('shows the deployment description and the payment from a mixed-case hex value', () => {
    render(<DeployContract value="0xDe0b6b3a7640000" chain={chain} />);

    expect(
      screen.getByText('page.signTx.deployContract.description'),
    ).toBeOnTheScreen();
    expect(
      screen.getByText('page.signTx.contractCall.payNativeToken:ETH'),
    ).toBeOnTheScreen();
    expect(screen.getByText('1 ETH')).toBeOnTheScreen();
  });

  it('uses the chain decimals to display the smallest native unit', () => {
    render(
      <DeployContract
        value="1"
        chain={{ ...chain, nativeTokenDecimals: 24 }}
      />,
    );

    expect(screen.getByText('0.0₂₃1 ETH')).toBeOnTheScreen();
  });

  it.each([undefined, '0x0', 0, '-1', '0x', '1.5'])(
    'omits the payment when the transaction value is %j',
    value => {
      render(<DeployContract value={value} chain={chain} />);

      expect(
        screen.queryByText('page.signTx.contractCall.payNativeToken:ETH'),
      ).not.toBeOnTheScreen();
    },
  );
});
