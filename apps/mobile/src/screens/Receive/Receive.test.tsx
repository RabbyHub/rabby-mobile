jest.mock('react-native-reanimated', () =>
  require('react-native-reanimated/mock'),
);
import React from 'react';
import { act, fireEvent, render } from '@testing-library/react-native';
import { Image, StyleSheet } from 'react-native';
import { KEYRING_CLASS } from '@rabby-wallet/keyring-utils';
import Clipboard from '@react-native-clipboard/clipboard';
import { themeColorsNext2024 } from '@rabby-wallet/base-utils/src/isomorphic/theme-colors';
import { Button } from '@/components2024/Button';
import { createGlobalBottomSheetModal2024 } from '@/components2024/GlobalBottomSheetModal';
import { switchSceneCurrentAccount } from '@/hooks/accountsSwitcher';
import { useBackupReminder } from '@/hooks/account';
import ReceiveScreen from './Receive';

let mockIsLight = false;
const mockSetParams = jest.fn();
const mockGoBack = jest.fn();
let mockSafeNetworks: string[] | undefined;
const defaultAccount = {
  address: '0x0000000000000000000000000000000000000001',
  aliasName: 'Test account',
  type: KEYRING_CLASS.PRIVATE_KEY,
  brandName: 'Private Key',
};
let mockRoute: { params: Record<string, any> } = {
  params: {
    account: defaultAccount,
  },
};

