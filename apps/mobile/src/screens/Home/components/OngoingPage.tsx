import React from 'react';
import { type FlatList, View, type ViewProps } from 'react-native';
import Animated, {
  type SharedValue,
  useAnimatedScrollHandler,
} from 'react-native-reanimated';
import { useTranslation } from 'react-i18next';

import EmptyDapp from '@/assets2024/icons/home/ongoing/empty-dapp.svg';
import EmptyDappDark from '@/assets2024/icons/home/ongoing/empty-dapp-dark.svg';
import EmptyPerps from '@/assets2024/icons/home/ongoing/empty-perps.svg';
import { apisHomeTabIndex } from '@/hooks/navigation';
import { Text } from '@/components/Typography';
import { getHomeBottomBarSpace } from '@/constant/layout';
import type { Tab } from '@/core/services/browserService';
import { browserApis, useOngoingBrowserTabs } from '@/hooks/browser/useBrowser';
import { useTheme2024 } from '@/hooks/theme';
import { BrowserTabCard } from '@/screens/Browser/BrowserScreen/components/BrowserManage/BrowserTabList/BrowserTabCard';
import {
  PerpsMultiAssetPosition,
  useHasHomePerpsPositions,
} from '@/screens/Perps/components/PerpsMultiAssetPosition';
import { createGetStyles2024 } from '@/utils/styles';
import { markOngoingPerf } from '../utils/ongoingPerf';

const tabKey = (tab: Tab) => tab.id;
const openTab = (tab: Tab) => browserApis.switchToTab(tab.id);
const closeTab = (tab: Tab) => browserApis.closeTab(tab.id);

function EmptyCard({
  illustration,
  description,
  style,
}: {
  illustration: React.ReactNode;
  description: string;
  style?: ViewProps['style'];
}) {
  const { styles } = useTheme2024({ getStyle });
  return (
    <View style={[styles.emptyCard, style]} pointerEvents="none">
      {illustration}
      <Text style={styles.description}>{description}</Text>
    </View>
  );
}

const EmptyDappWindows = React.memo(function EmptyDappWindows() {
  const { styles, isLight } = useTheme2024({ getStyle });
  const { t } = useTranslation();
  const Illustration = isLight ? EmptyDapp : EmptyDappDark;
  return (
    <EmptyCard
      style={styles.emptyWindows}
      description={t('page.ongoing.emptyDapps')}
      illustration={
        <Illustration
          width={98}
          height={79}
          color={isLight ? '#577CFF' : '#7489FF'}
        />
      }
    />
  );
});

const OngoingHeader = React.memo(function OngoingHeader({
  hasPositions,
  showEmptyPositions,
}: {
  hasPositions: boolean;
  showEmptyPositions: boolean;
}) {
  const { styles } = useTheme2024({ getStyle });
  const { t } = useTranslation();

  return (
    <View style={styles.header}>
      <Text style={styles.title}>{t('page.ongoing.title')}</Text>
      {hasPositions ? (
        <PerpsMultiAssetPosition />
      ) : showEmptyPositions ? (
        <EmptyCard
          illustration={<EmptyPerps width={98} height={79} />}
          description={t('page.ongoing.emptyPositions')}
        />
      ) : null}
    </View>
  );
});

