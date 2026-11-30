import React, { useEffect, useState } from 'react';
import { View, Pressable } from 'react-native';
import LinearGradient from 'react-native-linear-gradient';
import { useTranslation } from 'react-i18next';
import { perpsStore, usePerpsStore } from '@/hooks/perps/usePerpsStore';
import { apisPerps } from '@/core/apis/perps';
import type { WsActiveAssetCtx } from '@rabby-wallet/hyperliquid-sdk';
import { PerpsProMarketLogo } from '@/screens/PerpsPro/components/market/PerpsProMarketLogo';
import Mark from '@/assets2024/icons/stocks/perps-mark.svg';
import Chevron from '@/assets2024/icons/stocks/trade-chevron.svg';
import { useTheme2024 } from '@/hooks/theme';
import { formatPercent } from './chartData';
import { StockText, changeColor } from './visual';
import type { Contract } from './types';

export function StockPerpsCard({
  pair,
  onTrade,
  active,
}: {
  pair: Contract;
  onTrade: (id: string) => void;
  active: boolean;
}) {
  const { colors2024: c, isLight } = useTheme2024(),
    { t } = useTranslation();
  const market = perpsStore(s => s.marketDataMap[pair.pair_id]);
  const { fetchMarketData } = usePerpsStore();
  useEffect(() => {
    if (active && !perpsStore.getState().marketDataMap[pair.pair_id])
      void fetchMarketData();
  }, [pair.pair_id, active, fetchMarketData]);
  const [ctx, setCtx] = useState<WsActiveAssetCtx['ctx']>();
  useEffect(() => {
    if (!active) return;
    let subscribed = true;
    const subscription = apisPerps
      .getPerpsSDK()
      .ws.subscribeToActiveAssetCtx(pair.pair_id, message => {
        if (subscribed && message.coin === pair.pair_id) setCtx(message.ctx);
      });
    return () => {
      subscribed = false;
      subscription.unsubscribe();
    };
  }, [active, pair.pair_id]);
  const price = ctx?.markPx || market?.markPx;
  const prev = Number(ctx?.prevDayPx || market?.prevDayPx);
  const change = price && prev > 0 ? Number(price) / prev - 1 : null;
  return (
    <Pressable accessibilityRole="button" onPress={() => onTrade(pair.pair_id)}>
      <LinearGradient
        colors={[c['perps-card-start'], c['perps-card-end']]}
        style={{
          paddingHorizontal: 12,
          paddingVertical: 16,
          borderRadius: 12,
          gap: 12,
        }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
          <Mark width={14} height={14} color={c['perps-accent']} />
          <StockText size={12} height={16} color={c['neutral-secondary']}>
            {t('page.stocks.availablePerps')}
          </StockText>
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <PerpsProMarketLogo
            size={36}
            marketKey={pair.pair_id}
            logoUrl={market?.logoUrl || ''}
            isLight={isLight}
          />
          <View style={{ flex: 1 }}>
            <View
              style={{ flexDirection: 'row', gap: 4, alignItems: 'center' }}>
              <StockText weight="bold" size={16} height={20}>
                {pair.pair_name}
              </StockText>
              <StockText
                size={12}
                height={16}
                color={c['neutral-foot']}
                style={{
                  backgroundColor: c['neutral-bg-5'],
                  paddingHorizontal: 4,
                  borderRadius: 4,
                }}>
                {pair.max_leverage}x
              </StockText>
            </View>
            <View
              style={{ flexDirection: 'row', gap: 4, alignItems: 'center' }}>
              <StockText>{price ? '$' + price : '—'}</StockText>
              <StockText size={12} height={16} color={changeColor(c, change)}>
                {formatPercent(change)}
              </StockText>
            </View>
          </View>
          <StockText color={c['perps-accent']}>
            {t('page.stocks.trade')}
          </StockText>
          <Chevron width={14} height={14} color={c['perps-accent']} />
        </View>
      </LinearGradient>
    </Pressable>
  );
}