jest.mock('@/hooks/theme', () => ({
  useTheme2024: ({ getStyle }: any) => {
    const colors2024 =
      require('@rabby-wallet/base-utils/src/isomorphic/theme-colors')
        .themeColorsNext2024[mockIsLight ? 'light' : 'dark'];
    return {
      colors2024,
      styles: getStyle.getStyles({ colors2024, isLight: mockIsLight }),
    };
  },
}));
jest.mock('@/utils/styles', () => ({
  createGetStyles2024: (getStyles: unknown) => ({ getStyles }),
}));
jest.mock('@react-navigation/native', () => ({
  useRoute: () => mockRoute,
  useIsFocused: () => true,
}));
jest.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));
jest.mock('@/components/Typography', () => ({
  Text: require('react-native').Text,
}));
jest.mock(
  '@/components2024/ScreenContainer/FooterButtonScreenContainer',
  () => {
    const ReactMod = require('react');
    const { TouchableOpacity, View } = require('react-native');
    return {
      FooterButtonScreenContainer: ({ children, buttonProps, ...rest }: any) =>
        ReactMod.createElement(
          View,
          rest,
          children,
          buttonProps
            ? ReactMod.createElement(TouchableOpacity, {
                testID: 'receive-copy-button',
                disabled: buttonProps.disabled,
                onPress: buttonProps.onPress,
              })
            : null,
        ),
    };
  },
);
jest.mock('@/components2024/Button', () => {
  const { View, Text } = require('react-native');
  return {
    Button: (props: any) => (
      <View {...props} testID="receive-chain-button">
        {typeof props.title === 'string' ? (
          <Text>{props.title}</Text>
        ) : (
          props.title
        )}
      </View>
    ),
  };
});
jest.mock('@/components2024/Toast', () => ({ toast: { success: jest.fn() } }));
jest.mock('@/components2024/WalletIcon/WalletIcon', () => ({
  WalletIcon: () => null,
}));
jest.mock('@/components/CustomTouchableOpacity', () => ({
  CustomTouchableOpacity: require('react-native').View,
}));
jest.mock('@/components2024/FooterButtonGroup', () => {
  const ReactMod = require('react');
  const { TouchableOpacity, View } = require('react-native');
  return {
    FooterButtonGroup: ({ onCancel, onConfirm }: any) =>
      ReactMod.createElement(
        View,
        { testID: 'watch-modal-actions' },
        ReactMod.createElement(TouchableOpacity, {
          testID: 'watch-modal-cancel',
          onPress: onCancel,
        }),
        ReactMod.createElement(TouchableOpacity, {
          testID: 'watch-modal-confirm',
          onPress: onConfirm,
        }),
      ),
  };
});
jest.mock('@/components/AppStatusBar', () => ({
  useSafeSetNavigationOptions: () => ({
    navigation: { setParams: (...args: unknown[]) => mockSetParams(...args) },
    setNavigationOptions: jest.fn(),
  }),
}));
jest.mock('@/components2024/GlobalBottomSheetModal', () => ({
  createGlobalBottomSheetModal2024: jest.fn(() => 'receive-chain-sheet'),
  removeGlobalBottomSheetModal2024: jest.fn(),
}));
jest.mock('@/hooks/gnosis/useGnosisNetworks', () => ({
  useGnosisNetworks: () => ({ data: mockSafeNetworks }),
}));
jest.mock('@/hooks/accountsSwitcher', () => ({
  switchSceneCurrentAccount: jest.fn(() => Promise.resolve()),
}));
jest.mock('@/hooks/account', () => ({
  useBackupReminder: jest.fn(() => false),
}));
jest.mock('@/components2024/BackupReminderCard', () => ({
  BackupReminderCard: () => null,
}));
jest.mock('@/screens/Home/components/OfflineChainNotify', () => ({
  OfflineChainNotify: () => null,
  useOfflineChain: () => ({}),
}));
jest.mock('@/components/RateModal/hooks', () => ({
  rateGuideLastExposureState: () => 0,
}));
jest.mock('@/components/Modal/TrackedModal', () => ({
  TrackedModal: ({ visible, children }: any) =>
    visible
      ? require('react').createElement(
          require('react-native').View,
          { testID: 'receive-watch-modal' },
          children,
        )
      : null,
}));
jest.mock('@/devtools/regressionScenarios/react', () => ({
  useRegressionScenario: () => ({ active: false }),
}));
jest.mock('@/utils/navigation', () => ({
  navigationRef: {
    current: {
      canGoBack: () => true,
      goBack: (...args: unknown[]) => mockGoBack(...args),
    },
    resetRoot: jest.fn(),
  },
}));
const mockFindChainByEnum = jest.fn((..._args: unknown[]) => ({
  name: 'Ethereum',
  logo: 'https://example.invalid/eth.png',
}));
jest.mock('@/utils/chain', () => ({
  findChainByEnum: (...args: unknown[]) => mockFindChainByEnum(...args),
  findChainByID: jest.fn(),
}));
jest.mock('@/components/Chain/TestnetChainLogo', () => ({
  TestnetChainLogo: () => null,
}));
jest.mock('@/hooks/useChainList', () => ({
  useMainnetChainList: () =>
    ['POLYGON', 'BSC', 'ETH', 'ARBITRUM', 'BASE'].map(chain => ({
      enum: chain,
      name: chain,
      logo: `https://example.invalid/${chain}.png`,
    })),
}));
jest.mock('@/assets2024/icons/common/right-cc.svg', () => () => null);
jest.mock('@/assets2024/singleHome/copy.svg', () => () => null);
const renderedQrValues: string[] = [];
jest.mock('react-native-qrcode-svg', () => (props: { value: string }) => {
  renderedQrValues.push(props.value);
  return require('react').createElement(require('react-native').View, {
    testID: 'receive-qr-code',
    value: props.value,
  });
});
jest.mock('react-native-haptic-feedback', () => ({ trigger: jest.fn() }));
jest.mock('@react-native-clipboard/clipboard', () => ({
  setString: jest.fn(),
}));

