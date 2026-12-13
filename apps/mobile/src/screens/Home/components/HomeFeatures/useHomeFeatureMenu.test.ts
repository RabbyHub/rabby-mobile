import { act, renderHook } from '@testing-library/react-native';
import { KEYRING_CLASS } from '@rabby-wallet/keyring-utils';

import { MultiHomeFeatTitle } from '@/constant/newStyle';
import type { EffectiveHomeAddress } from '@/store/homeActiveAddress';
import {
  createGlobalBottomSheetModal2024,
  removeGlobalBottomSheetModal2024,
} from '@/components2024/GlobalBottomSheetModal';
import { globalSheetModalEvents } from '@/components2024/GlobalBottomSheetModal/event';
import { EVENT_NAMES } from '@/components2024/GlobalBottomSheetModal/types';
import { perfEvents } from '@/core/utils/perf';
import { switchSceneCurrentAccount } from '@/hooks/accountsSwitcher';
import { preloadTransactionHotNavigator } from '@/perfs/preloads';
import { trackHomeFeatureClick } from '../../utils/homeEntryAnalytics';
import { HOME_FEATURES } from '../../utils/homeFeatureLayout';
import { useHomeFeatureItems, useHomeFeaturePress } from './useHomeFeatureMenu';

let mockIsHomeAtFirstTab = true;
let mockIsTabsSwiping = false;
let mockEffectiveHome: EffectiveHomeAddress<any> = {
  mode: 'all',
  singleAccount: null,
  canUseAllMode: true,
  isUsingAllMode: true,
};
const mockDispatch = jest.fn();
const mockNavigateDeprecated = jest.fn();
const mockOpenFeedbackChat = jest.fn();

