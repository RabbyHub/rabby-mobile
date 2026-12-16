import React from 'react';
import { render } from '@testing-library/react-native';

import { MultiHomeFeatTitle } from '@/constant/newStyle';
import { HomeFeatureBadge } from './HomeFeatureBadge';

jest.mock('@/core/utils/homeStartupReady', () => ({
  useHomePostStartupReady: () => true,
}));
jest.mock('../../hooks/approvals', () => ({
  useApprovalAlertTotal: () => 3,
}));
jest.mock('../../hooks/history', () => ({
  useHomePendingTxCount: () => 2,
}));
jest.mock('../BadgeText', () => {
  const { Text } = jest.requireActual('react-native');
  return { BadgeText: () => <Text>approvals</Text> };
});
jest.mock('../HomePending', () => {
  const { Text } = jest.requireActual('react-native');
  return { HomePendingBadge: () => <Text>pending</Text> };
});
jest.mock('../LendingHF', () => {
  const { Text } = jest.requireActual('react-native');
  return { LendingHF: () => <Text>health factor</Text> };
});
jest.mock('../PerpsPnl', () => {
  const { Text } = jest.requireActual('react-native');
  return { PerpsPnl: () => <Text>pnl</Text> };
});

describe('HomeFeatureBadge', () => {
  it('shows the figure of a card that has one', () => {
    const { getByText } = render(
      <HomeFeatureBadge featureKey={MultiHomeFeatTitle.Approvals} />,
    );

    expect(getByText('approvals')).toBeTruthy();
  });

  it.each([MultiHomeFeatTitle.GasAccount, MultiHomeFeatTitle.MemeCoin])(
    'never shows a figure on the %s card',
    featureKey => {
      const { toJSON } = render(<HomeFeatureBadge featureKey={featureKey} />);

      expect(toJSON()).toBeNull();
    },
  );
});
