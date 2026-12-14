import React from 'react';
import { Pressable, View } from 'react-native';
import { useThemeTurbo } from '@/hooks/theme';
import { useTranslation } from 'react-i18next';
import { touchedFeedback } from '@/utils/touch';
import { useStockDetail, type StockSelection } from './useStockDetail';
import { StockChart } from './StockChart';
import { useStockChartFrame } from './useStockChartFrame';
import { StockUnavailablePerpsCard } from './StockUnavailablePerpsCard';
import { StockPerpsCard } from './StockPerpsCard';
import { StockText, StockPlaceholder } from './visual';
import { useFreshStockResponse } from './useStockFreshness';
import type { QuoteStore } from './useStockMarketData';
import type { Range, Session } from './types';

const periods: Range[] = ['1d', '1w', '1m', '6m', '1y'];
export function StockDetailSheet({
  selection,
  select,
  book,
  active,
  session,
  onTrade,
  settled,
  sessionKey,
  since = -Infinity,
}: {
  selection: StockSelection;
  select: (selection: StockSelection) => void;
  book: QuoteStore;
  active: boolean;
  session: Session;
  onTrade: (id: string) => void;
  settled: boolean;
  sessionKey?: string;
  since?: number;
}) {
  const { symbol, range } = selection;
  const { t, i18n } = useTranslation(),
    { colorsTurbo: c } = useThemeTurbo();
  const {
    detail,
    description,
    line,
    points,
    codes,
    name,
    pair,
    companyLogoUrls,
    regularQuote,
    hasQuotePacket,
  } = useStockDetail(
    selection,
    book,
    active,
    session,
    sessionKey,
    i18n.language,
  );
  const candle = line.data;
  const freshCandle = useFreshStockResponse(
    candle?.server_time,
    line.received,
    active && !!candle?.is_live,
    since,
  );
  const last = points[points.length - 1];
  const hasTrade =
    regularQuote?.price != null &&
    regularQuote.updated_at != null &&
    last?.displayPrice === regularQuote.price &&
    (last.tradeTime ?? last.time) === regularQuote.updated_at;
  const chartReady =
    !candle?.is_live ||
    (active &&
      session === 'regular' &&
      (hasQuotePacket ? hasTrade : freshCandle));
  const { frame, measurement, onLayout } = useStockChartFrame(
    candle && chartReady && (active || candle.range === range)
      ? {
          points,
          range: candle.range,
          inspectionKey: symbol + ':' + candle.range,
          live: session === 'regular' && candle.is_live,
          reference:
            candle.prev_close == null ? undefined : Number(candle.prev_close),
          domain:
            candle.session_open_at != null && candle.session_close_at != null
              ? [candle.session_open_at, candle.session_close_at]
              : undefined,
        }
      : undefined,
    symbol + ':' + (sessionKey ?? session),
    range,
    i18n.language,
  );
  const displayedRange = frame?.range ?? range;
  return (
    <>
      <View style={{ paddingHorizontal: 16, gap: 16 }}>
        <View style={{ gap: 12 }}>
          <View style={{ gap: 4 }}>
            <View
              style={{ flexDirection: 'row', alignItems: 'baseline', gap: 4 }}>
              <StockText
                numberOfLines={1}
                style={{ flexShrink: 1 }}
                size={20}
                height={24}
                weight="bold">
                {name}
              </StockText>
              <StockText
                weight="medium"
                size={16}
                height={20}
                color={c['neutral-secondary']}>
                {symbol}
              </StockText>
            </View>
            <View style={{ minHeight: 32 }}>
              {detail.error && !detail.data ? (
                <StockText size={13} height={16} onPress={detail.retry}>
                  {t('page.stocks.retry')}
                </StockText>
              ) : description ? (
                <StockText size={13} height={16} color={c['neutral-foot']}>
                  {description}
                </StockText>
              ) : null}
            </View>
          </View>
          {codes.length > 1 && (
            <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
              {codes.map(code => (
                <Pressable
                  key={code.symbol}
                  accessibilityRole="tab"
                  accessibilityState={{ selected: symbol === code.symbol }}
                  onPress={() => select({ ...selection, symbol: code.symbol })}
                  style={{
                    flexDirection: 'row',
                    gap: 4,
                    paddingHorizontal: 12,
                    paddingVertical: 6,
                    borderRadius: 8,
                    backgroundColor:
                      symbol === code.symbol ? c['neutral-bg-5'] : undefined,
                  }}>
                  <StockText
                    size={13}
                    height={16}
                    weight={symbol === code.symbol ? 'bold' : 'medium'}>
                    {code.symbol}
                  </StockText>
                  <StockText
                    size={13}
                    height={16}
                    color={c['neutral-secondary']}>
                    {code.class_name}
                  </StockText>
                </Pressable>
              ))}
            </View>
          )}
        </View>
        {/* Keep loading and measured chart content in the same layout slot. */}
        <View style={{ height: 248 }} onLayout={onLayout}>
          {measurement}
          {frame ? (
            <StockChart {...frame} />
          ) : (
            <View
              style={{
                flex: 1,
                justifyContent: 'center',
                alignItems: 'center',
              }}>
              <StockPlaceholder width="100%" height={160} />
              {line.error && active ? (
                <StockText onPress={line.retry}>
                  {t('page.stocks.retry')}
                </StockText>
              ) : null}
            </View>
          )}
          {frame && !active && !frame.live && frame.points.length > 0 && (
            <StockText size={12} style={{ position: 'absolute', top: 0 }}>
              {t('page.stocks.cachedAt', {
                time: new Date(
                  frame.points[frame.points.length - 1].time * 1000,
                ).toLocaleDateString(i18n.language),
              })}
            </StockText>
          )}
          {frame && active && line.error && (
            <StockText
              style={{ position: 'absolute', top: 0, right: 0 }}
              onPress={line.retry}>
              {t('page.stocks.retry')}
            </StockText>
          )}
        </View>
        <View style={{ flexDirection: 'row' }}>
          {periods.map(value => (
            <Pressable
              key={value}
              accessibilityRole="tab"
              accessibilityState={{
                selected: value === displayedRange,
                busy: (!frame || displayedRange !== range) && value === range,
              }}
              onPress={() => {
                if (value === range) {
                  return;
                }
                touchedFeedback();
                select({ ...selection, range: value });
              }}
              style={{
                height: 24,
                flex: 1,
                alignItems: 'center',
                justifyContent: 'center',
                borderRadius: 5,
                backgroundColor:
                  value === displayedRange ? c['neutral-bg-5'] : undefined,
              }}>
              <StockText
                size={12}
                height={16}
                weight={value === displayedRange ? 'bold' : 'medium'}>
                {value === '1w' ? '7D' : value.toUpperCase()}
              </StockText>
            </Pressable>
          ))}
        </View>
      </View>
      <View style={{ minHeight: 104, paddingHorizontal: 12, marginTop: 8 }}>
        {pair ? (
          <StockPerpsCard
            key={pair.pair_id}
            pair={pair}
            symbol={symbol}
            companyLogoUrls={companyLogoUrls}
            active={active}
            settled={settled}
            onTrade={onTrade}
          />
        ) : pair === null ? (
          <StockUnavailablePerpsCard
            symbol={symbol}
            companyLogoUrls={companyLogoUrls}
          />
        ) : null}
      </View>
    </>
  );
}
