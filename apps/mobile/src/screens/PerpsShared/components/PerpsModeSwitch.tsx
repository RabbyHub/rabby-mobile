import SimpleIcon from '@/assets2024/icons/perps/PerpsModeSimple-cc.svg';
import ProIcon from '@/assets2024/icons/perps/PerpsModePro-cc.svg';
import { Text } from '@/components/Typography';
import type { PerpsViewMode } from '@/core/services/perpsService';
import { useTheme2024 } from '@/hooks/theme';
import { createGetStyles2024 } from '@/utils/styles';
import React from 'react';
import { Pressable, View } from 'react-native';
import { useTranslation } from 'react-i18next';

export type PerpsModeSwitchProps = {
  activeMode: PerpsViewMode;
  disabled?: boolean;
  onPressInMode?: (viewMode: PerpsViewMode) => void;
  onPressOutMode?: (viewMode: PerpsViewMode) => void;
  onSelectMode: (viewMode: PerpsViewMode) => void;
  showProNewBadge?: boolean;
};

const MODE_OPTIONS = [
  { label: 'Simple', value: 'simple', Icon: SimpleIcon },
  { label: 'Pro', value: 'pro', Icon: ProIcon },
] as const;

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
    <View style={styles.container} testID="perps-mode-switch">
      {MODE_OPTIONS.map(({ label, value, Icon }) => {
        const selected = value === activeMode;
        const optionDisabled = disabled || selected;
        return (
          <Pressable
            key={value}
            accessibilityLabel={`${label} mode`}
            accessibilityRole="tab"
            accessibilityState={{ disabled: optionDisabled, selected }}
            disabled={optionDisabled}
            onPress={() => onSelectMode(value)}
            onPressIn={() => onPressInMode?.(value)}
            onPressOut={() => onPressOutMode?.(value)}
            style={[styles.optionTarget, selected && styles.selected]}
            testID={`perps-mode-${value}`}>
            <Icon
              color={
                colors2024[selected ? 'perps-accent' : 'neutral-secondary']
              }
            />
            {selected ? (
              <Text numberOfLines={1} style={styles.activeText}>
                {label}
              </Text>
            ) : null}
            {value === 'pro' && showProNewBadge ? (
              <View
                pointerEvents="none"
                style={styles.newBadge}
                testID="perps-pro-new-badge">
                <Text style={styles.newBadgeText}>
                  {t('page.perps.pro.mode.new')}
                </Text>
              </View>
            ) : null}
          </Pressable>
        );
      })}
    </View>
  );
};

const getStyle = createGetStyles2024(({ colors2024 }) => ({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    height: 44,
    paddingHorizontal: 4,
    borderRadius: 22,
    backgroundColor: colors2024['neutral-bg-4'],
  },
  optionTarget: {
    height: 44,
    minWidth: 46,
    paddingHorizontal: 8,
    alignItems: 'center',
    justifyContent: 'center',
    flexDirection: 'row',
    gap: 6,
  },
  selected: {
    height: 36,
    borderRadius: 18,
    backgroundColor: colors2024['neutral-bg-1'],
  },
  newBadge: {
    position: 'absolute',
    right: -4,
    top: -4,
    borderRadius: 4,
    backgroundColor: colors2024['red-light-1'],
    paddingHorizontal: 4,
  },
  newBadgeText: {
    color: colors2024['red-default'],
    fontFamily: 'SF Pro Rounded',
    fontSize: 10,
    fontWeight: '700',
    includeFontPadding: false,
    lineHeight: 16,
  },
  activeText: {
    fontFamily: 'SF Pro Rounded',
    fontSize: 13,
    fontWeight: '500',
    includeFontPadding: false,
    lineHeight: 16,
    color: colors2024['neutral-title-1'],
  },
}));
