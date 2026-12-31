import React from 'react';
import { AppState } from 'react-native';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import FirstHomeNotificationPrompt from './FirstHomeNotificationPrompt';

const mockRefresh = jest.fn();
const mockPermission = jest.fn();
const mockBlocked = jest.fn();
const mockPlatform = { isAndroid: false, isGteAndroid13: true };
let mockAppEnabled = false;
const mockPreferences = { firstHomePrompt: 'pending', guideRetryAt: 0 };

jest.mock('@/core/native/utils', () => ({
  get IS_ANDROID() {
    return mockPlatform.isAndroid;
  },
}));
jest.mock('@/core/utils/device', () => ({
  __esModule: true,
  default: {
    isGteAndroid: () => mockPlatform.isGteAndroid13,
  },
}));
jest.mock('@/core/serviceApi/preference', () => ({
  getPreferenceSnapshot: () => mockAppEnabled,
}));
jest.mock('@/core/notifications/preferences', () => ({
  notificationPreferences: Object.assign(
    (select: (state: typeof mockPreferences) => boolean) =>
      select(mockPreferences),
    {
      getState: () => mockPreferences,
      setState: (patch: object) => Object.assign(mockPreferences, patch),
    },
  ),
}));
jest.mock('@/core/notifications/switch', () => ({
  checkNotificationPermission: () => mockPermission(),
}));
jest.mock('@/hooks/appNotification', () => ({
  refreshNotificationSettings: (action: string) => mockRefresh(action),
}));
jest.mock('@/utils/modalGate', () => ({
  MODAL_GATE_IDS: { notificationGuide: 'guide' },
  useRegisterBlockingModal: jest.fn(),
  useVisibleBlockingModalIds: () => [],
  hasVisibleBlockingModal: () => mockBlocked(),
}));
jest.mock('@react-navigation/native', () => ({ useIsFocused: () => true }));
jest.mock('@/hooks/navigation', () => ({
  apisHomeTabIndex: { svTabName: 'overview' },
  HomeTabName: { overview: 'overview' },
}));
jest.mock('../hooks/useHomeDrawerAnimate', () => ({
  homeDrawerAnimateMutable: { isExpanded: false },
}));
jest.mock('@/hooks/reanimated', () => ({
  useValueFromSharedValue: (v: unknown) => v,
}));
jest.mock('react-native-reanimated', () =>
  require('react-native-reanimated/mock'),
);
jest.mock('react-native-linear-gradient', () => require('react-native').View);
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ bottom: 0 }),
}));
jest.mock('@/constant/layout', () => ({
  getBottomButtonBottomOffset: () => 36,
}));
jest.mock('@/components2024/Toast', () => ({ toast: { success: jest.fn() } }));
jest.mock('@/components2024/Button', () => ({
  Button: require('react-native').Button,
}));
jest.mock('@/components/Typography', () => ({
  Text: require('react-native').Text,
}));
jest.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));
jest.mock('@/utils/styles', () => ({
  createGetStyles2024: (fn: unknown) => fn,
}));
jest.mock('@/hooks/theme', () => ({
  useTheme2024: () => ({ colors2024: {}, styles: {}, isLight: true }),
}));

const initialState = AppState.currentState;
beforeEach(() => {
  jest.useFakeTimers();
  AppState.currentState = 'active';
  mockPreferences.firstHomePrompt = 'pending';
  mockPreferences.guideRetryAt = 0;
  mockPlatform.isAndroid = false;
  mockPlatform.isGteAndroid13 = true;
  mockAppEnabled = false;
  mockPermission.mockResolvedValue(false);
  mockBlocked.mockReturnValue(false);
});
afterEach(() => {
  AppState.currentState = initialState;
  jest.clearAllMocks();
  jest.useRealTimers();
});

async function showGuide() {
  render(<FirstHomeNotificationPrompt />);
  await act(async () => {
    jest.advanceTimersByTime(500);
  });
}

it('waits for explicit opt-in and defers a dismissal for a week', async () => {
  await showGuide();
  expect(mockRefresh).not.toHaveBeenCalled();
  fireEvent.press(screen.getByText('page.setting.push.later'));
  expect(mockRefresh).not.toHaveBeenCalled();
  expect(mockPreferences.guideRetryAt).toBe(Date.now() + 7 * 86400000);
  expect(screen.queryByText('page.setting.push.title')).toBeNull();
});

it('requests permission only when Turn on is pressed', async () => {
  await showGuide();
  fireEvent.press(screen.getByText('page.setting.push.turnOn'));
  expect(mockRefresh.mock.calls).toEqual([['firstHome']]);
  expect(mockPreferences.firstHomePrompt).toBe('done');
});

it('skips the guide when permission has already been granted', async () => {
  mockPermission.mockResolvedValue(true);
  await showGuide();
  expect(screen.queryByText('page.setting.push.title')).toBeNull();
  expect(mockPreferences.firstHomePrompt).toBe('done');
  expect(mockRefresh).not.toHaveBeenCalled();
});

it('enables notifications by default on Android 12 and below when OS permission is already granted', async () => {
  mockPlatform.isAndroid = true;
  mockPlatform.isGteAndroid13 = false;
  mockPermission.mockResolvedValue(true);
  await showGuide();
  expect(screen.queryByText('page.setting.push.title')).toBeNull();
  expect(mockPreferences.firstHomePrompt).toBe('done');
  expect(mockRefresh.mock.calls).toEqual([['enable']]);
});

it('does not overwrite existing opt-in on Android 12 and below', async () => {
  mockPlatform.isAndroid = true;
  mockPlatform.isGteAndroid13 = false;
  mockAppEnabled = true;
  mockPermission.mockResolvedValue(true);
  await showGuide();
  expect(mockPreferences.firstHomePrompt).toBe('done');
  expect(mockRefresh).not.toHaveBeenCalled();
});

it('does not consume an impression if another modal appeared during the check', async () => {
  mockBlocked.mockReturnValue(true);
  await showGuide();
  expect(screen.queryByText('page.setting.push.title')).toBeNull();
  expect(mockPreferences.guideRetryAt).toBe(0);
});
