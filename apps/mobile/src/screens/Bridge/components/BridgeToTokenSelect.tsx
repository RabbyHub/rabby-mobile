import React, {
  useState,
  useEffect,
  useMemo,
  useRef,
  useCallback,
  useImperativeHandle,
  type Ref,
} from 'react';
import { View, TouchableOpacity } from 'react-native';
import { uniqBy } from 'lodash';
import { TokenItem } from '@rabby-wallet/rabby-api/dist/types';
import { DeferredTokenSelectorSheetModal } from '@/components/Token';
import { getTokenSymbol, tokenItemToITokenItem } from '@/utils/token';
import { openapi } from '@/core/request';
import { useTranslation } from 'react-i18next';
import { RcIconSwapBottomArrow } from '@/assets/icons/swap';
import { createGetStyles2024 } from '@/utils/styles';
import { useTheme2024 } from '@/hooks/theme';
import { AssetAvatar } from '@/components';
import { useBridgeSupportedChains } from '../hooks';
import { ellipsisOverflowedText } from '@/utils/text';
import { useMemoizedFn, useUnmount } from 'ahooks';
import { useLongPressTokenAtom } from '@/screens/Swap/hooks';
import { trigger } from 'react-native-haptic-feedback';
import { useSceneAccountInfo } from '@/hooks/accountsSwitcher';
import { FavoriteFilterType } from '@/components/Token/FavoriteFilterItem';
import { useUserTokenSettings } from '@/hooks/useTokenSettings';
import { useTokenSelectorModalVisible } from '@/components/Token/TokenSelectorSheetModal';
import { useFavoriteTokens } from '@/components/Token/hooks/favorite';
import {
  makeTokenListRequestKey,
  useTokenListAsyncResource,
} from '@/components/Token/hooks/useTokenListAsyncResource';
import { useDebouncedValue } from '@/hooks/common/delayLikeValue';
import { Text } from '@/components/Typography';
import { StoreActivityBoundary } from '@/hooks/storeActivity/StoreActivityBoundary';
import { useRegressionScenarioComponentAction } from '@/devtools/regressionScenarios/react';
import { useDeferredSceneReady } from '@/screens/SwapBridge/hooks/useDeferredSceneReady';

interface BridgeToTokenSelectProps {
  token?: TokenItem;
  onTokenChange(token: TokenItem): void;
  chainId: string;
  excludeTokens?: TokenItem['id'][];
  placeholder?: string;
  fromChainId?: string;
  fromTokenId?: string;
  address?: string;
  sceneActive?: boolean;
}
const defaultExcludeTokens: TokenItem['id'][] = [];

type BridgeToTokenSelectModalHostInst = {
  openFromTrigger: () => void;
};

type BridgeToTokenSelectModalHostProps = BridgeToTokenSelectProps & {
  onActivityActiveChange: (active: boolean) => void;
  ref?: Ref<BridgeToTokenSelectModalHostInst>;
};

