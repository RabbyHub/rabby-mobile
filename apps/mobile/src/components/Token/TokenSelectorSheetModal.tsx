/* eslint-disable react-native/no-inline-styles */
import React, {
  useMemo,
  useEffect,
  useCallback,
  useState,
  useRef,
  useImperativeHandle,
  useLayoutEffect,
  type Ref,
} from 'react';
import type { ListRenderItem } from 'react-native';
import {
  View,
  Keyboard,
  TouchableOpacity,
  StyleSheet,
  Platform,
  Alert,
} from 'react-native';
import { getDimensionsSnapshot } from '@/core/dimensions';
import type {
  BottomSheetBackdropProps,
  BottomSheetFlatListMethods,
} from '@gorhom/bottom-sheet';
import { BottomSheetFlatList } from '@gorhom/bottom-sheet';
import useDebounce from 'react-use/lib/useDebounce';
import type { CHAINS_ENUM, Chain } from '@/constant/chains';
import type {
  TokenItem,
  TokenItemWithEntity,
} from '@rabby-wallet/rabby-api/dist/types';
import { AppBottomSheetModal } from '../customized/BottomSheet';
import type { SheetModalShowType } from '@/hooks/useSheetModal';
import { useSheetModal } from '@/hooks/useSheetModal';
import { createGetStyles2024, makeDevOnlyStyle } from '@/utils/styles';
import { useTheme2024 } from '@/hooks/theme';
import {
  type DisplayedTokenWithOwner,
  type TokenItemFromAbstractPortfolioToken,
} from '@/utils/token';
import { formatPrice, formatTokenAmount } from '@/utils/number';
import { formatAssetNetworth } from '@/utils/math';
import { AssetAvatar } from '../AssetAvatar';
import {
  findChainByEnum,
  findChainByServerID,
  getTop3Chains,
} from '@/utils/chain';
import ChainFilterItem, { AccountFilterItem } from './ChainFilterItem';
import type { FavoriteFilterType } from './FavoriteFilterItem';
import FavoriteFilterItem from './FavoriteFilterItem';
import { BottomSheetHandlableView } from '../customized/BottomSheetHandle';
import { toast } from '@/components2024/Toast';
import { ModalLayouts, RootNames } from '@/constant/layout';
import { Skeleton } from '@rneui/themed';
import { NotMatchedHolder } from '@/screens/Approvals/components/Layout';
import AutoLockView from '../AutoLockView';
import { RefreshAutoLockBottomSheetBackdrop } from '../patches/refreshAutoLockUI';
import { useTranslation } from 'react-i18next';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { CompositeScreenProps } from '@react-navigation/native';
import {
  useFocusEffect,
  useIsFocused,
  useRoute,
} from '@react-navigation/native';
import type { Account } from '@/core/startupServices/preference';
import { isSameAccount } from '@/hooks/accountsSwitcher';
import { AccountInfoInTokenRow } from './AccountWidgets';
import { findAccountByPriority, isWatchOrSafeAccount } from '@/utils/account';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type {
  RootStackParamsList,
  TransactionNavigatorParamList,
} from '@/navigation-type';
import { gotoTokenDetail, TokenItemContextMenu } from './TokenContextMenu';
import {
  ExternalTokenRow,
  formatPercentage,
} from '@/screens/Home/components/AssetRenderItems';
import NetSwitchTabs from '@/components2024/PillsSwitch/NetSwitchTabs';
import { NextSearchBar } from '@/components2024/SearchBar';
import { FavoriteTag } from '@/components2024/Favorite';
import {
  getLatestNavigationName,
  navigateDeprecated,
} from '@/utils/navigation';
import { isFromBackAtom } from '@/screens/Swap/hooks/atom';
import { useAtom } from 'jotai';
import { useRefState } from '@/hooks/common/useRefState';
import { useHandleBackPressClosable } from '@/hooks/useAppGesture';
import { ExchangeLogos } from '@/screens/Home/components/AssetRenderItems/ExchangeLogos';
import { useCexSupportList } from '@/hooks/useCexSupportList';
import { useChainList } from '@/hooks/useChainList';
import { RcIconWarningCircleCC } from '@/assets2024/icons/common';
import RcIconTokenDetailInfoCC from '@/assets/icons/common/token-detail-info-cc.svg';
import { touchedFeedback } from '@/utils/touch';
import type { ITokenItem, TokenSelectIndexRow } from '@/store/tokens';
import {
  buildTokenEntityId,
  getTokenSelectIndexRowKey,
  tokenEntityResourceStore,
} from '@/store/tokens';
import {
  clearTokenSelectorRenderProbeActiveTokens,
  setTokenSelectorRenderProbeActiveTokens,
  useShouldShowTokenSelectorRenderProbe,
} from './tokenSelectorRenderProbe';
import { useMyAccounts } from '@/hooks/account';
import LpTokenSwitch from '@/screens/Home/components/LpTokenSwitch';
import LpTokenIcon from '@/screens/Home/components/LpTokenIcon';
import { isLpToken } from '@/utils/lpToken';
import { useDebouncedValue } from '@/hooks/common/delayLikeValue';
import { CustomNetworkChainPreview } from '@/screens/Send/components/CustomNetworkChainPreview';
import { InnerModalChainInfo } from '@/screens/Send/components/InModalChainInfo';
import { colord } from 'colord';
import { isNumber } from 'lodash';
import type { TextInput } from '@/components/Typography';
import { Text } from '@/components/Typography';
import { useIsUserTokenPinned } from '@/hooks/useTokenSettings';
import { useActivityStore } from '@/hooks/storeActivity/useActivityStore';
import { StoreActivityBoundary } from '@/hooks/storeActivity/StoreActivityBoundary';
import {
  getTokenSelectorActivityState,
  isTokenSelectorSheetClosingCommand,
  isTokenSelectorSheetOpeningCommand,
} from './tokenSelectorActivity';

type SwapRouteProps = CompositeScreenProps<
  NativeStackScreenProps<TransactionNavigatorParamList, 'SwapBridge'>,
  NativeStackScreenProps<RootStackParamsList>
>;

type TokenListItem =
  | {
      type: 'unfold_token';
      data?: ITokenItem;
      row?: TokenSelectIndexRow;
    }
  | {
      type: 'empty-token';
    }
  | {
      type: 'empty-assets';
      data: string;
    };

type UnfoldTokenListItem = Extract<TokenListItem, { type: 'unfold_token' }>;

type TokenSelectorTokenRowProps = {
  item: UnfoldTokenListItem;
  children: (token: ITokenItem) => React.ReactNode;
  showRenderProbe: boolean;
  // renderItem creates a new child function; this tracks its real captures.
  renderRevision: object;
};

const TokenSelectorTokenRow = React.memo(
  ({ item, children, showRenderProbe }: TokenSelectorTokenRowProps) => {
    const resourceToken = useActivityStore(
      tokenEntityResourceStore.useStore,
      state =>
        item.row?.tokenId ? state.valueMap[item.row.tokenId] : undefined,
      Object.is,
      { storeLabel: 'token-selector-token-entities' },
    );
    const token = item.data || resourceToken;
    const tokenId =
      item.row?.tokenId || (item.data && buildTokenEntityId(item.data));

    if (!token) {
      return null;
    }

    return (
      <View style={stylesForRenderProbe.rowWrapper}>
        {children(token)}
        {showRenderProbe ? (
          <TokenSelectorRowRenderCountOverlay tokenId={tokenId} />
        ) : null}
      </View>
    );
  },
  (prev, next) =>
    prev.item === next.item &&
    prev.showRenderProbe === next.showRenderProbe &&
    prev.renderRevision === next.renderRevision,
);

