import clsx from 'clsx';
import React from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';
import { AppSwitch } from '../customized/Switch';
import { createGetStyles2024 } from '@/utils/styles';
import { useTheme2024 } from '@/hooks/theme';
import { Text } from '@/components/Typography';

export interface Props {
  selected?: boolean;
  onOpen(): void;
  onClose(): void;
}

export const CustomizedSwitch: React.FC<Props> = ({
  selected,
  onOpen,
  onClose,
}) => {
  const { t } = useTranslation();
  const {
    styles,
    colors2024,
    classicalColors: colors,
  } = useTheme2024({ getStyle: getStyles });
  return (
    <View style={[styles.container]}>
      <Text style={styles.tip} numberOfLines={3}>
        {selected
          ? t('page.dashboard.tokenDetail.selectedCustom')
          : t('page.dashboard.tokenDetail.notSelectedCustom')}
      </Text>

      <View style={styles.switchLabel}>
        <AppSwitch
          value={!!selected}
          onValueChange={v => {
            if (v) {
              onOpen();
            } else {
              onClose();
            }
          }}
          backgroundActive={colors['green-default']}
          circleBorderActiveColor={colors['green-default']}
        />
        <Text style={styles.switchText}>
          {t('page.dashboard.tokenDetail.customized')}
        </Text>
      </View>
    </View>
  );
};

const getStyles = createGetStyles2024(
  ({ colors2024, classicalColors: colors }) => {
    return {
      container: {
        width: '100%',
        flexDirection: 'row',
        alignItems: 'center',
        borderRadius: 4,
        borderCurve: 'continuous',
        gap: 30,
        paddingHorizontal: 12,
        paddingVertical: 10,
        backgroundColor: colors['orange-light'],
        marginBottom: 16,
      },
      tip: {
        minWidth: 0,
        flex: 1,
        color: colors['orange-default'],
        fontSize: 13,
        lineHeight: 16,
      },
      switchLabel: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        marginLeft: 'auto',
      },
      switchText: {
        color: colors2024['neutral-foot'],
        fontSize: 13,
        lineHeight: 16,
      },
    };
  },
);
