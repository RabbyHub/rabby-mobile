import React from 'react';
import { render } from '@testing-library/react-native';
import type { CHAINS_ENUM, Chain } from '@/constant/chains';

const mockUseLoadMatteredChainBalances = jest.fn(() => ({
  testnetMatteredChainBalances: {},
  matteredChainBalances: {},
  fetchMatteredChainBalance: jest.fn(),
  fetchAllAddressesChainBalance: jest.fn(),
}));
const mockUseChainBalances = jest.fn(() => ({
  matteredChainBalances: {},
  testnetMatteredChainBalances: {},
}));
const mockUseMatteredChainBalancesAll = jest.fn(() => ({
  matteredChainBalancesAll: {},
}));
const mockUseAccountInfo = jest.fn(() => ({
  myTop10Addresses: [],
}));
const mockSyncFromTokenListMap = jest.fn();
const mockUseTokenIndexStore = jest.fn(() => []);
const mockUseTokenEntityStore = jest.fn(() => []);

const makeChain = (id: string, enumKey: string, name: string): Chain =>
  ({
    id: id.length,
    serverId: id,
    enum: enumKey as CHAINS_ENUM,
    name,
    logo: `https://example.com/${id}.png`,
    isTestnet: false,
  } as unknown as Chain);

const MOCK_CHAINS = [
  makeChain('eth', 'ETH', 'Ethereum'),
  makeChain('bsc', 'BSC', 'BNB Chain'),
  makeChain('base', 'BASE', 'Base'),
];

jest.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (k: string) => k }),
}));
jest.mock('@/utils/styles', () => ({
  createGetStyles2024: (fn: any) => fn,
}));
jest.mock('@/hooks/theme', () => ({
  useTheme2024: ({ getStyle }: { getStyle?: (ctx: any) => any } = {}) => ({
    styles: getStyle ? getStyle({ colors2024: {}, isLight: true }) : {},
    colors2024: {},
    isLight: true,
  }),
  useGetBinaryMode: () => 'light',
}));
jest.mock('@/hooks/accountChainBalance', () => ({
  useLoadMatteredChainBalances: (...args: any[]) =>
    mockUseLoadMatteredChainBalances(...args),
  useChainBalances: (...args: any[]) => mockUseChainBalances(...args),
  useMatteredChainBalancesAll: (...args: any[]) =>
    mockUseMatteredChainBalancesAll(...args),
}));
jest.mock('@/hooks/useCustomRPC', () => ({
  useCustomRPCStatusMap: () => ({}),
  useCustomRPCStatus: () => undefined,
}));
jest.mock('@/hooks/useChainList', () => ({
  useChainList: () => ({ mainnetList: MOCK_CHAINS, testnetList: [] }),
}));
jest.mock('@/screens/Address/components/MultiAssets/hooks', () => ({
  useAccountInfo: (...args: any[]) => mockUseAccountInfo(...args),
}));
jest.mock('@/store/tokens', () => {
  const storeFn: any = (selector: any) => mockUseTokenIndexStore(selector);
  storeFn.getState = () => ({
    syncFromTokenListMap: mockSyncFromTokenListMap,
  });
  const defaultStore: any = () => ({});
  defaultStore.getState = () => ({ tokenListMap: {} });
  return {
    __esModule: true,
    default: defaultStore,
    EMPTY_TOKEN_ENTITY_IDS: [],
    useTokenIndexStore: storeFn,
    tokenEntityResourceStore: {
      useStore: (selector: any) => mockUseTokenEntityStore(selector),
      getValue: () => undefined,
    },
  };
});
jest.mock('@/core/serviceApi/customTestnet', () => ({
  ensureCustomTestnetStoreHydrated: jest.fn(),
}));
jest.mock('@/components/Perf/PerfDetector', () => ({
  useRendererDetect: jest.fn(),
}));
jest.mock('@/components2024/PillsSwitch/NetSwitchTabs', () => ({
  __esModule: true,
  default: () => null,
  useSwitchNetTab: () => ({
    isShowTestnet: false,
    selectedTab: 'mainnet',
    onTabChange: jest.fn(),
  }),
}));
jest.mock('@gorhom/bottom-sheet', () => {
  const ReactActual = require('react');
  const { View } = require('react-native');
  return {
    BottomSheetSectionList: ({ sections, renderItem }: any) =>
      ReactActual.createElement(
        View,
        null,
        sections.flatMap((section: any) =>
          section.data.map((item: any, index: number) =>
            ReactActual.createElement(
              ReactActual.Fragment,
              { key: `${section.title}-${item.enum}` },
              renderItem({ item, index, section }),
            ),
          ),
        ),
      ),
  };
});
jest.mock('@/components/AutoLockView', () => {
  const { View } = require('react-native');
  return { __esModule: true, default: View };
});
jest.mock('@/components/customized/BottomSheetHandle', () => {
  const { View } = require('react-native');
  return { BottomSheetHandlableView: View };
});
jest.mock('@/components/Touchable/TouchableView', () => {
  const { View } = require('react-native');
  return { __esModule: true, default: View };
});
jest.mock('@/components/Tip', () => ({
  Tip: ({ children }: any) => children,
}));
jest.mock('@/components/Chain/RPCStatusBadge', () => ({
  RPCStatusBadge: ({ children }: any) => children,
}));
jest.mock('@/components/Chain/TestnetChainLogo', () => ({
  TestnetChainLogo: () => null,
}));
jest.mock('@/components/AssetAvatar', () => ({
  AssetAvatar: () => null,
}));
jest.mock('@/components/Typography', () => {
  const { Text } = require('react-native');
  return { Text };
});
jest.mock('../FooterButton/FooterButton', () => ({
  FooterButton: () => null,
}));
jest.mock('../SearchBar', () => ({
  NextSearchBar: () => null,
}));
jest.mock('@/assets/icons/common', () => ({
  RcNextSearchCC: () => null,
  RcWalletCC: () => null,
}));
jest.mock('@/assets/icons/address', () => ({
  RcIconAddCircle: () => null,
}));
jest.mock('@/assets/icons/dapp/dapp-history-empty.svg', () => () => null);
jest.mock('@/assets/icons/dapp/dapp-history-empty-dark.svg', () => () => null);
jest.mock('@/assets/icons/select-chain/icon-checked.svg', () => () => null);
jest.mock('@/utils/number', () => ({
  formatUsdValue: (v: number) => `$${v}`,
  formatAssetUsdValue: (v: number) => `$${v}`,
}));
jest.mock('@/utils/navigation', () => ({
  navigateDeprecated: jest.fn(),
}));
jest.mock('@/utils/chain', () => {
  const actual = jest.requireActual('@/utils/chain');
  return {
    ...actual,
    findChainByEnum: (chainEnum?: string) =>
      MOCK_CHAINS.find(c => c.enum === chainEnum),
    varyAndSortChainItems: ({ mainnetList }: { mainnetList: Chain[] }) => ({
      allSearched: mainnetList,
      matteredList: [],
      unmatteredList: mainnetList,
    }),
  };
});

