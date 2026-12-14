import React, { useCallback, useMemo, useRef, useState } from 'react';

import BigNumber from 'bignumber.js';
import { useTranslation } from 'react-i18next';
import { FlatList, RefreshControl, View } from 'react-native';
import { useIsFocused } from '@react-navigation/native';
import { getMainnetChainList } from '@/constant/chains';
import { DEFAULT_CHAIN_LIST } from '@/constant/default-chain-data';
import { SCROLL_TO_TOP_POLICY } from '@/constant/scrollToTopPolicy';

import { useThemeTurbo } from '@/hooks/theme';
import { Button } from '@/components2024/Button';
import { createGetStylesTurbo } from '@/utils/styles';
import { MODAL_NAMES } from '@/components/GlobalBottomSheetModal/types';
import { isSameAddress } from '@rabby-wallet/base-utils/dist/isomorphic/address';
import {
  createGlobalBottomSheetModalTurbo,
  removeGlobalBottomSheetModalTurbo,
} from '@/components/GlobalBottomSheetModal';

import { ChainSelector } from './ChainSelector';
import { CustomMarket } from './config/market';
import wrapperToken from './config/wrapperToken';
import { API_ETH_MOCK_ADDRESS } from './utils/constant';
import { assetCanBeBorrowedByUser } from './utils/borrow';
import BorrowItem from './components/ItemRender/BorrowItem';
import SupplyItem from './components/ItemRender/SupplyItem';
import { displayGhoForMintableMarket } from './utils/supply';
import SummaryItem from './components/ItemRender/SummaryItem';
import {
  getWrappedNativeReservePair,
  getWrappedNativeTokenOptions,
  type PositionTokenOption,
} from './utils/positionTokenSelector';
import {
  useFetchLendingData,
  useLendingIsLoading,
  useLendingRemoteData,
  useRefreshLendingWalletBalances,
  useLendingSummary,
  useSelectedMarket,
} from './hooks';
import { ItemListLoading } from './components/ItemRender/ItemLoading';
import EmptyItem from './components/ItemRender/EmptyItem';
import {
  BOTTOM_BUTTON_DOUBLE_HEIGHT,
  BOTTOM_BUTTON_TEXT_LINE_HEIGHT,
  BOTTOM_BUTTON_TEXT_SIZE,
  getBottomButtonBottomOffset,
} from '@/constant/layout';
import {
  clearLendingActionPopupState,
  consumeLendingActionPopupToRestore,
  hideActiveLendingActionPopupForBlur,
  openLendingActionPopup,
  peekLendingActionPopupToRestore,
} from './utils/actionPopup';

type MyAssetItem =
  | {
      type: 'borrow';
      underlyingAsset: string;
      usdValue: number;
    }
  | {
      type: 'supply';
      underlyingAsset: string;
      usdValue: number;
      tokenOptions?: PositionTokenOption[];
    };

