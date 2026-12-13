import React from 'react';
import { Platform, StyleSheet } from 'react-native';
import { act, fireEvent, render } from '@testing-library/react-native';
import { KEYRING_CLASS } from '@rabby-wallet/keyring-utils';

import {
  createGlobalBottomSheetModal2024,
  removeGlobalBottomSheetModal2024,
} from '@/components2024/GlobalBottomSheetModal';
import { globalSheetModalEvents } from '@/components2024/GlobalBottomSheetModal/event';
import { EVENT_NAMES } from '@/components2024/GlobalBottomSheetModal/types';
import { perfEvents } from '@/core/utils/perf';
import { switchSceneCurrentAccount } from '@/hooks/accountsSwitcher';
import type { Account } from '@/types/account';
import { ReceiveHeader } from './ReceiveHeader';

const mockAccountA: Account = {
  address: '0x1111111111111111111111111111111111111111',
  type: KEYRING_CLASS.PRIVATE_KEY,
  brandName: 'Private Key',
  aliasName: 'Alpha Wallet',
};
const mockAccountB: Account = {
  address: '0x2222222222222222222222222222222222222222',
  type: KEYRING_CLASS.MNEMONIC,
  brandName: 'Seed Phrase',
  aliasName: 'Beta Vault',
};

let mockStoredAccounts: Account[] = [];
let mockColumnInset = { left: 0, right: 0 };
let mockHeaderTop = 44;
let mockWindowWidth = 375;
let mockModalSeq = 0;

jest.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));
jest.mock('@/hooks/theme', () => ({
  useTheme2024: ({ getStyle }: { getStyle?: Function } = {}) => {
    const colors2024 = {
      'neutral-title-1': '#192945',
    };
    return {
      colors2024,
      isLight: true,
      windowWidth: mockWindowWidth,
      styles: getStyle ? getStyle({ colors2024, isLight: true }) : {},
    };
  },
}));
jest.mock('@/utils/styles', () => ({
  createGetStyles2024: (fn: unknown) => fn,
}));
jest.mock('@/hooks/useAppLayout', () => ({
  useCustomHeaderTop: () => mockHeaderTop,
}));
jest.mock('@/components/SafeWindowFrame/backdrop', () => ({
  useSystemColumnInset: () => mockColumnInset,
}));
jest.mock('@/hooks/account', () => ({
  useAccounts: () => ({ accounts: mockStoredAccounts }),
}));
jest.mock('@/hooks/accountsSwitcher', () => ({
  switchSceneCurrentAccount: jest.fn(() => Promise.resolve()),
}));
jest.mock('@/components/Typography', () => ({
  Text: require('react-native').Text,
}));
jest.mock('@/components/NavigationHeaderBack', () => ({
  HeaderBackButton: (props: Record<string, unknown>) =>
    require('react').createElement(require('react-native').View, {
      ...props,
      testID: 'receive-header-back',
    }),
}));
jest.mock('@/components/CustomTouchableOpacity', () => ({
  CustomTouchableOpacity: (props: Record<string, unknown>) =>
    require('react').createElement(
      require('react-native').TouchableOpacity,
      props,
    ),
}));
jest.mock('@/components/AccountSwitcher/AccountHeaderPill', () => ({
  AccountHeaderPill: (props: Record<string, unknown>) =>
    require('react').createElement(require('react-native').View, {
      ...props,
      testID: props.testID || 'receive-header-account-pill',
    }),
}));
jest.mock(
  '@/assets/icons/receive/eye-cc.svg',
  () => () =>
    require('react').createElement(require('react-native').View, {
      testID: 'receive-eye-open',
    }),
);
jest.mock(
  '@/assets/icons/receive/eye-close-cc.svg',
  () => () =>
    require('react').createElement(require('react-native').View, {
      testID: 'receive-eye-closed',
    }),
);
jest.mock('@/components2024/GlobalBottomSheetModal', () => ({
  createGlobalBottomSheetModal2024: jest.fn(
    () => `RECEIVE_ADDRESS_LIST_${++mockModalSeq}`,
  ),
  removeGlobalBottomSheetModal2024: jest.fn(),
}));
jest.mock('@/components2024/GlobalBottomSheetModal/types', () => ({
  EVENT_NAMES: {
    DISMISS: 'DISMISS',
  },
  MODAL_NAMES: {
    RECEIVE_ADDRESS_LIST: 'RECEIVE_ADDRESS_LIST',
  },
}));

