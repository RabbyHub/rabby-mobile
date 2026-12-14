import { openapi } from '@/core/request';
import { useThemeTurbo } from '@/hooks/theme';
import addressBalanceStore from '@/store/balance';
import accountStore from '@/store/account';
import { findChainByServerID } from '@/utils/chain';
import { createGetStylesTurbo } from '@/utils/styles';
import { useTranslation } from 'react-i18next';
import { Image, View } from 'react-native';
import useAsync from 'react-use/lib/useAsync';
import RcIconTipsCC from '@/assets2024/icons/offlineChain/info-cc.svg';
import RcIconCloseCC from '@/assets2024/icons/offlineChain/close-cc.svg';
import { TouchableOpacity } from 'react-native';
import dayjs from 'dayjs';
import { useCallback, useEffect, useMemo } from 'react';
import { MODAL_NAMES } from '@/components/GlobalBottomSheetModal/types';
import {
  createGlobalBottomSheetModalTurbo,
  removeGlobalBottomSheetModalTurbo,
} from '@/components/GlobalBottomSheetModal';
import { useMockDataForHomeCenterArea } from '../hooks/homeCenterArea';
import { isNonPublicProductionEnv } from '@/constant';
import { Text } from '@/components/Typography';
import { withOfflineChainService } from './offlineChainServiceDependencies';
import {
  clearOfflineChainTips,
  closedTipsStore,
  hydrateClosedTipsChains,
  setClosedTipsChain,
} from './offlineChainState';
import { useActivityStore } from '@/hooks/storeActivity/useActivityStore';
import { useShallow } from 'zustand/react/shallow';

export const useMockClearOfflineChainTips = () => {
  return { clearOfflineChainTips };
};

export const useOfflineChain = () => {
  useEffect(() => {
    hydrateClosedTipsChains().catch(console.error);
  }, []);

  const { closedTipsChains, closedTipsHydrated } = useActivityStore(
    closedTipsStore,
    useShallow(state => ({
      closedTipsChains: state.closedTipsChains,
      closedTipsHydrated: state.hydrated,
    })),
    Object.is,
    { storeLabel: 'offline-chain-tips' },
  );
  const accounts = useActivityStore(
    accountStore.useStore,
    state => state.accounts,
    Object.is,
    { storeLabel: 'offline-chain-accounts' },
  );
  const { mockData } = useMockDataForHomeCenterArea();
  const { value: offlineList } = useAsync(async () => {
    // leave here for mock data
    if (isNonPublicProductionEnv && mockData.forceShowOffchainNotify) {
      return [
        { id: 'eth', offline_at: dayjs().add(6, 'day').unix() }, // Example data
        { id: 'bsc', offline_at: dayjs().add(6, 'day').unix() }, // Example data
        { id: 'polygon', offline_at: dayjs().add(6, 'day').unix() }, // Example data
      ];
    }

    return openapi.getOfflineChainList();
  }, [mockData.forceShowOffchainNotify]);
  const balanceAddresses = useMemo(
    () => accounts.map(account => account.address.toLowerCase()),
    [accounts],
  );
  const accountChainBalanceList = useActivityStore(
    addressBalanceStore.useStore,
    useShallow(state =>
      balanceAddresses.map(address => state.valueMap[address]?.chainList || []),
    ),
    Object.is,
    { storeLabel: 'offline-chain-balances' },
  );

  const list = useMemo(() => {
    return offlineList
      ?.filter(e => {
        const isIn7days = dayjs
          .unix(e.offline_at)
          .isBefore(dayjs().add(7, 'day'));
        const isExpired = dayjs().isAfter(dayjs.unix(e.offline_at));
        if (!isIn7days || isExpired) {
          return false;
        }

        if (mockData.forceShowOffchainNotify) {
          return true;
        }
        return accountChainBalanceList.some(chainBalance =>
          chainBalance?.some(chain => chain.id === e.id && chain.usd_value > 1),
        );
      })
      .sort((a, b) => a.offline_at - b.offline_at);
  }, [accountChainBalanceList, offlineList, mockData.forceShowOffchainNotify]);

  const displayWillClosedChain = useMemo(
    () =>
      closedTipsHydrated
        ? list?.filter(e => !closedTipsChains?.includes(e.id))?.[0]
        : undefined,
    [closedTipsChains, closedTipsHydrated, list],
  );

  const offlineChainInfo = useMemo(
    () =>
      displayWillClosedChain?.id
        ? findChainByServerID(displayWillClosedChain?.id)
        : null,
    [displayWillClosedChain?.id],
  );

  return {
    displayWillClosedChain,
    setClosedTipsChain,
    offlineChainInfo,
  };
};