const BridgeToTokenSelectModalHostInner = ({
  fromChainId,
  fromTokenId,
  token,
  onTokenChange,
  chainId,
  excludeTokens = defaultExcludeTokens,
  placeholder,
  address,
  sceneActive = true,
  onActivityActiveChange,
  ref,
}: BridgeToTokenSelectModalHostProps) => {
  const [_queryConds, setQueryConds] = useState({
    keyword: '',
  });
  const debouncedKeyword = useDebouncedValue(_queryConds.keyword, 250);
  const queryConds = useMemo(
    () => ({
      ..._queryConds,
      keyword: _queryConds.keyword.trim() ? debouncedKeyword.trim() : '',
    }),
    [_queryConds, debouncedKeyword],
  );

  const bridgeSupportedChains = useBridgeSupportedChains();
  const {
    visible: tokenSelectorVisible,
    tokenSelectorModalRef,
    setTokenSelectorVisible,
  } = useTokenSelectorModalVisible({
    onVisibleChanged: onActivityActiveChange,
  });
  // 仅当前激活页避开入场动画后再静默预拉收币列表，后台预热页不拉取
  const isDeferredPreloadReady = useDeferredSceneReady(sceneActive);

  const { finalSceneCurrentAccount: currentAccount } = useSceneAccountInfo({
    forScene: 'MakeTransactionAbout',
  });
  const [_favoriteFilterValue, setFavoriteFilterValue] =
    useState<FavoriteFilterType>('all');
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

  const handleCurrentTokenChange = useCallback(
    (nextToken: TokenItem) => {
      onTokenChange(nextToken);
      // Close the modal without triggering state update
      // The state update will be handled by handleTokenSelectorClose (via onCancel)
      // when the modal finishes closing, which avoids a race condition
      onActivityActiveChange(false);
      setTokenSelectorVisible(false, { noTriggerRerender: true });
    },
    [onActivityActiveChange, onTokenChange, setTokenSelectorVisible],
  );

  const { userTokenSettings, fetchUserTokenSettings } = useUserTokenSettings();
  const pinedQueue = useMemo(
    () => userTokenSettings.pinedQueue,
    [userTokenSettings.pinedQueue],
  );

  const [retryNonce, setRetryNonce] = useState(0);

  useEffect(() => {
    if (tokenSelectorVisible && currentAccount?.address) {
      fetchUserTokenSettings();
    }
  }, [currentAccount?.address, fetchUserTokenSettings, tokenSelectorVisible]);

  const tokenListRequestKey = useMemo(
    () =>
      makeTokenListRequestKey([
        fromChainId,
        fromTokenId,
        chainId,
        queryConds.keyword,
        address,
        String(retryNonce),
      ]),
    [
      address,
      chainId,
      fromChainId,
      fromTokenId,
      queryConds.keyword,
      retryNonce,
    ],
  );
  const loadTokenList = useCallback(async () => {
    if (!fromChainId || !chainId) {
      return [];
    }

    const list = await openapi.getBridgeToTokenList({
      from_chain_id: fromChainId,
      from_token_id: fromTokenId,
      to_chain_id: chainId,
      q: queryConds.keyword.trim(),
      user_addr: address,
    });
    return list?.token_list || [];
  }, [address, chainId, fromChainId, fromTokenId, queryConds.keyword]);
  const {
    data: tokenList,
    isLoading: tokenListLoading,
    isSettled: isTokenListSettled,
    status: tokenListStatus,
  } = useTokenListAsyncResource({
    enabled: Boolean(
      fromChainId &&
        chainId &&
        (tokenSelectorVisible || isDeferredPreloadReady),
    ),
    requestKey: tokenListRequestKey,
    load: loadTokenList,
  });

  const { data: favoriteTokens, loading: favoriteTokensLoading } =
    useFavoriteTokens({
      focus: favoriteFilterValue === 'favorite',
      address,
      chainId,
      pinnedTokens: pinedQueue,
    });

  const displayTokenList = useMemo(() => {
    return uniqBy(
      (favoriteFilterValue === 'favorite'
        ? favoriteTokens
        : tokenList || []
      ).map(item => tokenItemToITokenItem(item, '')),
      item => {
        return `${item.chain}-${item.id}`;
      },
    )
      .map(e => ({
        ...e,
        isPin: pinedQueue?.some(
          x => x.chainId === e.chain && x.tokenId === e.id,
        ),
      }))
      .filter(e => !excludeTokens.includes(e.id));
  }, [
    favoriteFilterValue,
    favoriteTokens,
    tokenList,
    pinedQueue,
    excludeTokens,
  ]);

  const isListLoading = useMemo(() => {
    return favoriteFilterValue === 'favorite'
      ? favoriteTokensLoading
      : Boolean(fromChainId && chainId) &&
          (tokenListLoading || !isTokenListSettled);
  }, [
    chainId,
    favoriteFilterValue,
    favoriteTokensLoading,
    fromChainId,
    isTokenListSettled,
    tokenListLoading,
  ]);

  const handleSearchTokens = React.useCallback(async keyword => {
    setQueryConds({
      keyword,
    });
  }, []);

  const handleTokenSelectorClose = useCallback(() => {
    onActivityActiveChange(false);
    setTokenSelectorVisible(false);
  }, [onActivityActiveChange, setTokenSelectorVisible]);

  const handleSelectToken = useCallback(() => {
    // 预加载失败时，用户再次点开主动触发一次重试；成功时直接复用缓存结果
    if (tokenListStatus === 'error') {
      setRetryNonce(prev => prev + 1);
    }
    onActivityActiveChange(true);
    setTokenSelectorVisible(true);
  }, [onActivityActiveChange, setTokenSelectorVisible, tokenListStatus]);

  useImperativeHandle(
    ref,
    () => ({
      openFromTrigger: handleSelectToken,
    }),
    [handleSelectToken],
  );

  useRegressionScenarioComponentAction(
    'token-selector.bridgeTo.open',
    handleSelectToken,
  );
  useRegressionScenarioComponentAction(
    'token-selector.bridgeTo.close',
    handleTokenSelectorClose,
  );

  return (
    <DeferredTokenSelectorSheetModal
      ref={tokenSelectorModalRef}
      visible={tokenSelectorVisible}
      list={displayTokenList}
      onConfirm={handleCurrentTokenChange}
      onCancel={handleTokenSelectorClose}
      onSearch={handleSearchTokens}
      isLoading={isListLoading}
      displayAccountFilter={false}
      disableSort
      // filterAccount={account}
      hideChainFilter={true}
      showFavoriteFilter={!hasSearchKeyword}
      favoriteFilterValue={favoriteFilterValue}
      onFavoriteFilterChange={setFavoriteFilterValue}
      selectToken={token}
      headerTitle={null}
      type={'bridgeTo'}
      placeholder={placeholder}
      chainServerId={chainId}
      disabledTips={'Not supported'}
      supportChains={bridgeSupportedChains}
    />
  );
};

