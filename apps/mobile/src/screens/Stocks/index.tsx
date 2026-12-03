import React, { useCallback, useEffect, useRef, useState } from 'react';
import { View } from 'react-native';
import { useIsFocused } from '@react-navigation/native';
import { useTranslation } from 'react-i18next';
import { useRabbyAppNavigation } from '@/hooks/navigation';
import { stockApi } from '@/core/apis/stocks';
import type { AppBottomSheetModal } from '@/components/customized/BottomSheet';
import { navigateToSimpleMarketDetail } from '@/hooks/perps/navigation/navigateToPreferredPerps';
import { prepareTransactionNavigatorForPerpsNavigation } from '@/perfs/preloads';
import { useStockListResource } from './useStockListResource';
import { getStockDetailResource } from './stockDetailResource';
import { getStockKlineResource } from './stockKlineResource';
import { useStockSessionsPrefetch } from './useStockSessionsResource';
import { withStockHours } from '@/devtools/stockHoursScenarios/boundary';
import type { StockHoursProps } from '@/devtools/stockHoursScenarios/contracts';
import { StockList } from './StockList';
import { MarketSessionsSheet } from './MarketSessionsSheet';
import { StockDetailSheet } from './StockDetailSheet';
import type { StockSelection } from './useStockDetail';
import { StockSheet } from './StockSheet';
import { StockText } from './visual';
import { StockListSkeleton, StockScreenLayout } from './StockLoading';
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
function StocksScreen({
  observation,
  controls,
  sheetControls,
}: StockHoursProps) {
  const navigation = useRabbyAppNavigation(),
    focused = useIsFocused(),
    active = useActiveStockScreen(focused);
  const { t, i18n } = useTranslation();
  const [book] = useState(createQuoteBook);
  const market = useStockResource('market', active, stockApi.market, v =>
    Math.min(45000, Math.max(5000, (v.session_end_at - v.server_time) * 1000)),
  );
  const observing = !!observation;
  const previouslyObserving = useRef(observing);
  const { retry: refreshMarket } = market;
  useEffect(() => {
    if (previouslyObserving.current && !observing) refreshMarket();
    previouslyObserving.current = observing;
  }, [observing, refreshMarket]);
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
  useStockSessionsPrefetch(
    active &&
      !observing &&
      !!list.data &&
      !!market.data &&
      !selection &&
      !hours,
    sessionStart,
  );
  const tradeGeneration = useRef(0);
  const canNavigate = useRef(active);
  canNavigate.current = active;
  useEffect(
    () => () => {
      canNavigate.current = false;
    },
    [],
  );
  useEffect(() => {
    if (!active) {
      tradeGeneration.current += 1;
    }
  }, [active]);
  const pendingTrade = useRef<{
    id: string;
    generation: number;
    ready: Promise<boolean>;
  } | null>(null);
  const modal = useRef<AppBottomSheetModal>(null);
  const session = market.data?.session ?? list.data?.session;
  const sessionKey = `${session ?? 'closed'}:${sessionStart ?? 0}`;
  const open = useCallback(
    (company: Stock) => {
      void getStockDetailResource().load(
        company.symbol,
        sessionKey,
        i18n.language,
      );
      void getStockKlineResource().load(company.symbol, '1d', sessionKey);
      select({ company, symbol: company.symbol, range: '1d' });
    },
    [i18n, sessionKey],
  );
  const trade = useCallback((id: string) => {
    if (pendingTrade.current || !canNavigate.current) return;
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
    void navigateToSimpleMarketDetail({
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
    <StockScreenLayout
      session={observation?.market.session ?? session}
      onHours={() => setHours(true)}>
      {controls}
      <QuoteFeed
        book={book}
        active={active && !!list.data}
        session={session}
        onTransition={market.retry}
      />
      {list.data && session ? (
        <StockList
          data={list.data}
          session={session}
          active={active}
          sheetOpen={!!selection || hours}
          book={book}
          onOpen={open}
        />
      ) : list.error ? (
        <View
          style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
          <StockText onPress={list.retry}>{t('page.stocks.retry')}</StockText>
        </View>
      ) : (
        <StockListSkeleton
          active={active && !selection && !hours}
          session={session}
        />
      )}
      {focused && !leaving && (selection || hours) && (
        <StockSheet
          modal={modal}
          detailKind={
            selection
              ? selection.company.siblings.length
                ? 'multi'
                : 'single'
              : undefined
          }
          onDismiss={dismissed}
          onReadyChange={setSheetReady}>
          {selection ? (
            <StockDetailSheet
              selection={selection}
              select={select}
              book={book}
              active={active}
              session={session ?? 'closed'}
              sessionKey={sessionKey}
              onTrade={trade}
              settled={sheetReady}
            />
          ) : (
            <>
              <MarketSessionsSheet
                active={active}
                market={market.data}
                observation={observation}
              />
              {sheetControls}
            </>
          )}
        </StockSheet>
      )}
    </StockScreenLayout>
  );
}

export default withStockHours(StocksScreen);