jest.mock('@/assets2024/icons/home/IconApprovalsCC.svg', () => () => null);
jest.mock('@/assets2024/icons/home/IconBridgeCC.svg', () => () => null);
jest.mock('@/assets2024/icons/home/IconDustCC.svg', () => () => null);
jest.mock('@/assets2024/icons/home/IconGasAccountCC.svg', () => () => null);
jest.mock('@/assets2024/icons/home/IconHistoryCC.svg', () => () => null);
jest.mock('@/assets2024/icons/home/IconLending.svg', () => () => null);
jest.mock('@/assets2024/icons/home/IconMemeCoinCC.svg', () => () => null);
jest.mock('@/assets2024/icons/home/IconPerps.svg', () => () => null);
jest.mock('@/assets2024/icons/home/IconPointsCC.svg', () => () => null);
jest.mock('@/assets2024/icons/home/IconReceiveCC.svg', () => () => null);
jest.mock('@/assets2024/icons/home/IconSendCC.svg', () => () => null);
jest.mock('@/assets2024/icons/home/IconSettingCC.svg', () => () => null);
jest.mock('@/assets2024/icons/home/IconStocks.svg', () => () => null);
jest.mock('@/assets2024/icons/home/IconSupportCC.svg', () => () => null);
jest.mock('@/assets2024/icons/home/IconSwapCC.svg', () => () => null);
jest.mock('@/assets2024/icons/home/IconWatchlistCC.svg', () => () => null);
jest.mock('@/components/Screenshot/openFeedbackChat', () => ({
  openFeedbackChat: (...args: unknown[]) => mockOpenFeedbackChat(...args),
}));
jest.mock('@react-navigation/native', () => ({
  StackActions: { push: (...args: unknown[]) => ({ type: 'push', args }) },
}));
jest.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));
jest.mock('@/components2024/GlobalBottomSheetModal', () => ({
  createGlobalBottomSheetModal2024: jest.fn(() => 'receive-modal-id'),
  removeGlobalBottomSheetModal2024: jest.fn(),
}));
jest.mock('@/components2024/GlobalBottomSheetModal/types', () => ({
  EVENT_NAMES: {
    DISMISS: 'DISMISS',
  },
  MODAL_NAMES: {
    RECEIVE_ADDRESS_LIST: 'RECEIVE_ADDRESS_LIST',
    APPROVALS_ADDRESS_LIST: 'APPROVALS_ADDRESS_LIST',
  },
}));
jest.mock('@/constant/layout', () => ({
  RootNames: {
    StackSettings: 'StackSettings',
    Settings: 'Settings',
    StackTransaction: 'StackTransaction',
    Receive: 'Receive',
    Approvals: 'Approvals',
  },
}));
jest.mock('@/core/utils/featureActivationDiagnostics', () => ({
  beginFeatureActivation: jest.fn(),
  markFeatureActivation: jest.fn(),
}));
jest.mock('@/hooks/accountsSwitcher', () => ({
  storeApiAccountsSwitcher: { toggleUseAllAccountsOnScene: jest.fn() },
  switchSceneCurrentAccount: jest.fn(() => Promise.resolve()),
}));
jest.mock('@/core/storage/mmkv', () => ({
  MMKVStorageStrategy: { compatJson: 'compatJson' },
  zustandByMMKV: (_key: string, initial: unknown) => {
    let state = initial;
    return {
      getState: () => state,
      setState: (next: unknown) => {
        state = typeof next === 'function' ? (next as any)(state) : next;
      },
      subscribe: () => () => {},
    };
  },
}));
jest.mock('@/hooks/storeActivity/useActivityStore', () => ({
  useActivityStore: jest.fn(),
}));
jest.mock('@/store/account', () => ({
  __esModule: true,
  default: {
    getState: () => ({ accounts: [], hasFetchedAccounts: true }),
    useStore: {
      getState: () => ({ accounts: [], hasFetchedAccounts: true }),
      subscribe: () => () => {},
    },
  },
}));
jest.mock('@/store/homeActiveAddress', () => {
  const actual = jest.requireActual('@/store/homeActiveAddress');
  return {
    ...actual,
    getHomeEffectiveAddressSnapshot: () => mockEffectiveHome,
  };
});
jest.mock('@/hooks/navigation', () => ({
  apisHomeTabIndex: { isHomeAtFirstTab: () => mockIsHomeAtFirstTab },
  useRabbyAppNavigation: () => ({
    dispatch: mockDispatch,
    push: jest.fn(),
    navigateDeprecated: mockNavigateDeprecated,
  }),
}));
jest.mock('@/hooks/perps/navigation/navigateToPreferredPerps', () => ({
  navigateToPerpsHome: jest.fn(),
}));
jest.mock('@/hooks/theme', () => ({
  useTheme2024: () => ({ isLight: true }),
}));
jest.mock('@/perfs/preloads', () => ({
  preloadTransactionHotNavigator: jest.fn(),
}));
jest.mock('@/screens/Address/components/MultiAssets/hooks', () => ({
  // Read on each tap: the module is loaded before this file's variables are set.
  isTabsSwiping: {
    get value() {
      return mockIsTabsSwiping;
    },
  },
}));
jest.mock('@/screens/Lending/utils/actionPopup', () => ({
  clearLendingActionPopupState: jest.fn(),
}));
jest.mock('@/utils/navigation', () => ({ navigateDeprecated: jest.fn() }));
jest.mock('../../hooks/useConvertDustBanner', () => ({
  useDismissConvertDustBanner: () => jest.fn(),
}));
jest.mock('../../utils/homeEntryAnalytics', () => ({
  trackHomeFeatureClick: jest.fn(),
}));

