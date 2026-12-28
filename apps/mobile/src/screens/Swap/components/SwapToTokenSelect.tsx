import React, {
  useState,
  useEffect,
  useCallback,
  useMemo,
  useImperativeHandle,
  useLayoutEffect,
  useRef,
  type Ref,
} from 'react';
import { View, TouchableOpacity } from 'react-native';
import { trigger } from 'react-native-haptic-feedback';
import type { TokenItem } from '@rabby-wallet/rabby-api/dist/types';
import {
  DeferredTokenSelectorSheetModal,
  type TokenSelectorSheetModal,
} from '@/components/Token';
import { useTokenSelectorModalVisible } from '@/components/Token/TokenSelectorSheetModal';
import {
  getTokenSymbol,
  scamTokenFilter,
  tokenItemToITokenItem,
} from '@/utils/token';
import { openapi } from '@/core/request';
import { useTranslation } from 'react-i18next';
import { RcIconSwapBottomArrow } from '@/assets/icons/swap';
import { createGetStyles2024 } from '@/utils/styles';
import { useTheme2024 } from '@/hooks/theme';
import { AssetAvatar } from '@/components';
import { ellipsisOverflowedText } from '@/utils/text';
import type { Account } from '@/core/startupServices/preference';
import { useDebouncedSearchKeyword } from '@/hooks/common/delayLikeValue';
import { useLongPressTokenAtom } from '../hooks';
import { useMemoizedFn, useUnmount } from 'ahooks';
import { useUserTokenSettings } from '@/hooks/useTokenSettings';
import type { FavoriteFilterType } from '@/components/Token/FavoriteFilterItem';
import type { ITokenItem } from '@/store/tokens';
import { TokenItemEntity } from '@/databases/entities/tokenitem';
import { useFavoriteTokens } from '@/components/Token/hooks/favorite';
import {
  makeTokenListRequestKey,
  useTokenListAsyncResource,
} from '@/components/Token/hooks/useTokenListAsyncResource';
import { isAddress } from 'viem';
import { Text } from '@/components/Typography';
import { StoreActivityBoundary } from '@/hooks/storeActivity/StoreActivityBoundary';
import { useRegressionScenarioComponentAction } from '@/devtools/regressionScenarios/react';

type SwapToTokenSelectProps = {
  token?: TokenItem;
  onTokenChange(token: TokenItem): void;
  accountInScreen?: Account | null;
  chainId: string;
  searchPlaceholder?: string;
  ref?: Ref<TokenSelectInst>;
};

type QueryConditions = {
  keyword: string;
  account?: Account | null;
  chainServerId: string;
};
export type TokenSelectInst = {
  openTokenModal: (conds?: Partial<QueryConditions>) => void;
};

const EMPTY_UNSHIFT_LIST: NonNullable<
  React.ComponentProps<typeof TokenSelectorSheetModal>['unshiftList']
> = [];

type SwapToTokenSelectModalHostInst = {
  openFromTrigger: () => void;
  openTokenModal: TokenSelectInst['openTokenModal'];
};

type SwapToTokenSelectModalHostProps = Omit<
  SwapToTokenSelectProps,
  'ref' | 'token'
> & {
  isSelectorOpen: boolean;
  onActivityActiveChange: (active: boolean) => void;
  ref?: Ref<SwapToTokenSelectModalHostInst>;
};

