import RcModePro from '@/assets2024/icons/perps/PerpsModeProCC.svg';
import { Text } from '@/components/Typography';
import type { PerpsViewMode } from '@/core/services/perpsService';
import { useTheme2024 } from '@/hooks/theme';
import { createGetStyles2024 } from '@/utils/styles';
import React from 'react';
import { Pressable, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { PERPS_HEADER_CAPSULE_HEIGHT } from './PerpsHeaderCapsule';

export type PerpsModeSwitchProps = {
  activeMode: PerpsViewMode;
  disabled?: boolean;
  onPressInMode?: (viewMode: PerpsViewMode) => void;
  onPressOutMode?: (viewMode: PerpsViewMode) => void;
  onSelectMode: (viewMode: PerpsViewMode) => void;
  showProNewBadge?: boolean;
};

const MODE_OPTIONS: ReadonlyArray<{
  label: string;
  value: PerpsViewMode;
}> = [
  { label: 'Simple', value: 'simple' },
  { label: 'Pro', value: 'pro' },
];

/**
 * Segmented Simple/Pro switch (Figma 90701:430161 / 90701:431498): the active
 * option shows icon + label on a pill, the inactive option shows its icon only.
 */
export const PerpsModeSwitch: React.FC<PerpsModeSwitchProps> = ({
  activeMode,
  disabled = false,
  onPressInMode,
  onPressOutMode,
  onSelectMode,
  showProNewBadge = false,
}) => {
  const { colors2024, styles } = useTheme2024({ getStyle });
  const { t } = useTranslation();

  return (
    <View style={styles.wrapper}>
      <View style={styles.container} testID="perps-mode-switch">
        {MODE_OPTIONS.map(option => {
          const selected = option.value === activeMode;
          const optionDisabled = disabled || selected;
          const iconColor = selected
            ? option.value === 'simple'
              ? colors2024['perps-accent']
              : colors2024['neutral-title-1']
            : colors2024['neutral-secondary'];
          return (
            <Pressable
              key={option.value}
              accessibilityLabel={`${option.label} mode`}
              accessibilityRole="tab"
              accessibilityState={{
                disabled: optionDisabled,
                selected,
              }}
              disabled={optionDisabled}
              onPress={() => onSelectMode(option.value)}
              onPressIn={() => onPressInMode?.(option.value)}
              onPressOut={() => onPressOutMode?.(option.value)}
              style={selected ? styles.activeOption : styles.inactiveOption}
              testID={`perps-mode-${option.value}`}>
              <View style={styles.icon}>
                {option.value === 'simple' ? (
                  <Text style={[styles.infinity, { color: iconColor }]}>∞</Text>
                ) : (
                  <RcModePro color={iconColor} height={18} width={18} />
                )}
              </View>
              {selected ? (
                <Text style={styles.label}>{option.label}</Text>
              ) : null}
            </Pressable>
          );
        })}
      </View>
      {showProNewBadge && activeMode !== 'pro' ? (
        <View
          pointerEvents="none"
          style={styles.newBadge}
          testID="perps-pro-new-badge">
          <Text style={styles.newBadgeText}>
            {t('page.perps.pro.mode.new')}
          </Text>
        </View>
      ) : null}
    </View>
  );
};

const getStyle = createGetStyles2024(({ colors2024 }) => ({
  wrapper: {
    position: 'relative',
  },
  container: {
    alignItems: 'center',
    backgroundColor: colors2024['neutral-bg-5'],
    borderRadius: PERPS_HEADER_CAPSULE_HEIGHT / 2,
    borderCurve: 'continuous',
    flexDirection: 'row',
    height: PERPS_HEADER_CAPSULE_HEIGHT,
    padding: 4,
  },
  activeOption: {
    alignItems: 'center',
    backgroundColor: colors2024['neutral-bg-1'],
    borderRadius: 18,
    borderCurve: 'continuous',
    flexDirection: 'row',
    gap: 4,
    height: '100%',
    justifyContent: 'center',
    paddingHorizontal: 8,
  },
  inactiveOption: {
    alignItems: 'center',
    height: '100%',
    justifyContent: 'center',
    width: 46,
  },
  icon: {
    alignItems: 'center',
    height: 24,
    justifyContent: 'center',
    width: 24,
  },
  infinity: {
    fontFamily: 'SF Pro Rounded',
    fontSize: 20,
    fontWeight: '400',
    includeFontPadding: false,
    lineHeight: 24,
    textAlign: 'center',
  },
  label: {
    color: colors2024['neutral-title-1'],
    fontFamily: 'SF Pro Rounded',
    fontSize: 13,
    fontWeight: '700',
    includeFontPadding: false,
    lineHeight: 16,
  },
  newBadge: {
    backgroundColor: colors2024['red-light-1'],
    borderRadius: 4,
    borderCurve: 'continuous',
    paddingHorizontal: 4,
    position: 'absolute',
    right: -4,
    top: -6,
  },
  newBadgeText: {
    color: colors2024['red-default'],
    fontFamily: 'SF Pro Rounded',
    fontSize: 10,
    fontWeight: '700',
    includeFontPadding: false,
    lineHeight: 16,
  },
}));