function TokenSelectorRowRenderCountOverlay({ tokenId }: { tokenId?: string }) {
  const renderCountRef = useRef(0);
  renderCountRef.current += 1;

  return (
    <View pointerEvents="none" style={stylesForRenderProbe.overlay}>
      <View style={stylesForRenderProbe.badge}>
        <Text style={stylesForRenderProbe.badgeText}>
          {renderCountRef.current}
        </Text>
      </View>
      <Text
        numberOfLines={1}
        ellipsizeMode="middle"
        style={stylesForRenderProbe.tokenIdText}>
        {tokenId || '-'}
      </Text>
    </View>
  );
}

const TokenFavoriteTag = React.memo(({ token }: { token: TokenItem }) => {
  const isPinned = useIsUserTokenPinned(token);

  return isPinned ? <FavoriteTag style={tokenFavoriteStyles.tag} /> : null;
});

const tokenFavoriteStyles = StyleSheet.create({
  tag: {
    position: 'absolute',
    right: 0,
    top: 0,
  },
});

const hiddenZIndex = -9999;

const ITEM_HEIGHT = 70;

const stylesForRenderProbe = StyleSheet.create({
  rowWrapper: {
    position: 'relative',
  },
  overlay: {
    position: 'absolute',
    top: 8,
    left: 16,
    right: 16,
    bottom: 0,
    borderRadius: 16,
    borderCurve: 'continuous',
    backgroundColor: 'rgba(18, 28, 45, 0.04)',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(18, 28, 45, 0.12)',
    justifyContent: 'flex-start',
    alignItems: 'flex-start',
    padding: 4,
  },
  badge: {
    minWidth: 28,
    height: 20,
    paddingHorizontal: 6,
    borderRadius: 10,
    borderCurve: 'continuous',
    backgroundColor: 'rgba(0, 0, 0, 0.48)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  badgeText: {
    color: '#fff',
    fontSize: 12,
    lineHeight: 14,
    fontWeight: '700',
  },
  tokenIdText: {
    marginTop: 2,
    maxWidth: 180,
    color: 'rgba(0, 0, 0, 0.42)',
    fontSize: 10,
    lineHeight: 12,
  },
});

export type ITokenCheck = (token: TokenItem) => {
  disable: boolean;
  simpleReason: string;
  reason: string;
};

interface SearchCallbackCtx {
  chainServerId?: Chain['serverId'] | null;
  filterAccountItem: Account | null;
  chainItem: Chain | null;
}

export type TokenSelectType =
  | 'send'
  | 'swapFrom'
  | 'swapTo'
  | 'bridgeFrom'
  | 'bridgeTo';

export type TokenItemForRender = {
  _chain: string;
  recentList: ((
    | TokenItem
    | Omit<TokenItemFromAbstractPortfolioToken, 'isPinned' | 'pinIndex'>
  ) & { group?: string })[];
  TokenRender: React.ComponentType<{
    token: TokenItem;
    ownerAccount: DisplayedTokenWithOwner['ownerAccount'];
  }>;
};
export interface TokenSelectorProps<
  T extends TokenSelectType = TokenSelectType,
> {
  // visibleRef: SharedValue<boolean>;
  visible: boolean;
  list?: ITokenItem[];
  tokenRows?: TokenSelectIndexRow[];
  foldTokensList?: ITokenItem[];
  scamTokensList?: ITokenItem[];
  isLoading?: boolean;
  onOpened?: () => void;
  /** Native close completion, not the request to start closing. */
  onClosed?: () => void;
  onConfirm(item: ITokenItem): void;
  onCancel(): void;
  type?: T;
  onSearch: (
    ctx: T extends 'bridgeTo'
      ? string
      : SearchCallbackCtx & {
          keyword: string;
        },
  ) => void;
  onRemoveChainFilter?: (ctx: SearchCallbackCtx) => void;
  placeholder?: string;
  displayAccountFilter?: boolean;
  filterAccount?: Account | null;
  hideChainFilter?: boolean;
  chainServerId?: string;
  disabledTips?: string;
  supportChains?: CHAINS_ENUM[] | undefined;
  headerTitle?: React.ReactNode;
  selectToken?: TokenItem & { tokenId?: string };
  searchPlaceholder?: string;
  disableItemCheck?: ITokenCheck;
  unshiftList?: {
    data: TokenItemForRender[];
    header?: () => React.ReactNode;
  }[];
  showTestNetSwitch?: boolean;
  selectTab?: 'mainnet' | 'testnet';
  onTabChange?: (tab: 'mainnet' | 'testnet') => void;
  showFavoriteFilter?: boolean;
  favoriteFilterValue?: FavoriteFilterType;
  onFavoriteFilterChange?: (value: FavoriteFilterType) => void;
  disableSort?: boolean;
  showLpTokenSwitch?: boolean;
  isLpTokenEnabled?: boolean;
  onLpTokenChange?: (value: boolean) => void;
  showCustomNetworkChainPreview?: boolean;
  customNetworkTop3Chains?: string[];
}

const isAndroid = Platform.OS === 'android';

export function useTokenSelectorModalVisible(options?: {
  onVisibleChanged?: (visible: boolean) => void;
}) {
  const {
    state: visible,
    stateRef: visibleRef,
    setRefState: setVisible,
  } = useRefState(false);

  const { onVisibleChanged } = options || {};
  const onVisibleChangedRef = useRef(onVisibleChanged);
  useEffect(() => {
    onVisibleChangedRef.current = onVisibleChanged;
  }, [onVisibleChanged]);

  const tokenSelectorModalRef = useRef<TokenSelectorSheetModalInst>(null);
  const setTokenSelectorVisible = useCallback(
    (
      visible: boolean,
      options?: {
        delayShowModal?: number;
        delaySetState?: number;
        noTriggerRerender?: boolean;
      },
    ) => {
      onVisibleChangedRef.current?.(visible);

      const {
        delayShowModal = 0,
        delaySetState = 100,
        noTriggerRerender = false,
      } = options || {};
      if (delayShowModal) {
        setTimeout(() => {
          tokenSelectorModalRef.current?.toggleShow(visible);
        }, delayShowModal);
      } else {
        tokenSelectorModalRef.current?.toggleShow(visible);
      }

      // setVisible(visible, !noTriggerRerender);
      const delayMs = Math.max(delaySetState, 100);
      setTimeout(() => {
        setVisible(visible, !noTriggerRerender);
      }, delayMs);
    },
    [onVisibleChangedRef, setVisible],
  );

  return {
    visible,
    visibleRef,
    setTokenSelectorVisible,
    tokenSelectorModalRef,
  };
}
export type TokenSelectorSheetModalInst = {
  toggleShow: (nextShown: SheetModalShowType) => void;
};

type TokenSelectorSheetModalProps = RNViewProps &
  TokenSelectorProps & { ref?: Ref<TokenSelectorSheetModalInst> };

type TokenSelectorSheetModalContentProps = TokenSelectorSheetModalProps & {
  onActivityVisibleChange(visible: boolean): void;
};