beforeEach(() => {
  mockIsHomeAtFirstTab = true;
  mockIsTabsSwiping = false;
  mockEffectiveHome = {
    mode: 'all',
    singleAccount: null,
    canUseAllMode: true,
    isUsingAllMode: true,
  };
  mockDispatch.mockClear();
  mockNavigateDeprecated.mockClear();
  mockOpenFeedbackChat.mockClear();
  jest.mocked(trackHomeFeatureClick).mockClear();
  jest.mocked(createGlobalBottomSheetModal2024).mockClear();
  jest.mocked(removeGlobalBottomSheetModal2024).mockClear();
  jest.mocked(switchSceneCurrentAccount).mockClear();
  jest
    .mocked(preloadTransactionHotNavigator)
    .mockReset()
    .mockResolvedValue(undefined);
});

it('reports a card tap with the floor it came from, then opens the feature', () => {
  const { result } = renderHook(() => useHomeFeaturePress('more'));
  result.current(MultiHomeFeatTitle.Swap);
  expect(trackHomeFeatureClick).toHaveBeenCalledWith(
    MultiHomeFeatTitle.Swap,
    'more',
  );
  expect(mockDispatch).toHaveBeenCalledTimes(1);
});

it.each([
  ['the Home is not on its first page', () => (mockIsHomeAtFirstTab = false)],
  ['the pages are being swiped', () => (mockIsTabsSwiping = true)],
])('reports nothing when %s, as the tap does nothing', (_, setUp) => {
  setUp();
  const { result } = renderHook(() => useHomeFeaturePress('home'));
  result.current(MultiHomeFeatTitle.Swap);
  expect(trackHomeFeatureClick).not.toHaveBeenCalled();
  expect(mockDispatch).not.toHaveBeenCalled();
});

it('opens Settings screen when tapping Settings card', () => {
  const { result } = renderHook(() => useHomeFeaturePress('home'));
  result.current(MultiHomeFeatTitle.Settings);
  expect(trackHomeFeatureClick).toHaveBeenCalledWith(
    MultiHomeFeatTitle.Settings,
    'home',
  );
  expect(mockNavigateDeprecated).toHaveBeenCalledWith('StackSettings', {
    screen: 'Settings',
    params: {},
  });
});

it('opens fullscreen Support chat via openFeedbackChat when tapping Support card', () => {
  const { result } = renderHook(() => useHomeFeaturePress('home'));
  result.current(MultiHomeFeatTitle.Support);
  expect(trackHomeFeatureClick).toHaveBeenCalledWith(
    MultiHomeFeatTitle.Support,
    'home',
  );
  expect(mockOpenFeedbackChat).toHaveBeenCalledTimes(1);
});

it('returns a valid title and icon in useHomeFeatureItems for every HOME_FEATURES key including Settings and Support', () => {
  const { result } = renderHook(() => useHomeFeatureItems());
  const items = result.current;

  // 校验 HOME_FEATURES 中的每个入口均有对应卡片配置
  for (const key of HOME_FEATURES) {
    const item = items.get(key);
    expect(item).toBeDefined();
    expect(item?.title.length).toBeGreaterThan(0);
    expect(typeof item?.icon).toBe('function');
  }

  expect(items.get(MultiHomeFeatTitle.Settings)).toMatchObject({
    key: MultiHomeFeatTitle.Settings,
    title: 'page.home.services.settings',
  });
  expect(items.get(MultiHomeFeatTitle.Support)).toMatchObject({
    key: MultiHomeFeatTitle.Support,
    title: 'page.home.services.support',
  });
});

it('pushes Receive directly when Home is in single-account mode', async () => {
  const singleAccount = {
    address: '0x1111111111111111111111111111111111111111',
    type: KEYRING_CLASS.PRIVATE_KEY,
    brandName: 'Private Key',
    aliasName: 'Main Wallet',
  };
  mockEffectiveHome = {
    mode: 'single',
    singleAccount,
    canUseAllMode: true,
    isUsingAllMode: false,
  };

  const { result } = renderHook(() => useHomeFeaturePress('home'));
  await act(async () => {
    result.current(MultiHomeFeatTitle.Receive);
  });

  expect(createGlobalBottomSheetModal2024).not.toHaveBeenCalled();
  expect(switchSceneCurrentAccount).toHaveBeenCalledWith(
    'Receive',
    singleAccount,
  );
  expect(mockDispatch).toHaveBeenCalledWith({
    type: 'push',
    args: [
      'StackTransaction',
      {
        screen: 'Receive',
        params: { account: singleAccount },
      },
    ],
  });
});

