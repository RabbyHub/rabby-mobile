import dappList from '@/constant/hot-dapp.json';
import type { DappInfo } from '@/core/services/dappService';
import { useTheme2024 } from '@/hooks/theme';
import { useDappsValue } from '@/hooks/useDapps';
import { createGetStyles2024 } from '@/utils/styles';
import React, { useEffect, useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { Platform, View } from 'react-native';
import { FlatList as RNGHFlatList } from 'react-native-gesture-handler';
import Animated, {
  runOnUI,
  scrollTo,
  useAnimatedProps,
  useAnimatedRef,
  useAnimatedScrollHandler,
  useSharedValue,
} from 'react-native-reanimated';
import {
  SCROLLABLE_DECELERATION_RATE_MAPPER,
  SCROLLABLE_STATUS,
} from '../../hooks/useHomeDrawerAnimate';
import { DRAWER_CONTENT_GAP, DRAWER_DAPP_CARD_GAP } from './constants';
import { HomeDrawerDappCard } from './HomeDrawerDappCard';
import type { DrawerGestureRef } from './drawerGestureRef';

type HotDappListItem = (typeof dappList)[number];

const AnimatedFlatList: any = Animated.createAnimatedComponent(RNGHFlatList);

// The Android pager preloads several lists while the drawer is offscreen.
// Keep one viewport of overscan on either side, even after selection.
// Expanding the window on activation mounts the rest of All during the swipe.
const ANDROID_LIST_PROPS = { windowSize: 3 };
const BACKGROUND_LIST_PROPS = { ...ANDROID_LIST_PROPS, maxToRenderPerBatch: 3 };

const mapHotDappListToDappInfo = ({
  dapps,
  list,
  lang,
}: {
  dapps: Record<string, DappInfo>;
  list: HotDappListItem[];
  lang: string;
}): DappInfo[] => {
  const isZh = lang.toLowerCase().startsWith('zh');

  return list.map(item => {
    const dapp = dapps[item.origin];
    return {
      ...dapp,
      origin: item.origin,
      icon: item.logo || dapp?.icon || '',
      name: item.name,
      chainId: undefined as unknown as DappInfo['chainId'],
      isDapp: true,
      info: {
        ...dapp?.info,
        id: item.origin.replace(/^https?:\/\//, ''),
        name: item.name,
        logo_url: item.logo || dapp?.icon || '',
        description: isZh ? item.zh : item.en,
        user_range: '',
        tags: item.category ? [item.category] : [],
        chain_ids: [],
      },
    };
  });
};

const DappListImpl: React.FC<{
  drawerGestureRef: DrawerGestureRef;
  drawerScrollOffsetY: Animated.SharedValue<number>;
  scrollableStatus: Animated.SharedValue<SCROLLABLE_STATUS>;
  category: string;
  isActive?: boolean;
  onDappPress?: (item: DappInfo) => void;
}> = ({
  drawerGestureRef,
  drawerScrollOffsetY,
  scrollableStatus,
  category,
  isActive = false,
  onDappPress,
}) => {
  const { styles } = useTheme2024({ getStyle });
  const simultaneousHandlers = useMemo(
    () => [drawerGestureRef],
    [drawerGestureRef],
  );
  const lang = useTranslation().i18n.language;
  const { dapps } = useDappsValue();
  const list = useMemo(() => {
    // Only the All page needs a full set of localized cards.
    const items =
      category === 'all'
        ? dappList
        : dappList.filter(item => item.category === category);
    return mapHotDappListToDappInfo({ dapps, list: items, lang });
  }, [category, dapps, lang]);

  const scrollableRef = useAnimatedRef<Animated.FlatList<DappInfo>>();
  const localScrollOffsetY = useSharedValue(0);
  const isActiveShared = useSharedValue(isActive);

  useEffect(() => {
    isActiveShared.value = isActive;

    if (isActive) {
      runOnUI(() => {
        'worklet';

        drawerScrollOffsetY.value = localScrollOffsetY.value;
      })();
    }
  }, [drawerScrollOffsetY, isActive, isActiveShared, localScrollOffsetY]);

  const animatedProps = useAnimatedProps(() => ({
    decelerationRate:
      SCROLLABLE_DECELERATION_RATE_MAPPER[scrollableStatus.value],
  }));

  const scrollHandler = useAnimatedScrollHandler({
    onScroll: event => {
      'worklet';

      if (scrollableStatus.value === SCROLLABLE_STATUS.LOCKED) {
        const lockPosition = 0;
        scrollTo(scrollableRef, 0, lockPosition, false);
        localScrollOffsetY.value = lockPosition;
        if (isActiveShared.value) {
          drawerScrollOffsetY.value = lockPosition;
        }
        return;
      }
      localScrollOffsetY.value = event.contentOffset.y;
      if (isActiveShared.value) {
        drawerScrollOffsetY.value = event.contentOffset.y;
      }
    },
  });

  return (
    <AnimatedFlatList
      {...(Platform.OS === 'android' &&
        (isActive ? ANDROID_LIST_PROPS : BACKGROUND_LIST_PROPS))}
      simultaneousHandlers={simultaneousHandlers}
      disallowInterruption={false}
      data={list}
      style={styles.list}
      keyExtractor={item => item.url || item.origin}
      showsVerticalScrollIndicator={false}
      contentContainerStyle={[
        styles.listContentContainer,
        list.length ? null : styles.emptyListContentContainer,
      ]}
      ref={scrollableRef}
      onScroll={scrollHandler}
      scrollEventThrottle={16}
      animatedProps={animatedProps}
      renderItem={({ item }) => {
        return (
          <View style={styles.listItem}>
            <HomeDrawerDappCard
              dapp={item}
              title={
                item?.info?.name ||
                item.name ||
                item.origin.split('://')[1] ||
                item.origin
              }
              description={item.info?.description || ''}
              onPress={onDappPress}
            />
          </View>
        );
      }}
    />
  );
};

export const DappList = React.memo(DappListImpl);

const getStyle = createGetStyles2024(() => ({
  list: {},
  listContentContainer: {
    flexGrow: 1,
    paddingTop: DRAWER_CONTENT_GAP,
    paddingBottom: 8,
  },
  emptyListContentContainer: {
    justifyContent: 'center',
  },
  listItem: {
    marginBottom: DRAWER_DAPP_CARD_GAP,
  },
}));