const TokenSelectorSheetModalContentInner = ({
  visible,
  list = [],
  tokenRows,
  displayAccountFilter = false,
  filterAccount,
  chainServerId,
  onConfirm,
  onCancel,
  onRemoveChainFilter,
  hideChainFilter = true,
  type,
  onSearch,
  supportChains,
  disabledTips,
  isLoading,
  onOpened,
  onClosed,
  headerTitle: customHeaderTitle,
  searchPlaceholder,
  disableItemCheck,
  showTestNetSwitch,
  selectTab,
  onTabChange,
  showFavoriteFilter: _showFavoriteFilter,
  favoriteFilterValue = 'all',
  onFavoriteFilterChange: _onFavoriteFilterChange,
  showLpTokenSwitch: _showLpTokenSwitch,
  isLpTokenEnabled = false,
  onLpTokenChange: _onLpTokenChange,
  showCustomNetworkChainPreview = false,
  customNetworkTop3Chains,
  onActivityVisibleChange,
  ref,
}: TokenSelectorSheetModalContentProps) => {
  const {
    sheetModalRef: tokenSelectorModalRef,
    toggleShowSheetModal: toggleNativeSheetModal,
  } = useSheetModal();
  const inputRef = useRef<TextInput | null>(null);
  // The closed sheet stays mounted, so its search input would otherwise keep
  // first responder and leave the keyboard over the host Screen. `blur()` is a
  // no-op unless this input is the focused one.
  const blurSearchInput = useCallback(() => {
    inputRef.current?.blur();
  }, []);
  const toggleShowSheetModal = useCallback(
    (command: SheetModalShowType) => {
      if (isTokenSelectorSheetOpeningCommand(command)) {
        onActivityVisibleChange(true);
      } else if (isTokenSelectorSheetClosingCommand(command)) {
        // Blur before the native close so the keyboard leaves with the sheet.
        blurSearchInput();
      }
      // A close command only starts the native animation. The native
      // onChange/onDismiss callbacks confirm when the sheet is actually gone.
      return toggleNativeSheetModal(command);
    },
    [blurSearchInput, onActivityVisibleChange, toggleNativeSheetModal],
  );
  const isSheetMountedRef = useRef(false);
  const needsCancelRef = useRef(visible);
  const listRef = useRef<BottomSheetFlatListMethods>(null);
  const [isFromBack, setIsFromBack] = useAtom(isFromBackAtom);
  const { list: cexList } = useCexSupportList();
  const { testnetList } = useChainList();
  const testnetChainServerIdSet = useMemo(
    () => new Set(testnetList.map(chain => chain.serverId)),
    [testnetList],
  );

  useEffect(() => {
    if (visible) {
      needsCancelRef.current = true;
    }
  }, [visible]);

  useImperativeHandle(
    ref,
    () => {
      return {
        toggleShow: nextShown => {
          if (nextShown === true) {
            needsCancelRef.current = true;
            onActivityVisibleChange(true);
            if (isSheetMountedRef.current) {
              tokenSelectorModalRef.current?.snapToIndex(0);
            } else {
              isSheetMountedRef.current = true;
              tokenSelectorModalRef.current?.present();
            }
            return;
          }

          if (nextShown === 'destroy') {
            isSheetMountedRef.current = false;
          }
          toggleShowSheetModal(nextShown);
        },
      };
    },
    [onActivityVisibleChange, toggleShowSheetModal, tokenSelectorModalRef],
  );

  useFocusEffect(
    useCallback(
      () => () => {
        onActivityVisibleChange(false);
        tokenSelectorModalRef.current?.destroy();
      },
      [onActivityVisibleChange, tokenSelectorModalRef],
    ),
  );

  const initialRouteRef = useRef<string | undefined>(undefined);
  useEffect(() => {
    if (!initialRouteRef.current && visible) {
      initialRouteRef.current = getLatestNavigationName();
    }
  }, [visible]);

  const { t } = useTranslation();
  const shouldShowRenderProbe = useShouldShowTokenSelectorRenderProbe();
  const isBridgeTo = type === 'bridgeTo';
  const isSwapTo = type === 'swapTo';
  const isSend = type === 'send';
  const [query, setQuery] = useState('');

  const clearSearchInput = useCallback(() => {
    setQuery('');
    inputRef.current?.clear();
  }, []);

  const onLpTokenChange = useCallback(
    (value: boolean) => {
      if (value) {
        _onFavoriteFilterChange?.('all');
      }
      _onLpTokenChange?.(value);
      listRef.current?.scrollToOffset({ offset: 0, animated: true });
    },
    [_onLpTokenChange, _onFavoriteFilterChange],
  );
  const onFavoriteFilterChange = useCallback(
    (value: FavoriteFilterType) => {
      if (value === 'favorite') {
        _onLpTokenChange?.(false);
      }
      _onFavoriteFilterChange?.(value);
      listRef.current?.scrollToOffset({ offset: 0, animated: true });
    },
    [_onFavoriteFilterChange, _onLpTokenChange],
  );

  const resetSheetSearchState = useCallback(() => {
    setIsInputActive(false);
    onLpTokenChange?.(false);
    onFavoriteFilterChange?.('all');
    clearSearchInput();
  }, [clearSearchInput, onFavoriteFilterChange, onLpTokenChange]);

  useEffect(() => {
    if (!visible) {
      resetSheetSearchState();
    }
  }, [resetSheetSearchState, visible]);

  const { bottom } = useSafeAreaInsets();

  const androidBottomOffset = isAndroid ? bottom : 0;

  const { isLight, styles, colors2024 } = useTheme2024({ getStyle });

  const rawDebouncedQuery = useDebouncedValue(query, 250); // 跟外面组件用一样的 debounce，不然组件里的 UI 状态先变会导致 UI 闪一下
  const debouncedQuery = query.trim() ? rawDebouncedQuery.trim() : '';
  const [isInputActive, setIsInputActive] = useState(false);

  const [swapToTokenDetail, setSwapToTokenDetail] = useState(false);
  const route = useRoute<SwapRouteProps['route']>();
  const isFocused = useIsFocused();

  const isSwapRoute =
    route.name === RootNames.SwapBridge ||
    route.name === RootNames.MultiSwapBridge;

  useEffect(() => {
    if (
      !isSwapTo ||
      !swapToTokenDetail ||
      !visible ||
      !isFocused ||
      !isSwapRoute
    ) {
      return;
    }
    // Native sheet dismissal must not run during a concurrent render. Preserve
    // the hidden detail-return state until the sheet is actually dismissed.
    if (route.params?.isSwapToTokenDetail) {
      toggleNativeSheetModal('destroy');
      return;
    }
    setSwapToTokenDetail(false);
  }, [
    isSwapTo,
    swapToTokenDetail,
    visible,
    isFocused,
    isSwapRoute,
    route.params?.isSwapToTokenDetail,
    toggleNativeSheetModal,
  ]);

  const currentRoute = getLatestNavigationName();
  const isInInitialRoute = useMemo(() => {
    if (!visible || !initialRouteRef.current) {
      return true;
    }
    return currentRoute === initialRouteRef.current;
  }, [currentRoute, visible]);

  useEffect(() => {
    if (!isFromBack && visible) {
      toggleShowSheetModal('destroy');
      setIsFromBack(false);
    }
  }, [visible, toggleShowSheetModal, isFromBack, setIsFromBack]);

  const { chainItem, chainSearchCtx } = useMemo(() => {
    const chain = !chainServerId ? null : findChainByServerID(chainServerId);
    return {
      chainItem: chain,
      chainSearchCtx: {
        chainServerId: chainServerId ?? null,
        chainItem: chain,
        filterAccountItem: filterAccount || null,
      },
    };
  }, [chainServerId, filterAccount]);

  useEffect(() => {
    onSearch(isBridgeTo ? query : { ...chainSearchCtx, keyword: query });
  }, [chainSearchCtx, isBridgeTo, onSearch, query]);

  const handleQueryChange = (value: string) => {
    setQuery(value);
  };

  const handleInputFocus = () => {
    setIsInputActive(true);
  };

  const handleInputBlur = () => {
    setIsInputActive(false);
  };

  const dataList = useMemo(() => {
    const items: TokenListItem[] = [];
    if (tokenRows?.length) {
      tokenRows.forEach(row => {
        items.push({ type: 'unfold_token', row });
      });
    } else {
      list.forEach(token => {
        items.push({ type: 'unfold_token', data: token });
      });
    }

    return items;
  }, [list, tokenRows]);

  const tokenSelectorRenderProbeTokenIds = useMemo(() => {
    if (tokenRows?.length) {
      return tokenRows.map(row => row.tokenId);
    }

    return list.map(buildTokenEntityId);
  }, [list, tokenRows]);

  useEffect(() => {
    if (!visible) {
      clearTokenSelectorRenderProbeActiveTokens();
      return;
    }

    setTokenSelectorRenderProbeActiveTokens({
      tokenIds: tokenSelectorRenderProbeTokenIds,
      type,
      chainServerId,
      keyword: debouncedQuery,
    });
  }, [
    chainServerId,
    debouncedQuery,
    tokenSelectorRenderProbeTokenIds,
    type,
    visible,
  ]);

  useEffect(() => clearTokenSelectorRenderProbeActiveTokens, []);

  const needToTokenMarketInfo = useMemo(() => {
    return !!type && ['swapTo', 'bridgeTo'].includes(type);
  }, [type]);
  const { accounts } = useMyAccounts({ disableAutoFetch: true });
  const ownerAccountByAddress = useMemo(() => {
    const groupedAccounts = new Map<string, typeof accounts>();
    accounts.forEach(account => {
      const addressKey = account.address?.toLowerCase();
      if (!addressKey) {
        return;
      }
      const accountList = groupedAccounts.get(addressKey);
      if (accountList) {
        accountList.push(account);
      } else {
        groupedAccounts.set(addressKey, [account]);
      }
    });

    const ownerAccountMap = new Map<string, (typeof accounts)[number]>();
    groupedAccounts.forEach((accountList, addressKey) => {
      const ownerAccount = findAccountByPriority(accountList.slice());
      if (ownerAccount) {
        ownerAccountMap.set(addressKey, ownerAccount);
      }
    });

    return ownerAccountMap;
  }, [accounts]);
  const supportChainServerIdSet = useMemo(() => {
    if (!supportChains?.length) {
      return null;
    }

    return new Set(
      supportChains
        .map(chainEnum => findChainByEnum(chainEnum)?.serverId)
        .filter((serverId): serverId is string => !!serverId),
    );
  }, [supportChains]);
  const cexLogoById = useMemo(() => {
    const logoMap = new Map<string, string>();
    cexList.forEach(item => {
      if (item.id && item.logo_url) {
        logoMap.set(item.id, item.logo_url);
      }
    });

    return logoMap;
  }, [cexList]);

  const renderBackdrop = useCallback(
    (props: BottomSheetBackdropProps) => {
      return (
        <RefreshAutoLockBottomSheetBackdrop
          {...props}
          style={[
            props.style,
            !isInInitialRoute && {
              zIndex: hiddenZIndex,
            },
          ]}
          onPress={onCancel}
          disappearsOnIndex={-1}
          appearsOnIndex={0}
        />
      );
    },
    [isInInitialRoute, onCancel],
  );

  const ListHeader = useMemo(() => {
    return (
      <>
        {isLoading ? (
          <>
            {Array.from({ length: 10 }).map((_, index) => (
              <LoadingItem key={index} />
            ))}
          </>
        ) : null}
      </>
    );
  }, [isLoading]);

  const confirmTokenSelection = useCallback(
    (token: ITokenItem) => {
      // Parent onConfirm updates the selected token. Close here instead of
      // collapsing afterwards, otherwise collapse can win the close animation.
      toggleShowSheetModal(false);
      onConfirm(token);
    },
    [onConfirm, toggleShowSheetModal],
  );

  const longPressTriggered = useRef(false);
  const tokenRowRenderRevision = useMemo(
    () => ({
      cexLogoById,
      filterAccountItem: chainSearchCtx.filterAccountItem,
      colors2024,
      confirmTokenSelection,
      debouncedQuery,
      disableItemCheck,
      disabledTips,
      isBridgeTo,
      needToTokenMarketInfo,
      ownerAccountByAddress,
      selectTab,
      styles,
      supportChainServerIdSet,
      t,
      testnetChainServerIdSet,
      toggleShowSheetModal,
      type,
    }),
    [
      cexLogoById,
      chainSearchCtx.filterAccountItem,
      colors2024,
      confirmTokenSelection,
      debouncedQuery,
      disableItemCheck,
      disabledTips,
      isBridgeTo,
      needToTokenMarketInfo,
      ownerAccountByAddress,
      selectTab,
      styles,
      supportChainServerIdSet,
      t,
      testnetChainServerIdSet,
      toggleShowSheetModal,
      type,
    ],
  );
  const renderItemRenderComponent = useCallback<
    ListRenderItem<TokenListItem[][number]>
  >(
    ({ item }) => {
      if (isLoading) {
        return null;
      }

      switch (item.type) {
        case 'unfold_token': {
          return (
            <TokenSelectorTokenRow
              item={item}
              showRenderProbe={shouldShowRenderProbe}
              renderRevision={tokenRowRenderRevision}>
              {token => {
                const {
                  disable: lightDisable,
                  reason: disableReason,
                  simpleReason: disableSimpleReason,
                } = disableItemCheck?.(token) || {};

                const ownerAccount = ownerAccountByAddress.get(
                  token.owner_addr.toLowerCase(),
                );
                const ownerKey = !ownerAccount
                  ? ''
                  : `${ownerAccount.type}-${ownerAccount.address}`;

                const showOwnerAccount = !chainSearchCtx.filterAccountItem;

                const token_key = [
                  ownerKey,
                  `${token.id}-${token.symbol}-${token.chain}`,
                ]
                  .filter(Boolean)
                  .join('-');
                const disabled =
                  !!supportChainServerIdSet &&
                  !supportChainServerIdSet.has(token.chain);
                const isCustomTestnetToken =
                  selectTab === 'testnet' ||
                  testnetChainServerIdSet.has(token.chain);

                let percentColor = colors2024['red-default'];
                if (
                  !token.price_24h_change ||
                  Math.abs(Number(token.price_24h_change)) < 0.00001
                ) {
                  percentColor = colors2024['neutral-secondary'];
                }
                if (Number(token.price_24h_change) > 0) {
                  percentColor = colors2024['green-default'];
                }
                const cexLogos = token?.cex_ids?.length
                  ? token.cex_ids
                      .map(id => cexLogoById.get(id) || '')
                      .filter(i => !!i) || []
                  : (token as TokenItemWithEntity).identity?.cex_list?.map(
                      _item => _item.logo_url,
                    ) || [];
                const alertDisabledToken = () => {
                  if (disabled) {
                    disabledTips && toast.info(disabledTips);
                    return true;
                  } else if (lightDisable) {
                    Alert.alert(
                      t('component.TokenSelector.riskDetected.title'),
                      disableReason,
                      [
                        { text: t('global.cancel'), style: 'cancel' },
                        {
                          text: t(
                            'component.TokenSelector.riskDetected.proceedBtn',
                          ),
                          onPress: () => {
                            confirmTokenSelection(token);
                          },
                        },
                      ],
                    );
                    return true;
                  }
                };

                if (debouncedQuery) {
                  return (
                    <View style={{ marginTop: 8, marginHorizontal: 16 }}>
                      <TokenItemContextMenu
                        token={token}
                        needToTokenMarketInfo={needToTokenMarketInfo}
                        isCustomTestnetToken={isCustomTestnetToken}
                        type={type}>
                        <TouchableOpacity
                          style={[
                            styles.tokenItemOuter,
                            (disabled || lightDisable) &&
                              styles.tokenItemDisabled,
                          ]}
                          delayLongPress={200}
                          onLongPress={() => {
                            longPressTriggered.current = true;
                            touchedFeedback();
                          }}
                          onPressOut={() => {
                            longPressTriggered.current = false;
                          }}
                          onPress={() => {
                            if (longPressTriggered.current) {
                              longPressTriggered.current = false;
                              return;
                            }
                            if (alertDisabledToken()) {
                              return true;
                            }
                            confirmTokenSelection(token);
                          }}>
                          <View
                            pointerEvents="none"
                            style={styles.tokenItemOuterInnerBorder}
                          />
                          <ExternalTokenRow
                            decimalPrecision
                            data={token}
                            logoSize={40}
                            rightInfoMode="balance"
                            touchable={false}
                            style={styles.tokenSelectorExternalTokenRow}
                            onPressBottomRow={() => {
                              // setTimeout(() => {
                              //   toggleShowSheetModal('destroy');
                              // }, 100);
                              if (needToTokenMarketInfo) {
                                navigateDeprecated(RootNames.TokenMarketInfo, {
                                  token,
                                  needUseCacheToken: true,
                                  tokenSelectType: type,
                                  account: ownerAccount,
                                });
                                return;
                              }
                              navigateDeprecated(RootNames.TokenDetail, {
                                token,
                                needUseCacheToken: true,
                                tokenSelectType: type,
                                account: ownerAccount,
                                isCustomTestnetToken,
                              });
                            }}
                            afterNode={
                              lightDisable && (
                                <View style={styles.lightDisableBadge}>
                                  <RcIconWarningCircleCC
                                    width={20}
                                    height={20}
                                    color={colors2024['red-default']}
                                    style={styles.lightDisableIcon}
                                  />
                                  <Text style={styles.lightDisableText}>
                                    {disableSimpleReason ||
                                      t(
                                        'component.TokenSelector.riskDetected.simpleExplanation',
                                      )}
                                  </Text>
                                </View>
                              )
                            }
                          />
                          <TokenFavoriteTag token={token} />
                        </TouchableOpacity>
                      </TokenItemContextMenu>
                    </View>
                  );
                }

                return (
                  <View style={{ marginTop: 8, marginHorizontal: 16 }}>
                    <TokenItemContextMenu
                      token={token}
                      needToTokenMarketInfo={needToTokenMarketInfo}
                      isCustomTestnetToken={isCustomTestnetToken}
                      type={type}>
                      <TouchableOpacity
                        key={token_key}
                        delayLongPress={200}
                        onLongPress={() => {
                          longPressTriggered.current = true;
                          touchedFeedback();
                        }}
                        onPressOut={() => {
                          longPressTriggered.current = false;
                        }}
                        onPress={async () => {
                          if (longPressTriggered.current) {
                            longPressTriggered.current = false;
                            return;
                          }

                          if (alertDisabledToken()) {
                            return true;
                          }
                          confirmTokenSelection(token);
                        }}
                        style={[
                          styles.tokenItemOuter,
                          // isSwapTo && { paddingRight: 0, paddingVertical: 0 },
                          (disabled || lightDisable) &&
                            styles.tokenItemDisabled,
                        ]}>
                        <View
                          pointerEvents="none"
                          style={styles.tokenItemOuterInnerBorder}
                        />
                        <View style={styles.tokenItem}>
                          <View
                            style={[styles.tokenLeft, styles.tokenLeftLoaded]}>
                            <AssetAvatar
                              logo={token?.logo_url}
                              size={40}
                              chain={token?.chain}
                              chainSize={18}
                              innerChainStyle={styles.avatarLogo}
                              style={styles.tokenAvatarCol}
                            />
                          </View>
                          <View style={styles.tokenCenter}>
                            <View
                              style={[
                                styles.tokenCenterFloor,
                                styles.tokenCenterFloor1,
                              ]}>
                              <View
                                style={[
                                  styles.tokenInfoCol,
                                  styles.tokenInfoColLeftFlex,
                                ]}>
                                <View style={styles.tokenNameBox}>
                                  <Text
                                    style={styles.tokenName}
                                    ellipsizeMode="tail"
                                    numberOfLines={1}>
                                    {token?.symbol}
                                  </Text>
                                  {isLpToken(token) && (
                                    <View style={styles.lpTokenIconContainer}>
                                      <LpTokenIcon
                                        protocolId={token.protocol_id || ''}
                                      />
                                    </View>
                                  )}
                                  {needToTokenMarketInfo && (
                                    <View style={styles.exchangeLogosContainer}>
                                      <ExchangeLogos logos={cexLogos} />
                                    </View>
                                  )}
                                </View>
                              </View>
                              <View
                                style={[
                                  styles.tokenInfoCol,
                                  styles.tokenInfoColRightFixed,
                                  styles.tokenInfoColRight,
                                ]}>
                                <Text style={[styles.tokenHeaderNetworth]}>
                                  {formatAssetNetworth(token.usd_value)}
                                </Text>
                              </View>
                            </View>
                            <View
                              style={[
                                styles.tokenCenterFloor,
                                styles.tokenCenterFloor2,
                              ]}>
                              <View
                                style={[
                                  styles.tokenInfoCol,
                                  styles.tokenInfoColLeftFlex,
                                ]}>
                                {showOwnerAccount ? (
                                  !ownerAccount ? null : (
                                    <AccountInfoInTokenRow
                                      ownerAccount={ownerAccount}
                                    />
                                  )
                                ) : (
                                  <Text
                                    numberOfLines={1}
                                    ellipsizeMode="tail"
                                    style={[
                                      styles.tokenHeaderAmount,
                                      // isExcludeBalanceShowTips && styles.textSecondary,
                                    ]}>
                                    {formatTokenAmount(token.amount)}
                                  </Text>
                                )}
                                {isBridgeTo && (
                                  <View
                                    style={[
                                      styles.tokenInfoColRight,
                                      styles.tardeLevel,
                                      {
                                        backgroundColor:
                                          token.trade_volume_level === 'low'
                                            ? colors2024['orange-light-1']
                                            : colors2024['green-light-1'],
                                      },
                                    ]}>
                                    <Text
                                      style={[
                                        styles.tardeLevelText,
                                        {
                                          color:
                                            token.trade_volume_level === 'low'
                                              ? colors2024['orange-default']
                                              : colors2024['green-default'],
                                        },
                                      ]}>
                                      {token.trade_volume_level === 'low'
                                        ? t(
                                            'component.TokenSelector.bridgeTo.low',
                                          )
                                        : t(
                                            'component.TokenSelector.bridgeTo.high',
                                          )}
                                    </Text>
                                  </View>
                                )}
                              </View>

                              <View
                                style={[
                                  styles.tokenInfoCol,
                                  styles.tokenInfoColRightFixed,
                                  styles.tokenInfoColRight,
                                ]}>
                                <View style={styles.priceInfo}>
                                  <Text
                                    style={styles.tokenPrice}
                                    numberOfLines={1}>
                                    {`$${formatPrice(token.price)}`}
                                  </Text>
                                  {isNumber(token.price_24h_change) && (
                                    <Text
                                      style={StyleSheet.compose(
                                        styles.percent,
                                        {
                                          ...(!token.is_core &&
                                          (token.usd_value || 0) > 0
                                            ? styles.exclude
                                            : {}),
                                          color: percentColor,
                                        },
                                      )}>
                                      {formatPercentage(
                                        Number(token.price_24h_change) || 0,
                                      )}
                                    </Text>
                                  )}
                                </View>
                              </View>
                            </View>
                          </View>
                          {needToTokenMarketInfo && (
                            <TouchableOpacity
                              accessibilityLabel={t(
                                'component.TokenSelector.contextMenu.viewDetail',
                              )}
                              hitSlop={8}
                              onPress={event => {
                                event.stopPropagation();
                                gotoTokenDetail({
                                  token,
                                  type,
                                  needToTokenMarketInfo,
                                  isCustomTestnetToken,
                                });
                              }}
                              style={styles.tokenDetailButton}>
                              <RcIconTokenDetailInfoCC
                                width={20}
                                height={20}
                                color={colors2024['neutral-secondary']}
                              />
                            </TouchableOpacity>
                          )}
                        </View>
                        {lightDisable && (
                          <View
                            style={[
                              styles.lightDisableBadge,
                              { marginBottom: 12 },
                            ]}>
                            <RcIconWarningCircleCC
                              width={20}
                              height={20}
                              color={colors2024['red-default']}
                              style={styles.lightDisableIcon}
                            />
                            <Text style={styles.lightDisableText}>
                              {disableSimpleReason ||
                                t(
                                  'component.TokenSelector.riskDetected.simpleExplanation',
                                )}
                            </Text>
                          </View>
                        )}
                        <TokenFavoriteTag token={token} />
                      </TouchableOpacity>
                    </TokenItemContextMenu>
                  </View>
                );
              }}
            </TokenSelectorTokenRow>
          );
        }
        default:
          return null;
      }
    },
    [
      isLoading,
      disableItemCheck,
      ownerAccountByAddress,
      chainSearchCtx.filterAccountItem,
      supportChainServerIdSet,
      debouncedQuery,
      needToTokenMarketInfo,
      selectTab,
      type,
      styles,
      isBridgeTo,
      colors2024,
      t,
      cexLogoById,
      disabledTips,
      confirmTokenSelection,
      shouldShowRenderProbe,
      testnetChainServerIdSet,
      tokenRowRenderRevision,
    ],
  );

  const inputNotActiveAndNoQuery = useMemo(() => {
    return !(query || isInputActive);
  }, [query, isInputActive]);

  const showFavoriteFilter = useMemo(() => {
    if (isInputActive) {
      return false;
    }
    return _showFavoriteFilter;
  }, [_showFavoriteFilter, isInputActive]);

  const showLpTokenSwitch = useMemo(() => {
    if (isInputActive) {
      return false;
    }
    return _showLpTokenSwitch;
  }, [_showLpTokenSwitch, isInputActive]);

  const { willShowChainFilter, willShowAccountFilter, willShowFilterRow } =
    useMemo(() => {
      const _willShowAccountFilter =
        !!displayAccountFilter &&
        !!filterAccount &&
        !isWatchOrSafeAccount(filterAccount);
      const _willShowChainFilter = !!chainItem && !hideChainFilter;
      const _willShowFavoriteFilter = !!showFavoriteFilter;
      const _willShowSendChainInfo = isSend && !showCustomNetworkChainPreview;
      const _willShowCustomNetworkChainPreview =
        isSend && showCustomNetworkChainPreview;
      const _willShowLpTokenSwitch = !!showLpTokenSwitch;

      return {
        willShowChainFilter: _willShowChainFilter,
        willShowAccountFilter: _willShowAccountFilter,
        willShowFilterRow:
          _willShowSendChainInfo ||
          _willShowCustomNetworkChainPreview ||
          _willShowAccountFilter ||
          _willShowChainFilter ||
          _willShowFavoriteFilter ||
          _willShowLpTokenSwitch,
      };
    }, [
      displayAccountFilter,
      filterAccount,
      chainItem,
      hideChainFilter,
      isSend,
      showCustomNetworkChainPreview,
      showFavoriteFilter,
      showLpTokenSwitch,
    ]);

  const top3Chains = useMemo(() => {
    if (!visible) {
      return [];
    }
    // 只有send场景需要
    if (type === 'send') {
      if (tokenRows?.length) {
        return getTop3Chains(
          tokenRows
            .map(row => tokenEntityResourceStore.getValue(row.tokenId))
            .filter((token): token is ITokenItem => !!token),
        );
      }
      return getTop3Chains(list);
    }
    return [];
  }, [list, tokenRows, type, visible]);

  return (
    <AppBottomSheetModal
      ref={tokenSelectorModalRef}
      snapPoints={[getDimensionsSnapshot('window').height - 120]}
      enableContentPanningGesture
      enableDismissOnClose={false}
      onDismiss={() => {
        isSheetMountedRef.current = false;
        onActivityVisibleChange(false);
        if (needsCancelRef.current) {
          needsCancelRef.current = false;
          blurSearchInput();
          resetSheetSearchState();
          onCancel();
        }
        onClosed?.();
      }}
      onChange={idx => {
        if (idx < 0) {
          // Backstop for closes that bypass toggleShowSheetModal.
          blurSearchInput();
          onActivityVisibleChange(false);
          if (needsCancelRef.current) {
            needsCancelRef.current = false;
            onCancel();
            onClosed?.();
          }
          return;
        }
        needsCancelRef.current = true;
        onActivityVisibleChange(true);
        onOpened?.();
      }}
      {...{
        containerStyle:
          !isInInitialRoute || swapToTokenDetail
            ? {
                zIndex: hiddenZIndex,
              }
            : {},
        style: {
          overflow: 'hidden',
          borderRadius: 32,
          borderCurve: 'continuous',
        },
        handleStyle: {
          backgroundColor: isLight
            ? colors2024['neutral-bg-0']
            : colors2024['neutral-bg-1'],
          paddingVertical: 18,
        },
        backgroundStyle: {
          backgroundColor: isLight
            ? colors2024['neutral-bg-0']
            : colors2024['neutral-bg-1'],
        },
      }}
      backdropComponent={renderBackdrop}>
      <AutoLockView
        style={[
          styles.container,
          {
            paddingBottom: androidBottomOffset,
          },
        ]}>
        <View style={[styles.titleArea, styles.internalBlock]}>
          <BottomSheetHandlableView>
            {/* <Text style={[styles.modalTitle, styles.modalMainTitle]}>
                {t('page.swap.select-token')}
              </Text> */}
            {showTestNetSwitch ? (
              <NetSwitchTabs
                value={selectTab}
                onTabChange={onTabChange}
                itemStyle={styles.netSwitchTabsItem}
                style={styles.netSwitchTabs}
              />
            ) : null}
          </BottomSheetHandlableView>

          <View style={[styles.searchInputContainer, { marginBottom: 8 }]}>
            <NextSearchBar
              onCancel={() => {
                setTimeout(() => {
                  clearSearchInput();
                  inputRef.current?.blur();
                }, 50);
              }}
              inputContainerStyle={{
                justifyContent: inputNotActiveAndNoQuery
                  ? 'center'
                  : 'flex-start',
              }}
              inputStyle={{
                flex: inputNotActiveAndNoQuery ? 0 : 1,
              }}
              style={styles.searchInputContainer}
              placeholder={
                searchPlaceholder ||
                t('component.TokenSelector.searchPlaceHolder2')
              }
              onChangeText={v => {
                handleQueryChange(v);
              }}
              placeholderTextColor={colors2024['neutral-secondary']}
              returnKeyType="done"
              onFocus={handleInputFocus}
              onBlur={handleInputBlur}
              ref={inputRef}
            />
            {/* for mask touch event in input to emit focus event */}
            {inputNotActiveAndNoQuery && (
              <TouchableOpacity
                style={[styles.absoluteContainer]}
                onPress={() => {
                  inputRef.current?.focus();
                }}
              />
            )}
          </View>
        </View>

        <View
          style={[
            styles.filterRow,
            styles.internalBlock,
            !willShowFilterRow && { display: 'none' },
          ]}>
          <View style={styles.leftFilters}>
            {isSend && showCustomNetworkChainPreview ? (
              <CustomNetworkChainPreview top3Chains={customNetworkTop3Chains} />
            ) : isSend ? (
              <InnerModalChainInfo
                account={filterAccount}
                chainEnum={chainItem?.enum}
                top3Chains={top3Chains}
                onChange={chain => {
                  onSearch({
                    ...chainSearchCtx,
                    chainServerId: chain
                      ? findChainByEnum(chain)?.serverId
                      : '',
                    chainItem: chain ? findChainByEnum(chain) : null,
                    keyword: query,
                  });
                  listRef.current?.scrollToOffset({
                    offset: 0,
                    animated: true,
                  });
                }}
              />
            ) : null}
            {willShowAccountFilter && (
              <AccountFilterItem
                filterAccount={filterAccount}
                onRemoveFilter={account => {
                  if (account && isSameAccount(account, filterAccount)) {
                    onSearch({
                      ...chainSearchCtx,
                      filterAccountItem: null,
                      chainServerId,
                      keyword: query,
                    });
                  }
                }}
              />
            )}

            {willShowChainFilter && (
              <View style={[styles.chainFiltersContainer]}>
                <ChainFilterItem
                  chainItem={chainItem}
                  hideChainText
                  onRemoveFilter={() => {
                    onRemoveChainFilter?.({
                      chainServerId,
                      chainItem,
                      filterAccountItem: null,
                    });
                    onSearch({
                      ...chainSearchCtx,
                      chainItem: null,
                      chainServerId: '',
                      keyword: query,
                    });
                    listRef.current?.scrollToOffset({
                      offset: 0,
                      animated: true,
                    });
                  }}
                />
              </View>
            )}
            {showFavoriteFilter && (
              <FavoriteFilterItem
                value={favoriteFilterValue}
                onChange={onFavoriteFilterChange || (() => {})}
              />
            )}
          </View>

          <View style={styles.rightFilters}>
            {showLpTokenSwitch && (
              <LpTokenSwitch
                isEnabled={isLpTokenEnabled}
                onValueChange={onLpTokenChange}
              />
            )}
          </View>
        </View>
        {(!isSwapTo || (query && !list.length)) && <>{customHeaderTitle}</>}
        <BottomSheetFlatList
          contentContainerStyle={styles.tokenListContent}
          keyboardShouldPersistTaps="handled"
          style={[styles.scrollView]}
          onScrollBeginDrag={() => Keyboard.dismiss()}
          windowSize={5}
          ref={listRef}
          data={dataList}
          showsVerticalScrollIndicator={false}
          keyExtractor={item => {
            if (item.type === 'unfold_token') {
              if (item.row) {
                return `${item.type}-${getTokenSelectIndexRowKey(item.row)}`;
              }
              if (item.data) {
                return `${item.type}-${item.data.owner_addr}-${item.data.chain}-${item.data.id}`;
              }
            }
            if (item.type === 'empty-assets') {
              return `empty-assets-${item.data}`;
            }
            return item.type;
          }}
          ListHeaderComponent={ListHeader}
          ListEmptyComponent={
            isLoading ? null : (
              <NotMatchedHolder
                style={{
                  height: 400,
                }}
                text={
                  isLpTokenEnabled
                    ? t('component.TokenSelector.placeholders.noLpTokens')
                    : t('component.TokenSelector.placeholders.noTokens')
                }
              />
            )
          }
          extraData={isLoading}
          initialNumToRender={10}
          maxToRenderPerBatch={10}
          onEndReachedThreshold={0.3}
          renderItem={renderItemRenderComponent}
        />
      </AutoLockView>
    </AppBottomSheetModal>
  );
};

