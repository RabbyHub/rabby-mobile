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
import { ApprovalsHeader } from './ApprovalsHeader';

const mockAccountA: Account = {
  address: '0x1111111111111111111111111111111111111111',
  type: KEYRING_CLASS.PRIVATE_KEY,
  brandName: 'Private Key',
  aliasName: 'Alpha',
};
const mockAccountB: Account = {
  address: '0x2222222222222222222222222222222222222222',
  type: KEYRING_CLASS.MNEMONIC,
  brandName: 'Seed Phrase',
  aliasName: 'Beta',
};

let mockHeaderState = {
  filterType: 'contract' as const,
  searchKw: '',
  isSearching: false,
};
let mockColumnInset = { left: 0, right: 0 };
let mockModalSeq = 0;

jest.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));
jest.mock('@/hooks/theme', () => ({
  useTheme2024: ({ getStyle }: { getStyle?: Function } = {}) => {
    const colors2024 = {
      'neutral-bg-1': '#ffffff',
      'neutral-title-1': '#192945',
      'neutral-secondary': '#6a7587',
    };
    return {
      colors2024,
      isLight: true,
      styles: getStyle ? getStyle({ colors2024, isLight: true }) : {},
    };
  },
}));
jest.mock('@/utils/styles', () => ({
  createGetStyles2024: (fn: unknown) => fn,
}));
jest.mock('@/hooks/useAppLayout', () => ({
  useCustomHeaderTop: () => 44,
}));
jest.mock('@/components/SafeWindowFrame/backdrop', () => ({
  useSystemColumnInset: () => mockColumnInset,
}));
jest.mock('@/hooks/account', () => ({
  useAccounts: () => ({ accounts: [mockAccountA, mockAccountB] }),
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
      testID: 'approvals-header-back',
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
      testID: props.testID || 'approvals-header-account-pill',
    }),
}));
jest.mock(
  '@/assets2024/icons/approval/search.svg',
  () => () =>
    require('react').createElement(require('react-native').View, {
      testID: 'approvals-search-icon',
    }),
);
jest.mock('../TopSearch', () => ({
  TopSearch: (props: Record<string, unknown>) =>
    require('react').createElement(require('react-native').View, {
      ...props,
      testID: 'approvals-top-search',
    }),
}));
jest.mock('../../useApprovalsPage', () => ({
  useApprovalsHeaderState: (selector: (s: typeof mockHeaderState) => unknown) =>
    selector(mockHeaderState),
  setApprovalsHeaderState: (partial: Partial<typeof mockHeaderState>) => {
    mockHeaderState = { ...mockHeaderState, ...partial };
  },
}));
jest.mock('@/components2024/GlobalBottomSheetModal', () => ({
  createGlobalBottomSheetModal2024: jest.fn(
    () => `APPROVALS_ADDRESS_LIST_${++mockModalSeq}`,
  ),
  removeGlobalBottomSheetModal2024: jest.fn(),
}));
jest.mock('@/components2024/GlobalBottomSheetModal/types', () => ({
  EVENT_NAMES: {
    DISMISS: 'DISMISS',
  },
  MODAL_NAMES: {
    APPROVALS_ADDRESS_LIST: 'APPROVALS_ADDRESS_LIST',
  },
}));

