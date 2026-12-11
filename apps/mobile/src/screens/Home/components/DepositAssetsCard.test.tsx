import React from 'react';
import { fireEvent, render } from '@testing-library/react-native';
import type { Account } from '@/core/startupServices/preference';
import { trackHomeControlClick } from '../utils/homeEntryAnalytics';
import { DepositAssetsCard } from './DepositAssetsCard';

const mockDispatch = jest.fn();

jest.mock('@react-navigation/native', () => ({
  useNavigation: () => ({ dispatch: mockDispatch }),
  StackActions: {
    push: (name: string, params: object) => ({ type: 'PUSH', name, params }),
  },
}));
jest.mock('../utils/homeEntryAnalytics', () => ({
  trackHomeControlClick: jest.fn(),
}));
jest.mock('@/utils/touch', () => ({ touchedFeedback: jest.fn() }));
jest.mock('@/components/Typography', () => ({
  Text: require('react-native').Text,
}));
jest.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));
jest.mock('@/assets/icons/home/setting', () => require('react-native').View);
jest.mock('@/utils/styles', () => ({
  createGetStylesTurbo: (getStyle: object) => getStyle,
}));
jest.mock('@/hooks/theme', () => ({
  useThemeTurbo: () => ({
    styles: new Proxy({}, { get: () => ({}) }),
    colorsTurbo: new Proxy({}, { get: () => '#123456' }),
    isLight: true,
  }),
}));

const mockTrack = jest.mocked(trackHomeControlClick);
const account = {
  address: '0xabc',
  brandName: 'HD Key Tree',
  type: 'HD Key Tree',
} as Account;

beforeEach(() => {
  mockTrack.mockClear();
  mockDispatch.mockClear();
});

describe('DepositAssetsCard', () => {
  it('reports a tap that opens Receive as the Home deposit_assets_card', () => {
    const view = render(<DepositAssetsCard account={account} />);
    fireEvent.press(view.getByText('page.home.depositAssets.title'));
    expect(mockTrack).toHaveBeenCalledTimes(1);
    expect(mockTrack).toHaveBeenCalledWith('deposit_assets_card');
    expect(mockDispatch).toHaveBeenCalledTimes(1);
  });

  it('reports nothing when there is no account to receive to', () => {
    const view = render(<DepositAssetsCard account={null} />);
    fireEvent.press(view.getByText('page.home.depositAssets.title'));
    expect(mockTrack).not.toHaveBeenCalled();
    expect(mockDispatch).not.toHaveBeenCalled();
  });
});
