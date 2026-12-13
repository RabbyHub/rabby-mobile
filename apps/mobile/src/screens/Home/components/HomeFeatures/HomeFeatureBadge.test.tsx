import React from 'react';
import { render, screen } from '@testing-library/react-native';

import { MultiHomeFeatTitle } from '@/constant/newStyle';
import { HomeFeatureBadge } from './HomeFeatureBadge';

let mockStartupReady = true;
let mockFeedbackUnreadCount = 0;

jest.mock('@/core/utils/homeStartupReady', () => ({
  useHomePostStartupReady: () => mockStartupReady,
}));

jest.mock('@/components/Screenshot/useFeedbackUnreadCount', () => ({
  useFeedbackUnreadCount: () => mockFeedbackUnreadCount,
}));

jest.mock('../../hooks/approvals', () => ({
  useApprovalAlertTotal: () => 0,
}));

jest.mock('../../hooks/history', () => ({
  useHomePendingTxCount: () => 0,
}));

jest.mock('../BadgeText', () => {
  const ReactModule = require('react');
  const { Text } = require('react-native');
  return {
    BadgeText: ({ count }: { count?: number }) =>
      count
        ? ReactModule.createElement(
            Text,
            { testID: 'home-feature-badge-text' },
            String(count),
          )
        : null,
  };
});

jest.mock('../HomePending', () => ({ HomePendingBadge: () => null }));
jest.mock('../LendingHF', () => ({ LendingHF: () => null }));
jest.mock('../MemeCoinBalance', () => ({ MemeCoinBalance: () => null }));
jest.mock('../PerpsPnl', () => ({ PerpsPnl: () => null }));

describe('HomeFeatureBadge (Support)', () => {
  beforeEach(() => {
    mockStartupReady = true;
    mockFeedbackUnreadCount = 0;
  });

  it('renders unread count badge on Support card when unreadCount > 0', () => {
    mockFeedbackUnreadCount = 3;
    render(<HomeFeatureBadge featureKey={MultiHomeFeatTitle.Support} />);
    expect(screen.getByTestId('home-feature-badge-text')).toHaveTextContent(
      '3',
    );
  });

  it('renders nothing on Support card when unreadCount is 0 or startup is not ready', () => {
    render(<HomeFeatureBadge featureKey={MultiHomeFeatTitle.Support} />);
    expect(screen.queryByTestId('home-feature-badge-text')).toBeNull();

    mockStartupReady = false;
    mockFeedbackUnreadCount = 4;
    render(<HomeFeatureBadge featureKey={MultiHomeFeatTitle.Support} />);
    expect(screen.queryByTestId('home-feature-badge-text')).toBeNull();
  });

  it('renders nothing on Settings card', () => {
    mockFeedbackUnreadCount = 4;
    render(<HomeFeatureBadge featureKey={MultiHomeFeatTitle.Settings} />);
    expect(screen.queryByTestId('home-feature-badge-text')).toBeNull();
  });
});
