import RcHeaderBack from '@/assets2024/icons/perps/PerpsHeaderBack.svg';
import { CustomTouchableOpacity } from '@/components/CustomTouchableOpacity';
import { Text } from '@/components/Typography';
import type { PerpsViewMode } from '@/core/services/perpsService';
import { navBack } from '@/hooks/navigation';
import { useTheme2024 } from '@/hooks/theme';
import { createGetStyles2024 } from '@/utils/styles';
import React from 'react';
import { View } from 'react-native';

import { PERPS_HEADER_HEIGHT } from '../constants';
import { PerpsAccountTrigger } from './PerpsAccountTrigger';
import { PerpsModeSwitch } from './PerpsModeSwitch';

export type PerpsHeaderProps = {
  accountAddress?: string;
  accountBrandName?: string;
  accountExpanded?: boolean;
  accountLabel?: string | null;
  accountTriggerVariant?: 'compact' | 'wallet' | 'wallet-icon';
  activeMode: PerpsViewMode;
  isModeSwitching: boolean;
  onPressAccount?: () => void;
  onPressInMode?: (viewMode: PerpsViewMode) => void;
  onPressOutMode?: (viewMode: PerpsViewMode) => void;
  onSelectMode: (viewMode: PerpsViewMode) => void;
  showBottomDivider: boolean;
  showProNewBadge?: boolean;
};

/**
 * Shared Perps header geometry (Figma 90701:430150). Account, popup, runtime,
 * and scroll ownership stay in the Simple/Pro wrappers that provide these
 * presentation props.
 */
export const PerpsHeader: React.FC<PerpsHeaderProps> = React.memo(
  ({
    accountAddress,
    accountBrandName,
    accountExpanded = false,
    accountLabel,
    accountTriggerVariant = 'compact',
    activeMode,
    isModeSwitching,
    onPressAccount,
    onPressInMode,
    onPressOutMode,
    onSelectMode,
    showBottomDivider,
    showProNewBadge = false,
  }) => {
    const { colors2024, styles } = useTheme2024({ getStyle });

    return (
      <View
        style={[
          styles.header,
          activeMode === 'simple' ? styles.simpleHeader : null,
        ]}
        testID="perps-header">
        <View style={styles.left} testID="perps-header-left">
          <CustomTouchableOpacity
            accessibilityRole="button"
            onPress={navBack}
            style={styles.backButton}
            testID="perps-header-back">
            <RcHeaderBack
              color={colors2024['neutral-title-1']}
              height={24}
              width={24}
              style={styles.backIcon}
            />
          </CustomTouchableOpacity>
          <Text numberOfLines={1} style={styles.title}>
            Perps
          </Text>
        </View>
        <View style={styles.right} testID="perps-header-right">
          <PerpsModeSwitch
            activeMode={activeMode}
            disabled={isModeSwitching}
            onPressInMode={onPressInMode}
            onPressOutMode={onPressOutMode}
            onSelectMode={onSelectMode}
            showProNewBadge={showProNewBadge}
          />
          {accountLabel && onPressAccount ? (
            <PerpsAccountTrigger
              address={accountAddress}
              brandName={accountBrandName}
              expanded={accountExpanded}
              label={accountLabel}
              onPress={onPressAccount}
              variant={accountTriggerVariant}
            />
          ) : null}
        </View>
        {showBottomDivider ? (
          <View
            pointerEvents="none"
            style={styles.bottomDivider}
            testID="perps-header-bottom-divider"
          />
        ) : null}
      </View>
    );
  },
);

PerpsHeader.displayName = 'PerpsHeader';

const getStyle = createGetStyles2024(({ colors2024 }) => ({
  header: {
    alignItems: 'center',
    backgroundColor: colors2024['neutral-bg-1'],
    flexDirection: 'row',
    gap: 8,
    height: PERPS_HEADER_HEIGHT,
    paddingLeft: 16,
    paddingRight: 16,
    position: 'relative',
  },
  simpleHeader: {
    backgroundColor: 'transparent',
  },
  bottomDivider: {
    backgroundColor: colors2024['neutral-bg-5'],
    bottom: 0,
    height: 1,
    left: 0,
    position: 'absolute',
    right: 0,
  },
  left: {
    alignItems: 'center',
    flex: 1,
    flexDirection: 'row',
    gap: 4,
    minWidth: 0,
  },
  // Plain arrow: the look without Liquid Glass (iOS < 26, Android).
  backButton: {
    height: 44,
    justifyContent: 'center',
    width: 24,
  },
  backIcon: { transform: [{ rotate: '180deg' }] },
  title: {
    color: colors2024['neutral-title-1'],
    flexShrink: 1,
    fontFamily: 'SF Pro Rounded',
    fontSize: 20,
    fontWeight: '700',
    includeFontPadding: false,
    lineHeight: 24,
  },
  right: {
    alignItems: 'center',
    flexDirection: 'row',
    flexShrink: 0,
    gap: 8,
  },
}));
