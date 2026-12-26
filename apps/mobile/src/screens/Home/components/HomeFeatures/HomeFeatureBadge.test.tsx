import React from 'react';
import { render, screen } from '@testing-library/react-native';

import { MultiHomeFeatTitle } from '@/constant/newStyle';
import {
  HomeFeatureBadge,
  SettingsTitleUpgradeDot,
  SupportTitleUnreadDot,
} from './HomeFeatureBadge';

let mockStartupReady = true;
const mockUseStartupReady = jest.fn(() => mockStartupReady);
let mockFeedbackUnreadCount = 0;
let mockPendingTxCount = 0;
let mockApprovalAlertCount = 0;
let mockCouldUpgrade = false;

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
  useHomePostStartupReady: () => mockUseStartupReady(),
}));

jest.mock('@/components/Screenshot/useFeedbackUnreadCount', () => ({
  useFeedbackUnreadCount: () => mockFeedbackUnreadCount,
}));

jest.mock('@/hooks/version', () => ({
  useCouldUpgrade: () => mockCouldUpgrade,
}));

jest.mock('../../hooks/approvals', () => ({
  useHomeApprovalAlertCount: () => mockApprovalAlertCount,
}));

jest.mock('../../hooks/history', () => ({
  useHomePendingTxCount: () => mockPendingTxCount,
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

jest.mock('../HomePending', () => {
  const ReactModule = require('react');
  const { Text } = require('react-native');
  return {
    HomePendingBadge: ({ number }: { number: number }) =>
      ReactModule.createElement(
        Text,
        { testID: 'home-feature-history-pending-badge' },
        String(number),
      ),
  };
});
jest.mock('../LendingHF', () => ({ LendingHF: () => null }));
jest.mock('../PerpsPnl', () => ({ PerpsPnl: () => null }));

describe('HomeFeatureBadge & SupportTitleUnreadDot', () => {
  beforeEach(() => {
    mockStartupReady = true;
    mockUseStartupReady.mockClear();
    mockFeedbackUnreadCount = 0;
    mockPendingTxCount = 0;
    mockApprovalAlertCount = 0;
    mockCouldUpgrade = false;
  });

  it.each([
    MultiHomeFeatTitle.Swap,
    MultiHomeFeatTitle.Approvals,
    MultiHomeFeatTitle.Settings,
  ])(
    'skips the startup subscription for a %s card without a figure',
    featureKey => {
      render(<HomeFeatureBadge featureKey={featureKey} />);
      expect(mockUseStartupReady).not.toHaveBeenCalled();
    },
  );

  it('waits for startup before mounting a pending badge', () => {
    mockStartupReady = false;
    mockPendingTxCount = 2;
    render(<HomeFeatureBadge featureKey={MultiHomeFeatTitle.History} />);
    expect(mockUseStartupReady).toHaveBeenCalled();
    expect(
      screen.queryByTestId('home-feature-history-pending-badge'),
    ).toBeNull();
  });

  it('renders History pending badge from active scope pendingTxCount', () => {
    mockPendingTxCount = 2;
    render(<HomeFeatureBadge featureKey={MultiHomeFeatTitle.History} />);
    expect(
      screen.getByTestId('home-feature-history-pending-badge').props.children,
    ).toBe('2');
  });

  it('does not render Approvals badge while approval_status entry is disabled', () => {
    mockApprovalAlertCount = 3;
    render(<HomeFeatureBadge featureKey={MultiHomeFeatTitle.Approvals} />);
    expect(screen.queryByTestId('home-feature-badge-text')).toBeNull();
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

  it('renders red dot on Settings title when couldUpgrade is true', () => {
    mockCouldUpgrade = true;
    render(<SettingsTitleUpgradeDot />);
    expect(
      screen.getByTestId('home-feature-settings-upgrade-dot'),
    ).toBeTruthy();
  });

  it('renders nothing on Settings title when couldUpgrade is false or startup is not ready', () => {
    render(<SettingsTitleUpgradeDot />);
    expect(
      screen.queryByTestId('home-feature-settings-upgrade-dot'),
    ).toBeNull();

    mockStartupReady = false;
    mockCouldUpgrade = true;
    render(<SettingsTitleUpgradeDot />);
    expect(
      screen.queryByTestId('home-feature-settings-upgrade-dot'),
    ).toBeNull();
  });

  it.each([MultiHomeFeatTitle.GasAccount, MultiHomeFeatTitle.MemeCoin])(
    'never shows a figure on the %s card',
    featureKey => {
      const { toJSON } = render(<HomeFeatureBadge featureKey={featureKey} />);

      expect(toJSON()).toBeNull();
    },
  );
});
