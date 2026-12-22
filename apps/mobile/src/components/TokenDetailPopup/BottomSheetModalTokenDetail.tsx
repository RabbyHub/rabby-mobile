import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useImperativeHandle,
} from 'react';
import type { Ref } from 'react';
import type { ViewStyle } from 'react-native';
import { View, Platform, Image, ActivityIndicator } from 'react-native';
import { getDimensionsSnapshot } from '@/core/dimensions';
import { useLocalTokenHistory } from '@/hooks/useLocalTokenHistory';
import { isSupportDBAccount } from '@/utils/account';

import { useTheme2024 } from '@/hooks/theme';
import {
  createGetStyles2024,
  makeDevOnlyStyle,
  makeDebugBorder,
} from '@/utils/styles';
import { RcIconCopyRegularCC, RcIconJumpCC } from '@/assets/icons/common';
import type {
  BottomSheetFlatListMethods,
  BottomSheetProps,
} from '@gorhom/bottom-sheet';
import { BottomSheetFlatList } from '@gorhom/bottom-sheet';
import type {
  TokenItem,
  TxDisplayItem,
} from '@rabby-wallet/rabby-api/dist/types';
import { openapi } from '@/core/request';
import type { KeyringAccountWithAlias } from '@/hooks/account';
// import {AbstractPortfolioToken} from '@/screens/home/types';
import { useInfiniteScroll, useMemoizedFn } from 'ahooks';
import { HistoryItem } from '@/components/TokenDetailPopup/HistoryItem';

import { BottomSheetHandlableView } from '@/components/customized/BottomSheetHandle';
import {
  SMALL_TOKEN_ID,
  abstractTokenToTokenItem,
  getTokenSymbol,
} from '@/utils/token';
import { AppBottomSheetModal, AssetAvatar, Button, Tip } from '@/components';
import { ChainIconFastImage } from '@/components/Chain/ChainIconImage';
import type { CopyAddressIconType } from '@/components/AddressViewer/CopyAddress';
import { CopyAddressIcon } from '@/components/AddressViewer/CopyAddress';
import { findChain, findChainByServerID, getChain } from '@/utils/chain';
import { useTranslation } from 'react-i18next';
import { ellipsisOverflowedText } from '@/utils/text';
import { ellipsisAddress } from '@/utils/address';
import TouchableView from '@/components/Touchable/TouchableView';
import {
  SkeletonHistoryListOfTokenDetail,
  SkeletonTokenDetailHeader,
} from './Skeleton';
import { NotFoundHolder } from '@/components/EmptyHolder/NotFound';
import type { BottomSheetModalMethods } from '@gorhom/bottom-sheet/src/types';
import { useHandleBackPressClosable } from '@/hooks/useAppGesture';
import { useSafeSizes } from '@/hooks/useAppLayout';
import { SWAP_SUPPORT_CHAINS } from '@/constant/swap';
import { useRabbyAppNavigation } from '@/hooks/navigation';
import { RootNames } from '@/constant/layout';
import { CHAINS_ENUM } from '@/types/chain';
import { ensureAbstractPortfolioToken } from '@/screens/Home/utils/token';
import { TOKEN_DETAIL_HISTORY_SIZES } from './layout';
import AutoLockView from '../AutoLockView';
import { BlockedButton } from './BlockedButton';
import type { Account, Token } from '@/core/startupServices/preference';
import {
  getBlockedToken,
  getCustomizedToken,
} from '@/core/serviceApi/preference';
import { isSameAddress } from '@rabby-wallet/base-utils/dist/isomorphic/address';
import { useManageTokenList } from '@/screens/Home/hooks/useManageToken';
import { useManageTestnetTokenList } from '@/screens/Home/hooks/useManageTestnetToken';
import { CustomizedSwitch } from './CustomizedSwitch';
import { apiCustomTestnet } from '@/core/apis';
import {
  openTxExternalUrl,
  prepareTxHistoryDisplayUIData,
} from '@/utils/transaction';
import type { HistoryDisplayItem } from '@/types/history';
import { useSwitchSceneCurrentAccount } from '@/hooks/accountsSwitcher';
import { useSendRoutes } from '@/hooks/useSendRoutes';
import type { AbstractPortfolioToken } from '@/screens/Home/types';
import { Text } from '@/components/Typography';