it('opens Receive wallet selector when Home is in all-wallets mode and pushes selected account', async () => {
  const pickedAccount = {
    address: '0x2222222222222222222222222222222222222222',
    type: KEYRING_CLASS.MNEMONIC,
    brandName: 'Seed Phrase',
    aliasName: 'Vault',
  };

  const { result } = renderHook(() => useHomeFeaturePress('home'));
  result.current(MultiHomeFeatTitle.Receive);

  expect(createGlobalBottomSheetModal2024).toHaveBeenCalledTimes(1);
  const modalConfig = jest.mocked(createGlobalBottomSheetModal2024).mock
    .calls[0]?.[0] as any;
  expect(modalConfig.name).toBe('RECEIVE_ADDRESS_LIST');
  expect(mockDispatch).not.toHaveBeenCalled();

  await act(async () => {
    modalConfig.onSelectAccount(pickedAccount);
  });

  expect(removeGlobalBottomSheetModal2024).toHaveBeenCalledWith(
    'receive-modal-id',
  );
  expect(switchSceneCurrentAccount).toHaveBeenCalledWith(
    'Receive',
    pickedAccount,
  );
  expect(mockDispatch).toHaveBeenCalledWith({
    type: 'push',
    args: [
      'StackTransaction',
      {
        screen: 'Receive',
        params: { account: pickedAccount },
      },
    ],
  });
});

it('pushes Approvals directly when Home is in single-account mode with a selectable wallet', () => {
  const singleAccount = {
    address: '0x1111111111111111111111111111111111111111',
    type: KEYRING_CLASS.PRIVATE_KEY,
    brandName: 'Private Key',
    aliasName: 'Main Wallet',
  };
  mockEffectiveHome = {
    mode: 'single',
    singleAccount,
    canUseAllMode: true,
    isUsingAllMode: false,
  };

  const { result } = renderHook(() => useHomeFeaturePress('home'));
  result.current(MultiHomeFeatTitle.Approvals);

  expect(createGlobalBottomSheetModal2024).not.toHaveBeenCalled();
  expect(switchSceneCurrentAccount).toHaveBeenCalledWith(
    'Approvals',
    singleAccount,
  );
  expect(mockDispatch).toHaveBeenCalledWith({
    type: 'push',
    args: [
      'StackTransaction',
      {
        screen: 'Approvals',
        params: { account: singleAccount },
      },
    ],
  });
});

