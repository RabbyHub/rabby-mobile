import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, View, Pressable } from 'react-native';
import { useIsFocused } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useSystemColumnInset } from '@/components/SafeWindowFrame/backdrop';
import { useTranslation } from 'react-i18next';
import { useRabbyAppNavigation } from '@/hooks/navigation';
import { useTheme2024 } from '@/hooks/theme';
import Back from '@/assets2024/icons/perps/PerpsHeaderBack.svg';
import { stockApi } from '@/core/apis/stocks';
import type { AppBottomSheetModal } from '@/components/customized/BottomSheet';
import { navigateToProMarket } from '@/hooks/perps/navigation/navigateToPreferredPerps';
import { prepareTransactionNavigatorForPerpsNavigation } from '@/perfs/preloads';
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
  const columnInset = useSystemColumnInset();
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
  const [sheetReady, setSheetReady] = useState(false);
  const cancelIntent = useRef<(() => void) | null>(null);
  const tradeGeneration = useRef(0);
  const canNavigate = useRef(active);
  canNavigate.current = active;
  useEffect(
    () => () => {
      canNavigate.current = false;
      cancelIntent.current?.();
    },
    [],
  );
  useEffect(() => {
    if (!active) {
      tradeGeneration.current += 1;
      cancelIntent.current?.();
    }
  }, [active]);
  const pendingTrade = useRef<{
    id: string;
    generation: number;
    ready: Promise<boolean>;
  } | null>(null);
  const modal = useRef<AppBottomSheetModal>(null);
  const session = market.data?.session ?? list.data?.session;
  const open = useCallback((company: Stock) => {
    select({ company, symbol: company.symbol, range: '1d' });
  }, []);
  const trade = useCallback((id: string, cancel: () => void) => {
    if (pendingTrade.current || !canNavigate.current) {
      cancel();
      return;
    }
    cancelIntent.current?.();
    cancelIntent.current = cancel;
    const ready = prepareTransactionNavigatorForPerpsNavigation().then(
      () => true,
      () => false,
    );
    pendingTrade.current = { id, generation: ++tradeGeneration.current, ready };
    modal.current?.dismiss();
  }, []);
  const dismissed = useCallback(() => {
    const request = pendingTrade.current;
    pendingTrade.current = null;
    setSheetReady(false);
    if (!request) {
      setHours(false);
      select(null);
      return;
    }
    setLeaving(true);
    void navigateToProMarket({
      navigation,
      canonicalMarket: request.id,
      prepareNavigator: async () => {
        const ready = await request.ready;
        if (
          !ready ||
          !canNavigate.current ||
          request.generation !== tradeGeneration.current
        )
          throw new Error('Stock navigation is no longer ready');
      },
    }).then(result => {
      if (result === false) {
        cancelIntent.current?.();
        setLeaving(false);
      }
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
        paddingLeft: columnInset.left,
        paddingRight: columnInset.right,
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
          height: 56,
          paddingHorizontal: 16,
          gap: 4,
          alignItems: 'center',
        }}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('global.backButton')}
          hitSlop={8}
          onPress={() => navigation.goBack()}>
          <Back
            width={24}
            height={24}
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
            marginLeft: 4,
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
        <StockSheet
          modal={modal}
          onDismiss={dismissed}
          onReadyChange={setSheetReady}>
          {selection ? (
            <StockDetailSheet
              selection={selection}
              select={select}
              book={book}
              active={active}
              session={session ?? 'closed'}
              sessionKey={`${session ?? 'closed'}:${sessionStart ?? 0}`}
              onTrade={trade}
              settled={sheetReady}
            />
          ) : (
            <MarketSessionsSheet active={active} market={market.data} />
          )}
        </StockSheet>
      )}
    </View>
  );
}