const MyAssetHome: React.FC = () => {
  const { styles, colorsTurbo } = useThemeTurbo({ getStyle });
  const { t } = useTranslation();
  const { chainEnum, marketKey, selectedMarketData, setMarketKey } =
    useSelectedMarket();
  const { reserves } = useLendingRemoteData();
  const { loading: isFetching } = useLendingIsLoading();
  const { fetchData } = useFetchLendingData();
  const { refreshWalletBalances } = useRefreshLendingWalletBalances();
  const { displayPoolReserves, iUserSummary, apyInfo } = useLendingSummary();
  const isFocused = useIsFocused();
  const restoringPopupRefreshKeyRef = useRef<string | null>(null);
  const [activeUnderlyingAsset, setActiveUnderlyingAsset] = useState('');

  const loading = isFetching || !iUserSummary || !displayPoolReserves;

  const myAssetList: MyAssetItem[] = useMemo(() => {
    const list: MyAssetItem[] = [];
    const supplyList = displayPoolReserves?.filter(item => {
      if (item.underlyingBalance && item.underlyingBalance !== '0') {
        return true;
      }
      const realUnderlyingAsset =
        isSameAddress(item.underlyingAsset, API_ETH_MOCK_ADDRESS) && chainEnum
          ? wrapperToken?.[chainEnum]?.address
          : item.reserve.underlyingAsset;
      const reserve = reserves?.reservesData?.find(x =>
        isSameAddress(x.underlyingAsset, realUnderlyingAsset),
      );
      if (!reserve) {
        return false;
      }
      return (
        !(reserve?.isFrozen || reserve.isPaused) &&
        !displayGhoForMintableMarket({
          symbol: reserve.symbol,
          currentMarket: marketKey,
        })
      );
    });
    const borrowList = displayPoolReserves?.filter(item => {
      if (isSameAddress(item.underlyingAsset, API_ETH_MOCK_ADDRESS)) {
        return false;
      }
      if (item.variableBorrows && item.variableBorrows !== '0') {
        return true;
      }
      if (BigNumber(item.reserve.totalDebt).gte(item.reserve.borrowCap)) {
        return false;
      }
      const reserve = reserves?.reservesData?.find(x =>
        isSameAddress(x.underlyingAsset, item.reserve.underlyingAsset),
      );
      if (!reserve || !iUserSummary) {
        return false;
      }
      return assetCanBeBorrowedByUser(
        reserve,
        iUserSummary,
        item.reserve.eModes,
      );
    });
    const {
      nativeReserve: nativeSupplyReserve,
      wrappedReserve: wrappedNativeSupplyReserve,
    } = getWrappedNativeReservePair(supplyList, chainEnum);
    const shouldMergeWrappedNativeSupply =
      nativeSupplyReserve &&
      wrappedNativeSupplyReserve &&
      nativeSupplyReserve.underlyingBalance ===
        wrappedNativeSupplyReserve.underlyingBalance &&
      nativeSupplyReserve.underlyingBalanceUSD ===
        wrappedNativeSupplyReserve.underlyingBalanceUSD;
    const wrappedNativeTokenOptions = shouldMergeWrappedNativeSupply
      ? getWrappedNativeTokenOptions({
          displayPoolReserves: supplyList,
          chainEnum,
        })
      : undefined;

    supplyList?.forEach(item => {
      if (
        shouldMergeWrappedNativeSupply &&
        wrappedNativeSupplyReserve &&
        isSameAddress(
          item.underlyingAsset,
          wrappedNativeSupplyReserve.underlyingAsset,
        )
      ) {
        return;
      }
      const supplyUsd = Number(item.underlyingBalanceUSD || '0');
      if (supplyUsd > 0) {
        list.push({
          type: 'supply',
          underlyingAsset: item.underlyingAsset,
          usdValue: supplyUsd,
          tokenOptions:
            nativeSupplyReserve &&
            isSameAddress(
              item.underlyingAsset,
              nativeSupplyReserve.underlyingAsset,
            )
              ? wrappedNativeTokenOptions
              : undefined,
        });
      }
    });
    borrowList.forEach(item => {
      const borrowUsd = Number(item.totalBorrowsUSD || '0');
      if (borrowUsd > 0) {
        list.push({
          type: 'borrow',
          underlyingAsset: item.underlyingAsset,
          usdValue: borrowUsd,
        });
      }
    });

    return list.sort((a, b) => b.usdValue - a.usdValue);
  }, [
    chainEnum,
    displayPoolReserves,
    iUserSummary,
    marketKey,
    reserves?.reservesData,
  ]);

  const handleOpenSupplyList = useCallback(() => {
    const modalId = createGlobalBottomSheetModalTurbo({
      name: MODAL_NAMES.LENDING_TOKEN_LIST,
      initialTab: 'supply',
      onBeforeSwapNavigate: () => {
        removeGlobalBottomSheetModalTurbo(modalId);
      },
      onCancel: () => {
        removeGlobalBottomSheetModalTurbo(modalId);
      },
      bottomSheetModalProps: {
        rootViewType: 'View',
        handleStyle: {
          backgroundColor: colorsTurbo['neutral-bg-1'],
        },
      },
    });
  }, [colorsTurbo]);

  const handleOpenBorrowList = useCallback(() => {
    const modalId = createGlobalBottomSheetModalTurbo({
      name: MODAL_NAMES.LENDING_TOKEN_LIST,
      initialTab: 'borrow',
      bottomSheetModalProps: {
        rootViewType: 'View',
        handleStyle: {
          backgroundColor: colorsTurbo['neutral-bg-1'],
        },
      },
      onCancel: () => {
        removeGlobalBottomSheetModalTurbo(modalId);
      },
    });
  }, [colorsTurbo]);

  const keyExtractor = useCallback(
    (item: MyAssetItem) => {
      const { underlyingAsset } = item;
      return `${marketKey}-${item.type}-${underlyingAsset}-${item.usdValue}`;
    },
    [marketKey],
  );

  const renderItem = useCallback(
    ({ item }: { item: MyAssetItem }) => {
      if (item.type === 'borrow') {
        return (
          <BorrowItem
            underlyingAsset={item.underlyingAsset}
            style={styles.item}
          />
        );
      }
      return (
        <SupplyItem
          underlyingAsset={item.underlyingAsset}
          activeUnderlyingAsset={activeUnderlyingAsset}
          tokenOptions={item.tokenOptions}
          onChangeActiveUnderlyingAsset={setActiveUnderlyingAsset}
          style={styles.item}
        />
      );
    },
    [activeUnderlyingAsset, styles.item],
  );

  React.useEffect(() => {
    if (!isFocused) {
      return;
    }
    let active = true;
    fetchData().finally(() => {
      const chains = getMainnetChainList();
      // Only a synced list can tell us that the backend dropped a chain.
      if (
        active &&
        chains !== DEFAULT_CHAIN_LIST &&
        selectedMarketData &&
        !chains.some(chain => chain.id === selectedMarketData.chainId)
      ) {
        setMarketKey(CustomMarket.proto_mainnet_v3);
      }
    });
    return () => {
      active = false;
    };
  }, [fetchData, isFocused, selectedMarketData, setMarketKey]);

  const findReserveByTokenAddress = useCallback(
    (tokenAddress: string) => {
      const keyword = tokenAddress.toLowerCase();
      const matchesToken = (address?: string) => {
        if (!address) {
          return false;
        }
        try {
          return isSameAddress(address, tokenAddress);
        } catch {
          return false;
        }
      };
      return displayPoolReserves?.find(item => {
        return (
          matchesToken(item.underlyingAsset) ||
          matchesToken(item.reserve.underlyingAsset) ||
          item.reserve.symbol.toLowerCase() === keyword
        );
      });
    },
    [displayPoolReserves],
  );

  React.useEffect(() => {
    if (!isFocused) {
      hideActiveLendingActionPopupForBlur();
      return;
    }
    if (loading || !iUserSummary) {
      return;
    }

    const popupToRestore = peekLendingActionPopupToRestore();
    if (!popupToRestore) {
      restoringPopupRefreshKeyRef.current = null;
      return;
    }

    const restoreKey = `${popupToRestore.popup}-${popupToRestore.tokenAddress}`;
    if (restoringPopupRefreshKeyRef.current !== restoreKey) {
      restoringPopupRefreshKeyRef.current = restoreKey;
      refreshWalletBalances(true).catch(() => {
        restoringPopupRefreshKeyRef.current = null;
      });
    }

    const reserve = findReserveByTokenAddress(popupToRestore.tokenAddress);
    if (!reserve) {
      restoringPopupRefreshKeyRef.current = null;
      clearLendingActionPopupState();
      return;
    }

    openLendingActionPopup({
      popup: popupToRestore.popup,
      reserve,
      userSummary: iUserSummary,
      colorsTurbo,
    });
    restoringPopupRefreshKeyRef.current = null;
    consumeLendingActionPopupToRestore();
  }, [
    colorsTurbo,
    findReserveByTokenAddress,
    iUserSummary,
    isFocused,
    loading,
    refreshWalletBalances,
  ]);

  const handleRefresh = useCallback(() => {
    fetchData(true);
  }, [fetchData]);

  const renderHeader = useCallback(() => {
    return (
      <View style={styles.headerContainer}>
        <ChainSelector />
      </View>
    );
  }, [styles.headerContainer]);

  const renderEmpty = useCallback(() => {
    if (loading) {
      return null;
    }
    return <EmptyItem />;
  }, [loading]);

  return (
    <View style={styles.container}>
      <FlatList
        key={marketKey}
        data={loading ? [] : myAssetList}
        showsVerticalScrollIndicator={false}
        scrollsToTop={SCROLL_TO_TOP_POLICY['lending.home'].statusBar}
        keyExtractor={keyExtractor}
        contentContainerStyle={styles.listContentContainer}
        renderItem={renderItem}
        ListHeaderComponent={renderHeader}
        ListEmptyComponent={renderEmpty}
        ListFooterComponent={
          loading ? (
            <ItemListLoading />
          ) : iUserSummary && !!myAssetList.length ? (
            <View style={styles.footer}>
              <SummaryItem
                netWorth={iUserSummary?.netWorthUSD || ''}
                supplied={iUserSummary?.totalLiquidityUSD || ''}
                borrowed={iUserSummary?.totalBorrowsUSD || ''}
                netApy={apyInfo?.netAPY || 0}
                healthFactor={iUserSummary?.healthFactor || ''}
              />
            </View>
          ) : null
        }
        refreshControl={
          <RefreshControl refreshing={false} onRefresh={handleRefresh} />
        }
      />
      <View style={styles.actionBar}>
        <View style={styles.actionBtnContainer}>
          <Button
            type="primary"
            containerStyle={[styles.actionButton]}
            buttonStyle={styles.normalButton}
            height={BOTTOM_BUTTON_DOUBLE_HEIGHT}
            titleStyle={styles.actionGhostTitle}
            title={t('page.Lending.supplyDetail.actions')}
            disabled={loading}
            onPress={handleOpenSupplyList}
          />
        </View>
        <View style={styles.actionBtnContainer}>
          <Button
            type="aave"
            containerStyle={styles.actionButton}
            height={BOTTOM_BUTTON_DOUBLE_HEIGHT}
            titleStyle={styles.actionPrimaryTitle}
            title={t('page.Lending.borrowDetail.actions')}
            splitAndroidCJKTitle
            disabled={loading}
            onPress={handleOpenBorrowList}
          />
        </View>
      </View>
    </View>
  );
};

