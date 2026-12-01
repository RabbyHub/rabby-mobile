import React from 'react';
import { TouchableOpacity, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import RcIconSetPasswordLockCC from '@/assets2024/icons/home/IconSetPasswordLockCC.svg';
import { Text } from '@/components/Typography';
import { ITEM_LAYOUT_PADDING_HORIZONTAL } from '@/constant/home';
import { useTheme2024 } from '@/hooks/theme';
import { createGetStyles2024 } from '@/utils/styles';

const ICON_SIZE = 18;

export function SetPasswordHomeTip({ onPress }: { onPress: () => void }) {
  const { styles, colors2024 } = useTheme2024({ getStyle });
  const { t } = useTranslation();

  return (
    <View style={styles.wrapper}>
      <TouchableOpacity
        style={styles.tip}
        activeOpacity={0.7}
        accessibilityRole="button"
        onPress={onPress}>
        <RcIconSetPasswordLockCC
          color={colors2024['neutral-foot']}
          width={ICON_SIZE}
          height={ICON_SIZE}
        />
        <View style={styles.content}>
          <Text style={styles.title} numberOfLines={1}>
            {t('page.home.setPasswordGuide.title')}
          </Text>
          <Text style={styles.desc} numberOfLines={1}>
            {t('page.home.setPasswordGuide.desc')}
          </Text>
        </View>
      </TouchableOpacity>
    </View>
  );
}

const getStyle = createGetStyles2024(({ colors2024 }) => ({
  wrapper: {
    paddingHorizontal: ITEM_LAYOUT_PADDING_HORIZONTAL,
  },
  tip: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 2,
    padding: 12,
    borderRadius: 12,
    borderCurve: 'continuous',
    backgroundColor: colors2024['neutral-line'],
  },
  content: {
    flex: 1,
    gap: 2,
  },
  title: {
    color: colors2024['neutral-title-1'],
    fontFamily: 'SF Pro Rounded',
    fontSize: 16,
    fontWeight: '700',
    lineHeight: 20,
  },
  desc: {
    color: colors2024['neutral-foot'],
    fontFamily: 'SF Pro Rounded',
    fontSize: 14,
    fontWeight: '400',
    lineHeight: 18,
  },
}));
