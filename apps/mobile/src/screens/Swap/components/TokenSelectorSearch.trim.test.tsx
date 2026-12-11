import React from 'react';
import { act, fireEvent, render } from '@testing-library/react-native';
import { TouchableOpacity } from 'react-native';

let mockSwapToSheetProps: any;
let mockBridgeToSheetProps: any;
const mockSetVisible = jest.fn();
const mockEmpty = jest.fn();
const mockFetchUserTokenSettings = jest.fn();

const mockSearchTokensV2 = jest.fn();
const mockGetSwapTokenList = jest.fn();
const mockGetBridgeToTokenList = jest.fn();
const mockGetTokenListAmount = jest.fn(async () => []);

jest.mock('@/components/Token', () => ({
  DeferredTokenSelectorSheetModal: (props: any) => {
    if (props.type === 'swapTo') {
      mockSwapToSheetProps = props;
    } else if (props.type === 'bridgeTo') {
      mockBridgeToSheetProps = props;
    }
    return null;
  },
}));

jest.mock('@/components/Token/TokenSelectorSheetModal', () => ({
  useTokenSelectorModalVisible: () => {
    const ReactMock = require('react');
    const [visible, setVisible] = ReactMock.useState(false);
    const visibleRef = ReactMock.useRef(false);
    const tokenSelectorModalRef = ReactMock.useRef(null);
    const setTokenSelectorVisible = ReactMock.useCallback(
      (nextVisible: boolean) => {
        mockSetVisible(nextVisible);
        visibleRef.current = nextVisible;
        setVisible(nextVisible);
      },
      [],
    );
    return {
      visible,
      visibleRef,
      tokenSelectorModalRef,
      setTokenSelectorVisible,
    };
  },
}));

jest.mock('@react-navigation/native', () => ({
  useNavigation: () => ({ isFocused: () => true }),
  useFocusEffect: () => undefined,
}));

jest.mock('@/core/apis/account', () => ({
  getTop10MyAccounts: jest.fn(() => []),
}));
jest.mock('@/core/apis/tokenCache', () => ({
  queryTokensCache: jest.fn(async () => []),
}));
jest.mock('@/store/balance', () => ({
  getSelectedBalanceAddressesSnapshot: jest.fn(() => []),
}));
jest.mock('@/databases/sync/assets', () => ({
  syncRemoteTokens: jest.fn(async () => true),
  syncRemoteTokensForAddresses: jest.fn(async () => true),
}));
jest.mock('@/store/assetProjectionPersistence', () => ({
  isAssetProjectionPersistenceActive: jest.fn(() => false),
  restoreAssetProjection: jest.fn(async () => null),
  scheduleAssetProjectionPersistence: jest.fn(),
  subscribeAssetProjectionDatabaseCommits: jest.fn(),
}));
jest.mock('@/utils/openapi', () => ({
  requestOpenApiWithChainId: jest.fn(),
}));
jest.mock('@/utils/events', () => ({
  EVENT_PATCH_SINGLE_TOKEN: 'EVENT_PATCH_SINGLE_TOKEN',
  eventBus: {
    on: jest.fn(),
  },
}));

jest.mock('@/core/request', () => ({
  openapi: {
    searchTokensV2: (...args: any[]) => mockSearchTokensV2(...args),
    getSwapTokenList: (...args: any[]) => mockGetSwapTokenList(...args),
    getBridgeToTokenList: (...args: any[]) => mockGetBridgeToTokenList(...args),
    getTokenEntity: jest.fn(async () => ({})),
    usedChainList: jest.fn(async () => []),
  },
}));

jest.mock('@/databases/entities/tokenitem', () => ({
  TokenItemEntity: {
    getTokenListAmount: (...args: any[]) => mockGetTokenListAmount(...args),
    batchMultiAddressTokens: jest.fn(async () => []),
    batchMultiAddressTokensByResourceIds: jest.fn(async () => []),
    batchQueryNoCoreTokens: jest.fn(async () => []),
    isExpired: jest.fn(async () => true),
  },
}));

jest.mock('@/utils/token', () => ({
  getTokenSymbol: (token: any) => token.symbol,
  scamTokenFilter: (item: any) =>
    item.is_verified !== false &&
    item.is_suspicious !== true &&
    item.is_core !== false,
  tokenItemToITokenItem: (token: any, owner_addr: string) => ({
    ...token,
    owner_addr,
  }),
  tokenItemEntityToTokenItem: (token: any) => token,
}));

