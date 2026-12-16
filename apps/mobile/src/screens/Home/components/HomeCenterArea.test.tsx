import React from 'react';
import { StyleSheet } from 'react-native';
import { render } from '@testing-library/react-native';
import { KEYRING_CLASS } from '@rabby-wallet/keyring-utils';

import { HomeCenterArea } from './HomeCenterArea';

let mockEffectiveHome: {
  mode: 'all' | 'single';
  singleAccount: any;
  canUseAllMode: boolean;
  isUsingAllMode: boolean;
} = {
  mode: 'all',
  singleAccount: null,
  canUseAllMode: true,
  isUsingAllMode: true,
};
let mockNeedsBackup = false;
let mockShouldShowSetPasswordGuide = false;
let mockAccountToShowReceiveTip: any = null;
const mockBackupReminderProps = jest.fn();

jest.mock('react-native-reanimated', () => {
  const { View } = require('react-native');
  return {
    __esModule: true,
    default: { View },
    FadeInUp: { duration: () => undefined },
  };
});
jest.mock('@/hooks/theme', () => ({
  useTheme2024: ({ getStyle }: { getStyle: () => unknown }) => ({
    styles: getStyle(),
  }),
}));
jest.mock('@/utils/styles', () => ({
  createGetStyles2024: (fn: unknown) => fn,
}));
jest.mock('@/core/native/utils', () => ({
  IS_ANDROID: false,
}));
jest.mock('@/store/homeActiveAddress', () => ({
  useHomeEffectiveAddress: () => mockEffectiveHome,
}));
jest.mock('@/hooks/account', () => ({
  useBackupReminder: (account: unknown) => (account ? mockNeedsBackup : false),
}));
jest.mock('@/components2024/BackupReminderCard', () => ({
  BackupReminderCard: (props: Record<string, unknown>) => {
    mockBackupReminderProps(props);
    const ReactModule = require('react');
    const { View } = require('react-native');
    return props.visible
      ? ReactModule.createElement(View, { testID: 'home-backup-reminder-card' })
      : null;
  },
}));
jest.mock('./DepositAssetsCard', () => ({
  DepositAssetsCard: () =>
    require('react').createElement(require('react-native').View, {
      testID: 'home-deposit-assets-card',
    }),
}));
jest.mock('./SetPasswordHomeTip', () => ({
  SetPasswordHomeTip: () =>
    require('react').createElement(require('react-native').View, {
      testID: 'home-set-password-tip',
    }),
}));
jest.mock('../hooks/useSetPasswordGuide', () => ({
  useSetPasswordGuide: () => ({
    shouldShowSetPasswordGuide: mockShouldShowSetPasswordGuide,
    onPressSetPasswordGuide: jest.fn(),
    sheetMounted: false,
    sheetVisible: false,
    sheetLoading: false,
    onConfirmSetPassword: jest.fn(),
    onCloseSetPasswordSheet: jest.fn(),
  }),
}));
jest.mock('@/screens/ManagePassword/components/SetPasswordBottomSheet', () => ({
  __esModule: true,
  default: () => null,
}));
jest.mock('@/screens/Address/components/MultiAssets/hooks', () => ({
  useAccountHomeShowReceiveTip: () => ({
    accountToShowReceiveTip: mockAccountToShowReceiveTip,
    isLoadingAccountToShowReceiveTip: false,
  }),
}));
jest.mock('../hooks/homeCenterArea', () => ({
  useMockDataForHomeCenterArea: () => ({ mockData: null }),
}));
jest.mock('@/components/RateModal/hooks', () => ({
  useExposureRateGuide: () => ({ shouldShowRateGuideOnHome: false }),
  rateGuideLastExposureState: () => 0,
}));
jest.mock('@/components/RateModal/RateModal', () => ({
  RateModal: () => null,
}));
jest.mock('@/components/RateModal/RateModalTriggerOnHome', () => ({
  RateModalTriggerOnHome: () => null,
}));
jest.mock('@/components/Screenshot/hooks', () => ({
  useViewedHomeTip: () => ({ viewedHomeTip: true }),
}));
jest.mock('@/components/Screenshot/SubmitFeedback/HomeTip', () => ({
  ScreenshotFeedbackHomeTip: () => null,
}));
jest.mock('../components/OfflineChainNotify', () => ({
  OfflineChainNotify: () => null,
  useOfflineChain: () => ({
    displayWillClosedChain: null,
    offlineChainInfo: null,
  }),
}));

const hdAccount = {
  address: '0xAaAa000000000000000000000000000000000001',
  type: KEYRING_CLASS.MNEMONIC,
  brandName: KEYRING_CLASS.MNEMONIC,
  aliasName: 'Wallet A',
};

describe('HomeCenterArea BackupReminderCard integration', () => {
  beforeEach(() => {
    mockEffectiveHome = {
      mode: 'all',
      singleAccount: null,
      canUseAllMode: true,
      isUsingAllMode: true,
    };
    mockNeedsBackup = false;
    mockShouldShowSetPasswordGuide = false;
    mockAccountToShowReceiveTip = null;
    mockBackupReminderProps.mockClear();
  });

  it('hides BackupReminderCard in All Wallets mode even when backup flag is true', () => {
    mockNeedsBackup = true;
    const { queryByTestId } = render(<HomeCenterArea />);
    expect(queryByTestId('home-backup-reminder-card')).toBeNull();
  });

  it('shows BackupReminderCard with zero extra bottom margin when a single unbacked-up wallet is selected, taking precedence over DepositAssetsCard', () => {
    mockEffectiveHome = {
      mode: 'single',
      singleAccount: hdAccount,
      canUseAllMode: true,
      isUsingAllMode: false,
    };
    mockNeedsBackup = true;
    mockAccountToShowReceiveTip = hdAccount;

    const { getByTestId, queryByTestId } = render(<HomeCenterArea />);

    expect(getByTestId('home-backup-reminder-card')).toBeTruthy();
    expect(queryByTestId('home-deposit-assets-card')).toBeNull();
    expect(mockBackupReminderProps).toHaveBeenCalledWith(
      expect.objectContaining({
        visible: true,
        account: hdAccount,
      }),
    );
    const passedStyle = mockBackupReminderProps.mock.calls[0]?.[0]?.style;
    expect(StyleSheet.flatten(passedStyle)).toMatchObject({ marginBottom: 0 });
  });

  it('still yields the slot to SetPasswordHomeTip when both password guide and backup reminder are active', () => {
    mockEffectiveHome = {
      mode: 'single',
      singleAccount: hdAccount,
      canUseAllMode: true,
      isUsingAllMode: false,
    };
    mockNeedsBackup = true;
    mockShouldShowSetPasswordGuide = true;

    const { getByTestId, queryByTestId } = render(<HomeCenterArea />);

    expect(getByTestId('home-set-password-tip')).toBeTruthy();
    expect(queryByTestId('home-backup-reminder-card')).toBeNull();
  });
});
