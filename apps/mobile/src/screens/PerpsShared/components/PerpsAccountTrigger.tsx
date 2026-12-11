import RcAccountCaret from '@/assets2024/icons/perps/PerpsHeaderAccountCaret.svg';
import { CaretArrowIconCC } from '@/components/Icons/CaretArrowIconCC';
import { Text } from '@/components/Typography';
import { WalletIcon } from '@/components2024/WalletIcon/WalletIcon';
import { FontNames } from '@/core/utils/fonts';
import { useThemeTurbo } from '@/hooks/theme';
import { createGetStylesTurbo } from '@/utils/styles';
import React from 'react';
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
    const { colorsTurbo, styles } = useThemeTurbo({ getStyle });
    const walletVariant = variant !== 'compact' && !!address;
    const iconOnly = variant === 'wallet-icon' && walletVariant;
    const content = (
      <>
        {walletVariant ? (
          <WalletIcon
            address={address}
            height={18}
            type={brandName}
            width={18}
          />
        ) : null}
        {!iconOnly ? (
          <Text
            numberOfLines={1}
            style={[
              styles.label,
              walletVariant ? styles.walletLabel : styles.compactLabel,
            ]}>
            {label}
          </Text>
        ) : null}
        {walletVariant ? (
          <CaretArrowIconCC
            bgColor={colorsTurbo[iconOnly ? 'neutral-line' : 'neutral-bg-5']}
            dir="down"
            height={14}
            lineColor={colorsTurbo['neutral-title-1']}
            style={expanded ? styles.walletExpandedCaret : null}
            width={14}
          />
        ) : (
          <View style={[styles.caret, expanded ? styles.expandedCaret : null]}>
            <RcAccountCaret color={colorsTurbo['neutral-foot']} />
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
          <View
            style={[styles.trigger, styles.walletTrigger, styles.iconTrigger]}>
            {content}
          </View>
        ) : (
          content
        )}
      </Pressable>
    );
  },
);

PerpsAccountTrigger.displayName = 'PerpsAccountTrigger';

const getStyle = createGetStylesTurbo(({ colorsTurbo }) => ({
  trigger: {
    alignItems: 'center',
    borderColor: colorsTurbo['neutral-line'],
    borderWidth: 1,
    flexDirection: 'row',
  },
  compactTrigger: {
    backgroundColor: colorsTurbo['neutral-bg-1'],
    borderRadius: 6,
    borderCurve: 'continuous',
    gap: 2,
    height: 26,
    maxWidth: 108,
    paddingHorizontal: 6,
  },
  walletTrigger: {
    backgroundColor: colorsTurbo['neutral-bg-5'],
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
    color: colorsTurbo['neutral-foot'],
    flexShrink: 1,
    fontSize: 14,
    lineHeight: 18,
  },
  iconTarget: {
    height: 44,
    justifyContent: 'center',
    transform: [{ translateY: -1 }],
    width: 52,
  },
  iconTrigger: {
    borderWidth: 0,
    flexShrink: 0,
    height: 30,
    width: 52,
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