jest.mock('@/screens/Swap/hooks', () => ({
  useLongPressTokenAtom: () => [null, mockEmpty],
}));
jest.mock('@/screens/Bridge/hooks', () => ({
  useBridgeSupportedChains: () => [],
}));
jest.mock('@/hooks/accountsSwitcher', () => ({
  useSceneAccountInfo: () => ({
    finalSceneCurrentAccount: {
      address: '0x1234567890123456789012345678901234567890',
      type: 'HD_KEYRING',
      brandName: 'Rabby',
    },
  }),
}));
jest.mock('@/hooks/useTokenSettings', () => ({
  useUserTokenSettings: () => ({
    userTokenSettings: { pinedQueue: [] },
    fetchUserTokenSettings: mockFetchUserTokenSettings,
  }),
}));
jest.mock('@/components/Token/hooks/favorite', () => ({
  useFavoriteTokens: () => ({ data: [], loading: false }),
}));
jest.mock('@/assets/icons/swap', () => ({ RcIconSwapBottomArrow: () => null }));
jest.mock('@/hooks/theme', () => ({
  useTheme2024: ({ getStyle }: any) => {
    const colors = new Proxy({}, { get: () => '#000000' });
    return {
      styles: getStyle.getStyles({ colors, colors2024: colors, isLight: true }),
      colors2024: colors,
    };
  },
}));
jest.mock('@/components', () => ({ AssetAvatar: () => null }));
jest.mock('@/utils/text', () => ({
  ellipsisOverflowedText: (text: string) => text,
}));
jest.mock('@/devtools/regressionScenarios/react', () => ({
  useRegressionScenarioComponentAction: () => undefined,
}));
jest.mock('react-native-haptic-feedback', () => ({
  trigger: () => mockEmpty(),
}));
jest.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));
jest.mock('@/components/Typography', () => {
  const { Text } = require('react-native');
  return { Text };
});

import SwapToTokenSelect from './SwapToTokenSelect';
import BridgeToTokenSelect from '@/screens/Bridge/components/BridgeToTokenSelect';
import { selectTokenIdsForTokenSelector } from '@/store/tokens';

const flushAsync = async () => {
  await act(async () => {
    await Promise.resolve();
    await Promise.resolve();
  });
};

