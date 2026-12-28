import React from 'react';
import { act, fireEvent, render } from '@testing-library/react-native';
import { TouchableOpacity } from 'react-native';
import { KEYRING_TYPE } from '@rabby-wallet/keyring-utils';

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

  it('SwapToTokenSelect does not resurface the previous keyword when retyping within 250ms after clearing', async () => {
    const view = render(
      <SwapToTokenSelect
        chainId="eth"
        accountInScreen={{
          address: '0xaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa',
          type: KEYRING_TYPE.HdKeyring,
          brandName: 'Rabby',
        }}
        onTokenChange={mockEmpty}
      />,
    );

    fireEvent.press(view.UNSAFE_getByType(TouchableOpacity));
    await flushAsync();

    // 先触发关键词 "AAA"
    act(() => {
      mockSwapToSheetProps.onSearch('AAA');
    });
    act(() => {
      jest.advanceTimersByTime(250);
    });
    await flushAsync();
    expect(mockSearchTokensV2).toHaveBeenCalledTimes(1);
    expect(mockSearchTokensV2).toHaveBeenLastCalledWith({
      q: 'AAA',
      chain_id: 'eth',
    });
    mockSearchTokensV2.mockClear();

    // 清空后 50ms 内（小于 250ms 防抖窗口）重新输入 "BBB"
    act(() => {
      mockSwapToSheetProps.onSearch('');
    });
    act(() => {
      jest.advanceTimersByTime(50);
    });
    act(() => {
      mockSwapToSheetProps.onSearch('BBB');
    });
    await flushAsync();

    // 不得重新请求已清空的旧词 "AAA"
    expect(mockSearchTokensV2).not.toHaveBeenCalled();

    // 250ms 后只请求新词 "BBB"
    act(() => {
      jest.advanceTimersByTime(250);
    });
    await flushAsync();
    expect(mockSearchTokensV2).toHaveBeenCalledTimes(1);
    expect(mockSearchTokensV2).toHaveBeenLastCalledWith({
      q: 'BBB',
      chain_id: 'eth',
    });

    // 清空后重输同词 "BBB"，250ms 后仍能正常触发搜索不卡空
    mockSearchTokensV2.mockClear();
    act(() => {
      mockSwapToSheetProps.onSearch('');
    });
    act(() => {
      mockSwapToSheetProps.onSearch('BBB');
    });
    await flushAsync();
    expect(mockSearchTokensV2).not.toHaveBeenCalled();

    act(() => {
      jest.advanceTimersByTime(250);
    });
    await flushAsync();
    expect(mockSearchTokensV2).toHaveBeenCalledTimes(1);
    expect(mockSearchTokensV2).toHaveBeenLastCalledWith({
      q: 'BBB',
      chain_id: 'eth',
    });

    // 搜索后关闭弹窗（同步清空关键词 + 延迟关闭），不得多发一次默认列表请求
    mockGetSwapTokenList.mockClear();
    act(() => {
      mockSwapToSheetProps.onSearch('');
      mockSwapToSheetProps.onCancel();
    });
    await flushAsync();
    expect(mockGetSwapTokenList).not.toHaveBeenCalled();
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

  it('BridgeToTokenSelect preloads after 400ms on active scene without re-fetching on open, and stays idle while inactive', async () => {
    const view = render(
      <BridgeToTokenSelect
        sceneActive={false}
        fromChainId="eth"
        fromTokenId="eth"
        chainId="arb"
        address="0xaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa"
        onTokenChange={mockEmpty}
      />,
    );
    act(() => {
      jest.advanceTimersByTime(500);
    });
    await flushAsync();
    expect(mockGetBridgeToTokenList).not.toHaveBeenCalled();
    expect(mockFetchUserTokenSettings).not.toHaveBeenCalled();

    view.rerender(
      <BridgeToTokenSelect
        sceneActive
        fromChainId="eth"
        fromTokenId="eth"
        chainId="arb"
        address="0xaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa"
        onTokenChange={mockEmpty}
      />,
    );
    await flushAsync();
    expect(mockGetBridgeToTokenList).not.toHaveBeenCalled();

    act(() => {
      jest.advanceTimersByTime(400);
    });
    await flushAsync();
    expect(mockGetBridgeToTokenList).toHaveBeenCalledTimes(1);
    // 预拉用户设置由 From 侧统一负责，To 侧只在弹窗打开时按需拉取
    expect(mockFetchUserTokenSettings).not.toHaveBeenCalled();

    // 已经预拉就绪后点开选币器，不再重复请求列表，直接秒开
    fireEvent.press(view.UNSAFE_getByType(TouchableOpacity));
    await flushAsync();
    expect(mockGetBridgeToTokenList).toHaveBeenCalledTimes(1);
    expect(mockFetchUserTokenSettings).toHaveBeenCalledTimes(1);
  });

  it('BridgeToTokenSelect retries once on open when deferred preload failed', async () => {
    mockGetBridgeToTokenList
      .mockRejectedValueOnce(new Error('offline'))
      .mockResolvedValueOnce({
        token_list: [
          {
            id: '0xusdc',
            chain: 'arb',
            symbol: 'USDC',
            decimals: 6,
            price: 1,
            amount: 0,
            logo_url: '',
          },
        ],
      });

    const view = render(
      <BridgeToTokenSelect
        sceneActive
        fromChainId="eth"
        fromTokenId="eth"
        chainId="arb"
        address="0xaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa"
        onTokenChange={mockEmpty}
      />,
    );

    // 400ms 后台预拉失败
    act(() => {
      jest.advanceTimersByTime(400);
    });
    await flushAsync();
    expect(mockGetBridgeToTokenList).toHaveBeenCalledTimes(1);
    expect(mockBridgeToSheetProps.list).toHaveLength(0);

    // 网络恢复后点开选币器：自动重试并恢复列表
    fireEvent.press(view.UNSAFE_getByType(TouchableOpacity));
    await flushAsync();
    expect(mockGetBridgeToTokenList).toHaveBeenCalledTimes(2);
    expect(mockBridgeToSheetProps.list).toHaveLength(1);

    // 成功后再次打开不再重复请求
    act(() => {
      mockBridgeToSheetProps.onCancel();
    });
    await flushAsync();
    fireEvent.press(view.UNSAFE_getByType(TouchableOpacity));
    await flushAsync();
    expect(mockGetBridgeToTokenList).toHaveBeenCalledTimes(2);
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
