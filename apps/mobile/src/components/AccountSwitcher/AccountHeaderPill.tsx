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
  align?: AccountHeaderPillAlign;
  maxWidth?: number;
  onPress?: () => void;
  style?: StyleProp<ViewStyle>;
  testID?: string;
};

/** 统一顶部地址指示/切换胶囊（不依赖模糊/液态玻璃） */
export const AccountHeaderPill: React.FC<AccountHeaderPillProps> = ({
  variant,
  account,
  isAllAccounts = false,
  allAccounts = EMPTY_ACCOUNTS,
  isOpen = false,
  disabled = false,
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
  const displayName = useMemo(
    () =>
      isAllAccounts
        ? t('component.AccountSelector.allWallets')
        : resolveAccountDisplayName(account),
    [account, isAllAccounts, t],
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
          disabled={disabled || !onPress}
          activeOpacity={0.7}
          style={[
            styles.pill,
            isNavigate ? styles.pillNavigate : styles.pillCompact,
            disabled && styles.pillDisabled,
          ]}
          onPress={onPress}>
          {avatarNode}
          {isNavigate && !!displayName && (
            <Text style={styles.pillLabelNavigate} numberOfLines={1}>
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
  pillDisabled: { opacity: 0.7 },
  pillLabelNavigate: {
    flexShrink: 1,
    minWidth: 0,
    fontFamily: 'SF Pro Rounded',
    fontSize: 16,
    lineHeight: 20,
    fontWeight: '500',
    color: colors2024['neutral-body'],
    includeFontPadding: false,
    textAlignVertical: 'center',
  },
  reverseCaret: { transform: [{ rotate: '180deg' }] },
}));