const PAGE_COUNT = 10;

const SIZES = TOKEN_DETAIL_HISTORY_SIZES;

const TokenDetailHeader = React.memo(
  ({
    token,
    style,
    logoStyle,
    isAdded,
    setIsAdded,
  }: // onSmallTokenPress,
  // onTokenPress,
  {
    token: AbstractPortfolioToken;
    style?: ViewStyle;
    logoStyle?: ViewStyle;
    showHistory?: boolean;
    isAdded: boolean;
    setIsAdded: (isAdded: boolean) => void;
    // onSmallTokenPress?(token: AbstractPortfolioToken): void;
    // onTokenPress?(token: AbstractPortfolioToken): void;
  }) => {
    const { t } = useTranslation();
    const {
      colors2024,
      classicalColors: colors,
      styles,
    } = useTheme2024({ getStyle: getTokenDetailHeaderStyle });

    const { isContractToken, nativeTokenChainName, tokenAddress, chainItem } =
      React.useMemo(() => {
        const item = findChain({ serverId: token.chain });
        /* for AbstractPortfolioToken,
          id of native token is `{chain.symbol}{chain.symbol}`,
          id of non-native token is `{token_address}{chain.symbol}  */
        // const isContractToken = /^0x.{40}/.test(token.id) && token.id.endsWith(token.chain);
        const isContractToken =
          /^0x.{40}/.test(token._tokenId) &&
          token.id === `${token._tokenId}${token.chain}`;

        return {
          chainItem: item,
          isContractToken,
          nativeTokenChainName: !isContractToken && item ? item.name : '',
          tokenAddress: !isContractToken
            ? item?.nativeTokenAddress || ''
            : token._tokenId,
        };
      }, [token]);

    const isNativeToken = !/^0x.{40}$/.test(token?._tokenId || '');

    const copyAddressIconRef = React.useRef<CopyAddressIconType>(null);

    const {
      addCustomToken,
      addBlockedToken,
      removeBlockedToken,
      removeCustomToken,
    } = useManageTokenList();

    const {
      addCustomToken: addTestnetCustomToken,
      removeCustomToken: removeTestnetCustomToken,
    } = useManageTestnetTokenList();

    const handleAddToken = useMemoizedFn(
      (tokenWithAmount: AbstractPortfolioToken) => {
        if (!tokenWithAmount) {
          return;
        }
        setIsAdded(true);
        if (chainItem?.isTestnet) {
          addTestnetCustomToken(tokenWithAmount);
        } else {
          if (tokenWithAmount.is_core) {
            addBlockedToken(tokenWithAmount);
          } else {
            addCustomToken(tokenWithAmount);
          }
        }
      },
    );

    const handleRemoveToken = useMemoizedFn(
      (tokenWithAmount: AbstractPortfolioToken) => {
        if (!tokenWithAmount) {
          return;
        }
        setIsAdded(false);

        if (chainItem?.isTestnet) {
          removeTestnetCustomToken(tokenWithAmount);
        } else {
          if (tokenWithAmount?.is_core) {
            removeBlockedToken(tokenWithAmount);
          } else {
            removeCustomToken(tokenWithAmount);
          }
        }
      },
    );

    return (
      <View style={[styles.tokenDetailHeaderWrap, style]}>
        <View style={styles.tokenDetailHeaderF1}>
          {token?.id === SMALL_TOKEN_ID ? (
            <Image
              source={require('@/assets/icons/assets/small-token.png')}
              style={styles.tokenDetailHeaderLogo}
            />
          ) : (
            <AssetAvatar
              logo={token?.logo_url}
              // chain={token?.chain}
              // chainSize={16}
              style={[styles.tokenDetailHeaderLogo, logoStyle]}
              size={SIZES.headerTokenLogo}
            />
          )}
          <Text
            style={[
              styles.tokenSymbol,
              token.id === SMALL_TOKEN_ID && styles.smallTokenSymbol,
            ]}>
            {ellipsisOverflowedText(getTokenSymbol(token), 8)}
          </Text>
          <View style={styles.tokenAddrInfo}>
            <ChainIconFastImage
              style={styles.tokenChainIcon}
              size={14}
              chainServerId={token.chain}
            />
            {!isContractToken && nativeTokenChainName && (
              <>
                <Text style={[styles.tokenChainNameText]}>
                  {nativeTokenChainName}
                </Text>
              </>
            )}
            {isContractToken && tokenAddress && (
              <View style={[styles.tokenAddressWrapper]}>
                <Text style={[styles.tokenAddressText]}>
                  {ellipsisAddress(tokenAddress)}
                </Text>
                <TouchableView
                  style={[styles.tokenTouchIcon, { marginRight: 6 }]}
                  onPress={() => {
                    openTxExternalUrl({
                      chain: chainItem,
                      address: tokenAddress,
                    });
                  }}>
                  <RcIconJumpCC
                    width={14}
                    height={14}
                    style={styles.jumpIcon}
                  />
                </TouchableView>
                <TouchableView
                  style={[styles.tokenTouchIcon]}
                  onPress={evt => {
                    copyAddressIconRef.current?.doCopy(evt);
                  }}>
                  <CopyAddressIcon
                    ref={copyAddressIconRef}
                    address={tokenAddress}
                    style={styles.copyIcon}
                    icon={ctx => {
                      return (
                        <RcIconCopyRegularCC
                          color={ctx.iconColor}
                          width={14}
                          height={14}
                          style={ctx.iconStyle}
                        />
                      );
                    }}
                  />
                </TouchableView>
              </View>
            )}
          </View>
        </View>

        <View style={styles.tokenDetailHeaderF2}>
          {chainItem?.isTestnet ? (
            <>
              {isNativeToken ? null : (
                <CustomizedSwitch
                  selected={isAdded}
                  onClose={() => {
                    handleRemoveToken(token);
                  }}
                  onOpen={() => {
                    handleAddToken(token);
                  }}
                />
              )}
            </>
          ) : (
            <>
              {token?.is_core ? (
                <BlockedButton
                  selected={isAdded}
                  onClose={() => {
                    handleRemoveToken(token);
                  }}
                  onOpen={() => {
                    handleAddToken(token);
                  }}
                />
              ) : (
                <CustomizedSwitch
                  selected={isAdded}
                  onClose={() => {
                    handleRemoveToken(token);
                  }}
                  onOpen={() => {
                    handleAddToken(token);
                  }}
                />
              )}
            </>
          )}

          <Text style={styles.balanceTitle}>
            {getTokenSymbol(token)} {t('page.newAddress.hd.balance')}
          </Text>
          <View style={styles.tokenDetailHeaderF2Inner}>
            <View style={styles.tokenDetailHeaderUsdValueWrap}>
              {token._amountStr ? (
                <>
                  <Text style={styles.tokenDetailHeaderAmount}>
                    {token._amountStr}
                  </Text>
                  <Text
                    style={[
                      styles.aboutEqual,
                      styles.tokenDetailHeaderUsdValue,
                    ]}>
                    ≈
                  </Text>
                </>
              ) : null}
              <Text style={styles.tokenDetailHeaderUsdValue}>
                {token._usdValueStr}
              </Text>
            </View>
          </View>
        </View>
      </View>
    );
  },
);

