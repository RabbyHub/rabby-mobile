import { RootNames } from '@/constant/layout';
import { useRabbyAppNavigation } from '@/hooks/navigation';
import { perpsStore, PositionAndOpenOrder } from '@/hooks/perps/usePerpsStore';
import { useActivityStore } from '@/hooks/storeActivity/useActivityStore';
import { useTheme2024 } from '@/hooks/theme';
import { createGetStyles2024 } from '@/utils/styles';
import { sortBy } from 'lodash';
import React, { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Alert, TouchableOpacity, View } from 'react-native';
import { PerpsPositionItem } from './PerpsPositionItem';
import { useMemoizedFn } from 'ahooks';
import { Text } from '@/components/Typography';
export const PerpsPositionSection: React.FC<{
  positionAndOpenOrders?: PositionAndOpenOrder[];
  handleShowRiskPopup: (coin: string) => void;
  handleCloseRiskPopup: () => void;
  handleActionApproveStatus: () => Promise<void>;
  onCloseAllPositions: () => Promise<void>;
}> = ({
  positionAndOpenOrders,
  handleShowRiskPopup,
  handleCloseRiskPopup,
  handleActionApproveStatus,
  onCloseAllPositions,
}) => {
  const { styles } = useTheme2024({ getStyle });
  const { t } = useTranslation();
  const navigation = useRabbyAppNavigation();
  const marketDataMap = useActivityStore(
    perpsStore,
    s => s.marketDataMap,
    Object.is,
    { storeLabel: 'perps-position-section-market' },
  );
  const list = useMemo(() => {
    return sortBy(
      positionAndOpenOrders || [],
      item => -item.position.marginUsed,
    );
  }, [positionAndOpenOrders]);

  const handleCloseAll = useMemoizedFn(async () => {
    await handleActionApproveStatus();
    Alert.alert(
      t('page.perps.closeAllConfirmTitle'),
      t('page.perps.closeAllConfirmMessage'),
      [
        {
          text: t('global.cancel'),
          style: 'default',
        },
        {
          text: t('global.confirm'),
          style: 'default',
          onPress: () => {
            onCloseAllPositions();
          },
        },
      ],
    );
  });

  if (!positionAndOpenOrders?.length) {
    return null;
  }
  return (
    <View style={styles.container}>
      <View style={styles.sectionHeader}>
        <View style={styles.sectionTitleRow}>
          <View style={styles.sectionTitleBar} />
          <Text style={styles.sectionTitle}>{t('page.perps.positions')}</Text>
        </View>
        <TouchableOpacity
          onPress={() => {
            handleCloseAll();
          }}>
          <Text style={styles.sectionActionText}>
            {t('page.perps.closeAll')}
          </Text>
        </TouchableOpacity>
      </View>
      <View style={styles.content}>
        {list.map((item, index) => {
          return (
            <PerpsPositionItem
              key={index}
              item={item.position}
              openOrders={item.openOrders}
              marketData={marketDataMap[item.position.coin]}
              onPress={() => {
                navigation.push(RootNames.StackTransaction, {
                  screen: RootNames.PerpsMarketDetail,
                  params: {
                    market: item.position.coin,
                  },
                });
              }}
              onShowRiskPopup={handleShowRiskPopup}
            />
          );
        })}
      </View>
    </View>
  );
};

const getStyle = createGetStyles2024(({ colors2024 }) => ({
  container: {},
  sectionHeader: {
    marginTop: 24,
    marginBottom: 12,
    paddingHorizontal: 4,
    display: 'flex',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  sectionTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  sectionTitleBar: {
    width: 4,
    height: 20,
    borderRadius: 100,
    borderCurve: 'continuous',
    backgroundColor: '#50D2C1',
  },
  sectionTitle: {
    fontFamily: 'SF Pro Rounded',
    fontSize: 18,
    lineHeight: 22,
    fontWeight: '700',
    color: colors2024['neutral-title-1'],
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
    lineHeight: 18,
    fontWeight: '500',
    color: colors2024['neutral-secondary'],
    textAlign: 'right',
  },
  sectionActionIcon: {
    width: 16,
    height: 16,
    marginLeft: 4,
  },
  content: {
    display: 'flex',
    flexDirection: 'column',
    gap: 8,
  },
}));
