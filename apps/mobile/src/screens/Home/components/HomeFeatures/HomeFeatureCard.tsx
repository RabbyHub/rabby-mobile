import React, { useCallback } from 'react';
import { View } from 'react-native';

import RcIconMoveDownCC from '@/assets2024/icons/home/IconMoveDownCC.svg';
import { FastTouchable } from '@/components/Perf/FastTouchable';
import { Text } from '@/components/Typography';
import {
  HOME_FEATURE_NEW_TAG_CONFIG,
  MultiHomeFeatTitle,
} from '@/constant/newStyle';
import { useTheme2024 } from '@/hooks/theme';
import { createGetStyles2024 } from '@/utils/styles';
import { useHomeFeatureNewTag } from '../../hooks/useHomeFeatureNewTag';
import { NewTag } from '../NewTag';
import { HOME_FEATURE_LIFT_SCALE } from './constants';
import {
  HomeFeatureBadge,
  SettingsTitleUpgradeDot,
  SupportTitleUnreadDot,
} from './HomeFeatureBadge';
import { useHomeFeatureLongPressArea } from './HomeFeatureLongPressArea';
import type { HomeFeatureItem } from './useHomeFeatureMenu';

export function useHomeFeatureCardAppearance() {
  const { styles, colors2024, isLight, language } = useTheme2024({ getStyle });
  return React.useMemo(
    () => ({
      styles,
      colors2024,
      isLight,
      isZhLang: language === 'zh-CN' || language === 'zh-Hant',
    }),
    [styles, colors2024, isLight, language],
  );
}

type HomeFeatureCardProps = {
  appearance: ReturnType<typeof useHomeFeatureCardAppearance>;
  item: HomeFeatureItem;
  /**
   * Edit mode is on: a tap on the card moves it to the other floor instead of
   * opening its feature, and the card shows the dashed outline and the move
   * arrow.
   */
  editing: boolean;
  /** Which way the arrow points: down leaves Home, up goes back to it. */
  moveDirection: 'down' | 'up';
  onPress: (key: MultiHomeFeatTitle) => void;
  /** The long press fires and lifts the card. */
  onLongPress: () => void;
  /**
   * That press is over and the card is let down: the finger came up
   * (`released`), or it moved on and the press was called off.
   */
  onLongPressEnd: (released: boolean) => void;
  /** A tap while editing: the card goes to the other floor. */
  onMove: () => void;
};

export const HomeFeatureCard = React.memo(function HomeFeatureCard(
  props: HomeFeatureCardProps,
) {
  return HOME_FEATURE_NEW_TAG_CONFIG[props.item.key]?.enableNewTag ? (
    <TaggedHomeFeatureCard {...props} />
  ) : (
    <HomeFeatureCardBody {...props} />
  );
});

function TaggedHomeFeatureCard(props: HomeFeatureCardProps) {
  const tag = useHomeFeatureNewTag(props.item.key);
  return <HomeFeatureCardBody {...props} {...tag} />;
}

function HomeFeatureCardBody({
  appearance: { styles, colors2024, isLight, isZhLang },
  shouldShowNewTag,
  markVisited,
  item,
  editing,
  moveDirection,
  onPress,
  onLongPress,
  onLongPressEnd,
  onMove,
}: HomeFeatureCardProps & Partial<ReturnType<typeof useHomeFeatureNewTag>>) {
  const longPressArea = useHomeFeatureLongPressArea();

  const handlePress = useCallback(() => {
    console.debug('[perf] touched menu', item.key);
    onPress(item.key);
    markVisited?.();
  }, [item.key, markVisited, onPress]);

  return (
    <FastTouchable
      style={styles.card}
      testID={`home-feature-card-${item.key}`}
      longPressDisabled={editing}
      longPressScale={HOME_FEATURE_LIFT_SCALE}
      longPressBlocks={longPressArea?.longPress}
      onPress={editing ? onMove : handlePress}
      onLongPress={onLongPress}
      onLongPressEnd={onLongPressEnd}>
      <View style={styles.badgeWrapper}>
        <View style={styles.iconWrapper}>
          <item.icon
            width={28}
            height={28}
            color={isLight ? colors2024['brand-default-icon'] : '#7084FF'}
          />
        </View>
        <View style={styles.rightBadgeWrapper}>
          <HomeFeatureBadge featureKey={item.key} />
        </View>
      </View>
      <View
        style={[styles.titleWithNewTagRow, editing && styles.titleRowEditing]}>
        <View style={styles.titleTextWrapper}>
          <Text
            style={[styles.title, isZhLang && styles.titleZh]}
            numberOfLines={1}
            ellipsizeMode="tail">
            {item.title}
          </Text>
          {!editing && item.key === MultiHomeFeatTitle.Support ? (
            <SupportTitleUnreadDot />
          ) : !editing && item.key === MultiHomeFeatTitle.Settings ? (
            <SettingsTitleUpgradeDot />
          ) : null}
        </View>
        {shouldShowNewTag ? (
          <View style={styles.newTagWrapper}>
            <NewTag />
          </View>
        ) : null}
      </View>
      {editing ? (
        <>
          <View pointerEvents="none" style={styles.dashedOutline} />
          {/* Shows which way a tap sends the card; the whole card takes it. */}
          <View
            pointerEvents="none"
            style={styles.moveArrow}
            testID={`home-feature-move-${item.key}`}>
            <RcIconMoveDownCC
              width={20}
              height={20}
              color={colors2024['brand-default']}
              style={moveDirection === 'up' ? styles.moveIconUp : undefined}
            />
          </View>
        </>
      ) : null}
    </FastTouchable>
  );
}

const getStyle = createGetStyles2024(({ colors2024, isLight }) => ({
  card: {
    backgroundColor: isLight
      ? colors2024['neutral-bg-1']
      : colors2024['neutral-bg-2'],
    width: '100%',
    height: '100%',
    borderRadius: 16,
    borderCurve: 'continuous',
    padding: 20,
    paddingBottom: 16,
    alignItems: 'flex-start',
    justifyContent: 'center',
    gap: 12,
    position: 'relative',
  },
  badgeWrapper: {
    flexDirection: 'row',
    width: '100%',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  iconWrapper: {
    height: 28,
    width: 28,
  },
  rightBadgeWrapper: {
    position: 'relative',
    right: -4,
    alignSelf: 'flex-start',
  },
  titleWithNewTagRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  titleTextWrapper: {
    position: 'relative',
    flexShrink: 1,
    alignSelf: 'flex-start',
  },
  // Keep a long title clear of the move arrow in the bottom-right corner.
  titleRowEditing: {
    paddingRight: 14,
  },
  title: {
    color: colors2024['neutral-title-1'],
    fontWeight: '700',
    fontSize: 16,
    lineHeight: 20,
    textAlign: 'left',
    fontFamily: 'SF Pro Rounded',
  },
  titleZh: {
    fontSize: 15,
  },
  newTagWrapper: {
    marginLeft: 4,
  },
  // Drawn as an overlay instead of on the card itself, so entering edit mode
  // never changes the card's own border box and its content stays put.
  dashedOutline: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    borderRadius: 16,
    borderCurve: 'continuous',
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: colors2024['brand-default-light'],
  },
  moveArrow: {
    position: 'absolute',
    right: 10,
    bottom: 15,
  },
  moveIconUp: {
    transform: [{ rotate: '180deg' }],
  },
}));