const getTokenDetailHeaderStyle = createGetStyles2024(
  ({ colors2024, classicalColors: colors }) => {
    return {
      tokenDetailHeaderWrap: {
        // height: SIZES.headerHeight,
        width: '100%',
        paddingVertical: 4,
        alignItems: 'flex-start',
      },
      tokenDetailHeaderF1: {
        flexDirection: 'row',
        justifyContent: 'flex-start',
        alignItems: 'center',
        paddingVertical: 0,
        // ...makeDebugBorder(),
      },
      tokenDetailHeaderLogo: {
        width: SIZES.headerTokenLogo,
        height: SIZES.headerTokenLogo,
        marginRight: 8,
      },
      tokenSymbol: {
        color: colors2024['neutral-title-1'],
        fontSize: 20,
        fontWeight: '500',
      },
      smallTokenSymbol: {
        color: colors2024['neutral-title-1'],
        fontSize: 13,
        fontWeight: '400',
      },
      tokenAddrInfo: {
        marginLeft: 8,
        paddingVertical: 4,
        paddingHorizontal: 8,
        backgroundColor: colors['neutral-card2'],
        borderRadius: 4,
        borderCurve: 'continuous',

        flexDirection: 'row',
        alignItems: 'center',

        color: colors2024['neutral-foot'],
      },
      tokenChainIcon: {
        width: 14,
        height: 14,
      },
      tokenChainNameText: {
        color: colors2024['neutral-foot'],
        fontSize: 12,
        fontWeight: '400',

        marginLeft: 6,
      },
      tokenAddressWrapper: {
        flexDirection: 'row',
        alignItems: 'center',
        maxHeight: SIZES.headerTokenLogo - 2 * 4,
      },
      tokenAddressText: {
        color: colors2024['neutral-foot'],
        fontSize: 12,
        fontWeight: '400',

        marginHorizontal: 6,
      },
      tokenTouchIcon: {
        height: '100%',
        // ...makeDebugBorder(),
      },
      jumpIcon: {
        maxHeight: 14,
        color: colors2024['neutral-foot'],
      },
      copyIcon: {
        maxHeight: 14,
        // ...makeDebugBorder(),
      },
      tokenDetailHeaderF2: {
        width: '100%',
        position: 'relative',
        flexDirection: 'column',
        // alignItems: 'center',
        marginTop: 16,
        marginBottom: 0,
      },
      balanceTitle: {
        color: colors2024['neutral-foot'],
        fontSize: 12,
        fontWeight: '400',
        marginBottom: 4,
      },
      tokenDetailHeaderF2Inner: {
        flexDirection: 'row',
        alignItems: 'center',
      },
      tokenDetailHeaderUsdValueWrap: {
        flexDirection: 'row',
        alignItems: 'center',
      },
      tokenDetailHeaderAmount: {
        textAlign: 'left',
        color: colors2024['neutral-title-1'],
        fontSize: 24,
        fontWeight: '700',
      },
      aboutEqual: {
        marginLeft: 6,
      },
      tokenDetailHeaderUsdValue: {
        textAlign: 'right',
        color: colors2024['neutral-foot'],
        fontSize: 14,
        fontWeight: '400',
        position: 'relative',
        top: 2,
      },
      tokenDetailHeaderPrice: {
        marginTop: 2,
        color: colors2024['neutral-foot'],
        fontSize: 13,
        fontWeight: '400',
      },
      tokenDetailHeaderChange: {
        fontSize: 10,
        fontWeight: '500',
      },
    };
  },
);