import SelectChainWithSummary from './SelectChainWithSummary';

beforeEach(() => {
  jest.clearAllMocks();
});

describe('SelectChainWithSummary hideBalance path', () => {
  it('mounts no balance or token hooks when hideBalance is true', () => {
    const { getAllByText } = render(
      <SelectChainWithSummary
        hideBalance
        hideTestnetTab
        unsupportedChainMode="hidden"
        supportChains={['BSC' as CHAINS_ENUM, 'ETH' as CHAINS_ENUM]}
      />,
    );

    expect(
      getAllByText(/BNB Chain|Ethereum/).map(n => n.props.children),
    ).toEqual(['BNB Chain', 'Ethereum']);
    expect(mockUseLoadMatteredChainBalances).not.toHaveBeenCalled();
    expect(mockUseChainBalances).not.toHaveBeenCalled();
    expect(mockUseMatteredChainBalancesAll).not.toHaveBeenCalled();
    expect(mockUseAccountInfo).not.toHaveBeenCalled();
    expect(mockSyncFromTokenListMap).not.toHaveBeenCalled();
    expect(mockUseTokenIndexStore).not.toHaveBeenCalled();
    expect(mockUseTokenEntityStore).not.toHaveBeenCalled();
  });

  it('mounts balance and token hooks when hideBalance is false', () => {
    render(
      <SelectChainWithSummary
        hideTestnetTab
        supportChains={['BSC' as CHAINS_ENUM, 'ETH' as CHAINS_ENUM]}
      />,
    );

    expect(mockUseLoadMatteredChainBalances).toHaveBeenCalled();
    expect(mockUseChainBalances).toHaveBeenCalled();
    expect(mockUseMatteredChainBalancesAll).toHaveBeenCalled();
    // Balance hooks stay at the list level; rows only read props.
    expect(mockUseChainBalances).toHaveBeenCalledTimes(1);
    expect(mockUseMatteredChainBalancesAll).toHaveBeenCalledTimes(2);
    expect(mockUseAccountInfo).toHaveBeenCalled();
    expect(mockSyncFromTokenListMap).toHaveBeenCalled();
    expect(mockUseTokenIndexStore).toHaveBeenCalled();
    expect(mockUseTokenEntityStore).toHaveBeenCalled();
  });
});