const OfflineChainNotifyContent = ({
  data,
  style,
}: {
  data: ReturnType<typeof useOfflineChain>;
  style?: RNViewProps['style'];
}) => {
  const { t } = useTranslation();
  const { styles, colorsTurbo } = useThemeTurbo({ getStyle });
  const {
    displayWillClosedChain,
    setClosedTipsChain: setClosedTipsChainForNotify,
    offlineChainInfo: chainInfo,
  } = data;

  const handleClose = useCallback(() => {
    if (displayWillClosedChain?.id) {
      setClosedTipsChainForNotify(displayWillClosedChain?.id);
    }
  }, [displayWillClosedChain, setClosedTipsChainForNotify]);

  const showTips = useCallback(() => {
    if (!chainInfo || !displayWillClosedChain) {
      return;
    }
    const modalId = createGlobalBottomSheetModalTurbo({
      name: MODAL_NAMES.DESCRIPTION,
      title: t('page.dashboard.offlineChain.chain', {
        chain: chainInfo.name,
      }),
      sections: [],
      content: (
        <>
          <Text style={styles.tipsDesc}>
            {t('page.dashboard.offlineChain.tips', {
              chain: chainInfo.name,
              date: dayjs
                .unix(displayWillClosedChain.offline_at)
                .format('YYYY/MM/DD'),
            })}
          </Text>
        </>
      ),
      bottomSheetModalProps: {
        enableContentPanningGesture: true,
        enablePanDownToClose: true,
        enableDismissOnClose: true,
        snapPoints: [350],
      },
      nextButtonProps: {
        title: (
          <Text style={styles.closeModalBtnText}>
            {t('page.tokenDetail.excludeBalanceTipsButton')}
          </Text>
        ),
        titleStyle: styles.title,
        onPress: () => {
          removeGlobalBottomSheetModalTurbo(modalId);
        },
      },
    });
  }, [
    chainInfo,
    displayWillClosedChain,
    t,
    styles.tipsDesc,
    styles.closeModalBtnText,
    styles.title,
  ]);

  // delegate outer to place empty holder
  if (!displayWillClosedChain || !chainInfo) {
    return null;
  }

  return (
    <View style={[styles.container, style]}>
      <Image source={{ uri: chainInfo.logo }} style={styles.logo} />

      <View style={styles.textWrapper}>
        <Text style={styles.text} numberOfLines={3} ellipsizeMode="tail">
          {t('page.dashboard.offlineChain.chain', {
            chain: chainInfo.name,
          })}
        </Text>
      </View>

      <View style={styles.actions}>
        <TouchableOpacity onPress={showTips} style={styles.iconButton}>
          <RcIconTipsCC
            color={colorsTurbo['orange-default']}
            width={16}
            height={16}
          />
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.iconButton, styles.closeButton]}
          onPress={handleClose}>
          <RcIconCloseCC
            color={colorsTurbo['orange-default']}
            width={16}
            height={16}
          />
        </TouchableOpacity>
      </View>
    </View>
  );
};

export const OfflineChainNotify = withOfflineChainService(
  OfflineChainNotifyContent,
);

const getStyle = createGetStylesTurbo(({ colorsTurbo }) => ({
  container: {
    marginHorizontal: 15,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 12,
    borderCurve: 'continuous',
    backgroundColor: colorsTurbo['orange-light-1'],
    flexDirection: 'row',
    alignItems: 'center',
  },
  containerNone: {
    display: 'none',
  },
  logo: {
    width: 16,
    height: 16,
    borderRadius: 9999,
    borderCurve: 'continuous',
  },
  textWrapper: {
    flex: 1,
    minWidth: 0,
    marginLeft: 4,
  },
  text: {
    color: colorsTurbo['orange-default'],
    fontFamily: 'SF Pro Rounded',
    fontSize: 16,
    fontStyle: 'normal',
    fontWeight: 500,
    lineHeight: 20,
  },
  actions: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
    marginLeft: 12,
  },
  iconButton: {
    width: 20,
    height: 24,
    alignItems: 'center',
    justifyContent: 'center',
  },
  closeButton: {
    marginLeft: 12,
  },

  title: {
    fontSize: 20,
    fontWeight: '700',
    fontFamily: 'SF Pro Rounded',
    color: colorsTurbo['neutral-title-1'],
    lineHeight: 24,
    marginTop: 5,
  },
  closeModalBtnText: {
    fontSize: 20,
    color: colorsTurbo['neutral-InvertHighlight'],
    fontWeight: '700',
    fontFamily: 'SF Pro Rounded',
  },

  tipsDesc: {
    paddingTop: 22,
    color: colorsTurbo['neutral-secondary'],
    fontFamily: 'SF Pro Rounded',
    fontSize: 16,
    fontStyle: 'normal',
    fontWeight: '400',
    lineHeight: 20,
    textAlign: 'left',
  },
}));
