import RcAccountCaret from '@/assets2024/icons/perps/PerpsHeaderAccountCaret.svg';
import { AccountHeaderPill } from '@/components/AccountSwitcher/AccountHeaderPill';
import { CaretArrowIconCC } from '@/components/Icons/CaretArrowIconCC';
import { Text } from '@/components/Typography';
import { WalletIcon } from '@/components2024/WalletIcon/WalletIcon';
import { FontNames } from '@/core/utils/fonts';
import { useTheme2024 } from '@/hooks/theme';
import { createGetStyles2024 } from '@/utils/styles';
import type { KeyringAccount } from '@rabby-wallet/keyring-utils';
import React, { useMemo } from 'react';
import { Pressable, View } from 'react-native';

export const PerpsAccountTrigger: React.FC<{
  address?: string;
  brandName?: string;
  expanded: boolean;
  label: string;
  onPress?: () => void;
  variant?: 'compact' | 'wallet' | 'wallet-icon';
}> = React.memo(
  ({ address, brandName, expanded, label, onPress, variant = 'compact' }) => {
    const { colors2024, styles } = useTheme2024({ getStyle });
    const walletVariant = variant !== 'compact' && !!address;
    const iconOnly = variant === 'wallet-icon' && walletVariant;
    const pillAccount = useMemo(
      () =>
        iconOnly && address
          ? {
              address,
              brandName: brandName ?? '',
              type: (brandName ?? '') as KeyringAccount['type'],
              aliasName: label,
            }
          : null,
      [address, brandName, iconOnly, label],
    );
    const content = iconOnly ? null : (
      <>
        {walletVariant ? (
          <WalletIcon
            address={address}
            height={18}
            type={brandName}
            width={18}
          />
        ) : null}
        <Text
          numberOfLines={1}
          style={[
            styles.label,
            walletVariant ? styles.walletLabel : styles.compactLabel,
          ]}>
          {label}
        </Text>
        {walletVariant ? (
          <CaretArrowIconCC
            bgColor={colors2024['neutral-bg-5']}
            dir="down"
            height={14}
            lineColor={colors2024['neutral-title-1']}
            style={expanded ? styles.walletExpandedCaret : null}
            width={14}
          />
        ) : (
          <View style={[styles.caret, expanded ? styles.expandedCaret : null]}>
            <RcAccountCaret color={colors2024['neutral-foot']} />
          </View>
        )}
      </>
    );
    return (
      <Pressable
        accessibilityLabel={label}
        accessibilityRole="button"
        accessibilityState={{ expanded }}
        disabled={onPress ? undefined : true}
        onPress={onPress}
        style={
          iconOnly
            ? styles.iconTarget
            : [
                styles.trigger,
                walletVariant ? styles.walletTrigger : styles.compactTrigger,
              ]
        }
        testID="perps-account-trigger">
        {iconOnly ? (
          // 统一触摸与无障碍语义留在外层 Pressable，内部胶囊仅负责展示
          <View
            accessibilityElementsHidden
            importantForAccessibility="no-hide-descendants"
            pointerEvents="none">
            <AccountHeaderPill
              account={pillAccount}
              align="flex-end"
              isOpen={expanded}
              testID="perps-account-trigger-pill"
              variant="compact"
            />
          </View>
        ) : (
          content
        )}
      </Pressable>
    );
  },
);

PerpsAccountTrigger.displayName = 'PerpsAccountTrigger';

const getStyle = createGetStyles2024(({ colors2024 }) => ({
  trigger: {
    alignItems: 'center',
    borderColor: colors2024['neutral-line'],
    borderWidth: 1,
    flexDirection: 'row',
  },
  compactTrigger: {
    backgroundColor: colors2024['neutral-bg-1'],
    borderRadius: 6,
    borderCurve: 'continuous',
    gap: 2,
    height: 26,
    maxWidth: 108,
    paddingHorizontal: 6,
  },
  walletTrigger: {
    backgroundColor: colors2024['neutral-bg-5'],
    borderRadius: 8,
    borderCurve: 'continuous',
    flexShrink: 1,
    gap: 4,
    height: 32,
    maxWidth: 180,
    minWidth: 0,
    paddingHorizontal: 8,
    paddingVertical: 6,
  },
  label: {
    color: colors2024['neutral-foot'],
    flexShrink: 1,
    fontSize: 14,
    lineHeight: 18,
  },
  iconTarget: {
    flexShrink: 0,
    height: 44,
    justifyContent: 'center',
    minWidth: 54,
    transform: [{ translateY: -1 }],
  },
  compactLabel: {
    fontFamily: FontNames.sf_pro,
    fontWeight: '400',
    includeFontPadding: false,
  },
  walletLabel: {
    fontFamily: 'SF Pro Rounded',
    fontWeight: '500',
    minWidth: 0,
  },
  caret: {
    alignItems: 'center',
    height: 8,
    justifyContent: 'center',
    transform: [{ rotate: '180deg' }],
    width: 10,
  },
  expandedCaret: {
    transform: [{ rotate: '0deg' }],
  },
  walletExpandedCaret: {
    transform: [{ rotate: '180deg' }],
  },
}));