describe('ReceiveHeader', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockStoredAccounts = [];
    mockColumnInset = { left: 0, right: 0 };
    mockHeaderTop = 44;
    mockWindowWidth = 375;
    mockModalSeq = 0;
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('renders route account immediately with labeled pill, eye toggle, and >=44pt eye hit target', () => {
    const onToggleShowName = jest.fn();
    const view = render(
      <ReceiveHeader
        account={mockAccountA}
        showName={true}
        onToggleShowName={onToggleShowName}
        onSelectAccount={jest.fn()}
      />,
    );

    expect(view.getByTestId('receive-header-back')).toBeTruthy();
    expect(view.getByText('page.home.services.receive')).toBeTruthy();
    expect(view.getByTestId('receive-eye-open')).toBeTruthy();

    const eyeButton = view.getByTestId('receive-header-eye-button');
    const eyeStyle = StyleSheet.flatten(eyeButton.props.style);
    expect(eyeStyle.width).toBe(32);
    expect(eyeStyle.height).toBe(44);
    expect(eyeButton.props.hitSlop).toEqual({
      top: 0,
      bottom: 0,
      left: 6,
      right: 6,
    });

    const pill = view.getByTestId('receive-header-account-pill');
    expect(pill.props.variant).toBe('labeled');
    expect(pill.props.account).toEqual(mockAccountA);
    expect(pill.props.isOpen).toBe(false);

    fireEvent.press(eyeButton);
    expect(onToggleShowName).toHaveBeenCalledTimes(1);
  });

  it('prefers live alias from accounts store and masks alias when showName is false', () => {
    mockStoredAccounts = [{ ...mockAccountA, aliasName: 'Renamed Alpha' }];

    const view = render(
      <ReceiveHeader
        account={mockAccountA}
        showName={true}
        onToggleShowName={jest.fn()}
        onSelectAccount={jest.fn()}
      />,
    );
    expect(
      view.getByTestId('receive-header-account-pill').props.account.aliasName,
    ).toBe('Renamed Alpha');

    view.rerender(
      <ReceiveHeader
        account={mockAccountA}
        showName={false}
        onToggleShowName={jest.fn()}
        onSelectAccount={jest.fn()}
      />,
    );
    expect(view.getByTestId('receive-eye-closed')).toBeTruthy();
    expect(
      view.getByTestId('receive-header-account-pill').props.account.aliasName,
    ).toBe('******');
  });

  it('applies Android CJK-safe title lineHeight on 360dp and avoids double-subtracting Duo columnInset on 382pt', () => {
    const originalOS = Platform.OS;
    Object.defineProperty(Platform, 'OS', {
      value: 'android',
      configurable: true,
    });
    try {
      mockWindowWidth = 360;
      mockColumnInset = { left: 0, right: 0 };

      const view = render(
        <ReceiveHeader
          account={mockAccountA}
          showName={true}
          onToggleShowName={jest.fn()}
          onSelectAccount={jest.fn()}
        />,
      );

      const titleStyle = StyleSheet.flatten(
        view.getByText('page.home.services.receive').props.style,
      );
      expect(titleStyle.lineHeight).toBeUndefined();
      expect(titleStyle.includeFontPadding).toBe(false);
      expect(
        view.getByTestId('receive-header-account-pill').props.maxWidth,
      ).toBe(157);

      // Duo 外屏可用内容宽已为 382pt，columnInset 仅作用于行内边距，不重复扣减 pillMaxWidth
      mockWindowWidth = 382;
      mockColumnInset = { left: 0, right: 84 };
      view.rerender(
        <ReceiveHeader
          account={mockAccountA}
          showName={true}
          onToggleShowName={jest.fn()}
          onSelectAccount={jest.fn()}
        />,
      );

      const rowStyle = StyleSheet.flatten(
        view.getByTestId('receive-header-row').props.style,
      );
      expect(rowStyle.paddingLeft).toBe(16);
      expect(rowStyle.paddingRight).toBe(100);
      expect(
        view.getByTestId('receive-header-account-pill').props.maxWidth,
      ).toBe(168);
    } finally {
      Object.defineProperty(Platform, 'OS', {
        value: originalOS,
        configurable: true,
      });
    }
  });

  it('opens switch sheet on pill press, switches account, ignores same account, and cleans up on unmount', () => {
    const onSelectAccount = jest.fn();
    const view = render(
      <ReceiveHeader
        account={mockAccountA}
        showName={false}
        onToggleShowName={jest.fn()}
        onSelectAccount={onSelectAccount}
      />,
    );

    fireEvent.press(view.getByTestId('receive-header-account-pill'));
    expect(createGlobalBottomSheetModal2024).toHaveBeenCalledTimes(1);
    const modalArgs = jest.mocked(createGlobalBottomSheetModal2024).mock
      .calls[0]?.[0] as any;
    expect(modalArgs.name).toBe('RECEIVE_ADDRESS_LIST');
    expect(modalArgs.interaction).toBe('switch');
    // 即使 showName=false，传递给选址弹窗的仍为真实账户而非脱敏别名
    expect(modalArgs.selectedAccount).toEqual(mockAccountA);
    expect(view.getByTestId('receive-header-account-pill').props.isOpen).toBe(
      true,
    );

    // 点选同一账户仅关闭弹窗，不重复触发切址
    act(() => {
      modalArgs.onSelectAccount({ ...mockAccountA });
    });
    expect(removeGlobalBottomSheetModal2024).toHaveBeenCalledWith(
      'RECEIVE_ADDRESS_LIST_1',
    );
    expect(onSelectAccount).not.toHaveBeenCalled();
    expect(view.getByTestId('receive-header-account-pill').props.isOpen).toBe(
      false,
    );

    // 点选其他账户触发切址并同步 Receive 场景
    fireEvent.press(view.getByTestId('receive-header-account-pill'));
    const secondModalArgs = jest.mocked(createGlobalBottomSheetModal2024).mock
      .calls[1]?.[0] as any;
    act(() => {
      secondModalArgs.onSelectAccount(mockAccountB);
    });
    expect(switchSceneCurrentAccount).toHaveBeenCalledWith(
      'Receive',
      mockAccountB,
    );
    expect(onSelectAccount).toHaveBeenCalledWith(mockAccountB);

    // 再次打开并在组件卸载时关闭残留弹窗
    fireEvent.press(view.getByTestId('receive-header-account-pill'));
    jest.mocked(removeGlobalBottomSheetModal2024).mockClear();
    view.unmount();
    expect(removeGlobalBottomSheetModal2024).toHaveBeenCalledWith(
      'RECEIVE_ADDRESS_LIST_3',
    );
  });

  it('ignores delayed onDismiss from a previously closed sheet after a newer sheet opens', () => {
    const view = render(
      <ReceiveHeader
        account={mockAccountA}
        showName={true}
        onToggleShowName={jest.fn()}
        onSelectAccount={jest.fn()}
      />,
    );

    // 打开弹窗 #1 后通过点选关闭，但延迟的 onDismiss 尚未到达
    fireEvent.press(view.getByTestId('receive-header-account-pill'));
    const firstModalArgs = jest.mocked(createGlobalBottomSheetModal2024).mock
      .calls[0]?.[0] as any;
    act(() => {
      firstModalArgs.onSelectAccount(mockAccountA);
    });
    expect(view.getByTestId('receive-header-account-pill').props.isOpen).toBe(
      false,
    );

    // 立即重开弹窗 #2，随后旧弹窗 #1 的 onDismiss 延迟触发，不应把 #2 的 isOpen 重置为 false
    fireEvent.press(view.getByTestId('receive-header-account-pill'));
    const secondModalArgs = jest.mocked(createGlobalBottomSheetModal2024).mock
      .calls[1]?.[0] as any;
    expect(view.getByTestId('receive-header-account-pill').props.isOpen).toBe(
      true,
    );

    act(() => {
      firstModalArgs.bottomSheetModalProps.onDismiss();
    });
    expect(view.getByTestId('receive-header-account-pill').props.isOpen).toBe(
      true,
    );

    act(() => {
      secondModalArgs.bottomSheetModalProps.onDismiss();
    });
    expect(view.getByTestId('receive-header-account-pill').props.isOpen).toBe(
      false,
    );
  });

  it('resets caret and modal ref on global clear and EVENT_NAMES.DISMISS (lock) without swallowing next tap', () => {
    const view = render(
      <ReceiveHeader
        account={mockAccountA}
        showName={true}
        onToggleShowName={jest.fn()}
        onSelectAccount={jest.fn()}
      />,
    );

    fireEvent.press(view.getByTestId('receive-header-account-pill'));
    expect(view.getByTestId('receive-header-account-pill').props.isOpen).toBe(
      true,
    );

    // 全局清场事件不会触发 bottomSheetModalProps.onDismiss，须自动复位打开态
    act(() => {
      perfEvents.emit('GLOBAL_CLEAR_ALL_COVERED_COMPONENTS');
    });
    expect(view.getByTestId('receive-header-account-pill').props.isOpen).toBe(
      false,
    );

    // 再次点击应直接弹出新弹窗，而不是被残留 modalIdRef 吞掉
    fireEvent.press(view.getByTestId('receive-header-account-pill'));
    expect(createGlobalBottomSheetModal2024).toHaveBeenCalledTimes(2);
    expect(view.getByTestId('receive-header-account-pill').props.isOpen).toBe(
      true,
    );

    // 不匹配当前 modalId 的 DISMISS 事件不误复位
    act(() => {
      globalSheetModalEvents.emit(
        EVENT_NAMES.DISMISS,
        'RECEIVE_ADDRESS_LIST_other',
      );
    });
    expect(view.getByTestId('receive-header-account-pill').props.isOpen).toBe(
      true,
    );

    // 锁屏立即卸载弹窗发出 EVENT_NAMES.DISMISS 后应复位并支持再次打开
    act(() => {
      globalSheetModalEvents.emit(
        EVENT_NAMES.DISMISS,
        'RECEIVE_ADDRESS_LIST_2',
      );
    });
    expect(view.getByTestId('receive-header-account-pill').props.isOpen).toBe(
      false,
    );
    fireEvent.press(view.getByTestId('receive-header-account-pill'));
    expect(createGlobalBottomSheetModal2024).toHaveBeenCalledTimes(3);
  });
});
