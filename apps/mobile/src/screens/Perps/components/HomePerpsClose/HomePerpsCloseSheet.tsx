import { Text } from '@/components/Typography';
import { WalletIcon } from '@/components2024/WalletIcon/WalletIcon';
import { useRabbyAppNavigation } from '@/hooks/navigation';
import { navigateToPreferredPerps } from '@/hooks/perps/navigation/navigateToPreferredPerps';
import {
  judgeIsBuilderFeeNeedApprove,
  judgeIsUserAgentIsExpired,
} from '@/hooks/perps/perpsActionError';
import { showToast } from '@/hooks/perps/showToast';
import { perpsStore } from '@/hooks/perps/usePerpsStore';
import { useActivityStore } from '@/hooks/storeActivity/useActivityStore';
import { useTheme2024 } from '@/hooks/theme';
import { PerpsClosePositionPopup } from '@/screens/PerpsMarketDetail/components/PerpsClosePositionPopup';
import { getPerpsProOrderErrorText } from '@/screens/PerpsPro/utils/orderError';
import { ellipsisAddress } from '@/utils/address';
import { track } from '@/utils/analytics';
import { formatPerpsCoin, getFallbackCoinLogoUrl } from '@/utils/perps';
import { createGetStyles2024 } from '@/utils/styles';
import * as Sentry from '@sentry/react-native';
import { useMemoizedFn } from 'ahooks';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { BackHandler, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { closeHomePosition } from './closeHomePosition';
import { buildHomePerpsCloseResult } from './closeResult';
import {
  clearHomePerpsClose,
  type HomePerpsCloseTarget,
} from './closeTargetStore';
import {
  getHomePerpsCloseResultHeight,
  HomePerpsCloseResultView,
  type HomePerpsClosedPosition,
} from './HomePerpsCloseResultView';

type Phase =
  | { kind: 'edit' }
  | { kind: 'closing' }
  | { kind: 'closed'; closed: HomePerpsClosedPosition };

const EDIT: Phase = { kind: 'edit' };

export const HomePerpsCloseSheet: React.FC<{
  target: HomePerpsCloseTarget;
}> = ({ target }) => {
  const { account, coin } = target;
  const { styles } = useTheme2024({ getStyle });
  const { t } = useTranslation();
  const navigation = useRabbyAppNavigation();
  const insets = useSafeAreaInsets();
  const [visible, setVisible] = useState(true);
  const [phase, setPhase] = useState<Phase>(EDIT);
  const closingRef = useRef(false);

  const selectPosition = useCallback(
    (state: ReturnType<typeof perpsStore.getState>) =>
      state.clearinghouseStateMap[
        account.address.toLowerCase()
      ]?.assetPositions.find(item => item.position.coin === coin)?.position,
    [account.address, coin],
  );
  const livePosition = useActivityStore(perpsStore, selectPosition, Object.is, {
    storeLabel: 'home-perps-close-position',
  });
  const market = useActivityStore(
    perpsStore,
    useCallback(state => state.marketDataMap[coin], [coin]),
    Object.is,
    { storeLabel: 'home-perps-close-market' },
  );
  // A full close drops the position before its result is known.
  const lastPositionRef = useRef(livePosition);
  if (livePosition) {
    lastPositionRef.current = livePosition;
  }
  const position = lastPositionRef.current;

  const close = useMemoizedFn(() => {
    if (!closingRef.current) {
      setVisible(false);
    }
  });

  const isEditing = phase.kind === 'edit';
  const isGone = !livePosition;
  useEffect(() => {
    // Ask the store itself: the activity snapshot is only as fresh as its last
    // subscriber, so the first render can still miss a new position.
    if (!isEditing || !isGone || selectPosition(perpsStore.getState())) {
      return;
    }
    if (lastPositionRef.current) {
      close();
    } else {
      // Nothing was presented, so no dismissal will release the target.
      clearHomePerpsClose();
    }
  }, [close, isEditing, isGone, selectPosition]);

  const handleBack = useMemoizedFn(() => {
    close();
    return true;
  });
  useEffect(() => {
    if (!visible) {
      return;
    }
    // Registered once, so a password or signing sheet opened later owns Back.
    const subscription = BackHandler.addEventListener(
      'hardwareBackPress',
      handleBack,
    );
    return () => subscription.remove();
  }, [handleBack, visible]);

  const coinName = formatPerpsCoin(market?.displayName || coin);
  const quoteAsset = market?.quoteAsset || 'USDC';

  const reportFailure = async (
    error: string,
    belowMinimum: boolean,
    isLong: boolean,
  ) => {
    if (
      (await judgeIsUserAgentIsExpired(error)) ||
      judgeIsBuilderFeeNeedApprove(error)
    ) {
      return;
    }
    if (belowMinimum) {
      showToast(t('page.perps.pro.positions.minimumCloseAmount'), 'error');
      return;
    }
    showToast(
      getPerpsProOrderErrorText({
        message: error || t('page.perps.pro.positions.closeFailed'),
        side: isLong ? 'sell' : 'buy',
        t,
      }),
      'error',
    );
    Sentry.captureException(
      new Error(`Home Perps close failed: ${error || 'data unavailable'}`),
    );
  };

  const handleClosePosition = useMemoizedFn(
    async ({ closePercent }: { closePercent: number }) => {
      if (!position || closingRef.current) {
        return;
      }
      closingRef.current = true;
      setPhase({ kind: 'closing' });
      const isLong = Number(position.szi) > 0;
      let nextPhase: Phase = EDIT;
      try {
        const outcome = await closeHomePosition({
          account,
          closePercent,
          position,
        });
        switch (outcome.kind) {
          case 'closed':
            track('perps_close_order_placed', {
              close_source: 'home_card',
              close_scope: 'single',
              order_type: 'market',
              order_status: 'filled',
              is_full_close: closePercent === 100,
            });
            nextPhase = {
              closed: {
                ...buildHomePerpsCloseResult(position, outcome.fill),
                coinName,
                isCross: position.leverage.type === 'cross',
                isLong,
                leverage: position.leverage.value,
                logoUrl: market?.logoUrl || getFallbackCoinLogoUrl(coin),
                quoteAsset,
              },
              kind: 'closed',
            };
            break;
          case 'changed':
            showToast(
              t('page.perps.pro.positions.closeContextChanged'),
              'error',
            );
            break;
          case 'unknown':
            showToast(t('page.perps.pro.trade.unknownOutcome'), 'error');
            if (outcome.refreshError) {
              Sentry.captureException(
                new Error(
                  `Home Perps close reconciliation failed: ${outcome.refreshError}`,
                ),
              );
            }
            break;
          case 'failed':
            await reportFailure(outcome.error, outcome.belowMinimum, isLong);
            break;
          case 'cancelled':
            break;
        }
      } finally {
        closingRef.current = false;
        setPhase(nextPhase);
      }
    },
  );

  const handleViewInPerps = useMemoizedFn(() => {
    close();
    void navigateToPreferredPerps({
      account,
      navigation,
      source: 'home-position-close',
    });
  });

  if (!position) {
    return null;
  }

  const size = Math.abs(Number(position.szi));

  return (
    <PerpsClosePositionPopup
      visible={visible}
      coin={coin}
      displayName={coinName}
      direction={Number(position.szi) > 0 ? 'Long' : 'Short'}
      positionSize={String(size)}
      marginUsed={Number(position.marginUsed)}
      markPrice={
        Number(market?.markPx) || Number(position.positionValue) / size
      }
      entryPrice={Number(position.entryPx)}
      szDecimals={
        market?.szDecimals ?? (position.szi.split('.')[1]?.length || 0)
      }
      quoteAsset={quoteAsset}
      providerFee={0}
      pnl={Number(position.unrealizedPnl)}
      accountRow={{
        label: t('page.perps.assetPage.account'),
        value: (
          <View style={styles.account}>
            <WalletIcon
              width={16}
              height={16}
              type={account.brandName}
              address={account.address}
            />
            <Text style={styles.accountName} numberOfLines={1}>
              {account.aliasName || ellipsisAddress(account.address)}
            </Text>
          </View>
        ),
      }}
      marketOnly
      closingText={t('page.perps.assetPage.closing')}
      result={
        phase.kind === 'closed'
          ? {
              background: phase.closed.pnl >= 0 ? 'bg1' : 'bg0',
              content: (
                <HomePerpsCloseResultView
                  account={account}
                  closed={phase.closed}
                  onClose={close}
                  onViewInPerps={handleViewInPerps}
                />
              ),
              height: getHomePerpsCloseResultHeight(
                phase.closed,
                insets.bottom,
              ),
            }
          : undefined
      }
      onCancel={clearHomePerpsClose}
      onConfirm={noop}
      handleClosePosition={handleClosePosition}
    />
  );
};

/** The sheet stays open after confirming: it shows the result, or a retry. */
const noop = () => {};

const getStyle = createGetStyles2024(({ colors2024 }) => ({
  account: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    flexShrink: 1,
  },
  accountName: {
    fontFamily: 'SF Pro Rounded',
    fontSize: 16,
    lineHeight: 20,
    fontWeight: '500',
    flexShrink: 1,
    color: colors2024['neutral-title-1'],
  },
}));
