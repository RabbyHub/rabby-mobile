import { renderHook } from '@testing-library/react-native';

import { MultiHomeFeatTitle } from '@/constant/newStyle';
import { navigateDeprecated } from '@/utils/navigation';
import { trackHomeFeatureClick } from '../../utils/homeEntryAnalytics';
import { HOME_FEATURES } from '../../utils/homeFeatureLayout';
import { useHomeFeatureItems, useHomeFeaturePress } from './useHomeFeatureMenu';

let mockIsHomeAtFirstTab = true;
let mockIsTabsSwiping = false;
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
  MODAL_NAMES: {
    RECEIVE_ADDRESS_LIST: 'RECEIVE_ADDRESS_LIST',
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
  },
}));
jest.mock('@/core/utils/featureActivationDiagnostics', () => ({
  beginFeatureActivation: jest.fn(),
  markFeatureActivation: jest.fn(),
}));
jest.mock('@/hooks/account', () => ({
  storeApiAccounts: { getAccounts: jest.fn(() => []) },
}));
jest.mock('@/hooks/accountsSwitcher', () => ({
  storeApiAccountsSwitcher: { toggleUseAllAccountsOnScene: jest.fn() },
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
  mockDispatch.mockClear();
  mockNavigateDeprecated.mockClear();
  mockOpenFeedbackChat.mockClear();
  jest.mocked(navigateDeprecated).mockClear();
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

it('opens legacy ApprovalAddressList screen when tapping Approvals card', () => {
  const { result } = renderHook(() => useHomeFeaturePress('home'));
  result.current(MultiHomeFeatTitle.Approvals);
  expect(navigateDeprecated).toHaveBeenCalledWith('StackAddress', {
    screen: 'ApprovalAddressList',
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
