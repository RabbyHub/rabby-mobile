import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Image, Platform, Pressable, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import RcMore from '@/assets/icons/home/more-cc.svg';
import RcFavorite from '@/assets2024/icons/browser/favorite-cc.svg';
import { Tip } from '@/components/Tip';
import { Text } from '@/components/Typography';
import { useTheme2024 } from '@/hooks/theme';
import {
  toggleUserTokenPinned,
  useIsUserTokenPinned,
} from '@/hooks/useTokenSettings';
import type { ITokenItem } from '@/store/tokens';
import { createGetStyles2024 } from '@/utils/styles';
import { MODAL_GATE_IDS } from '@/utils/modalGate';
import { createRemoveTokenConfirmPopup } from '@/components2024/RemoveTokenConfirmPopup';
import { CustomTouchableOpacity } from '@/components/CustomTouchableOpacity';

const COMPACT_HIT_SLOP = { top: 10, bottom: 10, left: 12, right: 4 } as const;

/** Token header actions with a confirmation before removal. */
export const RightMore: React.FC<{
  token: ITokenItem;
  refreshTags: () => void;
  /** 紧邻右侧地址切换胶囊时收窄占位宽度，同时保持 >= 44pt 触控区且不重叠胶囊 */
  compact?: boolean;
}> = ({ token, refreshTags, compact = false }) => {
  const { styles, colors2024, isLight } = useTheme2024({ getStyle });
  const { t } = useTranslation();
  const isPinned = useIsUserTokenPinned(token);
  const [visible, setVisible] = useState(false);
  const pendingRemoveTokenRef = useRef<ITokenItem | null>(null);

  const handleFavorite = () => {
    setVisible(false);
    toggleUserTokenPinned(token);
    setTimeout(refreshTags, 0);
  };

  const openPendingRemove = useCallback(() => {
    const pending = pendingRemoveTokenRef.current;
    if (!pending) {
      return;
    }
    pendingRemoveTokenRef.current = null;
    createRemoveTokenConfirmPopup(pending);
  }, []);

  useEffect(() => {
    if (Platform.OS === 'ios' || visible) {
      return;
    }
    // RN Modal onDismiss is iOS-only. On Android the gate releases as soon as
    // visible flips, so open on the next tick instead of waiting forever.
    const timer = setTimeout(openPendingRemove, 0);
    return () => clearTimeout(timer);
  }, [openPendingRemove, visible]);

  const handleModalDismiss = useCallback(() => {
    openPendingRemove();
  }, [openPendingRemove]);

  return (
    <Tip
      disableShadow={Platform.OS !== 'ios'}
      hideArrow
      noPressable
      placement="bottom"
      isVisible={visible}
      modalGateId={MODAL_GATE_IDS.tokenDetailHeaderMenu}
      onModalDismiss={handleModalDismiss}
      onClose={() => setVisible(false)}
      closeOnContentInteraction={false}
      displayInsets={{ top: 12, bottom: 12, left: 12, right: 12 }}
      parentWrapperStyle={compact ? styles.compactTooltipWrapper : undefined}
      contentStyle={styles.popup}
      tooltipStyle={styles.popupShadow}
      content={
        <View style={styles.menu}>
          <Pressable
            style={styles.menuItem}
            accessibilityRole="button"
            onPress={handleFavorite}>
            {({ pressed }) => (
              <>
                <Text
                  style={[styles.favoriteText, pressed && styles.pressedText]}>
                  {t(
                    isPinned
                      ? 'page.tokenDetail.action.unfavorite'
                      : 'page.tokenDetail.action.favorite',
                  )}
                </Text>
                <RcFavorite
                  width={20}
                  height={20}
                  color={colors2024['orange-default']}
                  fill={isPinned ? 'currentColor' : 'none'}
                  stroke={isPinned ? 'none' : colors2024['orange-default']}
                  strokeWidth={1.5}
                />
              </>
            )}
          </Pressable>
          <Pressable
            style={styles.menuItem}
            accessibilityRole="button"
            onPress={() => {
              pendingRemoveTokenRef.current = token;
              setVisible(false);
            }}>
            <Text style={styles.removeText}>
              {t('page.singleHome.tokenActions.remove')}
            </Text>
            <Image
              source={
                isLight
                  ? require('@/assets/icons/ios_ic_rabby_icons/ic_rabby_menu_token_remove.png')
                  : require('@/assets/icons/ios_ic_rabby_icons/ic_rabby_menu_token_remove_dark.png')
              }
              style={styles.removeIcon}
            />
          </Pressable>
        </View>
      }>
      <CustomTouchableOpacity
        as="RNGHTouchableOpacity"
        style={[styles.trigger, compact && styles.triggerCompact]}
        accessibilityRole="button"
        accessibilityLabel={t('page.tokenDetail.removed.more')}
        hitSlop={compact ? COMPACT_HIT_SLOP : 10}
        onPress={() => setVisible(true)}>
        <RcMore color={colors2024['neutral-body']} />
      </CustomTouchableOpacity>
    </Tip>
  );
};

const getStyle = createGetStyles2024(({ colors2024, isLight }) => ({
  trigger: {
    // 44x48 tap target: the icon stays on the row's right edge (alignItems
    // flex-end) while the box grows leftwards into the free space. A fixed
    // width is required: the `Tip` wrapper sizes to this child, so a percentage
    // would resolve against the icon instead of the header slot.
    width: 44,
    height: '100%',
    alignItems: 'flex-end',
    justifyContent: 'center',
  },
  triggerCompact: {
    width: 28,
    alignItems: 'center',
  },
  compactTooltipWrapper: {
    // Tip 外层 childWrapper 默认高度为 auto，在 alignItems: 'center' 顶栏内会让
    // trigger 的 height: '100%' 塌缩为图标固有高度（24pt），显式撑满顶栏高度
    height: '100%',
    alignSelf: 'stretch',
    justifyContent: 'center',
  },
  popup: {
    width: 200,
    padding: 4,
    borderRadius: 16,
    borderCurve: 'continuous',
    backgroundColor: colors2024['neutral-bg-1'],
    ...Platform.select({ android: { elevation: 0 } }),
  },
  popupShadow: {
    ...Platform.select({
      ios: {
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.1,
        shadowRadius: 8,
      },
      // Override Tip's shared tooltip shadow on Android.
      android: { shadowOpacity: 0 },
    }),
  },
  menu: { width: 192 },
  menuItem: {
    paddingHorizontal: 8,
    paddingVertical: 12,
    borderRadius: 8,
    borderCurve: 'continuous',
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  favoriteText: {
    color: isLight
      ? colors2024['neutral-black']
      : colors2024['neutral-title-1'],
    fontFamily: 'SF Pro Rounded',
    fontWeight: '700',
    fontSize: 16,
    lineHeight: 20,
  },
  removeText: {
    color: colors2024['red-default'],
    fontFamily: 'SF Pro Rounded',
    fontWeight: '700',
    fontSize: 16,
    lineHeight: 20,
  },
  pressedText: { color: colors2024['brand-default'] },
  removeIcon: {
    width: 22,
    height: 22,
  },
}));