type RedirectToType = 'Swap' | 'Send' | 'Receive';
type BottomSheetModalTokenDetailProps = {
  /** @internal */
  __shouldSwitchSceneAccountBeforeRedirect__: boolean;
  token?: AbstractPortfolioToken | null;
  canClickToken?: boolean;
  isTestnet?: boolean;
  onDismiss?: () => void;
  onTriggerDismissFromInternal?: (ctx?: {
    reason?: 'redirect-to';
    data?: RedirectToType;
  }) => void;
  hideOperationButtons?: boolean;
  address?: KeyringAccountWithAlias | null;
  nextTxRedirectAccount?: Account | null;
};
export const BottomSheetModalTokenDetail = ({
  ref,
  __shouldSwitchSceneAccountBeforeRedirect__,
  token,
  canClickToken,
  onDismiss,
  onTriggerDismissFromInternal,
  hideOperationButtons = false,
  isTestnet,
  address,
  nextTxRedirectAccount,
}: BottomSheetModalTokenDetailProps & {
  ref?: Ref<BottomSheetModalMethods>;
}) => {
  const { styles } = useTheme2024({ getStyle: getStyles });
  const { t } = useTranslation();
  const finalAccount = address;

  const [tokenLoad, setTokenLoad] = React.useState<{
    isLoading: boolean;
    token: TokenItem | null;
  }>({
    isLoading: false,
    token: token || null,
  });

  const tokenSupportSwap = useMemo(() => {
    const tokenChain = getChain(token?.chain)?.enum;

    return !!tokenChain && SWAP_SUPPORT_CHAINS.includes(tokenChain);
  }, [token]);

  const getTokenAmount = React.useCallback(async () => {
    if (!finalAccount || !token) {
      return;
    }

    setTokenLoad({ isLoading: true, token: null });
    try {
      const res = await openapi.getToken(
        finalAccount.address,
        token.chain,
        token._tokenId,
      );
      if (res) {
        setTokenLoad(prev => ({ isLoading: false, token: res }));
      }
    } finally {
      setTokenLoad(prev => ({ ...prev, isLoading: false }));
    }
  }, [finalAccount, token]);
  const tokenWithAmount = useMemo(() => {
    if (!token) {
      return null;
    }
    const { token: tokenInfo } = tokenLoad;
    if (!tokenInfo || tokenInfo.id !== token._tokenId) {
      return token;
    }

    return ensureAbstractPortfolioToken({
      ...abstractTokenToTokenItem(token),
      amount: tokenInfo?.amount,
    });
  }, [token, tokenLoad]);

  React.useEffect(() => {
    getTokenAmount();
  }, [getTokenAmount]);

  const historyListRef = useRef<BottomSheetFlatListMethods>(null);
  const resetHistoryListPosition = useCallback(() => {
    const listRef = historyListRef.current;
    if (listRef) {
      listRef.scrollToOffset({ offset: 0, animated: false });
    }
  }, []);

  const [isAdded, setIsAdded] = React.useState(false);

  const chainItem = findChain({ serverId: token?.chain });

  const checkIsAdded = useMemoizedFn(async () => {
    if (!token) {
      return;
    }

    if (chainItem?.isTestnet) {
      const isAdded = await apiCustomTestnet.isAddedCustomTestnetToken({
        chainId: chainItem.id,
        id: token._tokenId,
      });
      setIsAdded(isAdded);
    } else {
      let list: Token[] = [];
      if (token.is_core) {
        list = await getBlockedToken();
      } else {
        list = await getCustomizedToken();
      }

      const isAdded = list.some(
        item =>
          isSameAddress(item.address, token._tokenId) &&
          item.chain === token.chain,
      );
      setIsAdded(isAdded);
    }
  });

  React.useEffect(() => {
    checkIsAdded();
  }, [checkIsAdded, token]);

  // Customized and not added
  const isHiddenButton = isTestnet ? false : !token?.is_core && !isAdded;

  const {
    list,
    source: historySource,
    loading: isLoadingFirst,
    loadingMore: isLoadingMore,
    loadMore,
    refresh,
    refreshing,
  } = useLocalTokenHistory({
    account: finalAccount,
    chain: token?.chain,
    tokenId: token?._tokenId,
    enabled: !isTestnet,
    pageSize: PAGE_COUNT,
    onError: error =>
      console.error('[TokenDetail] history query failed', error),
  });

  useEffect(() => {
    if (token && !isTestnet) {
      resetHistoryListPosition();
    }
  }, [token, resetHistoryListPosition, isTestnet]);

  const shouldRenderLoadingOnEmpty =
    !isTestnet && (isLoadingFirst || isLoadingMore || tokenLoad.isLoading);

  const renderItem = useCallback(
    ({ item }: { item: HistoryDisplayItem }) => {
      // Local rows embed their metadata. Adapt only visible rows to the
      // dictionaries the approval sheet uses, including localized titles.
      const category = item.cate_id || '';
      const data: TxDisplayItem = {
        ...item,
        projectDict:
          item.project_id && item.project_item
            ? { [item.project_id]: item.project_item }
            : {},
        cateDict: {
          [category]: {
            id: category,
            name: prepareTxHistoryDisplayUIData(item).formatTitle,
          },
        },
        tokenDict:
          item.token_approve?.token_id && item.token_approve.token
            ? { [item.token_approve.token_id]: item.token_approve.token }
            : {},
      };
      return (
        <HistoryItem
          data={data}
          canClickToken={!isLoadingFirst && canClickToken}
          projectDict={data.projectDict}
          cateDict={data.cateDict}
          tokenDict={data.tokenDict}
        />
      );
    },
    [isLoadingFirst, canClickToken],
  );

  const keyExtractor = useCallback((item: HistoryDisplayItem) => item.key, []);

  const navigation = useRabbyAppNavigation();
  const { navigateToSendPolyScreen } = useSendRoutes();
  const { switchSceneCurrentAccount: _switchSceneCurrentAccount } =
    useSwitchSceneCurrentAccount();

  const switchSceneCurrentAccount = useCallback(
    async (...args: Parameters<typeof _switchSceneCurrentAccount>) => {
      if (!__shouldSwitchSceneAccountBeforeRedirect__) {
        return;
      }

      return _switchSceneCurrentAccount(...args);
    },
    [__shouldSwitchSceneAccountBeforeRedirect__, _switchSceneCurrentAccount],
  );

  const onRedirecTo = useCallback(
    async (type?: RedirectToType) => {
      onTriggerDismissFromInternal?.({ reason: 'redirect-to', data: type });
      const chainItem = !token?.chain
        ? null
        : findChainByServerID(token?.chain);

      switch (type) {
        case 'Swap':
          await switchSceneCurrentAccount(
            'MakeTransactionAbout',
            nextTxRedirectAccount || null,
          );
          navigation.push(RootNames.StackTransaction, {
            screen: RootNames.SwapBridge,
            params: {
              activeTab: 'swap',
              chainEnum: chainItem?.enum ?? CHAINS_ENUM.ETH,
              tokenId: token?._tokenId,
            },
          });
          break;
        case 'Send': {
          await switchSceneCurrentAccount(
            'MakeTransactionAbout',
            nextTxRedirectAccount || null,
          );
          navigateToSendPolyScreen(true, {
            chainEnum: chainItem?.enum ?? CHAINS_ENUM.ETH,
            tokenId: token?._tokenId,
          });
          break;
        }
        case 'Receive': {
          if (finalAccount) {
            navigation.push(RootNames.StackTransaction, {
              screen: RootNames.Receive,
              params: {
                chainEnum: chainItem?.enum ?? CHAINS_ENUM.ETH,
                tokenSymbol: token?.symbol,
                account: finalAccount,
              },
            });
          }
          break;
        }
      }
    },
    [
      onTriggerDismissFromInternal,
      token?.chain,
      token?._tokenId,
      token?.symbol,
      switchSceneCurrentAccount,
      nextTxRedirectAccount,
      navigation,
      navigateToSendPolyScreen,
      finalAccount,
    ],
  );

  const ListHeaderComponent = React.useMemo(() => {
    if (isHiddenButton || hideOperationButtons) {
      return <View style={{ height: 12 }} />;
    }

    return (
      <View style={[styles.buttonGroup]}>
        <Tip
          {...(tokenSupportSwap && {
            isVisible: false,
          })}
          placement="top"
          parentWrapperStyle={[styles.buttonTipWrapper]}
          childrenWrapperStyle={[styles.buttonTipChildrenWrapper]}
          // isLight
          pressableProps={{
            hitSlop: 0,
            style: { width: '100%' },
          }}
          contentStyle={[styles.disabledTooltipContent]}
          content={
            <View style={[styles.disabledTooltipInner]}>
              <Text style={styles.disabledTooltipText}>
                {t('page.dashboard.tokenDetail.notSupported')}
              </Text>
            </View>
          }>
          <Button
            type="primary"
            disabled={!tokenSupportSwap || tokenLoad.isLoading}
            buttonStyle={styles.operationButton}
            style={styles.buttonTouchableStyle}
            containerStyle={styles.buttonContainer}
            titleStyle={styles.buttonTitle}
            onPress={() => {
              onRedirecTo('Swap');
            }}
            title={t('page.dashboard.tokenDetail.swap')}
          />
        </Tip>
        <Button
          type="primary"
          disabled={tokenLoad.isLoading}
          ghost
          buttonStyle={styles.operationButton}
          style={styles.buttonTouchableStyle}
          containerStyle={styles.buttonContainer}
          titleStyle={styles.buttonTitle}
          onPress={() => {
            onRedirecTo('Send');
          }}
          title={t('page.dashboard.tokenDetail.send')}
        />
        <Button
          type="primary"
          disabled={tokenLoad.isLoading}
          ghost
          buttonStyle={styles.operationButton}
          style={styles.buttonTouchableStyle}
          containerStyle={styles.buttonContainer}
          titleStyle={styles.buttonTitle}
          onPress={() => {
            onRedirecTo('Receive');
          }}
          title={t('page.dashboard.tokenDetail.receive')}
        />
      </View>
    );
  }, [
    tokenLoad.isLoading,
    styles,
    isHiddenButton,
    hideOperationButtons,
    t,
    tokenSupportSwap,
    onRedirecTo,
  ]);

  const { androidOnlyBottomOffset } = useSafeSizes();

  const ListFooterComponent = React.useMemo(() => {
    return (
      <View style={[styles.listFooterContainer]}>
        {isLoadingMore ? <ActivityIndicator /> : null}
      </View>
    );
  }, [styles, isLoadingMore]);

  const ListEmptyComponent = React.useMemo(() => {
    return shouldRenderLoadingOnEmpty ? (
      <SkeletonHistoryListOfTokenDetail />
    ) : isTestnet ||
      historySource === 'api' ||
      isSupportDBAccount(finalAccount) ? (
      <View style={[styles.emptyHolderContainer]}>
        <NotFoundHolder
          text={t(
            isTestnet
              ? 'page.activities.signedTx.empty.testnetNoHistory'
              : historySource === 'api'
              ? 'page.dashboard.tokenDetail.noTransactions'
              : 'page.activities.signedTx.empty.titleLastThreeMonths',
          )}
          iconSize={52}
          colorVariant="foot"
        />
      </View>
    ) : null;
  }, [
    t,
    styles.emptyHolderContainer,
    shouldRenderLoadingOnEmpty,
    finalAccount,
    isTestnet,
    historySource,
  ]);

  const [isShowing, setIsShowing] = React.useState(false);
  const onSnapshotChange = useCallback<BottomSheetProps['onChange'] & object>(
    index => {
      setIsShowing(index > 0);
    },
    [],
  );
  useHandleBackPressClosable(
    useCallback(() => {
      onTriggerDismissFromInternal?.();
      return false;
    }, [onTriggerDismissFromInternal]),
    { autoEffectEnabled: isShowing },
  );

  return (
    <AppBottomSheetModal
      ref={ref}
      backgroundStyle={styles.modal}
      // handleStyle={{
      //   ...makeDebugBorder('red'),
      // }}
      enableContentPanningGesture={false}
      enablePanDownToClose={true}
      snapPoints={[`${SIZES.sheetModalHorizontalPercentage * 100}%`]}
      onChange={onSnapshotChange}
      onDismiss={onDismiss}>
      <AutoLockView
        as="BottomSheetView"
        style={[styles.container, { paddingBottom: androidOnlyBottomOffset }]}>
        <BottomSheetHandlableView style={[styles.tokenDetailHeaderBlock]}>
          {tokenLoad?.isLoading ? (
            <SkeletonTokenDetailHeader />
          ) : (
            !!tokenWithAmount && (
              <TokenDetailHeader
                token={tokenWithAmount}
                isAdded={isAdded}
                setIsAdded={setIsAdded}
              />
            )
          )}
        </BottomSheetHandlableView>
        <BottomSheetFlatList
          ref={historyListRef}
          renderItem={renderItem}
          keyExtractor={keyExtractor}
          ListHeaderComponent={ListHeaderComponent}
          ListFooterComponent={ListFooterComponent}
          ListEmptyComponent={ListEmptyComponent}
          data={list ?? []}
          style={styles.scrollView}
          onEndReached={loadMore}
          onEndReachedThreshold={0.3}
          refreshing={refreshing}
          onRefresh={refresh}
        />
      </AutoLockView>
    </AppBottomSheetModal>
  );
};

