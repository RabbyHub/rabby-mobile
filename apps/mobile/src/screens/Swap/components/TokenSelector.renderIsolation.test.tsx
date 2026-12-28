import React, { useState } from 'react';
import { act, fireEvent, render } from '@testing-library/react-native';
import { TouchableOpacity } from 'react-native';
import type { TokenItem } from '@rabby-wallet/rabby-api/dist/types';

type RenderRecord = {
  type?: string;
  visible?: boolean;
  onConfirm?: (token: any) => void;
  onCancel?: () => void;
  onClosed?: () => void;
  tokenRows?: any[];
  list?: any[];
};

const mockSheetRenderHistory: RenderRecord[] = [];
const mockGetTokenList = jest.fn(async (..._args: any[]) => []);
const mockBatchGetTokenList = jest.fn(async (..._args: any[]) => []);
const mockFetchUserTokenSettings = jest.fn();
const mockGetSwapTokenList = jest.fn(async (..._args: any[]) => []);
const mockGetBridgeToTokenList = jest.fn(async (..._args: any[]) => ({
  token_list: [],
}));
const mockEmpty = jest.fn();

jest.mock('@/components/Token/TokenSelectorSheetModal', () => {
  const ReactMock = require('react');
  const {
    useCallback,
    useEffect,
    useImperativeHandle,
    useRef,
    useState: useReactState,
  } = ReactMock;

  const TokenSelectorSheetModalInner = (props: any) => {
    mockSheetRenderHistory.push({
      type: props.type,
      visible: props.visible,
      onConfirm: props.onConfirm,
      onCancel: props.onCancel,
      onClosed: props.onClosed,
      tokenRows: props.tokenRows,
      list: props.list,
    });
    useImperativeHandle(props.ref, () => ({
      toggleShow: jest.fn(),
    }));
    return null;
  };

  const TokenSelectorSheetModal = ReactMock.memo(TokenSelectorSheetModalInner);

  const useTokenSelectorModalVisible = (options?: {
    onVisibleChanged?: (visible: boolean) => void;
  }) => {
    const [visible, setVisible] = useReactState(false);
    const visibleRef = useRef(false);
    const tokenSelectorModalRef = useRef(null);
    const onVisibleChangedRef = useRef(options?.onVisibleChanged);
    useEffect(() => {
      onVisibleChangedRef.current = options?.onVisibleChanged;
    }, [options?.onVisibleChanged]);

    const setTokenSelectorVisible = useCallback(
      (nextVisible: boolean, opts?: { noTriggerRerender?: boolean }) => {
        onVisibleChangedRef.current?.(nextVisible);
        tokenSelectorModalRef.current?.toggleShow(nextVisible);
        visibleRef.current = nextVisible;
        if (!opts?.noTriggerRerender) {
          setVisible(nextVisible);
        }
      },
      [setVisible],
    );

    return {
      visible,
      visibleRef,
      tokenSelectorModalRef,
      setTokenSelectorVisible,
    };
  };

  return {
    TokenSelectorSheetModal,
    useTokenSelectorModalVisible,
  };
});

jest.mock('@/components/Token', () => {
  const {
    TokenSelectorSheetModal,
  } = require('@/components/Token/TokenSelectorSheetModal');
  const {
    DeferredTokenSelectorSheetModal,
  } = require('@/components/Token/DeferredTokenSelectorSheetModal');
  return {
    TokenSelectorSheetModal,
    DeferredTokenSelectorSheetModal,
  };
});

jest.mock('@/store/tokens', () => {
  const { createStore } = require('zustand/vanilla');
  const buildResult = (rows: Array<{ type: 'token'; tokenId: string }>) => ({
    tokenIds: rows.map(row => row.tokenId),
    rows,
  });
  const tokenIndexStore = createStore(() => ({
    result: buildResult([{ type: 'token', tokenId: '0x1111:eth:eth' }]),
    syncFromTokenListMap: jest.fn(),
  }));
  const tokenListStore = createStore(() => ({
    isLoading: false,
    isLoadingByAddress: {},
    batchGetTokenList: (...args: any[]) => mockBatchGetTokenList(...args),
    getTokenList: (...args: any[]) => mockGetTokenList(...args),
    tokenListMap: {},
  }));
  const tokenEntityStore = createStore(() => ({
    valueMap: {},
  }));

  return {
    __esModule: true,
    default: tokenListStore,
    buildTokenEntityId: (token: { chain?: string; id?: string }) =>
      `${token.chain || ''}:${token.id || ''}`,
    selectTokenSelectIndexResult: (state: {
      result: {
        tokenIds: string[];
        rows: Array<{ type: 'token'; tokenId: string }>;
      };
    }) => state.result,
    tokenEntityResourceStore: {
      useStore: tokenEntityStore,
      upsertTokens: jest.fn(),
    },
    useTokenIndexStore: tokenIndexStore,
  };
});

