import React from 'react';
import { TouchableOpacity, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import RcIconSetPasswordArrowCC from '@/assets2024/icons/home/IconSetPasswordArrowCC.svg';
import { Text } from '@/components/Typography';
import { ITEM_LAYOUT_PADDING_HORIZONTAL } from '@/constant/home';
import { useThemeTurbo } from '@/hooks/theme';
import { createGetStylesTurbo } from '@/utils/styles';

const ARROW_SIZE = 26;

export function SetPasswordHomeTip({ onPress }: { onPress: () => void }) {
  const { styles, colorsTurbo } = useThemeTurbo({ getStyle });
  const { t } = useTranslation();

  return (
    <View style={styles.wrapper}>
      <TouchableOpacity
        style={styles.tip}
        activeOpacity={0.7}
        accessibilityRole="button"
        onPress={onPress}>
        <View style={styles.content}>
          <Text style={styles.title}>
            {t('page.home.setPasswordGuide.title')}
          </Text>
          <Text style={styles.desc}>
            {t('page.home.setPasswordGuide.desc')}
          </Text>
        </View>
        <RcIconSetPasswordArrowCC
          color={colorsTurbo['neutral-body']}
          width={ARROW_SIZE}
          height={ARROW_SIZE}
        />
      </TouchableOpacity>
    </View>
  );
}

const getStyle = createGetStylesTurbo(({ colorsTurbo }) => ({
  wrapper: {
    paddingHorizontal: ITEM_LAYOUT_PADDING_HORIZONTAL,
  },
  tip: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    padding: 12,
    borderRadius: 12,
    borderCurve: 'continuous',
    backgroundColor: colorsTurbo['neutral-line'],
  },
  content: {
    flex: 1,
    gap: 2,
  },
  title: {
    color: colorsTurbo['neutral-title-1'],
    fontFamily: 'SF Pro Rounded',
    fontSize: 16,
    fontWeight: '700',
    lineHeight: 20,
  },
  desc: {
    color: colorsTurbo['neutral-foot'],
    fontFamily: 'SF Pro Rounded',
    fontSize: 14,
    fontWeight: '400',
    lineHeight: 18,
  },
}));