// Component/style contract only: native contrast and sheet gestures remain device checks.
describe('Receive chain selector contrast', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockSafeNetworks = undefined;
    mockRoute = { params: { account: defaultAccount } };
  });

  it.each([true, false])(
    'keeps the chain button distinct from its card (light=%s)',
    isLight => {
      mockIsLight = isLight;
      const view = render(<ReceiveScreen />);
      const palette = themeColorsNext2024[isLight ? 'light' : 'dark'];
      const getButton = () => view.UNSAFE_getByType(Button);
      const cardBackground = StyleSheet.flatten(
        getButton().parent!.props.style,
      ).backgroundColor;
      expect(cardBackground).toBe(
        palette[isLight ? 'neutral-bg-1' : 'neutral-bg-2'],
      );
      const buttonBackground =
        palette[isLight ? 'neutral-bg-2' : 'neutral-bg-4'];
      expect(
        view.UNSAFE_getAllByType(Image).map(image => image.props.source.uri),
      ).toEqual(
        ['ETH', 'BASE', 'ARBITRUM'].map(
          chain => `https://example.invalid/${chain}.png`,
        ),
      );
      expect(view.getByText('+2')).toBeTruthy();
      expect(
        StyleSheet.flatten(getButton().props.buttonStyle).backgroundColor,
      ).not.toBe(cardBackground);
      expect(
        StyleSheet.flatten(getButton().props.buttonStyle).backgroundColor,
      ).toBe(buttonBackground);

      fireEvent.press(view.getByTestId('receive-chain-button'));
      const onChange = (
        jest.mocked(createGlobalBottomSheetModal2024).mock.calls[0]?.[0] as any
      )?.onChange;
      act(() => onChange('ETH'));
      expect(view.getByText('Ethereum')).toBeTruthy();
      expect(
        StyleSheet.flatten(getButton().props.buttonStyle).backgroundColor,
      ).not.toBe(cardBackground);
      expect(
        StyleSheet.flatten(getButton().props.buttonStyle).backgroundColor,
      ).toBe(buttonBackground);
    },
  );
});

