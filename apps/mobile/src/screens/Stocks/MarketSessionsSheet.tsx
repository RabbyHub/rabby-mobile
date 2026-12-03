import React, {
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import { ActivityIndicator, View } from 'react-native';
import Svg, { Line } from 'react-native-svg';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import { runOnJS } from 'react-native-reanimated';
import { getTimeZone } from 'react-native-localize';
import { useTranslation } from 'react-i18next';
import { useTheme2024 } from '@/hooks/theme';
import NoticeIcon from '@/assets2024/icons/stocks/notice-calendar.svg';
import {
  buildLocalWeek,
  coversLocalWeek,
  countdown,
  utcOffset,
  visibleNotices,
} from './marketCalendar';
import { SessionIcon, sessionColor, StockText } from './visual';
import { useStockSessionsResource } from './useStockSessionsResource';
import type { Market, Notice, Session, Sessions } from './types';
import { StockChartInteractionContext } from './stockChartInteraction';

const sessionOrder: Session[] = [
  'pre',
  'regular',
  'post',
  'overnight',
  'closed',
];
const liquidity = {
  pre: 'medium',
  regular: 'high',
  post: 'medium',
  overnight: 'low',
  closed: 'none',
} as const;
export type MarketHoursObservation = {
  market: Market;
  data?: Sessions;
  error: boolean;
  retry: () => void;
  zone: string;
  midnights: readonly number[];
  offsetMinutesAt: (seconds: number) => number;
};

type SheetProps = { active: boolean; market?: Market };
export function MarketSessionsSheet({
  observation,
  ...props
}: SheetProps & { observation?: MarketHoursObservation }) {
  // Revalidate when returning from a local observation to the live resource.
  const wasObserved = React.useRef(false);
  useEffect(() => {
    wasObserved.current = !!observation;
  }, [observation]);
  if (observation)
    return (
      <MarketHoursContent
        active={props.active}
        market={observation.market}
        now={observation.market.server_time}
        resource={observation}
        zone={observation.zone}
        midnights={observation.midnights}
        offsetMinutesAt={observation.offsetMinutesAt}
      />
    );
  return <LiveMarketHours {...props} revalidate={wasObserved.current} />;
}

function LiveMarketHours({
  active,
  market,
  revalidate,
}: SheetProps & { revalidate: boolean }) {
  const resource = useStockSessionsResource(active, market?.session_start_at);
  const { retry } = resource;
  useEffect(() => {
    if (revalidate) retry();
  }, [revalidate, retry]);
  const [, tick] = useState(0);
  useEffect(() => {
    if (active) {
      const timer = setInterval(() => tick(v => v + 1), 15000);
      return () => clearInterval(timer);
    }
  }, [active]);
  const data = resource.data;
  const now =
    (data?.server_time ?? Date.now() / 1000) +
    (data ? (performance.now() - resource.received) / 1000 : 0);
  return (
    <MarketHoursContent
      active={active}
      market={market}
      now={now}
      resource={resource}
      zone={getTimeZone()}
    />
  );
}

function MarketHoursContent({
  active,
  market,
  now,
  resource,
  zone,
  midnights,
  offsetMinutesAt,
}: SheetProps & {
  now: number;
  resource: Pick<MarketHoursObservation, 'data' | 'error' | 'retry'>;
  zone: string;
  midnights?: readonly number[];
  offsetMinutesAt?: (seconds: number) => number;
}) {
  const { colors2024: c, isLight } = useTheme2024(),
    { t, i18n } = useTranslation();
  const { enabled, setInspecting } = useContext(StockChartInteractionContext);
  const data = resource.data;
  const midnight = midnights
    ? now
    : new Date(now * 1000).setHours(0, 0, 0, 0) / 1000;
  const offset = (seconds: number) =>
    utcOffset(seconds, offsetMinutesAt?.(seconds));
  const days = useMemo(
    () => (data ? buildLocalWeek(midnight, data, midnights) : []),
    [midnight, data, midnights],
  );
  const { axisDay, ticks } = useMemo(() => {
    let referenceDay: (typeof days)[number] | undefined;
    let sessionCount = 0;
    // Use the earliest day with the fullest session coverage, independent of hover.
    for (const candidate of days) {
      const sessions = new Set<Session>();
      for (const { session } of candidate.segments) {
        if (session !== 'closed' && session !== 'unknown')
          sessions.add(session);
      }
      if (sessions.size > sessionCount) {
        referenceDay = candidate;
        sessionCount = sessions.size;
      }
    }
    return {
      axisDay: referenceDay,
      ticks:
        referenceDay?.segments
          .filter(
            p => p.start !== referenceDay.start && p.session !== 'unknown',
          )
          .slice(0, 4) ?? [],
    };
  }, [days]);
  const { time, weekday, date, exchangeDate, exchangeDay, localDay } =
    useMemo(() => {
      const format = (
        opts: Intl.DateTimeFormatOptions,
        locale = i18n.language,
      ) => new Intl.DateTimeFormat(locale, { timeZone: zone, ...opts });
      const noticeLocale =
        i18n.language?.split('-')[0] === 'en' ? 'en-GB' : i18n.language;
      const noticeDate: Intl.DateTimeFormatOptions = {
        weekday: 'short',
        day: 'numeric',
        month: 'short',
      };
      return {
        time: format({ hour: '2-digit', minute: '2-digit', hour12: false }),
        weekday: format({ weekday: 'short' }),
        date: format(noticeDate, noticeLocale),
        exchangeDate: format({ ...noticeDate, timeZone: 'UTC' }, noticeLocale),
        exchangeDay: format(
          {
            timeZone: 'America/New_York',
            year: 'numeric',
            month: '2-digit',
            day: '2-digit',
          },
          'sv-SE',
        ),
        localDay: format({ year: 'numeric', month: '2-digit', day: '2-digit' }),
      };
    }, [i18n.language, zone]);
  const [drag, setDrag] = useState<{ index: number; ratio: number } | null>(
    null,
  );
  const [barWidth, setBarWidth] = useState(0);
  const firstDay = days[0],
    lastDay = days[6];
  const complete = !!(
    data &&
    firstDay &&
    lastDay &&
    coversLocalWeek(now, data, { start: firstDay.start, end: lastDay.end })
  );
  const inspect = useCallback(
    (x: number, y: number) =>
      setDrag({
        index: Math.min(6, Math.max(0, Math.floor(y / 34))),
        ratio: Math.max(0, Math.min(1, (x - 49) / Math.max(1, barWidth))),
      }),
    [barWidth],
  );
  const beginInspection = useCallback(
    (x: number, y: number) => {
      setInspecting(true);
      inspect(x, y);
    },
    [inspect, setInspecting],
  );
  const endInspection = useCallback(() => {
    setDrag(null);
    setInspecting(false);
  }, [setInspecting]);
  useEffect(() => {
    endInspection();
    return () => setInspecting(false);
  }, [zone, midnight, active, enabled, complete, endInspection, setInspecting]);
  const calendarGesture = useMemo(
    () =>
      Gesture.Pan()
        .enabled(active && enabled && complete)
        .manualActivation(true)
        .shouldCancelWhenOutside(false)
        .onTouchesDown((event, manager) => {
          const touch = event.changedTouches[0];
          if (!touch) return;
          // Claim this region on the UI thread before the sheet can pan.
          // Ownership lasts until release, even when the finger leaves it.
          manager.activate();
          runOnJS(beginInspection)(touch.x, touch.y);
        })
        .onUpdate(event => runOnJS(inspect)(event.x, event.y))
        .onFinalize(() => runOnJS(endInspection)()),
    [active, enabled, complete, beginInspection, inspect, endInspection],
  );
  if (!data)
    return (
      <View
        style={{
          minHeight: 260,
          alignItems: 'center',
          justifyContent: 'center',
        }}>
        {resource.error ? (
          <StockText onPress={resource.retry}>
            {t('page.stocks.retry')}
          </StockText>
        ) : (
          <ActivityIndicator />
        )}
      </View>
    );
  const current =
    market && market.server_time > data.server_time ? market : data.current;
  const notices = visibleNotices(
    market && market.server_time > data.server_time
      ? market.notices
      : data.notices,
    exchangeDay.format(now * 1000),
    current,
  );
  const status = current.session,
    holiday = status === 'closed' && current.closed_reason?.type === 'holiday';
  const currentIndex = days.findIndex(d => now >= d.start && now < d.end);
  const day = days[drag?.index ?? currentIndex];
  const ratio =
    drag?.ratio ?? (day ? (now - day.start) / (day.end - day.start) : 0);
  const currentPoint = day ? day.start + ratio * (day.end - day.start) : now;
  const showMarker = complete && !!day && (!holiday || !!drag);
  const until = countdown(current, now);
  const when = (sec: number) =>
    weekday.format(sec * 1000) + ' ' + time.format(sec * 1000);
  const reopen = current.next_regular_open_at;
  const summary = holiday
    ? reopen != null &&
      t('page.stocks.opensAt', { time: when(reopen) }) + ' · ' + offset(reopen)
    : status === 'closed'
    ? t('page.stocks.closedText')
    : until
    ? t(
        'page.stocks.' +
          (
            {
              regular: 'closesIn',
              post: 'postEnds',
              pre: 'opensIn',
              overnight: 'opensIn',
            } as const
          )[status] +
          (until.hours === 0 ? 'Minutes' : ''),
        until,
      )
    : '—';
  const bounds =
    time.format(current.session_start_at * 1000) +
    ' – ' +
    time.format(current.session_end_at * 1000) +
    ' · ' +
    offset(now);
  function noticeText(n: Notice) {
    const event = n.event_at;
    let label: string;
    if (event == null) {
      label = exchangeDate.format(Date.parse(n.event_date + 'T12:00:00Z'));
    } else if (localDay.format(event * 1000) === localDay.format(now * 1000)) {
      label = t('page.stocks.today');
    } else {
      label = date.format(event * 1000);
    }
    let text = n.name ?? t('page.stocks.' + n.type);
    if (n.type === 'circuit_breaker') text = t('page.stocks.circuit_breaker');
    if (n.type === 'early_close')
      text =
        t('page.stocks.early_close') +
        (event != null ? ' ' + time.format(event * 1000) : '');
    if (n.type === 'dst' && n.dst_shift)
      text = t(
        'page.stocks.' +
          (n.dst_shift === 'earlier' ? 'dstEarlier' : 'dstLater'),
      );
    const message = label + ' · ' + text;
    if (n.type === 'dst' || n.reopen_at == null) return message;
    const reopenZone = offset(n.reopen_at);
    const reopenTime =
      when(n.reopen_at) + (reopenZone === offset(now) ? '' : ' ' + reopenZone);
    return message + ', ' + t('page.stocks.reopens', { time: reopenTime });
  }
  return (
    <View style={{ paddingHorizontal: 16, gap: 12 }}>
      <View style={{ flexDirection: 'row', gap: 8, alignItems: 'flex-start' }}>
        <SessionIcon session={status} size={24} />
        <View style={{ flex: 1, gap: 4 }}>
          <View
            style={{
              flexDirection: 'row',
              gap: 8,
              alignItems: 'center',
              flexWrap: 'wrap',
            }}>
            <StockText size={20} height={24} weight="bold">
              {holiday
                ? current.closed_reason?.name ?? t('page.stocks.holiday')
                : t('page.stocks.' + status)}
            </StockText>
            <StockText
              size={13}
              height={16}
              weight="medium"
              numberOfLines={holiday ? 1 : undefined}
              adjustsFontSizeToFit={holiday}
              style={holiday && { flexShrink: 0, maxWidth: '100%' }}
              color={c['neutral-body']}>
              {holiday
                ? t('page.stocks.closedText')
                : status === 'closed'
                ? ''
                : bounds}
            </StockText>
          </View>
          {summary && (
            <StockText color={c['neutral-secondary']}>{summary}</StockText>
          )}
        </View>
      </View>
      {notices.map(n => (
        <View
          key={[n.type, n.name, n.event_date, n.event_at].join('/')}
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            gap: 4,
            minHeight: 42,
            backgroundColor: c['orange-light-1'],
            borderRadius: 6,
            padding: 12,
          }}>
          <View
            style={{
              width: 18,
              height: 18,
              alignItems: 'center',
              justifyContent: 'center',
            }}>
            <NoticeIcon
              width={14}
              height={14.7005}
              color={c['orange-default']}
            />
          </View>
          <StockText style={{ flex: 1 }} color={c['orange-default']}>
            {noticeText(n)}
          </StockText>
        </View>
      ))}
      {complete ? (
        <View>
          <View
            style={{
              height: 46,
              marginLeft: 49,
              marginRight: 12,
              justifyContent: 'flex-end',
            }}>
            {axisDay &&
              ticks.map(p => (
                <StockText
                  key={p.start}
                  size={11}
                  height={15}
                  color={c['neutral-foot']}
                  style={{
                    position: 'absolute',
                    left: Math.max(
                      -10,
                      Math.min(
                        barWidth - 32,
                        ((p.start - axisDay.start) /
                          (axisDay.end - axisDay.start)) *
                          barWidth -
                          16,
                      ),
                    ),
                    bottom: 3,
                  }}>
                  {time.format(p.start * 1000)}
                </StockText>
              ))}
          </View>
          <GestureDetector gesture={calendarGesture}>
            <View collapsable={false}>
              <View pointerEvents="none">
                {days.map((d, i) => (
                  <View
                    key={d.start}
                    style={{
                      height: 34,
                      backgroundColor:
                        i === currentIndex
                          ? c[isLight ? 'neutral-bg-0' : 'neutral-bg-2']
                          : undefined,
                      borderRadius: 8,
                      paddingHorizontal: 12,
                      flexDirection: 'row',
                      alignItems: 'center',
                    }}>
                    <StockText
                      style={{ width: 37 }}
                      color={c['neutral-body']}
                      size={13}
                      height={16}
                      weight="medium">
                      {weekday.format((d.start + 3600) * 1000)}
                    </StockText>
                    <View
                      onLayout={
                        i === 0
                          ? e => setBarWidth(e.nativeEvent.layout.width)
                          : undefined
                      }
                      style={{
                        flex: 1,
                        height: 4,
                      }}>
                      {d.segments.map((p, segmentIndex) => (
                        <View
                          key={p.start}
                          style={{
                            position: 'absolute',
                            left: `${
                              (100 * (p.start - d.start)) / (d.end - d.start)
                            }%`,
                            width: `${
                              (100 * (p.end - p.start)) / (d.end - d.start)
                            }%`,
                            paddingRight:
                              segmentIndex < d.segments.length - 1 ? 3 : 0,
                          }}>
                          <View
                            style={{
                              height: 4,
                              borderRadius: 2,
                              backgroundColor:
                                p.session === 'unknown'
                                  ? 'transparent'
                                  : c[sessionColor[p.session]],
                            }}
                          />
                        </View>
                      ))}
                    </View>
                  </View>
                ))}
              </View>
            </View>
          </GestureDetector>
          {showMarker && barWidth > 0 && (
            <View
              pointerEvents="none"
              style={{
                position: 'absolute',
                top: 0,
                bottom: 0,
                left: 49 + ratio * barWidth,
                alignItems: 'center',
                width: 1,
              }}>
              <StockText
                size={12}
                height={18}
                color={c['neutral-InvertHighlight']}
                style={{
                  width: 46,
                  textAlign: 'center',
                  backgroundColor: c['market-tooltip'],
                  borderRadius: 4,
                }}>
                {time.format(currentPoint * 1000)}
              </StockText>
              <View style={{ flex: 1, width: 1 }}>
                <Svg width="100%" height="100%">
                  <Line
                    x1={0.5}
                    x2={0.5}
                    y2="100%"
                    stroke={c['neutral-info']}
                    strokeWidth={1}
                    strokeDasharray="0.5 2"
                  />
                </Svg>
              </View>
            </View>
          )}
        </View>
      ) : (
        <View
          style={{
            minHeight: 284,
            gap: 12,
            alignItems: 'center',
            justifyContent: 'center',
          }}>
          <StockText color={c['neutral-secondary']}>
            {t('page.stocks.pendingHours')}
          </StockText>
          <StockText accessibilityRole="button" onPress={resource.retry}>
            {t('page.stocks.retry')}
          </StockText>
        </View>
      )}
      <View
        style={{
          flexDirection: 'row',
          flexWrap: 'wrap',
          paddingHorizontal: 12,
          marginTop: 8,
        }}>
        {sessionOrder.map(id => (
          <View key={id} style={{ width: '33.33%', minHeight: 76, gap: 6 }}>
            <View
              style={{
                width: 16,
                height: 16,
                justifyContent: 'center',
                alignItems: 'center',
              }}>
              <SessionIcon
                session={id}
                size={id === 'pre' || id === 'post' ? 14 : 16}
              />
            </View>
            <StockText
              weight="bold"
              size={12}
              height={16}
              color={c['neutral-body']}>
              {t('page.stocks.' + id)}
            </StockText>
            <StockText size={12} height={16} color={c['neutral-secondary']}>
              {t('page.stocks.' + liquidity[id])}
            </StockText>
          </View>
        ))}
      </View>
    </View>
  );
}