jest.mock('@/store/customTestnet', () => {
  const { createStore } = require('zustand/vanilla');
  const customTestnetStore = createStore(() => ({
    customTestnet: {},
  }));
  return {
    useCustomTestnetStore: customTestnetStore,
  };
});

jest.mock('@react-navigation/native', () => ({
  useNavigation: () => ({ isFocused: () => true }),
  useFocusEffect: () => undefined,
}));

jest.mock('@/screens/Address/components/MultiAssets/hooks', () => ({
  useAccountInfo: () => ({ myTop10Addresses: [] }),
}));

jest.mock('@/components/Token/hooks/selectToken', () => ({
  useSelectTokensThreadSafe: () => ({
    fetchAccountsAndTokenSettings: mockEmpty,
    userTokenSettings: { pinedQueue: [] },
  }),
}));

jest.mock('@/screens/Home/utils/token', () => ({
  makeTokenSettingSets: () => ({}),
  tagTokenItemFavorite: (token: any) => token,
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

jest.mock('@/components/Token/hooks/favoriteResource', () => ({
  resolveFavoriteTokenOwnerAddress: () => undefined,
}));

jest.mock('@/hooks/chainAndToken/useSearchTestnetToken', () => ({
  useSearchTestnetToken: () => ({ testnetTokenList: [], loading: false }),
}));

jest.mock('@/components2024/PillsSwitch/NetSwitchTabs', () => ({
  useSwitchNetTab: () => ({
    isShowTestnet: false,
    selectedTab: 'mainnet',
    onTabChange: mockEmpty,
  }),
}));

jest.mock('@/hooks/accountsSwitcher', () => ({
  useScreenSceneAccountContext: () => ({}),
  useSceneAccountInfo: () => ({
    finalSceneCurrentAccount: {
      address: '0x1111111111111111111111111111111111111111',
      type: 'HD_KEYRING',
      brandName: 'Rabby',
    },
  }),
}));

jest.mock('@/screens/Swap/hooks', () => ({
  useLongPressTokenAtom: () => [null, mockEmpty],
}));

jest.mock('@/screens/Bridge/hooks', () => ({
  useBridgeSupportedChains: () => [],
}));

jest.mock('@/core/request', () => ({
  openapi: {
    getSwapTokenList: (...args: any[]) => mockGetSwapTokenList(...args),
    getBridgeToTokenList: (...args: any[]) => mockGetBridgeToTokenList(...args),
    searchTokensV2: jest.fn(async () => []),
    searchToken: jest.fn(async () => []),
    getTokenEntity: jest.fn(async () => ({})),
  },
}));

jest.mock('@/databases/entities/tokenitem', () => ({
  TokenItemEntity: {
    getTokenListAmount: jest.fn(async () => []),
  },
}));

jest.mock('@/utils/token', () => ({
  getTokenSymbol: (token: any) => token.symbol,
  scamTokenFilter: () => true,
  tokenItemToITokenItem: (token: any, owner_addr: string) => ({
    ...token,
    owner_addr,
  }),
}));

jest.mock('@/utils/account', () => ({ isWatchOrSafeAccount: () => false }));
jest.mock('@/utils/isSameAccount', () => ({
  isSameAccount: (a: any, b: any) => a === b,
}));
jest.mock('@/constant/layout', () => ({ RootNames: {} }));
jest.mock('@/assets/icons/swap', () => ({ RcIconSwapBottomArrow: () => null }));
jest.mock('@/assets/icons/send/switch-amount', () => ({
  RcIconAmountModeSwitch: () => null,
}));
jest.mock('@/assets2024/icons/swap/wallet-cc.svg', () => () => null);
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
jest.mock('@/core/native/utils', () => ({ IS_ANDROID: true }));
jest.mock('@/components/AutoShrinkAmountTextSizing', () => ({
  DEFAULT_MAX_FONT_SIZE: 36,
}));
jest.mock('@/components/Touchable/TouchableView', () => ({
  SilentTouchableView: require('react-native').View,
}));
jest.mock('@/components2024/CustomSkeleton', () => ({
  CustomSkeleton: () => null,
}));
jest.mock('react-native-linear-gradient', () => require('react-native').View);
jest.mock('@/components/KeyboardAccessory', () => ({
  KeyboardAccessoryHost: () => null,
  useKeyboardAccessoryInput: () => ({
    inputAccessoryViewID: 'test-accessory',
    blurInput: mockEmpty,
  }),
}));
jest.mock('@/hooks/theme', () => {
  const colors = new Proxy({}, { get: () => '#000000' });
  const cache = new WeakMap<object, any>();
  return {
    useTheme2024: ({ getStyle }: any) => {
      let styles = cache.get(getStyle);
      if (!styles) {
        styles = getStyle.getStyles({
          colors,
          colors2024: colors,
          isLight: true,
        });
        cache.set(getStyle, styles);
      }
      return {
        styles,
        colors2024: colors,
      };
    },
  };
});
jest.mock('@/components/Typography', () => {
  const ReactMock = require('react');
  const { Text, View } = require('react-native');
  return {
    Text,
    TextInput: ReactMock.forwardRef((props: any, ref: any) => {
      ReactMock.useImperativeHandle(ref, () => ({
        blur: jest.fn(),
        focus: jest.fn(),
        setNativeProps: jest.fn(),
      }));
      return <View {...props} />;
    }),
  };
});

import TokenSelect from './TokenSelect';
import SwapToTokenSelect from './SwapToTokenSelect';
import BridgeToTokenSelect from '@/screens/Bridge/components/BridgeToTokenSelect';
import { SendAmountInput } from '@/screens/Send/components/SendAmountInput';
import tokenListStore, { useTokenIndexStore } from '@/store/tokens';
import { useCustomTestnetStore } from '@/store/customTestnet';

const mockTokenListStore = tokenListStore as any;
const mockTokenIndexStore = useTokenIndexStore as any;
const mockCustomTestnetStore = useCustomTestnetStore as any;

const sampleToken = {
  id: 'eth',
  chain: 'eth',
  symbol: 'ETH',
  amount: 1,
  decimals: 18,
  price: 3000,
} as TokenItem;

const sampleAccount = {
  address: '0x1111111111111111111111111111111111111111',
  type: 'HD_KEYRING',
  brandName: 'Rabby',
} as any;

const countRendersByType = (type: string) =>
  mockSheetRenderHistory.filter(entry => entry.type === type).length;

const latestRenderByType = (type: string) => {
  for (let i = mockSheetRenderHistory.length - 1; i >= 0; i -= 1) {
    const entry = mockSheetRenderHistory[i];
    if (entry?.type === type) {
      return entry;
    }
  }
  return undefined;
};

describe('TokenSelector P0-1 hidden sheet render isolation', () => {
  beforeEach(() => {
    mockSheetRenderHistory.length = 0;
    jest.clearAllMocks();
    mockTokenIndexStore.setState({
      result: {
        tokenIds: ['0x1111:eth:eth'],
        rows: [{ type: 'token', tokenId: '0x1111:eth:eth' }],
      },
    });
    mockTokenListStore.setState({
      isLoading: false,
      isLoadingByAddress: {},
    });
    mockCustomTestnetStore.setState({ customTestnet: {} });
  });

  const flushPending = async () => {
    await act(async () => {
      await new Promise(resolve => setTimeout(resolve, 0));
    });
  };

  const closeSheetAfterConfirm = async (type: string) => {
    act(() => {
      const latest = latestRenderByType(type);
      latest?.onConfirm?.(sampleToken);
      // 模拟原生弹窗收起完成后的关闭回调
      latest?.onCancel?.();
      latest?.onClosed?.();
    });
    await flushPending();
    expect(latestRenderByType(type)?.visible).toBe(false);
  };

  it('defers Send sheet mount and prevents Send amount typing from rerendering the hidden sheet', async () => {
    const onTokenChange = jest.fn();
    const tokenSelectProps = { testID: 'send-token-select' };
    const view = render(
      <SendAmountInput
        token={sampleToken}
        currentAccount={sampleAccount}
        value=""
        unit="ETH"
        quoteText="$0"
        canSwitchMode={false}
        onTokenChange={onTokenChange}
        tokenSelectProps={tokenSelectProps}
      />,
    );

    // 1. 未点开前延迟挂载，弹窗不渲染
    expect(countRendersByType('send')).toBe(0);

    // 2. 打开前输入金额不触发弹窗挂载
    for (const nextVal of ['1', '1.', '1.2', '1.25']) {
      view.rerender(
        <SendAmountInput
          token={sampleToken}
          currentAccount={sampleAccount}
          value={nextVal}
          unit="ETH"
          quoteText={`$${nextVal}`}
          canSwitchMode={false}
          isEstimatingGas={nextVal === '1.25'}
          onTokenChange={onTokenChange}
          tokenSelectProps={tokenSelectProps}
        />,
      );
    }
    expect(countRendersByType('send')).toBe(0);

    // 3. 打开后选中关闭，使弹窗保持后台驻留
    fireEvent.press(view.getByTestId('send-token-select'));
    expect(countRendersByType('send')).toBeGreaterThan(0);
    expect(latestRenderByType('send')?.visible).toBe(true);

    await closeSheetAfterConfirm('send');

    const rendersAfterClose = countRendersByType('send');

    // 4. 关闭后继续输入金额和估算 Gas，不穿透重渲染隐藏弹窗
    for (const nextVal of ['2', '2.5', '2.55']) {
      view.rerender(
        <SendAmountInput
          token={sampleToken}
          currentAccount={sampleAccount}
          value={nextVal}
          unit="ETH"
          quoteText={`$${nextVal}`}
          canSwitchMode={false}
          isEstimatingGas={nextVal === '2.5'}
          onTokenChange={onTokenChange}
          tokenSelectProps={tokenSelectProps}
        />,
      );
    }
    expect(countRendersByType('send')).toBe(rendersAfterClose);
  });

  it('prevents parent slider/quote rerenders from penetrating hidden Swap/Bridge selectors and keeps BridgeTo onConfirm stable', async () => {
    const onTokenChange = jest.fn();
    let triggerParentTick!: () => void;

    function Host() {
      const [tick, setTick] = useState(0);
      triggerParentTick = () => setTick(prev => prev + 1);
      // 模拟余额/价格刷新产生新 token 引用，不得击穿隐藏弹窗的 React.memo
      const refreshedToken = {
        ...sampleToken,
        price: sampleToken.price + tick,
        amount: sampleToken.amount + tick * 0.01,
      };
      return (
        <>
          <TokenSelect
            deferModalMount
            sceneActive
            token={refreshedToken}
            onTokenChange={onTokenChange}
            accountInScreen={sampleAccount}
            chainId="eth"
            type="swapFrom"
            placeholder="Search"
          />
          <SwapToTokenSelect
            token={refreshedToken}
            onTokenChange={onTokenChange}
            accountInScreen={sampleAccount}
            chainId="eth"
            searchPlaceholder="Search"
          />
          <BridgeToTokenSelect
            sceneActive
            fromChainId="eth"
            fromTokenId="eth"
            token={refreshedToken}
            address={sampleAccount.address}
            onTokenChange={onTokenChange}
            chainId="arb"
            placeholder="Search"
          />
        </>
      );
    }

    const view = render(<Host />);
    const buttons = view.UNSAFE_getAllByType(TouchableOpacity);
    expect(buttons).toHaveLength(3);

    // 全部打开并关闭一次，使其进入后台驻留态
    buttons.forEach(button => fireEvent.press(button));
    await closeSheetAfterConfirm('swapFrom');
    await closeSheetAfterConfirm('swapTo');
    await closeSheetAfterConfirm('bridgeTo');

    const bridgeOnConfirmBefore = latestRenderByType('bridgeTo')?.onConfirm;
    const beforeSwapFrom = countRendersByType('swapFrom');
    const beforeSwapTo = countRendersByType('swapTo');
    const beforeBridgeTo = countRendersByType('bridgeTo');

    // 模拟父组件滑块/报价高频刷新
    for (let i = 0; i < 5; i += 1) {
      act(() => {
        triggerParentTick();
      });
    }

    expect(countRendersByType('swapFrom')).toBe(beforeSwapFrom);
    expect(countRendersByType('swapTo')).toBe(beforeSwapTo);
    expect(countRendersByType('bridgeTo')).toBe(beforeBridgeTo);

    // 重开 Bridge 收币器，确认 onConfirm 引用稳定
    const bridgeToButton = buttons[2];
    expect(bridgeToButton).toBeDefined();
    fireEvent.press(bridgeToButton!);
    await flushPending();
    expect(latestRenderByType('bridgeTo')?.visible).toBe(true);
    expect(latestRenderByType('bridgeTo')?.onConfirm).toBe(
      bridgeOnConfirmBefore,
    );
  });

  it('pauses background token store notifications while hidden and catches up on reopen', async () => {
    const onTokenChange = jest.fn();
    const view = render(
      <TokenSelect
        deferModalMount
        sceneActive
        token={sampleToken}
        onTokenChange={onTokenChange}
        accountInScreen={sampleAccount}
        chainId="eth"
        type="swapFrom"
        placeholder="Search"
      />,
    );

    const button = view.UNSAFE_getByType(TouchableOpacity);

    // 打开一次挂载弹窗后再关闭
    fireEvent.press(button);
    expect(latestRenderByType('swapFrom')?.visible).toBe(true);
    expect(latestRenderByType('swapFrom')?.tokenRows).toHaveLength(1);

    await closeSheetAfterConfirm('swapFrom');

    const rendersWhileClosed = countRendersByType('swapFrom');

    // 关闭期间连续推送后台 Store 更新
    for (let i = 2; i <= 5; i += 1) {
      act(() => {
        const nextRows = Array.from({ length: i }, (_, idx) => ({
          type: 'token' as const,
          tokenId: `0x1111:eth:token-${idx}`,
        }));
        mockTokenIndexStore.setState({
          result: {
            tokenIds: nextRows.map(row => row.tokenId),
            rows: nextRows,
          },
        });
        mockTokenListStore.setState({
          isLoadingByAddress: {
            [sampleAccount.address.toLowerCase()]: {
              loading: i % 2 === 0,
              allLoading: false,
            },
          },
        });
      });
    }

    // 关闭态下隐藏弹窗应 0 次重渲染
    expect(countRendersByType('swapFrom')).toBe(rendersWhileClosed);

    // 重开后立刻同步到最新 Store 快照
    fireEvent.press(button);
    expect(latestRenderByType('swapFrom')?.visible).toBe(true);
    expect(latestRenderByType('swapFrom')?.tokenRows).toHaveLength(5);
  });

  it('does not issue redundant recommended-token fetch when opening after background preload populated empty initial cache', async () => {
    // 1. 冷启时本地持仓索引为空
    mockTokenIndexStore.setState({
      result: {
        tokenIds: [],
        rows: [],
      },
    });
    mockGetTokenList.mockImplementationOnce(async () => {
      mockTokenIndexStore.setState({
        result: {
          tokenIds: ['0x1111:eth:eth'],
          rows: [{ type: 'token', tokenId: '0x1111:eth:eth' }],
        },
      });
      return [];
    });

    const view = render(
      <TokenSelect
        deferModalMount
        sceneActive
        token={sampleToken}
        onTokenChange={jest.fn()}
        accountInScreen={sampleAccount}
        chainId="eth"
        type="swapFrom"
        placeholder="Search"
      />,
    );

    // 2. 等待关闭态下 400ms 静默预拉完成（暂停快照仍为空）
    await act(async () => {
      await new Promise(resolve => setTimeout(resolve, 450));
    });
    expect(mockGetTokenList).toHaveBeenCalledTimes(1);

    // 3. 打开选币器：应追齐 1 条持仓，不再多发推荐币请求
    fireEvent.press(view.UNSAFE_getByType(TouchableOpacity));
    await flushPending();

    expect(latestRenderByType('swapFrom')?.tokenRows).toHaveLength(1);
    expect(mockGetSwapTokenList).not.toHaveBeenCalled();
  });

  it('cancels pending close timer when reopened immediately so StoreActivityBoundary stays active', async () => {
    const view = render(
      <>
        <TokenSelect
          deferModalMount
          sceneActive
          token={sampleToken}
          onTokenChange={jest.fn()}
          accountInScreen={sampleAccount}
          chainId="eth"
          type="swapFrom"
          placeholder="Search"
        />
        <SwapToTokenSelect
          token={sampleToken}
          onTokenChange={jest.fn()}
          accountInScreen={sampleAccount}
          chainId="eth"
          searchPlaceholder="Search"
        />
      </>,
    );

    const [swapFromBtn, swapToBtn] = view.UNSAFE_getAllByType(TouchableOpacity);
    expect(swapFromBtn).toBeDefined();
    expect(swapToBtn).toBeDefined();
    fireEvent.press(swapFromBtn!);
    fireEvent.press(swapToBtn!);

    // 在延迟 setTimeout(..., 0) 触发前立刻关闭并重开
    act(() => {
      latestRenderByType('swapFrom')?.onCancel?.();
      latestRenderByType('swapTo')?.onCancel?.();
    });
    fireEvent.press(swapFromBtn!);
    fireEvent.press(swapToBtn!);
    await flushPending();

    expect(latestRenderByType('swapFrom')?.visible).toBe(true);
    expect(latestRenderByType('swapTo')?.visible).toBe(true);

    // StoreActivityBoundary 需保持活跃并立刻同步后台 Store 更新
    act(() => {
      mockTokenIndexStore.setState({
        result: {
          tokenIds: ['0x1111:eth:eth', '0x1111:eth:usdc'],
          rows: [
            { type: 'token', tokenId: '0x1111:eth:eth' },
            { type: 'token', tokenId: '0x1111:eth:usdc' },
          ],
        },
      });
    });

    expect(latestRenderByType('swapFrom')?.tokenRows).toHaveLength(2);
  });
});
