import React, { useMemo } from 'react';
import { StyleProp, TouchableOpacity, View, ViewStyle } from 'react-native';
import { useTranslation } from 'react-i18next';
import type { KeyringAccount } from '@rabby-wallet/keyring-utils';

import { CaretArrowIconCC } from '@/components/Icons/CaretArrowIconCC';
import { Text } from '@/components/Typography';
import { WalletIcon } from '@/components2024/WalletIcon/WalletIcon';
import { useTheme2024 } from '@/hooks/theme';
import { createGetStyles2024 } from '@/utils/styles';

import { resolveAccountDisplayName } from './accountSelectHelpers';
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
  labeled: 'center',
  compact: 'flex-end',
} as const;
const PILL_VARIANT_STYLE_KEY = {
  navigate: 'pillNavigate',
  compact: 'pillCompact',
  labeled: 'pillLabeled',
} as const;

export type AccountHeaderPillVariant =
  | 'navigate'
  | 'compact'
  | 'labeled'
  | 'static';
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
  allLabel?: string;
  isOpen?: boolean;
  /** 视觉禁用态；未传 `onDisabledPress` 时同步禁用点击 */
  disabled?: boolean;
  onDisabledPress?: () => void;
  align?: AccountHeaderPillAlign;
  maxWidth?: number;
  formatDefaultAliasAsAddress?: boolean;
  onPress?: () => void;
  style?: StyleProp<ViewStyle>;
  testID?: string;
};

export { resolveAccountDisplayName as resolveAccountHeaderDisplayName };

/** 统一顶部地址指示/切换胶囊（不依赖模糊/液态玻璃） */
export const AccountHeaderPill: React.FC<AccountHeaderPillProps> = ({
  variant,
  account,
  isAllAccounts = false,
  allAccounts = EMPTY_ACCOUNTS,
  allLabel,
  isOpen = false,
  disabled = false,
  onDisabledPress,
  align,
  maxWidth = 180,
  formatDefaultAliasAsAddress = false,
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
  const displayName = useMemo(
    () =>
      isAllAccounts
        ? allLabel || t('component.AccountSelector.allWallets')
        : resolveAccountDisplayName(account, formatDefaultAliasAsAddress),
    [account, allLabel, formatDefaultAliasAsAddress, isAllAccounts, t],
  );

  const isNavigate = variant === 'navigate';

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

  if (variant === 'static') {
    return (
      <View
        testID={testID}
        style={[
          styles.staticContainer,
          { maxWidth },
          align ? { alignSelf: align } : null,
          style,
        ]}>
        {avatarNode}
        {!!displayName && (
          <Text style={styles.staticName} numberOfLines={1}>
            {displayName}
          </Text>
        )}
      </View>
    );
  }

  return (
    <View style={[styles.outerContainer, { maxWidth }, style]}>
      <View
        style={[
          styles.widthLimiter,
          { alignSelf: align ?? DEFAULT_ALIGN[variant] },
        ]}>
        <TouchableOpacity
          testID={testID}
          hitSlop={PILL_HIT_SLOP}
          disabled={disabled ? !onDisabledPress : !onPress}
          activeOpacity={0.7}
          style={[
            styles.pill,
            styles[PILL_VARIANT_STYLE_KEY[variant]],
            disabled && styles.pillDisabled,
          ]}
          onPress={disabled ? onDisabledPress : onPress}>
          {avatarNode}
          {variant !== 'compact' && !!displayName && (
            <Text
              style={isNavigate ? styles.pillLabelNavigate : styles.pillLabel}
              numberOfLines={1}>
              {displayName}
            </Text>
          )}
          <CaretArrowIconCC
            dir={isNavigate ? 'right' : 'down'}
            style={!isNavigate && isOpen ? styles.reverseCaret : null}
            width={isNavigate ? 18 : 14}
            height={isNavigate ? 18 : 14}
            bgColor={colors2024['neutral-bg-5']}
            lineColor={
              colors2024[disabled ? 'neutral-foot' : 'neutral-title-1']
            }
          />
        </TouchableOpacity>
      </View>
    </View>
  );
};

const labelBase = {
  flexShrink: 1,
  minWidth: 0,
  fontFamily: 'SF Pro Rounded',
  fontSize: 14,
  lineHeight: 18,
  includeFontPadding: false,
  textAlignVertical: 'center',
} as const;

const getStyle = createGetStyles2024(({ colors2024 }) => ({
  outerContainer: { flexShrink: 1, minWidth: 0 },
  widthLimiter: { maxWidth: '100%', minWidth: 0, flexShrink: 1 },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    maxWidth: '100%',
    minWidth: 0,
    minHeight: 32,
    backgroundColor: colors2024['neutral-bg-5'],
    borderWidth: 1,
    borderColor: colors2024['neutral-line'],
    borderRadius: 9999,
    borderCurve: 'continuous',
  },
  pillNavigate: {
    height: 44,
    paddingHorizontal: 8,
    gap: 4,
  },
  pillCompact: { gap: 4, paddingHorizontal: 8, paddingVertical: 5 },
  pillLabeled: { gap: 6, paddingHorizontal: 10, paddingVertical: 6 },
  pillDisabled: { opacity: 0.7 },
  pillLabel: {
    ...labelBase,
    fontWeight: '700',
    color: colors2024['neutral-title-1'],
  },
  pillLabelNavigate: {
    ...labelBase,
    fontSize: 16,
    lineHeight: 20,
    fontWeight: '500',
    color: colors2024['neutral-body'],
  },
  staticContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flexShrink: 1,
    minWidth: 0,
  },
  staticName: {
    ...labelBase,
    fontWeight: '500',
    color: colors2024['neutral-foot'],
  },
  reverseCaret: { transform: [{ rotate: '180deg' }] },
}));