export const OngoingPage = React.memo(function OngoingPage({
  scrollY,
}: {
  scrollY: SharedValue<number>;
}) {
  const mountStartedAtRef = React.useRef<number | null>(null);
  if (mountStartedAtRef.current === null) {
    mountStartedAtRef.current = performance.now();
  }
  const listRef = React.useRef<FlatList<Tab>>(null);
  React.useImperativeHandle(
    apisHomeTabIndex.ongoingRef,
    () => ({
      scrollToTop: () =>
        listRef.current?.scrollToOffset({ offset: 0, animated: true }),
    }),
    [],
  );
  const onScroll = useAnimatedScrollHandler(event => {
    scrollY.value = event.contentOffset.y;
  });
  const { styles } = useTheme2024({ getStyle });
  const { displayedTabs } = useOngoingBrowserTabs();
  const hasPositions = useHasHomePerpsPositions();
  // Empty states show only when both positions and dapps are empty.
  const showEmptyStates = !hasPositions && !displayedTabs.length;
  const didMarkMountRef = React.useRef(false);
  const imageLoadEndedRef = React.useRef(new Set<string>());
  const handleListLayout = React.useCallback(() => {
    markOngoingPerf('list-layout');
  }, []);
  const handleImageLoadEnd = React.useCallback(
    (tab: Tab, info: { isFallback: boolean }) => {
      if (imageLoadEndedRef.current.has(tab.id)) {
        return;
      }
      imageLoadEndedRef.current.add(tab.id);
      markOngoingPerf('image-load-end', {
        tabId: tab.id,
        fallback: info.isFallback,
      });
    },
    [],
  );

  React.useLayoutEffect(() => {
    markOngoingPerf('page-committed', {
      renderMs:
        Math.round((performance.now() - mountStartedAtRef.current!) * 10) / 10,
    });
  }, []);

  React.useEffect(() => {
    if (didMarkMountRef.current) {
      return;
    }
    didMarkMountRef.current = true;
    markOngoingPerf('content-mounted', {
      tabs: displayedTabs.length,
      hasPositions,
    });
    requestAnimationFrame(() => {
      markOngoingPerf('first-frame');
    });
  }, [displayedTabs.length, hasPositions]);

  const listHeader = React.useMemo(
    () => (
      <OngoingHeader
        hasPositions={hasPositions}
        showEmptyPositions={showEmptyStates}
      />
    ),
    [hasPositions, showEmptyStates],
  );
  const renderItem = React.useCallback(
    ({ item, index }: { item: Tab; index: number }) => (
      <View style={index % 2 === 0 ? styles.leftCard : styles.rightCard}>
        <BrowserTabCard
          tab={item}
          onPress={openTab}
          onPressClose={closeTab}
          onImageLoadEnd={handleImageLoadEnd}
        />
      </View>
    ),
    [handleImageLoadEnd, styles.leftCard, styles.rightCard],
  );

  return (
    <Animated.FlatList<Tab>
      ref={listRef}
      onScroll={onScroll}
      onLayout={handleListLayout}
      scrollEventThrottle={16}
      contentInsetAdjustmentBehavior="never"
      data={displayedTabs}
      keyExtractor={tabKey}
      numColumns={2}
      ListHeaderComponent={listHeader}
      ListEmptyComponent={showEmptyStates ? EmptyDappWindows : null}
      initialNumToRender={3}
      windowSize={3}
      bounces={false}
      overScrollMode="never"
      showsVerticalScrollIndicator={false}
      style={styles.scroll}
      contentContainerStyle={styles.content}
      renderItem={renderItem}
    />
  );
});

const getStyle = createGetStyles2024(
  ({ colors2024, isLight, safeAreaInsets }) => ({
    scroll: {
      flex: 1,
    },
    content: {
      paddingHorizontal: 16,
      paddingTop: 8,
      paddingBottom: getHomeBottomBarSpace(safeAreaInsets.bottom),
    },
    header: {
      gap: 12,
    },
    title: {
      marginHorizontal: 4,
      color: colors2024['neutral-title-1'],
      fontFamily: 'SF Pro Rounded',
      fontSize: 20,
      lineHeight: 24,
      fontWeight: '700',
    },
    emptyCard: {
      height: 317,
      paddingHorizontal: 12,
      paddingVertical: 14,
      alignItems: 'center',
      justifyContent: 'center',
      gap: 16,
      borderRadius: 16,
      backgroundColor: colors2024[isLight ? 'neutral-bg-1' : 'neutral-bg-2'],
    },
    description: {
      fontFamily: 'SF Pro Rounded',
      fontWeight: '400',
      fontSize: 14,
      lineHeight: 18,
      textAlign: 'center',
      color: colors2024['neutral-secondary'],
    },
    emptyWindows: {
      marginTop: 12,
    },
    leftCard: {
      width: '50%',
      paddingRight: 6,
      marginTop: 12,
    },
    rightCard: {
      width: '50%',
      paddingLeft: 6,
      marginTop: 12,
    },
  }),
);
