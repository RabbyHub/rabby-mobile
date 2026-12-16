import { act, renderHook } from '@testing-library/react-native';
import { KEYRING_CLASS } from '@rabby-wallet/keyring-utils';

import {
  createGlobalBottomSheetModal2024,
  removeGlobalBottomSheetModal2024,
} from '@/components2024/GlobalBottomSheetModal';
import { MultiHomeFeatTitle } from '@/constant/newStyle';
import {
  storeApiAccountsSwitcher,
  switchSceneCurrentAccount,
} from '@/hooks/accountsSwitcher';
import { trackHomeFeatureClick } from '../../utils/homeEntryAnalytics';
import { HOME_FEATURES } from '../../utils/homeFeatureLayout';
import { useHomeFeatureItems, useHomeFeaturePress } from './useHomeFeatureMenu';

let mockIsHomeAtFirstTab = true;
let mockIsTabsSwiping = false;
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
  createGlobalBottomSheetModal2024: jest.fn(() => 'wallet-select-modal-id'),
  removeGlobalBottomSheetModal2024: jest.fn(),
}));
jest.mock('@/components2024/GlobalBottomSheetModal/types', () => ({
  MODAL_NAMES: {
    RECEIVE_ADDRESS_LIST: 'RECEIVE_ADDRESS_LIST',
    APPROVALS_ADDRESS_LIST: 'APPROVALS_ADDRESS_LIST',
  },
}));
jest.mock('@/constant/layout', () => ({
  RootNames: {
    StackAddress: 'StackAddress',
    ApprovalAddressList: 'ApprovalAddressList',
    StackSettings: 'StackSettings',
    Settings: 'Settings',
    StackTransaction: 'StackTransaction',
    Receive: 'Receive',
    Approvals: 'Approvals',
    History: 'History',
    MultiAddressHistory: 'MultiAddressHistory',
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
jest.mock('@/store/homeActiveAddress', () => ({
  getHomeEffectiveAddressSnapshot: () => mockEffectiveHome,
}));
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
  jest.mocked(createGlobalBottomSheetModal2024).mockClear();
  jest.mocked(removeGlobalBottomSheetModal2024).mockClear();
  jest.mocked(storeApiAccountsSwitcher.toggleUseAllAccountsOnScene).mockClear();
  jest.mocked(switchSceneCurrentAccount).mockClear();
  jest.mocked(trackHomeFeatureClick).mockClear();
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

it('opens Receive selector sheet in All Wallets mode and directly opens Receive in single-address mode', async () => {
  const pkAccount = {
    address: '0xAaAa000000000000000000000000000000000001',
    type: KEYRING_CLASS.PRIVATE_KEY,
    brandName: KEYRING_CLASS.PRIVATE_KEY,
    aliasName: 'Wallet A',
  };
  const { result } = renderHook(() => useHomeFeaturePress('home'));

  result.current(MultiHomeFeatTitle.Receive);
  expect(createGlobalBottomSheetModal2024).toHaveBeenCalledWith(
    expect.objectContaining({ name: 'RECEIVE_ADDRESS_LIST' }),
  );
  expect(mockDispatch).not.toHaveBeenCalled();

  jest.mocked(createGlobalBottomSheetModal2024).mockClear();
  mockEffectiveHome = {
    mode: 'single',
    singleAccount: pkAccount,
    canUseAllMode: true,
    isUsingAllMode: false,
  };
  await act(async () => {
    result.current(MultiHomeFeatTitle.Receive);
    await Promise.resolve();
  });

  expect(createGlobalBottomSheetModal2024).not.toHaveBeenCalled();
  expect(mockDispatch).toHaveBeenCalledWith({
    type: 'push',
    args: [
      'StackTransaction',
      { screen: 'Receive', params: { account: pkAccount } },
    ],
  });
});

it('opens Approvals selector sheet in All Wallets mode and directly opens Approvals for any single address including Watch and Safe', () => {
  const pkAccount = {
    address: '0xAaAa000000000000000000000000000000000001',
    type: KEYRING_CLASS.PRIVATE_KEY,
    brandName: KEYRING_CLASS.PRIVATE_KEY,
    aliasName: 'Wallet A',
  };
  const watchAccount = {
    address: '0xBbBb000000000000000000000000000000000002',
    type: KEYRING_CLASS.WATCH,
    brandName: KEYRING_CLASS.WATCH,
  };
  const safeAccount = {
    address: '0xCcCc000000000000000000000000000000000003',
    type: KEYRING_CLASS.GNOSIS,
    brandName: KEYRING_CLASS.GNOSIS,
  };
  const { result } = renderHook(() => useHomeFeaturePress('home'));

  // All Wallets -> opens selector sheet; picking an account closes sheet and pushes Approvals
  result.current(MultiHomeFeatTitle.Approvals);
  expect(createGlobalBottomSheetModal2024).toHaveBeenCalledWith(
    expect.objectContaining({ name: 'APPROVALS_ADDRESS_LIST' }),
  );
  const sheetConfig = jest.mocked(createGlobalBottomSheetModal2024).mock
    .calls[0]?.[0] as { onSelectAccount?: (acc: unknown) => void };
  sheetConfig.onSelectAccount?.(pkAccount);
  expect(removeGlobalBottomSheetModal2024).toHaveBeenCalledWith(
    'wallet-select-modal-id',
  );
  expect(mockDispatch).toHaveBeenCalledWith({
    type: 'push',
    args: [
      'StackTransaction',
      { screen: 'Approvals', params: { account: pkAccount } },
    ],
  });

  // Watch single address -> enters Approvals directly without selector sheet
  jest.mocked(createGlobalBottomSheetModal2024).mockClear();
  mockDispatch.mockClear();
  const { result: watchResult } = renderHook(() => useHomeFeaturePress('home'));
  mockEffectiveHome = {
    mode: 'single',
    singleAccount: watchAccount,
    canUseAllMode: true,
    isUsingAllMode: false,
  };
  watchResult.current(MultiHomeFeatTitle.Approvals);
  expect(createGlobalBottomSheetModal2024).not.toHaveBeenCalled();
  expect(mockDispatch).toHaveBeenCalledWith({
    type: 'push',
    args: [
      'StackTransaction',
      { screen: 'Approvals', params: { account: watchAccount } },
    ],
  });

  // Safe single address -> enters Approvals directly without selector sheet
  jest.mocked(createGlobalBottomSheetModal2024).mockClear();
  mockDispatch.mockClear();
  const { result: safeResult } = renderHook(() => useHomeFeaturePress('home'));
  mockEffectiveHome = {
    mode: 'single',
    singleAccount: safeAccount,
    canUseAllMode: true,
    isUsingAllMode: false,
  };
  safeResult.current(MultiHomeFeatTitle.Approvals);
  expect(createGlobalBottomSheetModal2024).not.toHaveBeenCalled();
  expect(mockDispatch).toHaveBeenCalledWith({
    type: 'push',
    args: [
      'StackTransaction',
      { screen: 'Approvals', params: { account: safeAccount } },
    ],
  });

  // Normal single address -> enters Approvals directly
  jest.mocked(createGlobalBottomSheetModal2024).mockClear();
  mockDispatch.mockClear();
  const { result: freshResult } = renderHook(() => useHomeFeaturePress('home'));
  mockEffectiveHome = {
    mode: 'single',
    singleAccount: pkAccount,
    canUseAllMode: true,
    isUsingAllMode: false,
  };
  freshResult.current(MultiHomeFeatTitle.Approvals);
  expect(createGlobalBottomSheetModal2024).not.toHaveBeenCalled();
  expect(mockDispatch).toHaveBeenCalledWith({
    type: 'push',
    args: [
      'StackTransaction',
      { screen: 'Approvals', params: { account: pkAccount } },
    ],
  });
});

it('opens MultiAddressHistory in All Wallets mode and single-address History in single-address mode', async () => {
  const pkAccount = {
    address: '0xAaAa000000000000000000000000000000000001',
    type: KEYRING_CLASS.PRIVATE_KEY,
    brandName: KEYRING_CLASS.PRIVATE_KEY,
  };
  const { result } = renderHook(() => useHomeFeaturePress('home'));

  await act(async () => {
    result.current(MultiHomeFeatTitle.History);
    await Promise.resolve();
  });
  expect(
    storeApiAccountsSwitcher.toggleUseAllAccountsOnScene,
  ).toHaveBeenCalledWith('MultiHistory', true);
  expect(mockDispatch).toHaveBeenCalledWith({
    type: 'push',
    args: ['StackTransaction', { screen: 'MultiAddressHistory', params: {} }],
  });

  mockDispatch.mockClear();
  jest.mocked(storeApiAccountsSwitcher.toggleUseAllAccountsOnScene).mockClear();
  mockEffectiveHome = {
    mode: 'single',
    singleAccount: pkAccount,
    canUseAllMode: true,
    isUsingAllMode: false,
  };
  await act(async () => {
    result.current(MultiHomeFeatTitle.History);
    await Promise.resolve();
  });
  expect(switchSceneCurrentAccount).toHaveBeenCalledWith('History', pkAccount);
  expect(
    storeApiAccountsSwitcher.toggleUseAllAccountsOnScene,
  ).not.toHaveBeenCalled();
  expect(mockDispatch).toHaveBeenCalledWith({
    type: 'push',
    args: [
      'StackTransaction',
      {
        screen: 'History',
        params: { currentAddress: pkAccount.address.toLowerCase() },
      },
    ],
  });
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