const TokenSelectorSheetModalContent = React.memo(
  TokenSelectorSheetModalContentInner,
);

const TokenSelectorSheetModalInner = ({
  visible,
  onCancel,
  ...props
}: TokenSelectorSheetModalProps) => {
  const [activityVisible, setActivityVisible] = useState(visible);
  const activityVisibleRef = useRef(visible);

  const handleActivityVisibleChange = useCallback((nextVisible: boolean) => {
    activityVisibleRef.current = nextVisible;
    setActivityVisible(nextVisible);
  }, []);

  useLayoutEffect(() => {
    if (visible) {
      handleActivityVisibleChange(true);
    }
    // Controlled false is only close intent; keep consuming Android back until
    // the native sheet confirms closure through onChange/onDismiss.
  }, [handleActivityVisibleChange, visible]);

  const { onHardwareBackHandler } = useHandleBackPressClosable(
    useCallback(() => {
      const { shouldHandleAndroidBack } = getTokenSelectorActivityState({
        controlledVisible: visible,
        sheetVisible: activityVisibleRef.current,
      });
      if (shouldHandleAndroidBack) {
        onCancel();
      }
      return !shouldHandleAndroidBack;
    }, [onCancel, visible]),
  );
  useFocusEffect(onHardwareBackHandler);

  const { activityActive } = getTokenSelectorActivityState({
    controlledVisible: visible,
    sheetVisible: activityVisible,
  });

  return (
    <StoreActivityBoundary active={activityActive} label="token-selector-modal">
      <TokenSelectorSheetModalContent
        {...props}
        visible={visible}
        onCancel={onCancel}
        onActivityVisibleChange={handleActivityVisibleChange}
      />
    </StoreActivityBoundary>
  );
};