describe('Receive account switch synchronization', () => {
  const accountB = {
    address: '0x0000000000000000000000000000000000000002',
    aliasName: 'Account B',
    type: KEYRING_CLASS.MNEMONIC,
    brandName: 'Seed Phrase',
  };
  const safeAccount = {
    address: '0x0000000000000000000000000000000000000003',
    aliasName: 'Safe Vault',
    type: KEYRING_CLASS.GNOSIS,
    brandName: 'Gnosis',
  };
  const watchAccount = {
    address: '0x0000000000000000000000000000000000000004',
    aliasName: 'Watch Only',
    type: KEYRING_CLASS.WATCH,
    brandName: 'Watch Address',
  };
  const watchAccount2 = {
    address: '0x0000000000000000000000000000000000000005',
    aliasName: 'Watch Only 2',
    type: KEYRING_CLASS.WATCH,
    brandName: 'Watch Address',
  };

  beforeEach(() => {
    jest.clearAllMocks();
    renderedQrValues.length = 0;
    mockIsLight = true;
    mockSafeNetworks = undefined;
    mockRoute = { params: { account: defaultAccount } };
  });

  it('updates QR code, copied address, backup reminder input, and scene state when switching accounts', () => {
    const view = render(<ReceiveScreen />);
    expect(view.getByTestId('receive-qr-code').props.value).toBe(
      defaultAccount.address,
    );
    expect(switchSceneCurrentAccount).toHaveBeenCalledWith(
      'Receive',
      defaultAccount,
    );

    mockRoute = { params: { account: accountB } };
    view.rerender(<ReceiveScreen />);

    expect(view.getByTestId('receive-qr-code').props.value).toBe(
      accountB.address,
    );
    expect(useBackupReminder).toHaveBeenLastCalledWith(accountB);
    expect(switchSceneCurrentAccount).toHaveBeenCalledWith('Receive', accountB);

    fireEvent.press(view.getByTestId('receive-copy-button'));
    expect(Clipboard.setString).toHaveBeenCalledWith(accountB.address);
  });

  it('clears previously selected non-Safe chain immediately when switching to a Safe account', () => {
    const view = render(<ReceiveScreen />);
    fireEvent.press(view.getByTestId('receive-chain-button'));
    const onChange = (
      jest.mocked(createGlobalBottomSheetModal2024).mock.calls[0]?.[0] as any
    )?.onChange;
    act(() => onChange('ETH'));
    expect(view.getByText('Ethereum')).toBeTruthy();

    // 切向 Safe 账户且网络列表尚未返回时，立即清除旧链避免闪现非法链
    mockSafeNetworks = undefined;
    mockRoute = { params: { account: safeAccount } };
    view.rerender(<ReceiveScreen />);
    expect(view.queryByText('Ethereum')).toBeNull();
  });

  it('re-opens watch alert when switching to watch account and rolls back to previous account on Cancel', () => {
    const view = render(<ReceiveScreen />);
    expect(view.queryByTestId('receive-watch-modal')).toBeNull();

    mockRoute = { params: { account: watchAccount } };
    view.rerender(<ReceiveScreen />);
    expect(view.getByTestId('receive-watch-modal')).toBeTruthy();
    expect(view.queryByTestId('receive-qr-code')).toBeNull();
    expect(
      view.getByTestId('receive-copy-button').props.accessibilityState
        ?.disabled,
    ).toBe(true);
    fireEvent.press(view.getByTestId('receive-copy-button'));
    expect(Clipboard.setString).not.toHaveBeenCalled();

    // 取消回退到切换前的 defaultAccount，而非退出页面
    fireEvent.press(view.getByTestId('watch-modal-cancel'));
    expect(mockGoBack).not.toHaveBeenCalled();
    expect(mockSetParams).toHaveBeenCalledWith({ account: defaultAccount });
    expect(switchSceneCurrentAccount).toHaveBeenCalledWith(
      'Receive',
      defaultAccount,
    );

    // 确认后展示观察地址二维码并恢复复制
    mockRoute = { params: { account: defaultAccount } };
    view.rerender(<ReceiveScreen />);
    mockRoute = { params: { account: watchAccount } };
    view.rerender(<ReceiveScreen />);
    fireEvent.press(view.getByTestId('watch-modal-confirm'));
    expect(view.queryByTestId('receive-watch-modal')).toBeNull();
    expect(view.getByTestId('receive-qr-code').props.value).toBe(
      watchAccount.address,
    );

    // 从已确认的观察地址再切到另一个观察地址后取消，回退时不重复弹告警
    mockRoute = { params: { account: watchAccount2 } };
    view.rerender(<ReceiveScreen />);
    expect(view.getByTestId('receive-watch-modal')).toBeTruthy();
    fireEvent.press(view.getByTestId('watch-modal-cancel'));
    expect(mockSetParams).toHaveBeenLastCalledWith({ account: watchAccount });
    mockRoute = { params: { account: watchAccount } };
    view.rerender(<ReceiveScreen />);
    expect(view.queryByTestId('receive-watch-modal')).toBeNull();
  });

  it('never renders watch QR or stale non-Safe chain even on the first commit frame after switching', () => {
    const view = render(<ReceiveScreen />);

    // 先在普通账户选中 ETH
    fireEvent.press(view.getByTestId('receive-chain-button'));
    const onChange = (
      jest.mocked(createGlobalBottomSheetModal2024).mock.calls[0]?.[0] as any
    )?.onChange;
    act(() => onChange('ETH'));
    expect(view.getByText('Ethereum')).toBeTruthy();

    // 切换到观察地址：首帧提交即隐藏二维码，renderedQrValues 绝不能出现 watchAccount.address
    renderedQrValues.length = 0;
    mockRoute = { params: { account: watchAccount } };
    view.rerender(<ReceiveScreen />);
    expect(renderedQrValues).not.toContain(watchAccount.address);
    expect(view.getByTestId('receive-watch-modal')).toBeTruthy();

    // 切回普通账户后再切向 Safe 地址（safeNetworks 未返回）：同实例首帧即屏蔽旧 ETH（findChainByEnum 不得被调用）
    mockRoute = { params: { account: defaultAccount } };
    view.rerender(<ReceiveScreen />);
    expect(view.getByText('Ethereum')).toBeTruthy();

    mockFindChainByEnum.mockClear();
    mockSafeNetworks = undefined;
    mockRoute = { params: { account: safeAccount } };
    view.rerender(<ReceiveScreen />);
    expect(mockFindChainByEnum).not.toHaveBeenCalled();
    expect(view.queryByText('Ethereum')).toBeNull();
  });

  it('calls navBack when cancelling watch alert on direct watch-account entry', () => {
    mockRoute = { params: { account: watchAccount } };
    const view = render(<ReceiveScreen />);
    expect(view.getByTestId('receive-watch-modal')).toBeTruthy();

    fireEvent.press(view.getByTestId('watch-modal-cancel'));
    expect(mockGoBack).toHaveBeenCalledTimes(1);
    expect(mockSetParams).not.toHaveBeenCalled();
  });
});