const SwapToTokenSelectModalHostInner = ({
  onTokenChange,
  accountInScreen,
  chainId,
  searchPlaceholder,
  isSelectorOpen,
  onActivityActiveChange,
  ref,
}: SwapToTokenSelectModalHostProps) => {
  const [_queryConds, setQueryConds] = useState<QueryConditions>({
    keyword: '',
    account: accountInScreen,
    chainServerId: chainId,
  });

  const [_favoriteFilterValue, setFavoriteFilterValue] =
    useState<FavoriteFilterType>('all');

  const debouncedKeyword = useDebouncedSearchKeyword(_queryConds.keyword, 250);
  const queryConds = useMemo(
    () => ({
      ..._queryConds,
      keyword: debouncedKeyword,
    }),
    [_queryConds, debouncedKeyword],
  );
  const currentAccount = queryConds.account;
  const hasSearchKeyword = useMemo(
    () => queryConds.keyword.trim().length > 0,
    [queryConds.keyword],
  );

  const favoriteFilterValue = useMemo(() => {
    if (hasSearchKeyword) {
      return 'all';
    }
    return _favoriteFilterValue;
  }, [_favoriteFilterValue, hasSearchKeyword]);

  const {
    visible: tokenSelectorVisible,
    tokenSelectorModalRef,
    setTokenSelectorVisible,
    clearPendingTimers: clearPendingVisibleTimers,
  } = useTokenSelectorModalVisible({
    onVisibleChanged: onActivityActiveChange,
  });

  const currentAddress = currentAccount?.address;
  const tokenListRequestKey = useMemo(
    () =>
      makeTokenListRequestKey([
        currentAddress,
        queryConds.chainServerId,
        queryConds.keyword,
      ]),
    [currentAddress, queryConds.chainServerId, queryConds.keyword],
  );
  const loadSwapTokenList = useCallback(async () => {
    if (!currentAddress) {
      return [];
    }
    const trimmedKeyword = queryConds.keyword.trim();
    if (trimmedKeyword) {
      const _list = await openapi.searchTokensV2({
        q: trimmedKeyword,
        chain_id: queryConds.chainServerId || '',
      });
      const list = isAddress(trimmedKeyword, { strict: false })
        ? _list
        : _list.filter(scamTokenFilter);
      let localAmounts: Array<{
        chain: string;
        tokenId: string;
        amount: number;
      }> = [];
      if (list.length > 0) {
        const tokenList = list.map(t => ({
          chain: t.chain,
          tokenId: t.id,
        }));
        try {
          localAmounts = await TokenItemEntity.getTokenListAmount({
            owner_addr: [currentAddress],
            tokenList,
          });
        } catch (error) {
          console.error('Failed to get local token amounts:', error);
        }
      }

      const amountMap = new Map<string, number>();
      localAmounts.forEach(item => {
        const key = `${item.chain}-${item.tokenId}`;
        amountMap.set(key, item.amount);
      });
      return list.map(item =>
        tokenItemToITokenItem(
          {
            ...item,
            amount: amountMap.get(`${item.chain}-${item.id}`) || 0,
          },
          '',
        ),
      );
    }
    const list = await openapi.getSwapTokenList(
      currentAddress,
      queryConds.chainServerId ? queryConds.chainServerId : undefined,
    );
    return list.map(item => tokenItemToITokenItem(item, ''));
  }, [currentAddress, queryConds.chainServerId, queryConds.keyword]);
  const {
    data: swapTokenList,
    isLoading: swapTokenListLoading,
    isSettled: isSwapTokenListSettled,
  } = useTokenListAsyncResource({
    enabled: Boolean(currentAddress && isSelectorOpen && tokenSelectorVisible),
    requestKey: tokenListRequestKey,
    load: loadSwapTokenList,
  });

  const { userTokenSettings, fetchUserTokenSettings } = useUserTokenSettings();
  const pinedQueue = useMemo(
    () => userTokenSettings.pinedQueue,
    [userTokenSettings.pinedQueue],
  );

  const availableToken = useMemo(() => {
    const _tokens = queryConds.chainServerId
      ? swapTokenList?.filter(t => t.chain === queryConds.chainServerId)
      : swapTokenList;
    return _tokens;
  }, [queryConds.chainServerId, swapTokenList]);

  const { data: favoriteTokens, loading: favoriteTokensLoading } =
    useFavoriteTokens({
      focus: favoriteFilterValue === 'favorite',
      address: currentAddress,
      chainId,
      pinnedTokens: pinedQueue,
    });

  const isListLoading = useMemo(() => {
    return favoriteFilterValue === 'favorite'
      ? favoriteTokensLoading
      : Boolean(currentAddress) &&
          (swapTokenListLoading || !isSwapTokenListSettled);
  }, [
    currentAddress,
    favoriteFilterValue,
    favoriteTokensLoading,
    isSwapTokenListSettled,
    swapTokenListLoading,
  ]);

  const handleSearchTokens = useCallback<
    React.ComponentProps<typeof TokenSelectorSheetModal>['onSearch']
  >(
    async ctx => {
      setQueryConds(prev => ({
        ...prev,
        ...(typeof ctx === 'string'
          ? { keyword: ctx }
          : {
              account: ctx.filterAccountItem ?? null,
              keyword: ctx.keyword,
              chainServerId: ctx.chainServerId ?? prev.chainServerId,
            }),
      }));
    },
    [setQueryConds],
  );

  const handleCurrentTokenChange = useCallback<
    React.ComponentProps<typeof TokenSelectorSheetModal>['onConfirm']
  >(
    t => {
      onTokenChange(t);
      // Close the modal without triggering state update
      // The state update will be handled by handleTokenSelectorClose (via onCancel)
      // when the modal finishes closing, which avoids a race condition
      onActivityActiveChange(false);
      setTokenSelectorVisible(false, { noTriggerRerender: true });
    },
    [onActivityActiveChange, onTokenChange, setTokenSelectorVisible],
  );

  const closeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const clearPendingCloseTimer = useCallback(() => {
    if (closeTimerRef.current !== null) {
      clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
  }, []);
  useEffect(() => clearPendingCloseTimer, [clearPendingCloseTimer]);

  const handleTokenSelectorClose = useCallback(() => {
    clearPendingCloseTimer();
    clearPendingVisibleTimers?.();
    onActivityActiveChange(false);
    //FIXME: snap to close will retrigger render
    closeTimerRef.current = setTimeout(() => {
      closeTimerRef.current = null;
      setTokenSelectorVisible(false);
    }, 0);
  }, [
    clearPendingCloseTimer,
    clearPendingVisibleTimers,
    onActivityActiveChange,
    setTokenSelectorVisible,
  ]);

  const resetQueryConds = useCallback(() => {
    setQueryConds(prev => ({
      ...prev,
      chainServerId: chainId,
      account: accountInScreen,
    }));
  }, [chainId, accountInScreen]);

  const handleSelectToken = useCallback(() => {
    // if (allTokenItems.length > 0) {
    //   setUpdateNonce(prev => prev + 1);
    // }

    clearPendingCloseTimer();
    resetQueryConds();
    onActivityActiveChange(true);
    setTokenSelectorVisible(true);
  }, [
    clearPendingCloseTimer,
    onActivityActiveChange,
    resetQueryConds,
    setTokenSelectorVisible,
  ]);

  useImperativeHandle(
    ref,
    () => ({
      openFromTrigger: handleSelectToken,
      openTokenModal: conds => {
        clearPendingCloseTimer();
        setQueryConds(prev => ({ ...prev, ...conds }));
        onActivityActiveChange(true);
        setTokenSelectorVisible(true, { noTriggerRerender: false });
      },
    }),
    [
      clearPendingCloseTimer,
      handleSelectToken,
      onActivityActiveChange,
      setTokenSelectorVisible,
    ],
  );

  useRegressionScenarioComponentAction(
    'token-selector.swapTo.open',
    handleSelectToken,
  );
  useRegressionScenarioComponentAction(
    'token-selector.swapTo.close',
    handleTokenSelectorClose,
  );

  useEffect(() => {
    setQueryConds(prev => ({ ...prev, chainServerId: chainId }));
  }, [chainId]);

  useLayoutEffect(() => {
    setQueryConds(prev => ({ ...prev, account: accountInScreen }));
  }, [accountInScreen]);

  useEffect(() => {
    if (tokenSelectorVisible && currentAccount?.address) {
      fetchUserTokenSettings();
    }
  }, [currentAccount?.address, fetchUserTokenSettings, tokenSelectorVisible]);

  const list = useMemo(() => {
    let filteredTokens = availableToken || [];

    if (favoriteFilterValue === 'favorite') {
      return favoriteTokens.map(e => ({
        ...e,
        isPin: true,
      }));
    }

    const tokensWithPinStatus = filteredTokens?.map(e => ({
      ...e,
      isPin: pinedQueue?.some(x => x.chainId === e.chain && x.tokenId === e.id),
    })) as ITokenItem[];

    return tokensWithPinStatus;
  }, [availableToken, favoriteFilterValue, favoriteTokens, pinedQueue]);

  return (
    <DeferredTokenSelectorSheetModal
      searchPlaceholder={searchPlaceholder}
      ref={tokenSelectorModalRef}
      visible={tokenSelectorVisible}
      unshiftList={EMPTY_UNSHIFT_LIST}
      list={list}
      onConfirm={handleCurrentTokenChange}
      onCancel={handleTokenSelectorClose}
      onSearch={handleSearchTokens}
      isLoading={isListLoading}
      showFavoriteFilter={!hasSearchKeyword}
      favoriteFilterValue={favoriteFilterValue}
      onFavoriteFilterChange={setFavoriteFilterValue}
      type="swapTo"
      filterAccount={queryConds.account}
      chainServerId={queryConds.chainServerId}
      disabledTips={'Not supported'}
      hideChainFilter={true}
      showTestNetSwitch={false}
    />
  );
};

const SwapToTokenSelectModalHost = React.memo(SwapToTokenSelectModalHostInner);

const SwapToTokenSelectInner = ({
  token,
  onTokenChange,
  accountInScreen,
  chainId,
  searchPlaceholder,
  ref,
}: SwapToTokenSelectProps) => {
  const { t } = useTranslation();
  const { styles } = useTheme2024({ getStyle });
  const [, setLongPressToken] = useLongPressTokenAtom();
  const [isModalActivityActive, setIsModalActivityActive] = useState(false);
  const modalHostRef = useRef<SwapToTokenSelectModalHostInst>(null);

  const handleActivityActiveChange = useCallback((active: boolean) => {
    setIsModalActivityActive(prev => (prev === active ? prev : active));
  }, []);

  const handlePressSelectToken = useCallback(() => {
    setIsModalActivityActive(true);
    modalHostRef.current?.openFromTrigger();
  }, []);

  useImperativeHandle(
    ref,
    () => ({
      openTokenModal: conds => {
        setIsModalActivityActive(true);
        modalHostRef.current?.openTokenModal(conds);
      },
    }),
    [],
  );

  const handleTokenChange = useMemoizedFn(async (tokenItem?: TokenItem) => {
    if (!tokenItem || !tokenItem.id) {
      return;
    }
    const res = await openapi.getTokenEntity(tokenItem.id, tokenItem.chain);
    setLongPressToken(prev => ({
      ...prev,
      tokenEntity: {
        ...tokenItem,
        identity: res,
      },
    }));
  });

  const tokenPressRef = useRef<typeof TouchableOpacity & View>(null);
  const handleLongPressToken = useCallback(() => {
    if (!token) {
      return;
    }
    trigger('impactLight', {
      enableVibrateFallback: true,
      ignoreAndroidSystemSettings: false,
    });
    handleTokenChange(token);
    tokenPressRef.current?.measureInWindow((x, y) => {
      tokenPressRef.current?.measure((_, __, ___, height) => {
        setLongPressToken(prev => ({
          ...prev,
          visible: true,
          tokenItem: token || null,
          position: { x, y, height },
        }));
      });
    });
  }, [handleTokenChange, setLongPressToken, token]);

  useUnmount(() => {
    setLongPressToken({
      visible: false,
      tokenItem: null,
      position: { x: 0, y: 0, height: 0 },
      tokenEntity: null,
    });
  });

  return (
    <>
      <TouchableOpacity
        onPress={handlePressSelectToken}
        onLongPress={handleLongPressToken}
        ref={tokenPressRef}>
        <View style={styles.wrapper}>
          {token ? (
            <>
              <View style={styles.token}>
                <AssetAvatar
                  size={26}
                  chain={token.chain}
                  logo={token.logo_url}
                  chainSize={0}
                />
                <Text numberOfLines={1} style={styles.tokenSymbol}>
                  {ellipsisOverflowedText(getTokenSymbol(token), 5)}
                </Text>
              </View>
              <RcIconSwapBottomArrow />
            </>
          ) : (
            <View style={styles.token}>
              <Text style={styles.selectText}>{t('page.bridge.Select')}</Text>
              <RcIconSwapBottomArrow />
            </View>
          )}
        </View>
      </TouchableOpacity>

      <StoreActivityBoundary
        active={isModalActivityActive}
        label="swap-to-token-select">
        <SwapToTokenSelectModalHost
          ref={modalHostRef}
          isSelectorOpen={isModalActivityActive}
          onActivityActiveChange={handleActivityActiveChange}
          onTokenChange={onTokenChange}
          accountInScreen={accountInScreen}
          chainId={chainId}
          searchPlaceholder={searchPlaceholder}
        />
      </StoreActivityBoundary>
    </>
  );
};

const SwapToTokenSelect = React.memo(SwapToTokenSelectInner);
const getStyle = createGetStyles2024(({ colors2024 }) => ({
  wrapper: {
    borderRadius: 100,
    borderCurve: 'continuous',
    // TODO: backgroundColor: colors2024['neutral-card-2'],
    backgroundColor: colors2024['neutral-line'],
    // backgroundColor: colors2024['neutral-bg-2'],

    // paddingLeft: 16,
    // paddingRight: 12,
    padding: 4,
    height: 34,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  token: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 8,
  },
  tokenSymbol: {
    lineHeight: 20,
    fontSize: 16,
    fontWeight: '700',
    fontFamily: 'SF Pro Rounded',
    color: colors2024['neutral-title-1'],
  },
  selectText: {
    paddingLeft: 12,
    fontSize: 16,
    lineHeight: 20,
    fontWeight: '700',
    fontFamily: 'SF Pro Rounded',
    color: colors2024['neutral-title-1'],
  },
}));

export default SwapToTokenSelect;