export default MyAssetHome;

const getStyle = createGetStylesTurbo(
  ({ colorsTurbo, safeAreaInsets, isLight }) => ({
    container: {
      flex: 1,
      backgroundColor: isLight
        ? colorsTurbo['neutral-bg-0']
        : colorsTurbo['neutral-bg-1'],
    },
    headerContainer: {
      //flexDirection: 'row',
      //gap: 16,
    },
    listContentContainer: {
      paddingVertical: 6,
      paddingHorizontal: 16,
    },
    footer: {
      paddingTop: 12,
      paddingBottom: 118,
    },
    actionBar: {
      position: 'absolute',
      left: 0,
      right: 0,
      bottom: 0,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 12,
      paddingTop: 12,
      paddingHorizontal: 16,
      paddingBottom: getBottomButtonBottomOffset(safeAreaInsets.bottom),
      backgroundColor: colorsTurbo['neutral-bg-1'],
    },
    actionBtnContainer: {
      flex: 1,
      backgroundColor: colorsTurbo['neutral-bg-1'],
    },
    actionButton: {
      borderRadius: 12,
      borderCurve: 'continuous',
      height: BOTTOM_BUTTON_DOUBLE_HEIGHT,
    },
    normalButton: {
      backgroundColor: colorsTurbo['neutral-line'],
    },
    actionGhostTitle: {
      fontSize: BOTTOM_BUTTON_TEXT_SIZE,
      lineHeight: BOTTOM_BUTTON_TEXT_LINE_HEIGHT,
      fontWeight: '700',
      fontFamily: 'SF Pro Rounded',
      color: colorsTurbo['neutral-title-1'],
    },
    actionPrimaryTitle: {
      fontSize: BOTTOM_BUTTON_TEXT_SIZE,
      lineHeight: BOTTOM_BUTTON_TEXT_LINE_HEIGHT,
      fontWeight: '700',
      fontFamily: 'SF Pro Rounded',
    },
    item: {
      marginHorizontal: 0,
    },
  }),
);
