import { AccountHistoryItem, perpsStore } from '@/hooks/perps/usePerpsStore';
import { useThemeTurbo } from '@/hooks/theme';
import { createGetStylesTurbo } from '@/utils/styles';
import { WsFill } from '@rabby-wallet/hyperliquid-sdk';
import { useMemoizedFn } from 'ahooks';
import React, { useEffect, useImperativeHandle, useState } from 'react';
import { BottomSheetFlatList } from '@gorhom/bottom-sheet';
import { useTipsPopup } from '@/hooks/useTipsPopup';
import {
  FlatList,
  type FlatListProps,
  ListRenderItem,
  StyleProp,
  View,
  ViewStyle,
} from 'react-native';
import { PerpsHistoryAccountItem } from './PerpsHistoryAccountItem';
import { PerpsHistoryDetailPopup } from './PerpsHistoryDetailPopup';
import { PerpsHistoryEmpty } from './PerpsHistoryEmpty';
import { PerpsHistoryItem } from './PerpsHistoryItem';
import { PerpsHistoryTransferPopup } from './PerpsHistoryTransferPopup';
import { getBottomButtonBottomOffset } from '@/constant/layout';

export type PerpsHistoryListRef = {
  dismissOverlay: () => boolean;
};

export const PerpsHistoryList: React.FC<{
  ref?: React.Ref<PerpsHistoryListRef>;
  ListHeaderComponent?: React.ReactElement<any>;
  ListFooterComponent?: React.ReactElement<any>;
  historyList?: (AccountHistoryItem | WsFill)[];
  style?: StyleProp<ViewStyle>;
  scrollHost?: 'screen' | 'bottomSheet';
}> = ({
  ref,
  ListHeaderComponent,
  ListFooterComponent,
  historyList: list,
  style,
  scrollHost = 'screen',
}) => {
  const { styles } = useThemeTurbo({ getStyle });
  const { state: tips, hideTipsPopupIfCurrent } = useTipsPopup();

  const marketDataMap = perpsStore(s => s.marketDataMap);
  const fillsOrderTpOrSl = perpsStore(s => s.fillsOrderTpOrSl);

  const [selectedFill, setSelectedFill] = useState<
    (WsFill & { logoUrl: string; quoteAsset: string }) | null
  >(null);
  const [detailVisible, setDetailVisible] = useState(false);
  const [selectedTransfer, setSelectedTransfer] =
    useState<AccountHistoryItem | null>(null);
  const [transferVisible, setTransferVisible] = useState(false);

  const handleItemClick = useMemoizedFn((fill: WsFill) => {
    const obj = {
      ...fill,
      logoUrl: marketDataMap[fill.coin]?.logoUrl || '',
      quoteAsset: marketDataMap[fill.coin]?.quoteAsset || 'USDC',
    };
    setSelectedFill(obj);
    setDetailVisible(true);
  });

  const handleTransferClick = useMemoizedFn((item: AccountHistoryItem) => {
    setSelectedTransfer(item);
    setTransferVisible(true);
  });

  const handleCloseDetail = () => {
    setDetailVisible(false);
    setSelectedFill(null);
  };

  const handleCloseTransfer = () => {
    setTransferVisible(false);
    setSelectedTransfer(null);
  };

  const dismissOverlay = useMemoizedFn(() => {
    if ((detailVisible || transferVisible) && tips.visible) {
      hideTipsPopupIfCurrent(tips);
      return true;
    }
    if (detailVisible) {
      handleCloseDetail();
      return true;
    }
    if (transferVisible) {
      handleCloseTransfer();
      return true;
    }
    return false;
  });
  useImperativeHandle(ref, () => ({ dismissOverlay }), [dismissOverlay]);

  const clearDetailTips = useMemoizedFn(() => {
    if ((detailVisible || transferVisible) && tips.visible) {
      hideTipsPopupIfCurrent(tips);
    }
  });
  useEffect(() => () => clearDetailTips(), [clearDetailTips]);

  const renderItem = useMemoizedFn<ListRenderItem<AccountHistoryItem | WsFill>>(
    ({ item }) => {
      return 'usdValue' in item ? (
        <PerpsHistoryAccountItem data={item} onPress={handleTransferClick} />
      ) : (
        <PerpsHistoryItem
          fill={item}
          orderTpOrSl={fillsOrderTpOrSl[item.oid]}
          onPress={handleItemClick}
          marketData={marketDataMap}
          key={item.hash}
        />
      );
    },
  );

  const listProps: FlatListProps<AccountHistoryItem | WsFill> = {
    data: list,
    style: [styles.list, style],
    showsVerticalScrollIndicator: false,
    ListHeaderComponent,
    ListEmptyComponent: <PerpsHistoryEmpty />,
    ListFooterComponent,
    contentContainerStyle: styles.contentContainer,
    renderItem,
    ItemSeparatorComponent: () => <View style={styles.divider} />,
  };

  return (
    <>
      {scrollHost === 'bottomSheet' ? (
        <BottomSheetFlatList {...listProps} nestedScrollEnabled />
      ) : (
        <FlatList {...listProps} />
      )}
      <PerpsHistoryDetailPopup
        visible={detailVisible}
        orderTpOrSl={
          selectedFill?.oid && fillsOrderTpOrSl[selectedFill.oid]
            ? fillsOrderTpOrSl[selectedFill.oid]
            : undefined
        }
        fill={selectedFill}
        onClose={handleCloseDetail}
      />
      <PerpsHistoryTransferPopup
        visible={transferVisible}
        item={selectedTransfer}
        onClose={handleCloseTransfer}
      />
    </>
  );
};

const getStyle = createGetStylesTurbo(({ colorsTurbo, safeAreaInsets }) => ({
  container: {},
  list: {},
  contentContainer: {
    paddingBottom: getBottomButtonBottomOffset(safeAreaInsets.bottom),
  },
  sectionHeader: {
    marginTop: 24,
    marginBottom: 12,
    paddingHorizontal: 4,
    display: 'flex',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  sectionTitle: {
    fontFamily: 'SF Pro Rounded',
    fontSize: 18,
    lineHeight: 22,
    fontWeight: '700',
    color: colorsTurbo['neutral-title-1'],
  },
  sectionAction: {
    display: 'flex',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  sectionActionText: {
    fontFamily: 'SF Pro Rounded',
    fontSize: 14,
    lineHeight: 20,
    fontWeight: '500',
    color: colorsTurbo['neutral-foot'],
    textAlign: 'right',
  },
  sectionActionIcon: {
    width: 16,
    height: 16,
    marginLeft: 4,
  },
  divider: {
    height: 8,
  },
}));