export const TokenSelectorSheetModal = React.memo(TokenSelectorSheetModalInner);

const getStyle = createGetStyles2024(({ colors2024, isLight }) => {
  const tokenItemBorderRadius = 16;

  return {
    arrow: {
      width: 10,
      height: 8,
    },
    tokenRowUsdValue: {
      textAlign: 'right',
      color: colors2024['neutral-title-1'],
      fontSize: 20,
      lineHeight: 24,
      fontWeight: '500',
      fontFamily: 'SF Pro Rounded',
    },
    tokenRowWrap: {
      height: 68,
      width: '100%',
      paddingHorizontal: 20,
      flexGrow: 1,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
    },
    tokenRowTokenWrap: {
      flexShrink: 1,
      flex: 1,
      minWidth: 0,
      flexDirection: 'row',
      //maxWidth: '70%',
    },
    tokenRowTokenInner: {
      flexShrink: 1,
      justifyContent: 'center',
    },
    tokenRowUsdValueWrap: {
      flexShrink: 0,
      justifyContent: 'flex-end',
      alignItems: 'flex-end',
    },
    tokenRowTokenInnerSmallToken: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
      backgroundColor: isLight
        ? colors2024['neutral-bg-1']
        : colors2024['neutral-bg-2'],
      height: 36,
      width: 100,
      justifyContent: 'center',
      borderRadius: 100,
      borderCurve: 'continuous',
      display: 'flex',
    },
    actionText: {
      fontSize: 16,
      fontWeight: '700',
      fontFamily: 'SF Pro Rounded',
      color: colors2024['neutral-body'],
    },
    container: {
      flex: 1,
    },

    avatarLogo: {
      borderWidth: 1.5,
      overflow: 'hidden',
      borderColor: isLight
        ? colors2024['neutral-bg-1']
        : colors2024['neutral-bg-2'],
    },
    tardeLevel: {
      borderRadius: 900,
      borderCurve: 'continuous',
      color: colors2024['green-default'],
      backgroundColor: colors2024['green-light-1'],
      paddingHorizontal: 6,
      paddingVertical: 1,
    },
    tardeLevelText: {
      color: colors2024['green-default'],
      fontSize: 12,
      fontWeight: '500',
      lineHeight: 16,
      fontFamily: 'SF Pro Rounded',
    },
    internalBlock: {
      paddingHorizontal: 16,
    },
    titleArea: {
      justifyContent: 'center',
    },
    modalTitle: {
      color: colors2024['neutral-title-1'],
      fontFamily: 'SF Pro Rounded',
      marginBottom: 12,
      paddingTop: ModalLayouts.titleTopOffset,
    },
    modalMainTitle: {
      fontSize: 20,
      fontWeight: '700',
      lineHeight: 24,
      textAlign: 'center',
      fontFamily: 'SF Pro Rounded',
    },

    searchInputContainer: {
      position: 'relative',
      borderRadius: 12,
      borderCurve: 'continuous',
      alignItems: 'center',
      overflow: 'hidden',
    },
    filterRowScrollView: {
      height: 34,
      maxHeight: 34,
      minHeight: 34,
      marginTop: 2,
      marginBottom: 4,
      overflow: 'visible',
    },

    filterRow: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
      height: 34,
      width: '100%',
      maxHeight: 34,
      minHeight: 34,
      marginTop: 6,
      marginBottom: 6,
      // ...makeDebugBorder(),
    },
    leftFilters: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
    },
    rightFilters: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
    },

    chainFiltersContainer: {
      flexDirection: 'row',
    },

    scrollView: {
      flexShrink: 1,
      // borderColor: colors2024['neutral-line'],
      // borderWidth: 1,
      // marginHorizontal: 12,
      // borderRadius: 24,
      // paddingHorizontal: 16,
    },
    tokenListContent: {
      paddingBottom: 30,
    },
    noTopBorder: {
      borderTopWidth: 0,
      borderTopLeftRadius: 0,
      borderTopRightRadius: 0,
    },
    tokenItemOuter: {
      flexDirection: 'column',
      position: 'relative',
      overflow: 'hidden',
      backgroundColor: isLight
        ? colord(colors2024['neutral-bg-1']).alpha(0.9).toRgbString()
        : colors2024['neutral-bg-2'],
      borderRadius: tokenItemBorderRadius,
      borderCurve: 'continuous',
    },
    tokenItemOuterInnerBorder: {
      position: 'absolute',
      top: 0,
      right: 0,
      bottom: 0,
      left: 0,
      borderRadius: tokenItemBorderRadius,
      borderCurve: 'continuous',
      borderWidth: 1,
      borderColor: isLight
        ? colors2024['neutral-bg-1']
        : colors2024['neutral-bg-5'],
    },
    tokenSelectorExternalTokenRow: {
      backgroundColor: 'transparent',
      borderRadius: 0,
      overflow: 'visible',
    },
    tokenItem: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
      height: ITEM_HEIGHT,
      paddingHorizontal: 12,
      gap: 12,
      // ...makeDebugBorder(),
      // // leave here for debug
      // borderWidth: 1,
      // borderColor: 'blue',
    },
    scamHeader: {
      marginHorizontal: 12,
      height: ITEM_HEIGHT,
      marginTop: 8,
      width: 'auto',
    },
    tips: {
      width: 14,
      height: 14,
    },
    tokenItemDisabled: {
      opacity: 0.5,
      ...makeDevOnlyStyle({
        opacity: 0.7,
      }),
    },
    tokenLeft: {
      flexDirection: 'row',
      alignItems: 'center',
      flexShrink: 0,
    },
    tokenLeftLoaded: {
      flexWrap: 'nowrap',
    },
    tokenCenter: {
      flex: 1,
      minWidth: 0,
      flexShrink: 1,
      flexDirection: 'column',
      alignItems: 'center',
      justifyContent: 'space-between',
    },
    tokenDetailButton: {
      width: 20,
      height: 20,
      flexShrink: 0,
    },
    tokenCenterFloor: {
      flexDirection: 'row',
      width: '100%',
      gap: 4,
      justifyContent: 'space-between',
    },
    tokenCenterFloor1: {
      // ...makeDebugBorder('green'),
    },
    tokenCenterFloor2: {
      // ...makeDebugBorder('yellow'),
      marginTop: 4,
    },
    tokenRight: {
      flexDirection: 'row',
      justifyContent: 'center',
      alignItems: 'center',
      flexShrink: 0,
    },
    tokenAvatarCol: {
      flexShrink: 0,
    },
    tokenInfoColSecondaryGrow: {
      width: '100%',
      flexShrink: 1,
      // ...makeDebugBorder('red')
    },
    tokenInfoColPrimaryShrink: {
      flexShrink: 0,
      // ...makeDebugBorder('yellow')
    },
    tokenInfoColLeftFlex: {
      flexShrink: 1,
      flex: 1,
      minWidth: 0,
    },
    tokenInfoColRightFixed: {
      flexShrink: 0,
      flexGrow: 0,
    },
    tokenInfoCol: {
      flexDirection: 'column',
      alignItems: 'flex-start',
      justifyContent: 'center',
    },
    tokenNameBox: {
      flexDirection: 'row',
      alignItems: 'center',
      overflow: 'hidden',
      // ...makeDebugBorder(),
    },
    tokenName: {
      flexShrink: 1,
      marginRight: 8,
      color: colors2024['neutral-title-1'],
      fontSize: 16,
      justifyContent: 'center',
      fontWeight: '700',
      lineHeight: 20,
      fontFamily: 'SF Pro Rounded',
    },
    lpTokenIconContainer: {
      marginLeft: 0,
      flexShrink: 0,
      justifyContent: 'flex-start',
    },
    exchangeLogosContainer: {
      maxWidth: '100%',
      flexShrink: 1,
    },
    tokenPrice: {
      color: colors2024['neutral-secondary'],
      fontSize: 13,
      fontWeight: '500',
      lineHeight: 18,
      fontFamily: 'SF Pro Rounded',
    },
    exclude: {
      color: colors2024['neutral-info'],
    },
    percent: {
      textAlign: 'right',
      fontSize: 13,
      fontWeight: '500',
      lineHeight: 18,
      fontFamily: 'SF Pro Rounded',
    },
    searchBar: {
      flex: 1,
    },
    tokenInfoColRight: {
      alignItems: 'flex-end',
      textAlign: 'right',
    },
    priceInfo: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'flex-end',
      gap: 2,
    },
    tokenHeaderAmount: {
      color: colors2024['neutral-secondary'],
      fontSize: 13,
      fontWeight: '500',
      lineHeight: 18,
      textAlign: 'left',
      width: '100%',
      maxWidth: 200,
      fontFamily: 'SF Pro Rounded',
    },
    textSecondary: {
      color: colors2024['neutral-secondary'],
    },
    isSelected: {
      backgroundColor: colors2024['brand-light-1'],
      marginHorizontal: 12,
      borderRadius: 12,
      borderCurve: 'continuous',
    },
    tokenHeaderNetworth: {
      color: colors2024['neutral-title-1'],
      fontSize: 18,
      fontWeight: '500',
      lineHeight: 22,
      textAlign: 'right',
      fontFamily: 'SF Pro Rounded',
    },

    searchIconWrapperStyle: {
      paddingLeft: 0,
    },
    inputStyle: {
      fontFamily: 'SF Pro Rounded',
      lineHeight: 22,
      fontSize: 17,
      color: colors2024['neutral-title-1'],
    },
    modalNextButtonText: {
      fontFamily: 'SF Pro Rounded',
      fontSize: 20,
      fontWeight: '700',
      lineHeight: 24,
      textAlign: 'center',
      color: colors2024['neutral-InvertHighlight'],
      backgroundColor: colors2024['brand-default'],
    },
    netSwitchTabs: {
      marginBottom: 16,
      paddingHorizontal: 32,
    },
    netSwitchTabsItem: {
      height: 32,
      borderRadius: 16,
      borderCurve: 'continuous',
    },
    absoluteContainer: {
      position: 'absolute',
      top: 0,
      left: 0,
      right: 0,
      bottom: 0,
      zIndex: 1,
    },
    favorite: {
      marginLeft: 8,
    },
    rightSlot: {
      marginLeft: 8,
    },
    lightDisableBadge: {
      backgroundColor: colors2024['red-light-1'],
      paddingHorizontal: 16,
      paddingVertical: 4,
      borderRadius: 0,
      width: '100%',
      marginTop: 0,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 4,
      flex: 1,
      minHeight: 32,
      marginBottom: 0,
    },
    favoriteTag: {
      position: 'absolute',
      right: 0,
      top: 0,
    },
    lightDisableIcon: {},
    lightDisableText: {
      color: colors2024['red-default'],
      fontFamily: 'SF Pro Rounded',
      fontSize: 14,
      fontStyle: 'normal',
      fontWeight: 400,
      lineHeight: 18,
    },
  };
});

function LoadingItem() {
  const { styles } = useTheme2024({ getStyle });
  return (
    <View style={[styles.tokenItem, { marginTop: 8, marginHorizontal: 12 }]}>
      <View style={styles.tokenLeft}>
        <Skeleton circle width={36} height={36} />

        <View style={[styles.tokenInfoCol, { marginLeft: 12, gap: 8 }]}>
          <Skeleton width={34} height={20} />

          <Skeleton width={70} height={20} />
        </View>
      </View>
      <View style={[styles.tokenInfoCol, styles.tokenInfoColRight, { gap: 8 }]}>
        <Skeleton width={70} height={18} />
        <Skeleton width={34} height={18} />
      </View>
    </View>
  );
}
