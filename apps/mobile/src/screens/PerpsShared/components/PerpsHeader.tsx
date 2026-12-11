import RcHeaderBack from '@/assets2024/icons/perps/PerpsHeaderBack.svg';
import { CustomTouchableOpacity } from '@/components/CustomTouchableOpacity';
import type { PerpsViewMode } from '@/core/services/perpsService';
import { navBack } from '@/hooks/navigation';
import { useThemeTurbo } from '@/hooks/theme';
import { createGetStylesTurbo } from '@/utils/styles';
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
  extendProHitAreaRight?: boolean;
  isModeSwitching: boolean;
  onPressAccount?: () => void;
  onPressInMode?: (viewMode: PerpsViewMode) => void;
  onPressOutMode?: (viewMode: PerpsViewMode) => void;
  onSelectMode: (viewMode: PerpsViewMode) => void;
  showBottomDivider: boolean;
  showProNewBadge?: boolean;
};

/**
 * Shared Perps header geometry. Account, popup, runtime, and scroll ownership
 * stay in the Simple/Pro wrappers that provide these presentation props.
 */
export const PerpsHeader: React.FC<PerpsHeaderProps> = React.memo(
  ({
    accountAddress,
    accountBrandName,
    accountExpanded = false,
    accountLabel,
    accountTriggerVariant = 'compact',
    activeMode,
    extendProHitAreaRight = false,
    isModeSwitching,
    onPressAccount,
    onPressInMode,
    onPressOutMode,
    onSelectMode,
    showBottomDivider,
    showProNewBadge = false,
  }) => {
    const { colorsTurbo, styles } = useThemeTurbo({ getStyle });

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
              color={colorsTurbo['neutral-title-1']}
              height={24}
              width={24}
              style={styles.backIcon}
            />
          </CustomTouchableOpacity>
          <View style={styles.identity} testID="perps-header-identity">
            <PerpsModeSwitch
              activeMode={activeMode}
              disabled={isModeSwitching}
              extendProHitAreaRight={extendProHitAreaRight}
              onPressInMode={onPressInMode}
              onPressOutMode={onPressOutMode}
              onSelectMode={onSelectMode}
              showProNewBadge={showProNewBadge}
            />
          </View>
        </View>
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

const getStyle = createGetStylesTurbo(({ colorsTurbo }) => ({
  header: {
    alignItems: 'center',
    backgroundColor: colorsTurbo['neutral-bg-1'],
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
    backgroundColor: colorsTurbo['neutral-bg-5'],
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
  backButton: {
    height: 44,
    justifyContent: 'center',
    width: 24,
  },
  backIcon: { transform: [{ rotate: '180deg' }] },
  identity: {
    alignItems: 'center',
    flex: 1,
    flexDirection: 'row',
    minWidth: 0,
  },
}));
