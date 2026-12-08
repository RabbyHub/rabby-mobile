import React from 'react';
import { Pressable, StyleProp, ViewStyle } from 'react-native';
import { useTranslation } from 'react-i18next';

import { Text } from '@/components/Typography';
import { CheckBoxRect } from '@/components2024/CheckBox';
import { useThemeTurbo } from '@/hooks/theme';
import { createGetStylesTurbo } from '@/utils/styles';

type Props = {
  checked: boolean;
  onToggle: () => void;
  style?: StyleProp<ViewStyle>;
};

export const SignRiskWarning = ({ checked, onToggle, style }: Props) => {
  const { t } = useTranslation();
  const { styles } = useThemeTurbo({ getStyle });

  return (
    <Pressable style={[styles.riskContainer, style]} onPress={onToggle}>
      <CheckBoxRect checked={checked} />
      <Text style={styles.warningText}>
        {t('page.bridge.showMore.signWarning')}
      </Text>
    </Pressable>
  );
};

const getStyle = createGetStylesTurbo(({ colorsTurbo }) => ({
  riskContainer: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 20,
    gap: 4,
  },
  warningText: {
    fontSize: 12,
    fontFamily: 'SF Pro Rounded',
    fontWeight: '500',
    color: colorsTurbo['neutral-secondary'],
  },
}));
