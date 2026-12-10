import { RcIconCloseCC } from '@/assets/icons/common';
import { useTheme2024 } from '@/hooks/theme';
import { splitNumberByStep } from '@/utils/number';
import { createGetStyles2024 } from '@/utils/styles';
import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { useTranslation } from 'react-i18next';
import {
  AppState,
  ImageBackground,
  Pressable,
  StyleSheet,
  TouchableOpacity,
  View,
} from 'react-native';
import LinearGradient from 'react-native-linear-gradient';
import { useIsFocused } from '@react-navigation/native';
import { Skeleton } from '@rneui/base';
import { usePerpsPopupState } from '../hooks/usePerpsPopupState';
import { usePerpsAccount } from '@/hooks/perps/usePerpsAccount';
import { usePerpsPortfolioLiveValue } from '@/hooks/perps/usePerpsPortfolioLiveValue';
import {
  fetchPerpsPortfolio,
  usePerpsPortfolio,
} from '@/hooks/perps/usePerpsPortfolioStore';
import {
  compute24hChange,
  getLatestPortfolioValue,
  isPortfolioAllZero,
} from '@/hooks/perps/perpsPortfolio';
import {
  fetchSpotMeta,
  fetchStakingSummaryHttp,
  perpsStore,
} from '@/hooks/perps/usePerpsStore';
import { useActivityStore } from '@/hooks/storeActivity/useActivityStore';
import { Text } from '@/components/Typography';
import ImgLearnMore from '@/assets2024/icons/perps/ImgLearnMore.png';
import RcIconLearnArrow from '@/assets2024/icons/perps/IconLearnArrow.svg';
import RcIconHistoryCC from '@/assets2024/icons/perps/IconHistoryCC.svg';
import RcIconPortfolioCollapseCC from '@/assets2024/icons/perps/IconPortfolioCollapseCC.svg';
import RcIconPortfolioPlusCC from '@/assets2024/icons/perps/IconPortfolioPlusCC.svg';
import RcIconPortfolioMinusCC from '@/assets2024/icons/perps/IconPortfolioMinusCC.svg';
import { apisPerps } from '@/core/apis';
import BigNumber from 'bignumber.js';
import AnimatedTickerText from '@/components/Animated/AnimatedTickerText';
import Animated, {
  Easing,
  Extrapolation,
  interpolate,
  useAnimatedStyle,
  useDerivedValue,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { LoadingLinear } from '@/screens/TokenDetail/components/TokenPriceChart/LoadingLinear';
import { PerpsPortfolioChart } from './PerpsPortfolioChart';
import { useMemoizedFn } from 'ahooks';
import { useShowPerpsPortfolioBreakdown } from '@/screens/PerpsShared/components/PerpsPortfolioBreakdownExplanation';
import { PerpsProDottedUnderlineText } from '@/screens/PerpsPro/components/common/PerpsProDottedUnderlineText';
import PendingTx from '@/screens/Bridge/components/PendingTx';
import { getPerpsPendingFundingCount } from '@/hooks/perps/funding/fundingJournal';
import { PerpsHistorySheet } from '../../PerpsHistory/PerpsHistorySheet';

const PERPS_TEAL = '#23C0B0';
const PERPS_BTN_BG = 'rgba(80, 210, 193, 0.10)';

// chart 120 + tab row (16 + 4 margin) + top margin 16
const EXPANDED_BLOCK_HEIGHT = 156;

type PortfolioViewState = 'zero' | 'loading' | 'data';

const PORTFOLIO_VALUE_FONT_SIZE = {
  maxFontSize: 24,
  minFontSize: 18,
  threshold: 11,
  step: 1,
};

// WS ticks belong to the number and its breakdown entry, not the historical
// curve, 24H PNL, or the rest of the card. Keep this leaf mounted in every
// view state so its breakdown sheet retains the existing cleanup lifetime.
const PerpsPortfolioValue = React.memo(function PerpsPortfolioValue({
  portfolioViewState,
  fallbackValue,
  onHistory,
}: {
  portfolioViewState: PortfolioViewState;
  fallbackValue: number | null;
  onHistory: () => void;
}) {
  const { styles, colors2024 } = useTheme2024({ getStyle });
  const { t } = useTranslation();
  const portfolioValueLabel = t('page.perps.PerpsCard.portfolioValue');
  const { showPortfolioBreakdown } = useShowPerpsPortfolioBreakdown();
  // The API's latest point covers the gap until WS slices are ready. A live
  // zero is authoritative; it must not fall back to the historical value.
  const liveValue = usePerpsPortfolioLiveValue();
  const displayValue = liveValue ?? fallbackValue;
  const displayValueText = useMemo(
    () => `$${splitNumberByStep(new BigNumber(displayValue || 0).toFixed(2))}`,
    [displayValue],
  );
  const displayValueSV = useDerivedValue(
    () => displayValueText,
    [displayValueText],
  );
  const valueContainerProps = useMemo(
    () => ({ style: styles.valueSlot }),
    [styles.valueSlot],
  );
  const openBreakdown = useMemoizedFn(() =>
    showPortfolioBreakdown(displayValue || 0),
  );
  const canShowBreakdown = (displayValue ?? 0) > 0;

  return (
    <>
      <View style={styles.titleRow}>
        {/* This entry explains account mode even if spot/staking are empty.
            Keep its live-value guard independent from the REST view state. */}
        {canShowBreakdown ? (
          <PerpsProDottedUnderlineText
            accessibilityLabel={portfolioValueLabel}
            onPress={openBreakdown}
            style={styles.portfolioLabel}>
            {portfolioValueLabel}
          </PerpsProDottedUnderlineText>
        ) : (
          <Text style={styles.portfolioLabel}>{portfolioValueLabel}</Text>
        )}
        <TouchableOpacity
          hitSlop={{ top: 8, bottom: 8, left: 4, right: 8 }}
          onPress={onHistory}>
          <RcIconHistoryCC
            width={16}
            height={16}
            color={colors2024['neutral-foot']}
          />
        </TouchableOpacity>
      </View>
      {portfolioViewState === 'loading' ? (
        <Skeleton
          width={132}
          height={28}
          style={styles.valueSkeleton}
          LinearGradientComponent={LoadingLinear}
        />
      ) : portfolioViewState === 'zero' ? (
        <Text style={[styles.portfolioValue, styles.valueSlot]}>0</Text>
      ) : (
        <AnimatedTickerText
          value={displayValueSV}
          lineHeight={28}
          duration={750}
          maxLength={18}
          animateWidth={false}
          style={styles.portfolioValueTicker}
          containerProps={valueContainerProps}
          // "$999,999.99" stays at 24; each extra character steps down 1pt,
          // floored at 18. Preserve the existing ticker sizing policy.
          fontSizeByLength={PORTFOLIO_VALUE_FONT_SIZE}
        />
      )}
    </>
  );
});

export const PerpsAccountCard = React.memo(function PerpsAccountCard({
  sceneActive = true,
}: {
  sceneActive?: boolean;
}) {
  const { styles, isLight, colors2024 } = useTheme2024({ getStyle });
  const { t } = useTranslation();
  const [popupState, setPopupState] = usePerpsPopupState();
  const [historyVisible, setHistoryVisible] = useState(false);

  const {
    availableBalance,
    isAvailableBalanceReady,
    accountValue,
    isUnifiedAccount,
  } = usePerpsAccount();

  // Keep identity live for account-scoped fetches; only display publications
  // pause with the retained page's activity boundary.
  const currentAddress = perpsStore(s => s.currentPerpsAccount?.address);

  // Deposits/withdrawals still in flight. Same signal the released header pill
  // and the Pro info panel read, so the entries never disagree on the count.
  const pendingFundingCount = useActivityStore(
    perpsStore,
    s => getPerpsPendingFundingCount(s.localLoadingHistory),
    Object.is,
    { storeLabel: 'perps-account-card' },
  );

  const portfolioEntry = usePerpsPortfolio(currentAddress);
  const isFocused = useIsFocused();
  const active = sceneActive && isFocused;

  // Poll while the Perps screen is focused. The big PV number is WS-driven
  // now — this poll feeds what only the portfolio API has: the 24H change
  // row (pnlHistory), the chart series' growing tail, and the PV fallback
  // used until the WS slices are ready. The store dedupes and keeps a short
  // TTL, so focus flaps do not cause request bursts.
  useEffect(() => {
    if (!currentAddress || !active) {
      return;
    }
    fetchPerpsPortfolio(currentAddress);
    // The live PV needs the spot pricing index; only Pro used to fetch it
    // (idempotent: cached after the first success, in-flight deduped).
    fetchSpotMeta();
    // Staked HYPE is part of the live PV and has no WS feed; ride the same
    // 60s cadence (single-flight in the store).
    fetchStakingSummaryHttp(currentAddress);
    const timer = setInterval(() => {
      if (AppState.currentState === 'active') {
        fetchPerpsPortfolio(currentAddress, { force: true });
        fetchStakingSummaryHttp(currentAddress);
      }
    }, 60_000);
    return () => clearInterval(timer);
  }, [currentAddress, active]);

  // Refresh shortly after a deposit/withdraw/swap popup closes so the
  // portfolio value catches the funding change. (Balance-driven triggers are
  // avoided on purpose: on manual accounts withdrawable ticks with prices
  // while a position is open — unified keeps it at 0 and moves spot balances
  // instead — so either way a balance-driven trigger would turn into a
  // constant forced-refetch stream.)
  const anyFundingPopupOpen =
    popupState.isShowDepositPopup ||
    popupState.isShowWithdrawPopup ||
    popupState.isShowSwapPopup;
  const prevFundingPopupOpenRef = useRef(false);
  useEffect(() => {
    const wasOpen = prevFundingPopupOpenRef.current;
    prevFundingPopupOpenRef.current = anyFundingPopupOpen;
    if (!active || !wasOpen || anyFundingPopupOpen || !currentAddress) {
      return;
    }
    const timer = setTimeout(() => {
      fetchPerpsPortfolio(currentAddress, { force: true });
    }, 3_000);
    return () => clearTimeout(timer);
  }, [active, anyFundingPopupOpen, currentAddress]);

  const portfolioData = portfolioEntry?.data ?? null;
  const isPortfolioEmpty = useMemo(
    () => !!portfolioData && isPortfolioAllZero(portfolioData),
    [portfolioData],
  );
  // 'zero': no account, or an account whose history is all zeros — show the
  // Figma empty state. 'loading': logged in but no data yet (fetch pending or
  // failed; the 60s poll keeps retrying) — show skeletons, never a fake $0.
  const portfolioViewState: PortfolioViewState = !currentAddress
    ? 'zero'
    : portfolioData == null
    ? 'loading'
    : isPortfolioEmpty
    ? 'zero'
    : 'data';
  const portfolioValue = useMemo(
    () => (portfolioData ? getLatestPortfolioValue(portfolioData) : null),
    [portfolioData],
  );
  const change24h = useMemo(
    () => (portfolioData ? compute24hChange(portfolioData) : null),
    [portfolioData],
  );

  const change24hText = useMemo(() => {
    if (!change24h) {
      return '';
    }
    const sign = change24h.pnl < 0 ? '-' : '+';
    const amountText = `${sign}$${splitNumberByStep(
      Math.abs(change24h.pnl).toFixed(2),
    )}`;
    if (change24h.percent == null) {
      return amountText;
    }
    const percentText = `${sign}${Math.abs(change24h.percent * 100).toFixed(
      2,
    )}%`;
    return `${percentText}(${amountText})`;
  }, [change24h]);
  const isChangeLoss = (change24h?.pnl ?? 0) < 0;

  const [isChartExpanded, setIsChartExpanded] = useState(false);
  // Keeps the expanded chart mounted while the collapse animation runs.
  const [renderExpandedChart, setRenderExpandedChart] = useState(false);
  const expandProgress = useSharedValue(0);
  const [cardWidth, setCardWidth] = useState(0);

  const toggleChart = useMemoizedFn((next: boolean) => {
    setIsChartExpanded(next);
    expandProgress.value = withTiming(next ? 1 : 0, {
      duration: 300,
      // Material's standard curve — quick start, soft landing.
      easing: Easing.bezier(0.4, 0, 0.2, 1),
    });
    if (next) {
      setRenderExpandedChart(true);
    }
  });
  useEffect(() => {
    if (isChartExpanded || !renderExpandedChart) {
      return;
    }
    const timer = setTimeout(() => setRenderExpandedChart(false), 300);
    return () => clearTimeout(timer);
  }, [isChartExpanded, renderExpandedChart]);

  const expandedBlockStyle = useAnimatedStyle(() => ({
    height: expandProgress.value * EXPANDED_BLOCK_HEIGHT,
    // Fade the content in after the height is mostly there (and out first
    // on collapse) — height and opacity moving in lockstep reads as abrupt.
    opacity: interpolate(
      expandProgress.value,
      [0, 0.4, 1],
      [0, 0.1, 1],
      Extrapolation.CLAMP,
    ),
  }));

  const canExpandChart = !!portfolioData && !isPortfolioEmpty;
  // Hidden only when every asset is zero (also covers not-logged-in / loading,
  // where there is no value yet).

  const isNewUser = useMemo(() => {
    return (
      Number(availableBalance) === 0 && accountValue === 0 && !isUnifiedAccount
    );
  }, [availableBalance, accountValue, isUnifiedAccount]);

  const [hasClosedLearnMore, setHasClosedLearnMore] = useState(true);
  useEffect(() => {
    apisPerps.getHasClosedLearnMoreCard().then(closed => {
      setHasClosedLearnMore(closed);
    });
  }, []);

  const showLearnMore = isNewUser && !hasClosedLearnMore;

  const openDeposit = useCallback(() => {
    setPopupState(prev => ({ ...prev, isShowDepositPopup: true }));
  }, [setPopupState]);
  const openWithdraw = useCallback(() => {
    setPopupState(prev => ({ ...prev, isShowWithdrawPopup: true }));
  }, [setPopupState]);
  const openHistory = useCallback(() => {
    setHistoryVisible(true);
  }, []);
  const closeHistory = useCallback(() => setHistoryVisible(false), []);

  return (
    <>
      <View style={styles.cardShadow}>
        <View
          style={styles.card}
          onLayout={e => setCardWidth(e.nativeEvent.layout.width)}>
          <LinearGradient
            // Opaque composite of the design's white 90%->54% glass over the
            // screen's bg0 (#F6F7F7) — deterministic regardless of what is
            // rendered behind the card.
            colors={
              isLight
                ? ['#FEFEFE', '#FAFBFB']
                : [colors2024['neutral-bg-1'], colors2024['neutral-bg-1']]
            }
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            pointerEvents="none"
            style={StyleSheet.absoluteFill}
          />
          <View style={styles.upperSection}>
            <View style={styles.headerRow}>
              <View style={styles.headerLeft}>
                <PerpsPortfolioValue
                  portfolioViewState={portfolioViewState}
                  fallbackValue={portfolioValue}
                  onHistory={openHistory}
                />
                <View style={styles.changeRow}>
                  {portfolioViewState === 'loading' ? (
                    <Skeleton
                      width={92}
                      height={16}
                      style={styles.changeSkeleton}
                      LinearGradientComponent={LoadingLinear}
                    />
                  ) : (
                    <>
                      <Text
                        style={[
                          styles.changeText,
                          {
                            color: isChangeLoss
                              ? colors2024['red-default']
                              : colors2024['green-default'],
                          },
                        ]}>
                        {portfolioViewState === 'zero'
                          ? '+0%(+$0.00)'
                          : change24hText}
                      </Text>
                      <Text style={styles.changeTimeText}>24H PNL</Text>
                    </>
                  )}
                </View>
              </View>
              {!isChartExpanded &&
                (portfolioViewState === 'loading' ? (
                  <Skeleton
                    width={140}
                    height={60}
                    style={styles.sparklineSkeleton}
                    LinearGradientComponent={LoadingLinear}
                  />
                ) : (
                  <Pressable
                    disabled={!canExpandChart}
                    onPress={() => toggleChart(true)}
                    style={styles.sparklineWrap}>
                    <PerpsPortfolioChart
                      data={portfolioData}
                      isEmpty={isPortfolioEmpty || !portfolioData}
                      expanded={false}
                      width={0}
                    />
                  </Pressable>
                ))}
            </View>
            {isChartExpanded && (
              <TouchableOpacity
                style={styles.collapseBtn}
                hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                onPress={() => toggleChart(false)}>
                <RcIconPortfolioCollapseCC
                  width={16}
                  height={16}
                  color={colors2024['neutral-foot']}
                />
              </TouchableOpacity>
            )}
            <Animated.View style={[styles.expandedBlock, expandedBlockStyle]}>
              {renderExpandedChart && (
                <View style={styles.expandedChartInner}>
                  <PerpsPortfolioChart
                    data={portfolioData}
                    isEmpty={isPortfolioEmpty || !portfolioData}
                    expanded
                    width={Math.max(cardWidth - 32, 0)}
                  />
                </View>
              )}
            </Animated.View>
          </View>
          <View style={styles.lowerSection}>
            <View style={styles.lowerRow}>
              <View style={styles.lowerLeft}>
                <View style={styles.availableLeft}>
                  <Text style={styles.availableLabel}>
                    {t('page.perps.PerpsCard.available')}
                  </Text>
                  {isAvailableBalanceReady ? (
                    <Text style={styles.availableValue}>
                      {'$'}
                      {splitNumberByStep(
                        new BigNumber(availableBalance || 0).toFixed(2),
                      )}
                    </Text>
                  ) : (
                    <Skeleton
                      width={84}
                      height={20}
                      style={styles.availableSkeleton}
                      LinearGradientComponent={LoadingLinear}
                    />
                  )}
                </View>
                {/* The idle history entry is the clock next to the title;
                    this pill only surfaces the in-flight funding count. */}
                {pendingFundingCount > 0 && (
                  <PendingTx
                    number={pendingFundingCount}
                    onClick={openHistory}
                  />
                )}
              </View>
              {isAvailableBalanceReady && Number(availableBalance) === 0 ? (
                <TouchableOpacity
                  style={styles.addFundsBtn}
                  onPress={openDeposit}>
                  <RcIconPortfolioPlusCC
                    width={14}
                    height={14}
                    color={PERPS_TEAL}
                  />
                  <Text style={styles.addFundsText}>
                    {t('page.perps.PerpsCard.addFunds')}
                  </Text>
                </TouchableOpacity>
              ) : (
                <View style={styles.actionBtns}>
                  <TouchableOpacity
                    style={styles.roundBtn}
                    onPress={openDeposit}>
                    <RcIconPortfolioPlusCC
                      width={13}
                      height={13}
                      color={PERPS_TEAL}
                    />
                  </TouchableOpacity>
                  <TouchableOpacity
                    disabled={!isAvailableBalanceReady}
                    style={styles.roundBtn}
                    onPress={openWithdraw}>
                    <RcIconPortfolioMinusCC
                      width={13}
                      height={13}
                      color={PERPS_TEAL}
                    />
                  </TouchableOpacity>
                </View>
              )}
            </View>
          </View>
        </View>
      </View>
      {historyVisible && <PerpsHistorySheet onClose={closeHistory} />}
      {showLearnMore && (
        <LinearGradient
          colors={[colors2024['neutral-bg-5'], colors2024['neutral-bg-5']]}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={styles.learnCard}>
          <TouchableOpacity
            onPress={() => {
              setPopupState(prev => ({
                ...prev,
                isShowGuidePopup: true,
              }));
            }}>
            <ImageBackground
              source={ImgLearnMore}
              resizeMode="cover"
              style={styles.learnCardInner}>
              <TouchableOpacity
                style={styles.learnCloseBtn}
                onPress={() => {
                  setHasClosedLearnMore(true);
                  apisPerps.setHasClosedLearnMoreCard(true);
                }}>
                <RcIconCloseCC
                  width={20}
                  height={20}
                  color={colors2024['neutral-secondary']}
                />
              </TouchableOpacity>
              <Text style={styles.learnTitle}>
                {t('page.perps.PerpsCard.title')}
              </Text>
              <TouchableOpacity
                onPress={() => {
                  setPopupState(prev => ({
                    ...prev,
                    isShowGuidePopup: true,
                  }));
                }}
                style={styles.learnMoreRow}>
                <Text style={styles.learnDesc}>
                  {t('page.perps.PerpsCard.learnMore')}
                </Text>
                <RcIconLearnArrow />
              </TouchableOpacity>
            </ImageBackground>
          </TouchableOpacity>
        </LinearGradient>
      )}
    </>
  );
});

const getStyle = createGetStyles2024(({ colors2024, isLight }) => ({
  // Shadow lives on its own wrapper: `overflow: 'hidden'` (needed to clip
  // the lower strip's corners) would clip the iOS shadow if they shared a view.
  // Light mode only — the grayish blur is LIGHTER than a dark page and shows
  // up as a pale halo around the bottom corners in dark mode.
  cardShadow: {
    borderRadius: 14,
    borderCurve: 'continuous',
    backgroundColor: isLight ? '#FEFEFE' : 'transparent',
    ...(isLight
      ? {
          shadowColor: '#37383F',
          shadowOffset: { width: 0, height: 12 },
          shadowOpacity: 0.06,
          shadowRadius: 30,
          elevation: 4,
        }
      : null),
  },
  // The border lives on a plain View. On the gradient itself the legacy
  // interop also forwards border props to the native gradient layer, which
  // paints a second, misaligned ring — visible with the translucent dark
  // border.
  card: {
    borderRadius: 14,
    borderCurve: 'continuous',
    borderWidth: 2,
    borderColor: isLight ? '#FFFFFF' : 'rgba(255, 255, 255, 0.08)',
    backgroundColor: isLight ? '#FEFEFE' : colors2024['neutral-bg-1'],
    overflow: 'hidden',
  },
  upperSection: {
    paddingTop: 16,
    paddingHorizontal: 16,
    paddingBottom: 14,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
  },
  headerLeft: {
    flexDirection: 'column',
    flex: 1,
    minWidth: 0,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  portfolioLabel: {
    fontFamily: 'SF Pro Rounded',
    fontSize: 14,
    lineHeight: 18,
    fontWeight: '500',
    color: colors2024['neutral-foot'],
  },
  portfolioValue: {
    fontFamily: 'SF Pro Rounded',
    fontSize: 24,
    lineHeight: 28,
    fontWeight: '700',
    color: colors2024['neutral-title-1'],
  },
  // For AnimatedTickerText: fontSize/lineHeight come from its own props
  // (fontSizeByLength + lineHeight) — keep them out of the style.
  portfolioValueTicker: {
    fontFamily: 'SF Pro Rounded',
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
    color: colors2024['neutral-title-1'],
  },
  valueSlot: {
    marginTop: 8,
  },
  valueSkeleton: {
    marginTop: 8,
    borderRadius: 6,
    borderCurve: 'continuous',
    backgroundColor: isLight
      ? colors2024['neutral-bg-2']
      : colors2024['neutral-bg-3'],
  },
  changeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginTop: 8,
    height: 16,
  },
  changeSkeleton: {
    borderRadius: 4,
    borderCurve: 'continuous',
    backgroundColor: isLight
      ? colors2024['neutral-bg-2']
      : colors2024['neutral-bg-3'],
  },
  changeText: {
    fontFamily: 'SF Pro Rounded',
    fontSize: 12,
    lineHeight: 16,
    fontWeight: '400',
  },
  changeTimeText: {
    fontFamily: 'SF Pro Rounded',
    fontSize: 12,
    lineHeight: 16,
    fontWeight: '400',
    color: colors2024['neutral-info'],
  },
  sparklineWrap: {
    width: 140,
    height: 60,
    marginTop: 12,
  },
  sparklineSkeleton: {
    marginTop: 12,
    borderRadius: 8,
    borderCurve: 'continuous',
    backgroundColor: isLight
      ? colors2024['neutral-bg-2']
      : colors2024['neutral-bg-3'],
  },
  collapseBtn: {
    position: 'absolute',
    right: 16,
    top: 17,
  },
  expandedBlock: {
    overflow: 'hidden',
  },
  expandedChartInner: {
    paddingTop: 16,
  },
  lowerSection: {
    backgroundColor: colors2024['neutral-bg-2'],
    minHeight: 56,
    paddingHorizontal: 16,
    paddingVertical: 8,
    // Round its own bottom corners (outer radius 14 minus the 2px border):
    // iOS clips children of a bordered rounded view along the OUTER path, so
    // without these the brighter bg-2 bleeds past the border's inner edge at
    // the bottom corners — visible as thin bright arcs in dark mode.
    borderBottomLeftRadius: 12,
    borderBottomRightRadius: 12,
    borderCurve: 'continuous',
  },
  lowerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  // Holds the Available block plus the pending-funding pill. It takes the
  // row's free space so `justifyContent: 'space-between'` still pins the
  // deposit/withdraw buttons to the right edge.
  lowerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
    minWidth: 0,
    gap: 12,
  },
  availableLeft: {
    flexDirection: 'column',
    flexShrink: 1,
    minWidth: 0,
  },
  availableLabel: {
    fontFamily: 'SF Pro Rounded',
    fontSize: 14,
    lineHeight: 18,
    fontWeight: '500',
    color: colors2024['neutral-secondary'],
  },
  availableSkeleton: {
    marginTop: 4,
    borderRadius: 4,
    borderCurve: 'continuous',
    backgroundColor: isLight
      ? colors2024['neutral-bg-1']
      : colors2024['neutral-bg-3'],
  },
  availableValue: {
    fontFamily: 'SF Pro Rounded',
    fontSize: 16,
    lineHeight: 20,
    fontWeight: '700',
    color: colors2024['neutral-title-1'],
    marginTop: 2,
  },
  actionBtns: {
    flexDirection: 'row',
    gap: 8,
  },
  roundBtn: {
    width: 36,
    height: 36,
    borderRadius: 10.8,
    borderCurve: 'continuous',
    backgroundColor: PERPS_BTN_BG,
    alignItems: 'center',
    justifyContent: 'center',
  },
  addFundsBtn: {
    height: 36,
    borderRadius: 10.8,
    borderCurve: 'continuous',
    backgroundColor: PERPS_BTN_BG,
    paddingHorizontal: 14,
    gap: 2,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  addFundsText: {
    fontFamily: 'SF Pro Rounded',
    fontSize: 16,
    fontWeight: '700',
    lineHeight: 20,
    color: PERPS_TEAL,
  },
  learnCard: {
    borderRadius: 16,
    borderCurve: 'continuous',
    marginTop: 12,
    backgroundColor: colors2024['neutral-bg-5'],
  },
  learnCardInner: {
    position: 'relative',
    borderRadius: 16,
    borderCurve: 'continuous',
    alignItems: 'flex-start',
    justifyContent: 'center',
    paddingVertical: 24,
    paddingHorizontal: 16,
    height: 106,
  },
  learnCloseBtn: {
    position: 'absolute',
    right: 14,
    top: 14,
  },
  learnMoreRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 4,
  },
  learnTitle: {
    fontFamily: 'SF Pro Rounded',
    fontSize: 20,
    lineHeight: 24,
    fontWeight: '800',
    color: colors2024['neutral-title-1'],
  },
  learnDesc: {
    fontFamily: 'SF Pro Rounded',
    fontSize: 16,
    lineHeight: 20,
    fontWeight: '700',
    color: PERPS_TEAL,
  },
}));
