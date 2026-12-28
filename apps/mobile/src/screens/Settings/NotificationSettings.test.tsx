import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react-native';
import NotificationSettingsScreen from './NotificationSettings';

const mockRefresh = jest.fn();
const mockState = {
  granted: true,
  settings: { market: true, perps: false },
  busy: false,
  failed: false,
};
jest.mock('@/hooks/appNotification', () => ({
  useNotificationSettings: () => mockState,
  refreshNotificationSettings: (...args: unknown[]) => mockRefresh(...args),
}));
jest.mock('@react-navigation/native', () => ({
  useFocusEffect: require('react').useEffect,
}));
jest.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));
jest.mock(
  '@/components/ScreenContainer/RootScreenContainer',
  () => require('react-native').View,
);
jest.mock('@/components/Typography', () => ({
  Text: require('react-native').Text,
}));
jest.mock('@/components/customized/Switch2024', () => ({
  AppSwitch2024: () => null,
}));
jest.mock('@/utils/styles', () => ({
  createGetStyles2024: (fn: unknown) => fn,
}));
jest.mock('@/hooks/theme', () => ({
  useTheme2024: ({ getStyle }: { getStyle: (ctx: object) => object }) => ({
    colors2024: {},
    styles: getStyle({ colors2024: {}, classicalColors: {}, isLight: true }),
  }),
}));

beforeEach(() => {
  jest.clearAllMocks();
  mockState.granted = true;
});

it('routes both rows to permission without changing remembered categories', () => {
  mockState.granted = false;
  render(<NotificationSettingsScreen />);
  expect(screen.queryAllByRole('switch')).toHaveLength(0);
  for (const button of screen.getAllByRole('button')) fireEvent.press(button);
  expect(mockRefresh.mock.calls).toEqual([[], ['enable'], ['enable']]);
});

it('shows two independent switches without a permission row', () => {
  render(<NotificationSettingsScreen />);
  expect(screen.queryByRole('button')).toBeNull();
  fireEvent.press(screen.getByRole('switch', { checked: true }));
  fireEvent.press(screen.getByRole('switch', { checked: false }));
  expect(mockRefresh.mock.calls).toEqual([
    [],
    [{ category: 'market', enabled: false }],
    [{ category: 'perps', enabled: true }],
  ]);
});
