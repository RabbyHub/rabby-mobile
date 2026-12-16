import React, { useMemo } from 'react';
import {
  Pressable,
  StyleProp,
  TouchableOpacity,
  View,
  ViewStyle,
} from 'react-native';
import { useTranslation } from 'react-i18next';
import type { KeyringAccount } from '@rabby-wallet/keyring-utils';

import { CaretArrowIconCC } from '@/components/Icons/CaretArrowIconCC';
import { Text } from '@/components/Typography';
import { GlassSurface, hasGlass } from '@/components2024/GlassSurface';
import { WalletIcon } from '@/components2024/WalletIcon/WalletIcon';
import { useTheme2024 } from '@/hooks/theme';
import { createGetStyles2024 } from '@/utils/styles';

import { resolveAccountPillLabel } from './accountSelectHelpers';
import {
  StackedWalletAvatars,
  type StackedWalletAvatarAccount,
} from './StackedWalletAvatars';

const EMPTY_ACCOUNTS: readonly StackedWalletAvatarAccount[] = [];
const AVATAR_SIZE = 18;
const AVATAR_RADIUS = 5;
const PILL_HIT_SLOP = { top: 6, bottom: 6, left: 4, right: 4 } as const;
const DEFAULT_ALIGN = {
  navigate: 'flex-start',
  compact: 'flex-end',
} as const;

type AccountHeaderPillVariant = 'navigate' | 'compact';
type AccountHeaderPillAlign = 'flex-start' | 'center' | 'flex-end';
export type AccountHeaderPillAccount = Pick<
  KeyringAccount,
  'address' | 'type' | 'brandName'
> & { aliasName?: string };

export type AccountHeaderPillProps = {
  variant: AccountHeaderPillVariant;
  account?: AccountHeaderPillAccount | null;
  isAllAccounts?: boolean;
  allAccounts?: readonly StackedWalletAvatarAccount[];
  isOpen?: boolean;
  disabled?: boolean;
  /** 仅在 iOS 26+ 支持液态玻璃时启用胶囊毛玻璃效果；Android 与 iOS < 26 保持现状 */
  glass?: boolean;
  align?: AccountHeaderPillAlign;
  maxWidth?: number;
  onPress?: () => void;
  style?: StyleProp<ViewStyle>;
  testID?: string;
};

