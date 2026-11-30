import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, View, Pressable } from 'react-native';
import { useIsFocused } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { useRabbyAppNavigation } from '@/hooks/navigation';
import { useTheme2024 } from '@/hooks/theme';
import Back from '@/assets2024/icons/perps/PerpsHeaderBack.svg';
import { stockApi } from '@/core/apis/stocks';
import type { AppBottomSheetModal } from '@/components/customized/BottomSheet';
import { navigateToPreferredPerps } from '@/hooks/perps/navigation/navigateToPreferredPerps';
import { useStockListResource } from './useStockListResource';
import { StockList } from './StockList';
import { MarketSessionsSheet } from './MarketSessionsSheet';
import { StockDetailSheet } from './StockDetailSheet';
import type { StockSelection } from './useStockDetail';
import { StockSheet } from './StockSheet';
import { SessionIcon, StockText } from './visual';
import {
  createQuoteBook,
  publishQuotes,
  useActiveStockScreen,
  useStockResource,
  type QuoteStore,
} from './useStockMarketData';
import type { Stock, Session } from './types';

function QuoteFeed({
  book,
  active,
  session,
  onTransition,
}: {
  book: QuoteStore;
  active: boolean;
  session?: Session;
  onTransition: () => void;
}) {
  const quotes = useStockResource('quotes', active, stockApi.quotes, 5000);
  const mismatch = useRef<string | undefined>(undefined);
  useEffect(() => {
    if (quotes.data) {
      publishQuotes(book, quotes.data);
      const next =
        session && quotes.data.session !== session
          ? session + '/' + quotes.data.session
          : undefined;
      if (next && next !== mismatch.current) onTransition();
      mismatch.current = next;
    }
  }, [quotes.data, book, session, onTransition]);
  return null;
}
export default function StocksScreen() {
  const navigation = useRabbyAppNavigation(),
    focused = useIsFocused(),
    active = useActiveStockScreen(focused);
  const { t } = useTranslation(),
    { colors2024: c } = useTheme2024(),
    insets = useSafeAreaInsets();
  const [book] = useState(createQuoteBook);
  const market = useStockResource('market', active, stockApi.market, v =>
    Math.min(45000, Math.max(5000, (v.session_end_at - v.server_time) * 1000)),
  );
  const list = useStockListResource(active);
  const sessionStart = market.data?.session_start_at;
  const listTime = list.data?.server_time;
  const previousSession = useRef(sessionStart);
  const { retry: refreshList } = list;
  useEffect(() => {
    if (
      previousSession.current != null &&
      sessionStart !== previousSession.current
    )
      refreshList();
    previousSession.current = sessionStart;
    if (sessionStart != null && listTime != null && listTime < sessionStart)
      refreshList();
  }, [sessionStart, refreshList, listTime]);
  const [selection, select] = useState<StockSelection | null>(null);
  const [hours, setHours] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const pendingTrade = useRef<string | null>(null);
  const modal = useRef<AppBottomSheetModal>(null);
  const session = market.data?.session ?? list.data?.session;
  const open = useCallback((company: Stock) => {
    select({ company, symbol: company.symbol, range: '1d' });
  }, []);
  const trade = useCallback((id: string) => {
    if (!pendingTrade.current) {
      pendingTrade.current = id;
      modal.current?.dismiss();
    }
  }, []);
  const dismissed = useCallback(() => {
    const id = pendingTrade.current;
    pendingTrade.current = null;
    if (!id) {
      setHours(false);
      select(null);
      return;
    }
    setLeaving(true);
    void navigateToPreferredPerps({
      source: 'stocks',
      navigation,
      canonicalMarket: id,
      simpleDetail: { market: id },
    }).then(result => {
      if (result === false) setLeaving(false);
    });
  }, [navigation]);
  // The route and its selection survive the single Perps push. Mount a fresh
  // sheet after returning, even if the old native modal was already dismissed.
  useEffect(() => {
    if (!focused) setLeaving(false);
  }, [focused]);
  return (
    <View
      style={{
        flex: 1,
        paddingTop: insets.top,
        paddingBottom: insets.bottom,
        backgroundColor: c['neutral-bg-0'],
      }}>
      <QuoteFeed
        book={book}
        active={active && !!list.data}
        session={session}
        onTransition={market.retry}
      />
      <View
        style={{
          flexDirection: 'row',
          height: 48,
          paddingHorizontal: 16,
          gap: 8,
          alignItems: 'center',
        }}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('global.backButton')}
          hitSlop={8}
          onPress={() => navigation.goBack()}>
          <Back
            width={20}
            height={20}
            color={c['neutral-title-1']}
            style={{ transform: [{ rotate: '180deg' }] }}
          />
        </Pressable>
        <StockText size={20} height={24} weight="heavy">
          {t('page.stocks.title')}
        </StockText>
        <Pressable
          accessibilityRole="button"
          onPress={() => setHours(true)}
          style={{
            height: 26,
            paddingHorizontal: 8,
            gap: 4,
            borderRadius: 13,
            backgroundColor: c['neutral-bg-1'],
            flexDirection: 'row',
            alignItems: 'center',
          }}>
          {session && <SessionIcon session={session} size={14} />}
          <StockText color={c['neutral-foot']}>
            {session ? t('page.stocks.' + session) : '—'}
          </StockText>
        </Pressable>
      </View>
      {list.data && session ? (
        <StockList
          data={list.data}
          session={session}
          active={active && !selection && !hours}
          book={book}
          onOpen={open}
        />
      ) : (
        <View
          style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
          {list.error ? (
            <StockText onPress={list.retry}>{t('page.stocks.retry')}</StockText>
          ) : (
            <ActivityIndicator />
          )}
        </View>
      )}
      {focused && !leaving && (selection || hours) && (
        <StockSheet modal={modal} onDismiss={dismissed}>
          {selection ? (
            <StockDetailSheet
              selection={selection}
              select={select}
              book={book}
              active={active}
              session={session ?? 'closed'}
              onTrade={trade}
            />
          ) : (
            <MarketSessionsSheet active={active} market={market.data} />
          )}
        </StockSheet>
      )}
    </View>
  );
}
