import React, { memo, useMemo } from 'react';
import { Pressable, View } from 'react-native';
import { useTheme2024 } from '@/hooks/theme';
import { StockChart } from './StockChart';
import { changeColor, SessionIcon, StockText } from './visual';
import { formatCap, formatPercent, sparkPoints } from './chartData';
import type { Stock, Session } from './types';
import { useStockQuote, type QuoteStore } from './useStockMarketData';

export const StockRow = memo(function StockRow({
  item,
  session,
  listSession,
  book,
  asOf,
  active,
  visible,
  onOpen,
}: {
  item: Stock;
  session: Session;
  listSession: Session;
  book: QuoteStore;
  asOf: number;
  active: boolean;
  visible: boolean;
  onOpen: (item: Stock) => void;
}) {
  const { colors2024: c, isLight } = useTheme2024();
  const currentQuote = useStockQuote(book, item.symbol, asOf, active);
  const quote = currentQuote ?? item;
  const quoteSession = currentQuote?.session ?? listSession;
  const live = session === 'regular' && item.sparkline.is_live;
  const price = live ? quote.price : null;
  const updatedAt = live ? quote.updated_at : null;
  const points = useMemo(
    () => (visible ? sparkPoints(item.sparkline, price, updatedAt) : []),
    [item.sparkline, price, updatedAt, visible],
  );
  const ext =
    session !== 'regular' && quoteSession !== 'regular' ? quote.ext : null;
  // A response may carry the last trade from an earlier extended session.
  const currentExt = ext?.session === quoteSession ? ext : null;
  return (
    <Pressable
      accessibilityRole="button"
      onPress={() => onOpen(item)}
      style={{
        height: 76,
        padding: 12,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
        backgroundColor: c[isLight ? 'neutral-bg-1' : 'neutral-bg-2'],
      }}>
      <View style={{ flex: 1, gap: 4 }}>
        <StockText numberOfLines={1} size={16} height={20} weight="bold">
          {item.name}
        </StockText>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
          <StockText
            numberOfLines={1}
            style={{ flexShrink: 1 }}
            weight="medium"
            color={c['neutral-secondary']}>
            {item.symbol}
            {item.siblings.length ? '…' : ''}
          </StockText>
          {item.perps && (
            <View
              style={{
                paddingHorizontal: 4,
                borderRadius: 4,
                backgroundColor: c['neutral-bg-5'],
              }}>
              <StockText size={12} height={16} color={c['neutral-foot']}>
                {item.perps.max_leverage}x
              </StockText>
            </View>
          )}
        </View>
      </View>
      {visible ? (
        <StockChart
          mini
          live={live}
          points={points}
          reference={
            item.sparkline.prev_close === null
              ? undefined
              : Number(item.sparkline.prev_close)
          }
        />
      ) : (
        <View style={{ width: 60, height: 36 }} />
      )}
      <View style={{ width: '26%', alignItems: 'flex-end', gap: 4 }}>
        <StockText
          size={16}
          height={20}
          weight="bold"
          numberOfLines={1}
          adjustsFontSizeToFit>
          {quote.price ?? '—'}
        </StockText>
        <StockText size={13} height={16} color={c['neutral-secondary']}>
          {formatCap(quote.market_cap)}
        </StockText>
      </View>
      <View style={{ width: 60, gap: 4, alignItems: 'flex-end' }}>
        <View
          style={{
            width: 60,
            height: session === 'regular' ? 32 : 24,
            borderRadius: 6,
            paddingHorizontal: 2,
            alignItems: 'center',
            justifyContent: 'center',
            backgroundColor: changeColor(c, quote.change_pct),
          }}>
          <StockText
            size={13}
            height={16}
            weight="bold"
            color={c['neutral-InvertHighlight']}
            numberOfLines={1}
            adjustsFontSizeToFit>
            {formatPercent(quote.change_pct)}
          </StockText>
        </View>
        {ext && (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 2 }}>
            <SessionIcon session={quoteSession} size={14} />
            <StockText
              numberOfLines={1}
              adjustsFontSizeToFit
              size={12}
              height={16}
              color={changeColor(c, currentExt?.change_pct)}>
              {currentExt ? formatPercent(currentExt.change_pct) : '--'}
            </StockText>
          </View>
        )}
      </View>
    </Pressable>
  );
});
