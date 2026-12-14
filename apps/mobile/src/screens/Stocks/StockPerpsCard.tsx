import React, { useEffect, useState } from 'react';
import { View, Pressable, StyleSheet, InteractionManager } from 'react-native';
import LinearGradient from 'react-native-linear-gradient';
import { useTranslation } from 'react-i18next';
import { perpsStore, usePerpsStore } from '@/hooks/perps/usePerpsStore';
import { apisPerps } from '@/core/apis/perps';
import type { WsActiveAssetCtx } from '@rabby-wallet/hyperliquid-sdk';
import { PerpsProMarketLogo } from '@/screens/PerpsPro/components/market/PerpsProMarketLogo';
import Mark from '@/assets2024/icons/stocks/perps-mark.svg';
import Chevron from '@/assets2024/icons/stocks/trade-chevron.svg';
import { useThemeTurbo } from '@/hooks/theme';
import { formatPerpsProMarketSelectorPrice } from '@/screens/PerpsPro/utils/format';
import { formatPercent } from './chartData';
import { StockText, StockPlaceholder, changeColor } from './visual';
import { prepareTransactionNavigatorForPerpsNavigation } from '@/perfs/preloads';
import { QUOTE_MAX_AGE, useBeforeDeadline } from './useStockFreshness';
import type { Contract } from './types';

export function StockPerpsCard({
  pair,
  symbol,
  companyLogoUrls,
  onTrade,
  active,
  settled,
}: {
  pair: Contract;
  symbol: string;
  companyLogoUrls: readonly string[];
  onTrade: (id: string) => void;
  settled: boolean;
  active: boolean;
}) {
  const { colorsTurbo: c, isLight } = useThemeTurbo(),
    { t } = useTranslation();
  useEffect(() => {
    if (!active || !settled) {
      return;
    }
    const task = InteractionManager.runAfterInteractions(() => {
      void prepareTransactionNavigatorForPerpsNavigation().catch(
        () => undefined,
      );
    });
    return () => task.cancel();
  }, [active, settled]);
  const market = perpsStore(s => s.marketDataMap[pair.pair_id]);
  const { fetchMarketData } = usePerpsStore();
  useEffect(() => {
    if (active && !perpsStore.getState().marketDataMap[pair.pair_id]) {
      void fetchMarketData();
    }
  }, [pair.pair_id, active, fetchMarketData]);
  const [ctx, setCtx] = useState<{
    value: WsActiveAssetCtx['ctx'];
    expires: number;
  }>();
  useEffect(() => {
    setCtx(undefined);
    if (!active) {
      return;
    }
    let subscribed = true;
    const subscription = apisPerps
      .getPerpsSDK()
      .ws.subscribeToActiveAssetCtx(pair.pair_id, message => {
        if (subscribed && message.coin === pair.pair_id) {
          setCtx({ value: message.ctx, expires: Date.now() + QUOTE_MAX_AGE });
        }
      });
    return () => {
      subscribed = false;
      subscription.unsubscribe();
    };
  }, [active, pair.pair_id]);
  const fresh = useBeforeDeadline(ctx?.expires ?? 0, active);
  const price = active && fresh ? ctx?.value.markPx : undefined;
  const slash = pair.pair_name.lastIndexOf('/');
  const base = slash < 0 ? pair.pair_name : pair.pair_name.slice(0, slash);
  const quote = slash < 0 ? '' : pair.pair_name.slice(slash);
  const prev = Number(ctx?.value.prevDayPx);
  const change = price && prev > 0 ? Number(price) / prev - 1 : null;
  return (
    <Pressable accessibilityRole="button" onPress={() => onTrade(pair.pair_id)}>
      <View
        style={{
          paddingHorizontal: 12,
          paddingVertical: 16,
          borderRadius: 12,
          overflow: 'hidden',
          gap: 14,
        }}>
        {/* Keep padding on a Fabric View: the iOS legacy gradient is inset
            to its content frame and cannot also own the content layout. */}
        <LinearGradient
          pointerEvents="none"
          colors={[c['perps-card-start'], c['perps-card-end']]}
          style={StyleSheet.absoluteFill}
        />
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 2 }}>
          <Mark width={16} height={16} color={c['perps-accent']} />
          <StockText
            size={12}
            height={16}
            weight="medium"
            color={c['neutral-secondary']}>
            {t('page.stocks.availablePerps')}
          </StockText>
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <PerpsProMarketLogo
            size={36}
            marketKey={symbol + ':' + pair.pair_id}
            logoUrl={market?.logoUrl || ''}
            fallbackLogoUrls={companyLogoUrls}
            isLight={isLight}
          />
          <View style={{ flex: 1, gap: 4 }}>
            <View
              style={{ flexDirection: 'row', gap: 4, alignItems: 'center' }}>
              <StockText weight="bold" size={16} height={20}>
                {base}
                <StockText
                  weight="bold"
                  size={14}
                  height={18}
                  color={c['neutral-foot']}>
                  {quote}
                </StockText>
              </StockText>
              <StockText
                size={12}
                height={16}
                weight="medium"
                color={c['neutral-foot']}
                style={{
                  backgroundColor: c['neutral-bg-0'],
                  paddingHorizontal: 4,
                  paddingVertical: 1,
                  borderRadius: 4,
                }}>
                {pair.max_leverage}x
              </StockText>
            </View>
            <View
              style={{ flexDirection: 'row', gap: 4, alignItems: 'center' }}>
              {price ? (
                <StockText weight="medium" color={c['neutral-body']}>
                  {'$' +
                    formatPerpsProMarketSelectorPrice(
                      Number(price),
                      market?.pxDecimals,
                    )}
                </StockText>
              ) : (
                <StockPlaceholder width={56} height={14} />
              )}
              {change != null ? (
                <StockText
                  size={12}
                  height={16}
                  weight="medium"
                  color={changeColor(c, change)}>
                  {formatPercent(change)}
                </StockText>
              ) : (
                <StockPlaceholder width={40} height={12} />
              )}
            </View>
          </View>
          <View style={{ flexDirection: 'row', alignItems: 'center' }}>
            <StockText
              size={16}
              height={20}
              weight="medium"
              color={c['perps-accent']}>
              {t('page.stocks.trade')}
            </StockText>
            <Chevron width={20} height={20} color={c['perps-accent']} />
          </View>
        </View>
      </View>
    </Pressable>
  );
}
