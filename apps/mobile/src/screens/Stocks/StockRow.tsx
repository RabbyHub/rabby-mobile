import React, { memo, useMemo } from 'react';
import { Pressable, View } from 'react-native';
import { useTheme2024 } from '@/hooks/theme';
import { StockChart } from './StockChart';
import {
  changeColor,
  SessionIcon,
  StockText,
  StockPlaceholder,
} from './visual';
import { formatCap, formatPercent, sparkPoints } from './chartData';
import type { StockListItem, Session } from './types';
import { useStockQuote, type QuoteStore } from './useStockMarketData';
import { presentedStockQuote } from './stockListData';
import { stockListLayout as layout } from './stockListLayout';

export const StockRow = memo(function StockRow({
  item,
  session,
  listSession,
  listFresh = true,
  initialQuotesPending = false,
  restored = false,
  online = true,
  cachedCap,
  book,
  asOf,
  active,
  visible,
  onOpen,
}: {
  item: StockListItem;
  session?: Session;
  listSession?: Session;
  listFresh?: boolean;
  initialQuotesPending?: boolean;
  /** The list came from storage: its extended trading values are stale. */
  restored?: boolean;
  online?: boolean;
  cachedCap?: number;
  book: QuoteStore;
  asOf: number;
  active: boolean;
  visible: boolean;
  onOpen: (item: StockListItem) => void;
}) {
  const { colors2024: c, isLight } = useTheme2024();
  const currentQuote = useStockQuote(book, item.symbol, asOf, active);
  const full = 'sparkline' in item ? item : undefined;
  const quote = presentedStockQuote(item, currentQuote, online, listFresh);
  const quoteSession = quote ? currentQuote?.session ?? listSession : session;
  const hasPrice =
    quote?.price != null &&
    quote.price.trim() !== '' &&
    Number.isFinite(Number(quote.price)) &&
    Number(quote.price) >= 0;
  const sparkline = full?.sparkline;
  const live =
    session === 'regular' && quoteSession === 'regular' && !!sparkline?.is_live;
  const price = live ? quote?.price : null;
  const updatedAt = live ? quote?.updated_at : null;
  const hasSpark =
    online &&
    hasPrice &&
    !!sparkline &&
    quoteSession === listSession &&
    session === listSession;
  const points = useMemo(
    () =>
      visible && hasSpark && sparkline
        ? sparkPoints(sparkline, price, updatedAt)
        : [],
    [sparkline, price, updatedAt, visible, hasSpark],
  );
  const extQuote = restored && currentQuote === undefined ? undefined : quote;
  const ext = extQuote?.ext;
  const extendedChange =
    session &&
    session !== 'closed' &&
    ext &&
    ext.session === session &&
    quoteSession === session &&
    Number.isFinite(ext.change_pct)
      ? ext.change_pct
      : null;
  const cap = quote?.market_cap ?? cachedCap;
  return (
    <Pressable
      accessibilityRole="button"
      onPress={() => onOpen(item)}
      style={[
        layout.row,
        { backgroundColor: c[isLight ? 'neutral-bg-1' : 'neutral-bg-2'] },
      ]}>
      <View style={layout.company}>
        <View style={layout.companyNameLine}>
          <StockText
            style={layout.companyName}
            numberOfLines={1}
            size={16}
            height={20}
            weight="bold">
            {item.name}
          </StockText>
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
          <StockText
            numberOfLines={1}
            weight="medium"
            color={c['neutral-secondary']}>
            {item.symbol}
          </StockText>
          {item.perps && (
            <View
              style={{
                paddingHorizontal: 4,
                paddingVertical: 1,
                borderRadius: 4,
                backgroundColor: c['neutral-bg-5'],
              }}>
              <StockText
                size={12}
                height={16}
                weight="medium"
                color={c['neutral-foot']}>
                {item.perps.max_leverage}x
              </StockText>
            </View>
          )}
        </View>
      </View>
      <View style={layout.market}>
        {visible && hasSpark && points.length ? (
          <StockChart
            mini
            live={live}
            points={points}
            reference={
              sparkline?.prev_close == null
                ? undefined
                : Number(sparkline.prev_close)
            }
          />
        ) : (
          <StockPlaceholder width={60} height={36} />
        )}
        <View style={layout.quote}>
          <View style={layout.price}>
            <View style={layout.priceLine}>
              {hasPrice ? (
                <StockText
                  size={16}
                  height={20}
                  weight="bold"
                  numberOfLines={1}
                  style={layout.numericText}>
                  {quote.price}
                </StockText>
              ) : (
                <StockPlaceholder
                  width={54}
                  height={16}
                  testID="stock-price-placeholder"
                />
              )}
            </View>
            {cap != null ? (
              <StockText
                size={13}
                height={16}
                color={c['neutral-secondary']}
                numberOfLines={1}
                style={layout.numericText}>
                {formatCap(cap)}
              </StockText>
            ) : (
              <StockPlaceholder width={42} height={12} />
            )}
          </View>
          <View style={layout.change}>
            {quote?.change_pct != null && Number.isFinite(quote.change_pct) ? (
              <View
                style={{
                  minWidth: 60,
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
                  numberOfLines={1}>
                  {formatPercent(quote.change_pct)}
                </StockText>
              </View>
            ) : (
              <StockPlaceholder
                width={60}
                height={session === 'regular' ? 32 : 24}
              />
            )}
            {session !== 'regular' && (
              <View style={layout.extended}>
                {session && <SessionIcon session={session} size={14} />}
                {initialQuotesPending &&
                extQuote === undefined &&
                session !== 'closed' ? (
                  <StockPlaceholder
                    width={40}
                    height={12}
                    testID="stock-extended-placeholder"
                  />
                ) : (
                  <StockText
                    numberOfLines={1}
                    size={13}
                    height={16}
                    weight="medium"
                    color={changeColor(c, extendedChange)}>
                    {extendedChange == null
                      ? '--%'
                      : formatPercent(extendedChange)}
                  </StockText>
                )}
              </View>
            )}
          </View>
        </View>
      </View>
    </Pressable>
  );
});