const getStyles = createGetStyles2024(
  ({ colors2024, classicalColors: colors }) => {
    return {
      modal: {
        backgroundColor: colors['neutral-bg-1'],
      },
      container: {
        height: '100%',
        paddingTop: SIZES.containerPt,
        // ...makeDebugBorder('green'),
      },
      tokenDetailHeaderBlock: {
        minHeight: SIZES.headerHeight,
        paddingHorizontal: 20,
        flexShrink: 0,
        // ...makeDebugBorder(),
      },
      bodyContainer: {
        maxHeight: SIZES.maxEmptyHeight,
        // paddingTop: 12,
      },
      scrollView: {
        flexShrink: 1,
        minHeight: 150,
        height: '100%',
        maxHeight: SIZES.maxEmptyHeight,
        marginBottom: 15,
        paddingHorizontal: 20,
      },
      buttonGroup: {
        marginTop: 4,
        marginBottom: SIZES.buttonGap,
        width:
          getDimensionsSnapshot('window').width -
          SIZES.horizontalPadding * 2 +
          SIZES.buttonGap,
        flexDirection: 'row',
        alignItems: 'center',
      },
      buttonContainer: {
        position: 'relative',
        height: SIZES.opButtonHeight,
        alignItems: 'center',
        width: '100%',
        flexShrink: 1,
        paddingRight: SIZES.buttonGap,
        ...makeDevOnlyStyle({
          // borderColor: 'red',
          // backgroundColor: 'red',
        }),
      },
      buttonTouchableStyle: {
        // padding: 0,
        width: '100%',
        // ...makeDebugBorder('red'),
      },
      operationButton: {
        height: SIZES.opButtonHeight,
        borderRadius: 6,
        borderCurve: 'continuous',
        width: '100%',
      },
      buttonTitle: {
        fontSize: 18,
        lineHeight: 22,
        fontWeight: '500',
      },
      disabledTooltipContent: {
        borderRadius: 2,
        borderCurve: 'continuous',
      },
      disabledTooltipInner: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingVertical: 8,
        paddingHorizontal: 12,
      },
      disabledTooltipText: {
        color: colors2024['neutral-title-2'],
        fontSize: 13,
        fontWeight: '400',
      },
      buttonTipWrapper: {
        position: 'relative',
        height: SIZES.opButtonHeight,
        alignItems: 'center',
        width: '100%',
        flexShrink: 1,
        paddingRight: 0,
        backgroundColor: 'transparent',
        ...(__DEV__ &&
          {
            // ...makeDebugBorder('blue'),
            // backgroundColor: 'red',
          }),
      },
      buttonTipChildrenWrapper: {
        // height: '100%',
      },
      buttonTipText: {
        color: colors2024['neutral-title-2'],
        height: '100%',
        width: '100%',
        flexDirection: 'row',
        alignItems: 'center',
        ...makeDevOnlyStyle({
          // backgroundColor: 'blue',
          // color: 'yellow',
        }),
      },
      listFooterContainer: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        height: 56,
      },
      emptyHolderContainer: {
        // ...makeDebugBorder('yellow'),
        height: SIZES.maxEmptyHeight * 0.8,
        maxHeight: '100%',
        flexShrink: 1,
      },
    };
  },
);