const BridgeToTokenSelectModalHost = React.memo(
  BridgeToTokenSelectModalHostInner,
);

const BridgeToTokenSelectInner = ({
  fromChainId,
  fromTokenId,
  token,
  onTokenChange,
  chainId,
  excludeTokens = defaultExcludeTokens,
  placeholder,
  address,
  sceneActive = true,
}: BridgeToTokenSelectProps) => {
  const { t } = useTranslation();
  const { styles } = useTheme2024({ getStyle });
  const [, setLongPressToken] = useLongPressTokenAtom();
  const [isModalActivityActive, setIsModalActivityActive] = useState(false);
  const modalHostRef = useRef<BridgeToTokenSelectModalHostInst>(null);

  const handleActivityActiveChange = useCallback((active: boolean) => {
    setIsModalActivityActive(prev => (prev === active ? prev : active));
  }, []);

  const handlePressSelectToken = useCallback(() => {
    setIsModalActivityActive(true);
    modalHostRef.current?.openFromTrigger();
  }, []);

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
        style={styles.wrapper}
        onLongPress={handleLongPressToken}
        ref={tokenPressRef}>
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
          <>
            <Text style={styles.selectText}>{t('page.bridge.Select')}</Text>
            <RcIconSwapBottomArrow />
          </>
        )}
      </TouchableOpacity>

      <StoreActivityBoundary
        active={isModalActivityActive}
        label="bridge-to-token-select">
        <BridgeToTokenSelectModalHost
          ref={modalHostRef}
          onActivityActiveChange={handleActivityActiveChange}
          fromChainId={fromChainId}
          fromTokenId={fromTokenId}
          token={token}
          onTokenChange={onTokenChange}
          chainId={chainId}
          excludeTokens={excludeTokens}
          placeholder={placeholder}
          address={address}
          sceneActive={sceneActive}
        />
      </StoreActivityBoundary>
    </>
  );
};

const BridgeToTokenSelect = React.memo(BridgeToTokenSelectInner);
const getStyle = createGetStyles2024(({ colors2024 }) => ({
  wrapper: {
    borderRadius: 100,
    borderCurve: 'continuous',
    backgroundColor: colors2024['neutral-line'],
    padding: 4,
    paddingHorizontal: 8,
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
    fontSize: 16,
    fontWeight: '700',
    fontFamily: 'SF Pro Rounded',
    color: colors2024['neutral-title-1'],
  },
  selectText: {
    fontSize: 16,
    fontWeight: '700',
    fontFamily: 'SF Pro Rounded',
    color: colors2024['neutral-title-1'],
  },
}));

export default BridgeToTokenSelect;