describe('ApprovalsHeader', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockHeaderState = {
      filterType: 'contract',
      searchKw: '',
      isSearching: false,
    };
    mockColumnInset = { left: 0, right: 0 };
    mockModalSeq = 0;
  });

  it('renders Approvals title, search action, compact account pill, and Duo/Android typography safely', () => {
    const originalOS = Platform.OS;
    Object.defineProperty(Platform, 'OS', {
      value: 'android',
      configurable: true,
    });
    try {
      mockColumnInset = { left: 0, right: 84 };
      const view = render(
        <ApprovalsHeader account={mockAccountA} onSelectAccount={jest.fn()} />,
      );

      expect(view.getByTestId('approvals-header-back')).toBeTruthy();
      const titleNode = view.getByText('page.approvals.title');
      const titleStyle = StyleSheet.flatten(titleNode.props.style);
      expect(titleStyle.lineHeight).toBeUndefined();
      expect(titleStyle.includeFontPadding).toBe(false);

      const rowStyle = StyleSheet.flatten(
        view.getByTestId('approvals-header-row').props.style,
      );
      expect(rowStyle.paddingLeft).toBe(16);
      expect(rowStyle.paddingRight).toBe(100);

      const searchBtnStyle = StyleSheet.flatten(
        view.getByTestId('approvals-header-search-button').props.style,
      );
      expect(searchBtnStyle.width).toBe(44);
      expect(searchBtnStyle.height).toBe('100%');

      const pill = view.getByTestId('approvals-header-account-pill');
      expect(pill.props.variant).toBe('compact');
      expect(pill.props.account).toEqual(mockAccountA);
      expect(pill.props.isOpen).toBe(false);
    } finally {
      Object.defineProperty(Platform, 'OS', {
        value: originalOS,
        configurable: true,
      });
    }
  });

  it('opens Approvals switch sheet, ignores stale onDismiss after reopen, switches account, and cleans up on unmount', () => {
    const onSelectAccount = jest.fn();
    const view = render(
      <ApprovalsHeader
        account={mockAccountA}
        onSelectAccount={onSelectAccount}
      />,
    );

    // 打开弹窗 #1 后点选同地址关闭，模拟延迟 onDismiss 落在新弹窗 #2 之后
    fireEvent.press(view.getByTestId('approvals-header-account-pill'));
    const firstModal = jest.mocked(createGlobalBottomSheetModal2024).mock
      .calls[0]?.[0] as any;
    expect(firstModal.name).toBe('APPROVALS_ADDRESS_LIST');
    expect(firstModal.interaction).toBe('switch');
    expect(firstModal.selectedAccount).toEqual(mockAccountA);
    expect(firstModal.onCancel).toBeUndefined();

    act(() => {
      firstModal.onSelectAccount({ ...mockAccountA });
    });
    expect(onSelectAccount).not.toHaveBeenCalled();

    fireEvent.press(view.getByTestId('approvals-header-account-pill'));
    const secondModal = jest.mocked(createGlobalBottomSheetModal2024).mock
      .calls[1]?.[0] as any;
    expect(view.getByTestId('approvals-header-account-pill').props.isOpen).toBe(
      true,
    );

    // 旧弹窗 #1 延迟 onDismiss 不得覆盖新弹窗 #2 的 isOpen=true
    act(() => {
      firstModal.bottomSheetModalProps.onDismiss();
    });
    expect(view.getByTestId('approvals-header-account-pill').props.isOpen).toBe(
      true,
    );

    // 点选账户 B 触发切址并同步 Approvals 场景
    act(() => {
      secondModal.onSelectAccount(mockAccountB);
    });
    expect(switchSceneCurrentAccount).toHaveBeenCalledWith(
      'Approvals',
      mockAccountB,
    );
    expect(onSelectAccount).toHaveBeenCalledWith(mockAccountB);
    expect(view.getByTestId('approvals-header-account-pill').props.isOpen).toBe(
      false,
    );

    // 打开弹窗后卸载组件，确保清理残留弹窗
    fireEvent.press(view.getByTestId('approvals-header-account-pill'));
    jest.mocked(removeGlobalBottomSheetModal2024).mockClear();
    view.unmount();
    expect(removeGlobalBottomSheetModal2024).toHaveBeenCalledWith(
      'APPROVALS_ADDRESS_LIST_3',
    );
  });

  it('toggles into search mode and clears keyword on Cancel', () => {
    const view = render(
      <ApprovalsHeader account={mockAccountA} onSelectAccount={jest.fn()} />,
    );

    fireEvent.press(view.getByTestId('approvals-header-search-button'));
    expect(mockHeaderState.isSearching).toBe(true);

    mockHeaderState = {
      filterType: 'contract',
      searchKw: 'uniswap',
      isSearching: true,
    };
    view.rerender(
      <ApprovalsHeader account={mockAccountA} onSelectAccount={jest.fn()} />,
    );
    expect(view.getByTestId('approvals-top-search')).toBeTruthy();
    expect(view.queryByTestId('approvals-header-account-pill')).toBeNull();

    fireEvent.press(view.getByTestId('approvals-header-search-cancel'));
    expect(mockHeaderState.isSearching).toBe(false);
    expect(mockHeaderState.searchKw).toBe('');
  });

  it('resets selector caret and ref on global clear and EVENT_NAMES.DISMISS so next tap opens immediately', () => {
    const view = render(
      <ApprovalsHeader account={mockAccountA} onSelectAccount={jest.fn()} />,
    );

    fireEvent.press(view.getByTestId('approvals-header-account-pill'));
    expect(view.getByTestId('approvals-header-account-pill').props.isOpen).toBe(
      true,
    );

    act(() => {
      perfEvents.emit('GLOBAL_CLEAR_ALL_COVERED_COMPONENTS');
    });
    expect(view.getByTestId('approvals-header-account-pill').props.isOpen).toBe(
      false,
    );

    fireEvent.press(view.getByTestId('approvals-header-account-pill'));
    expect(createGlobalBottomSheetModal2024).toHaveBeenCalledTimes(2);
    expect(view.getByTestId('approvals-header-account-pill').props.isOpen).toBe(
      true,
    );

    act(() => {
      globalSheetModalEvents.emit(
        EVENT_NAMES.DISMISS,
        'APPROVALS_ADDRESS_LIST_2',
      );
    });
    expect(view.getByTestId('approvals-header-account-pill').props.isOpen).toBe(
      false,
    );

    fireEvent.press(view.getByTestId('approvals-header-account-pill'));
    expect(createGlobalBottomSheetModal2024).toHaveBeenCalledTimes(3);
  });
});