/** 统一顶部地址指示/切换胶囊（通过 glass 按需在 iOS 26+ 启用液态玻璃） */
export const AccountHeaderPill: React.FC<AccountHeaderPillProps> = ({
  variant,
  account,
  isAllAccounts = false,
  allAccounts = EMPTY_ACCOUNTS,
  isOpen = false,
  disabled = false,
  glass = false,
  align,
  maxWidth = 180,
  onPress,
  style,
  testID,
}) => {
  const { styles, colors2024 } = useTheme2024({ getStyle });
  const { t } = useTranslation();

  const stackedCandidates = useMemo(
    () =>
      allAccounts.length ? allAccounts : account ? [account] : EMPTY_ACCOUNTS,
    [account, allAccounts],
  );
  const { label: displayName, isAddressFallback } = useMemo(
    () =>
      isAllAccounts
        ? {
            label: t('component.AccountSelector.allWallets'),
            isAddressFallback: false,
          }
        : resolveAccountPillLabel(account),
    [account, isAllAccounts, t],
  );

  const isNavigate = variant === 'navigate';
  const useGlass = Boolean(glass && hasGlass);
  const caretSize = isNavigate && useGlass ? 18 : 14;

  let avatarNode: React.ReactNode;
  if (isAllAccounts) {
    if (!stackedCandidates.length) {
      return null;
    }
    avatarNode = (
      <StackedWalletAvatars
        accounts={stackedCandidates}
        size={AVATAR_SIZE}
        borderColor={colors2024[isNavigate ? 'neutral-bg-1' : 'neutral-bg-4']}
      />
    );
  } else {
    if (!account) {
      return null;
    }
    avatarNode = (
      <WalletIcon
        width={AVATAR_SIZE}
        height={AVATAR_SIZE}
        borderRadius={AVATAR_RADIUS}
        type={account.brandName || account.type}
        address={account.address}
      />
    );
  }

  const content = (
    <>
      {avatarNode}
      {isNavigate && !!displayName && (
        <Text
          style={
            useGlass ? styles.pillLabelNavigateGlass : styles.pillLabelNavigate
          }
          numberOfLines={1}
          ellipsizeMode={isAddressFallback ? 'middle' : 'tail'}>
          {displayName}
        </Text>
      )}
      <CaretArrowIconCC
        dir={isNavigate ? 'right' : 'down'}
        style={!isNavigate && isOpen ? styles.reverseCaret : null}
        width={caretSize}
        height={caretSize}
        bgColor={
          isNavigate ? colors2024['neutral-line'] : colors2024['neutral-bg-5']
        }
        lineColor={colors2024[disabled ? 'neutral-foot' : 'neutral-title-1']}
      />
    </>
  );

  return (
    <View style={[styles.outerContainer, { maxWidth }, style]}>
      <View
        style={[
          styles.widthLimiter,
          { alignSelf: align ?? DEFAULT_ALIGN[variant] },
        ]}>
        {useGlass ? (
          <Pressable
            testID={testID}
            accessibilityRole="button"
            accessibilityState={{ disabled: disabled || !onPress }}
            hitSlop={PILL_HIT_SLOP}
            disabled={disabled || !onPress}
            style={styles.pillGlassTarget}
            onPress={onPress}>
            <GlassSurface
              interactive={!disabled}
              style={[styles.pillGlass, disabled && styles.pillDisabled]}>
              {content}
            </GlassSurface>
          </Pressable>
        ) : (
          <TouchableOpacity
            testID={testID}
            hitSlop={PILL_HIT_SLOP}
            disabled={disabled || !onPress}
            activeOpacity={0.7}
            style={[
              styles.pill,
              isNavigate ? styles.pillNavigate : styles.pillCompact,
              disabled && styles.pillDisabled,
            ]}
            onPress={onPress}>
            {content}
          </TouchableOpacity>
        )}
      </View>
    </View>
  );
};

const getStyle = createGetStyles2024(({ colors2024 }) => ({
  outerContainer: { flexShrink: 1, minWidth: 0 },
  widthLimiter: { maxWidth: '100%', minWidth: 0, flexShrink: 1 },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    maxWidth: '100%',
    minWidth: 0,
    backgroundColor: colors2024['neutral-bg-5'],
    borderWidth: 1,
    borderColor: colors2024['neutral-line'],
    borderCurve: 'continuous',
  },
  // 非液态玻璃态（Android / iOS < 26）对齐 Swap 右上角地址选择器基础样式
  pillNavigate: {
    gap: 4,
    borderRadius: 8,
    paddingHorizontal: 8,
    paddingVertical: 6,
  },
  pillCompact: {
    minHeight: 32,
    borderRadius: 9999,
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 5,
  },
  pillGlassTarget: {
    maxWidth: '100%',
    minWidth: 0,
  },
  pillGlass: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    maxWidth: '100%',
    minWidth: 0,
    height: 44,
    paddingHorizontal: 10,
    gap: 4,
    borderRadius: 22,
    borderCurve: 'continuous',
  },
  pillDisabled: { opacity: 0.7 },
  pillLabelNavigate: {
    flexShrink: 1,
    minWidth: 0,
    fontFamily: 'SF Pro Rounded',
    fontSize: 14,
    lineHeight: 18,
    fontWeight: '500',
    color: colors2024['neutral-foot'],
    includeFontPadding: false,
    textAlignVertical: 'center',
  },
  pillLabelNavigateGlass: {
    flexShrink: 1,
    minWidth: 0,
    fontFamily: 'SF Pro Rounded',
    fontSize: 14,
    lineHeight: 18,
    fontWeight: '500',
    color: colors2024['neutral-body'],
    includeFontPadding: false,
    textAlignVertical: 'center',
  },
  reverseCaret: { transform: [{ rotate: '180deg' }] },
}));
