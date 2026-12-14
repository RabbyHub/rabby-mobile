import React from 'react';
import { render, screen } from '@testing-library/react-native';

import { MultiHomeFeatTitle } from '@/constant/newStyle';
import { HomeFeatureBadge, SupportTitleUnreadDot } from './HomeFeatureBadge';

let mockStartupReady = true;
let mockFeedbackUnreadCount = 0;

jest.mock('@/hooks/theme', () => ({
  useTheme2024: ({ getStyle }: { getStyle: (ctx: any) => any }) => {
    const colors2024 = new Proxy({}, { get: (_target, prop) => String(prop) });
    return {
      colors2024,
      styles: getStyle({ colors2024 }),
    };
  },
}));

jest.mock('@/utils/styles', () => ({
  createGetStyles2024: (fn: unknown) => fn,
}));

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

describe('HomeFeatureBadge & SupportTitleUnreadDot', () => {
  beforeEach(() => {
    mockStartupReady = true;
    mockFeedbackUnreadCount = 0;
  });

  it('does not render card top-right count badge on Support or Settings cards', () => {
    mockFeedbackUnreadCount = 3;
    render(<HomeFeatureBadge featureKey={MultiHomeFeatTitle.Support} />);
    expect(screen.queryByTestId('home-feature-badge-text')).toBeNull();

    render(<HomeFeatureBadge featureKey={MultiHomeFeatTitle.Settings} />);
    expect(screen.queryByTestId('home-feature-badge-text')).toBeNull();
  });

  it('renders red dot on Support title when unreadCount > 0', () => {
    mockFeedbackUnreadCount = 3;
    render(<SupportTitleUnreadDot />);
    expect(screen.getByTestId('home-feature-support-unread-dot')).toBeTruthy();
  });

  it('renders nothing on Support title when unreadCount is 0 or startup is not ready', () => {
    render(<SupportTitleUnreadDot />);
    expect(screen.queryByTestId('home-feature-support-unread-dot')).toBeNull();

    mockStartupReady = false;
    mockFeedbackUnreadCount = 4;
    render(<SupportTitleUnreadDot />);
    expect(screen.queryByTestId('home-feature-support-unread-dot')).toBeNull();
  });
});
