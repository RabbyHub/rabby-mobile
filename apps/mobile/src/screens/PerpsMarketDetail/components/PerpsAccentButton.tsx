import { Button } from '@/components2024/Button';
import {
  BOTTOM_BUTTON_SINGLE_HEIGHT,
  BOTTOM_BUTTON_TITLE_STYLE,
} from '@/constant/layout';
import { useTheme2024 } from '@/hooks/theme';
import { createGetStyles2024 } from '@/utils/styles';
import React from 'react';
import { Platform, StyleSheet, View } from 'react-native';
import { SIMPLE_ACCOUNT_COLORS } from './account/visual';

/** Figma 91075:344398 / 91087:471323: the accent action of a Simple sheet. */
export const PerpsAccentButton: React.FC<{
  title: string;
  disabled?: boolean;
  loading?: boolean;
  onPress: () => void;
}> = ({ title, disabled = false, loading = false, onPress }) => {
  const { styles } = useTheme2024({ getStyle });
  const active = !disabled && !loading;
  return (
    <View style={active ? styles.shadow : undefined}>
      <Button
        type="hyperliquid"
        title={title}
        height={BOTTOM_BUTTON_SINGLE_HEIGHT}
        titleStyle={StyleSheet.flatten([
          BOTTOM_BUTTON_TITLE_STYLE,
          !disabled && styles.titleActive,
        ])}
        buttonStyle={active ? styles.button : undefined}
        loading={loading}
        disabled={disabled}
        onPress={onPress}
      />
    </View>
  );
};

const getStyle = createGetStyles2024(() => ({
  titleActive: { color: SIMPLE_ACCOUNT_COLORS.buttonText },
  button: {
    backgroundColor: SIMPLE_ACCOUNT_COLORS.accent,
    borderRadius: 12,
    borderCurve: 'continuous',
  },
  shadow: {
    borderRadius: 12,
    borderCurve: 'continuous',
    backgroundColor: SIMPLE_ACCOUNT_COLORS.accent,
    ...(Platform.OS === 'ios'
      ? {
          shadowColor: SIMPLE_ACCOUNT_COLORS.confirmShadow,
          shadowOffset: { width: 0, height: 8 },
          shadowOpacity: 0.1,
          shadowRadius: 6,
        }
      : { elevation: 4 }),
  },
}));