it.each([
  [
    'Watch single account',
    {
      mode: 'single' as const,
      singleAccount: {
        address: '0x3333333333333333333333333333333333333333',
        type: KEYRING_CLASS.WATCH,
        brandName: 'Watch Address',
      },
      canUseAllMode: true,
      isUsingAllMode: false,
    },
  ],
  [
    'Safe single account',
    {
      mode: 'single' as const,
      singleAccount: {
        address: '0x4444444444444444444444444444444444444444',
        type: KEYRING_CLASS.GNOSIS,
        brandName: 'Gnosis',
      },
      canUseAllMode: true,
      isUsingAllMode: false,
    },
  ],
  [
    'All wallets mode',
    {
      mode: 'all' as const,
      singleAccount: null,
      canUseAllMode: true,
      isUsingAllMode: true,
    },
  ],
])(
  'opens Approvals wallet selector for %s and pushes chosen account',
  (_, effectiveHome) => {
    const pickedAccount = {
      address: '0x2222222222222222222222222222222222222222',
      type: KEYRING_CLASS.MNEMONIC,
      brandName: 'Seed Phrase',
      aliasName: 'Vault',
    };
    mockEffectiveHome = effectiveHome;

    const { result } = renderHook(() => useHomeFeaturePress('home'));
    result.current(MultiHomeFeatTitle.Approvals);

    expect(createGlobalBottomSheetModal2024).toHaveBeenCalledTimes(1);
    const modalConfig = jest.mocked(createGlobalBottomSheetModal2024).mock
      .calls[0]?.[0] as any;
    expect(modalConfig.name).toBe('APPROVALS_ADDRESS_LIST');
    expect(modalConfig.interaction).toBe('entry');
    expect(mockDispatch).not.toHaveBeenCalled();

    modalConfig.onSelectAccount(pickedAccount);

    expect(removeGlobalBottomSheetModal2024).toHaveBeenCalledWith(
      'receive-modal-id',
    );
    expect(switchSceneCurrentAccount).toHaveBeenCalledWith(
      'Approvals',
      pickedAccount,
    );
    expect(mockDispatch).toHaveBeenCalledWith({
      type: 'push',
      args: [
        'StackTransaction',
        {
          screen: 'Approvals',
          params: { account: pickedAccount },
        },
      ],
    });
  },
);

it('guards against duplicate wallet-select sheets on double tap and recovers on dismiss/global clear', () => {
  jest
    .mocked(createGlobalBottomSheetModal2024)
    .mockReturnValueOnce('RECEIVE_ADDRESS_LIST_1')
    .mockReturnValueOnce('APPROVALS_ADDRESS_LIST_2')
    .mockReturnValueOnce('RECEIVE_ADDRESS_LIST_3');

  const { result, unmount } = renderHook(() => useHomeFeaturePress('home'));

  result.current(MultiHomeFeatTitle.Receive);
  result.current(MultiHomeFeatTitle.Receive);
  result.current(MultiHomeFeatTitle.Approvals);
  expect(createGlobalBottomSheetModal2024).toHaveBeenCalledTimes(1);

  const firstModal = jest.mocked(createGlobalBottomSheetModal2024).mock
    .calls[0]?.[0] as any;
  act(() => {
    firstModal.bottomSheetModalProps.onDismiss();
  });

  result.current(MultiHomeFeatTitle.Approvals);
  expect(createGlobalBottomSheetModal2024).toHaveBeenCalledTimes(2);

  act(() => {
    globalSheetModalEvents.emit(
      EVENT_NAMES.DISMISS,
      'APPROVALS_ADDRESS_LIST_2',
    );
  });
  result.current(MultiHomeFeatTitle.Receive);
  expect(createGlobalBottomSheetModal2024).toHaveBeenCalledTimes(3);

  act(() => {
    perfEvents.emit('GLOBAL_CLEAR_ALL_COVERED_COMPONENTS');
  });
  unmount();
  expect(removeGlobalBottomSheetModal2024).not.toHaveBeenCalled();
});

it('guards against duplicate Approvals pushes on rapid double tap in single-account mode', () => {
  jest.useFakeTimers();
  try {
    const singleAccount = {
      address: '0x1111111111111111111111111111111111111111',
      type: KEYRING_CLASS.PRIVATE_KEY,
      brandName: 'Private Key',
      aliasName: 'Main Wallet',
    };
    mockEffectiveHome = {
      mode: 'single',
      singleAccount,
      canUseAllMode: true,
      isUsingAllMode: false,
    };

    const { result } = renderHook(() => useHomeFeaturePress('home'));
    result.current(MultiHomeFeatTitle.Approvals);
    result.current(MultiHomeFeatTitle.Approvals);
    expect(mockDispatch).toHaveBeenCalledTimes(1);

    act(() => {
      jest.advanceTimersByTime(1000);
    });
    result.current(MultiHomeFeatTitle.Approvals);
    expect(mockDispatch).toHaveBeenCalledTimes(2);
  } finally {
    jest.useRealTimers();
  }
});