describe('Token selector search keyword trimming', () => {
  beforeEach(() => {
    jest.useFakeTimers();
    jest.clearAllMocks();
    mockSwapToSheetProps = undefined;
    mockBridgeToSheetProps = undefined;
    mockSearchTokensV2.mockResolvedValue([]);
    mockGetSwapTokenList.mockResolvedValue([]);
    mockGetBridgeToTokenList.mockResolvedValue({ token_list: [] });
    mockGetTokenListAmount.mockResolvedValue([]);
  });

  afterEach(() => {
    jest.clearAllTimers();
    jest.useRealTimers();
  });

  it('SwapToTokenSelect trims pasted address before searchTokensV2 and skips scamTokenFilter', async () => {
    const targetAddr = '0x1111111111111111111111111111111111111111';
    const unverifiedToken = {
      id: targetAddr,
      chain: 'eth',
      symbol: 'CUSTOM',
      name: 'Custom Token',
      decimals: 18,
      is_verified: false,
      is_core: false,
      is_suspicious: false,
      amount: 0,
      price: 0,
    };
    mockSearchTokensV2.mockResolvedValue([unverifiedToken]);

    const view = render(
      <SwapToTokenSelect
        chainId="eth"
        accountInScreen={{
          address: '0xaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa',
          type: 'HD_KEYRING',
          brandName: 'Rabby',
        }}
        onTokenChange={mockEmpty}
      />,
    );

    expect(mockFetchUserTokenSettings).not.toHaveBeenCalled();

    fireEvent.press(view.UNSAFE_getByType(TouchableOpacity));
    await flushAsync();
    expect(mockFetchUserTokenSettings).toHaveBeenCalledTimes(1);

    act(() => {
      mockSwapToSheetProps.onSearch(`  ${targetAddr}  `);
    });
    act(() => {
      jest.advanceTimersByTime(250);
    });
    await flushAsync();

    expect(mockSearchTokensV2).toHaveBeenCalledWith({
      q: targetAddr,
      chain_id: 'eth',
    });
    expect(mockSwapToSheetProps.list).toHaveLength(1);
    expect(mockSwapToSheetProps.list[0].id).toBe(targetAddr);
  });

  it('SwapToTokenSelect ignores whitespace-only search queries', async () => {
    const view = render(
      <SwapToTokenSelect
        chainId="eth"
        accountInScreen={{
          address: '0xaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa',
          type: 'HD_KEYRING',
          brandName: 'Rabby',
        }}
        onTokenChange={mockEmpty}
      />,
    );

    expect(mockFetchUserTokenSettings).not.toHaveBeenCalled();

    fireEvent.press(view.UNSAFE_getByType(TouchableOpacity));
    await flushAsync();
    expect(mockFetchUserTokenSettings).toHaveBeenCalledTimes(1);
    mockGetSwapTokenList.mockClear();

    act(() => {
      mockSwapToSheetProps.onSearch('   ');
    });
    act(() => {
      jest.advanceTimersByTime(250);
    });
    await flushAsync();

    expect(mockSearchTokensV2).not.toHaveBeenCalled();
  });

  it('BridgeToTokenSelect trims pasted address and ignores whitespace-only queries', async () => {
    const targetAddr = '0x2222222222222222222222222222222222222222';
    const view = render(
      <BridgeToTokenSelect
        fromChainId="eth"
        fromTokenId="eth"
        chainId="arb"
        address="0xaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa"
        onTokenChange={mockEmpty}
      />,
    );
    await flushAsync();

    expect(mockGetBridgeToTokenList).not.toHaveBeenCalled();
    expect(mockFetchUserTokenSettings).not.toHaveBeenCalled();

    fireEvent.press(view.UNSAFE_getByType(TouchableOpacity));
    await flushAsync();

    expect(mockFetchUserTokenSettings).toHaveBeenCalledTimes(1);

    expect(mockGetBridgeToTokenList).toHaveBeenCalledTimes(1);
    expect(mockGetBridgeToTokenList).toHaveBeenLastCalledWith(
      expect.objectContaining({ q: '' }),
    );
    mockGetBridgeToTokenList.mockClear();

    act(() => {
      mockBridgeToSheetProps.onSearch('   ');
    });
    act(() => {
      jest.advanceTimersByTime(250);
    });
    await flushAsync();

    expect(mockGetBridgeToTokenList).not.toHaveBeenCalled();

    act(() => {
      mockBridgeToSheetProps.onSearch(`  ${targetAddr}  `);
    });
    act(() => {
      jest.advanceTimersByTime(250);
    });
    await flushAsync();

    expect(mockGetBridgeToTokenList).toHaveBeenCalledTimes(1);
    expect(mockGetBridgeToTokenList).toHaveBeenLastCalledWith(
      expect.objectContaining({ q: targetAddr }),
    );
  });

  it('selectTokenIdsForTokenSelector trims keyword and treats whitespace-only keyword as empty', () => {
    const addr = '0xaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa';
    const tokenId1 = `${addr}:eth:0x1111` as const;
    const tokenId2 = `${addr}:eth:0x2222` as const;
    const state = {
      addressTokenIds: {
        [addr]: [tokenId1, tokenId2],
      },
      tokenStaticMap: {
        [tokenId1]: {
          tokenId: tokenId1,
          ownerAddr: addr,
          chain: 'eth',
          id: '0x1111',
          symbol: 'USDC',
          isCore: true,
          isVerified: true,
          isSuspicious: false,
          protocolId: '',
          searchText: '0x1111 usdc',
        },
        [tokenId2]: {
          tokenId: tokenId2,
          ownerAddr: addr,
          chain: 'eth',
          id: '0x2222',
          symbol: 'ETH',
          isCore: true,
          isVerified: true,
          isSuspicious: false,
          protocolId: '',
          searchText: '0x2222 eth',
        },
      },
    };

    expect(
      selectTokenIdsForTokenSelector(state, [addr], 'eth', '  usdc  ', false),
    ).toEqual([tokenId1]);
    expect(
      selectTokenIdsForTokenSelector(state, [addr], 'eth', '   ', false),
    ).toEqual([tokenId1, tokenId2]);
  });
});
