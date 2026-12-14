import { useThemeTurbo } from '@/hooks/theme';
import { createGetStylesTurbo } from '@/utils/styles';
import { useTranslation } from 'react-i18next';
import { View, ViewStyle } from 'react-native';
import { Text } from '@/components/Typography';

const getStyle = createGetStylesTurbo(({ colorsTurbo }) => ({
  root: {
    borderRadius: 6,
    borderCurve: 'continuous',
    backgroundColor: colorsTurbo['brand-light-1'],
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 6,
    paddingVertical: 1,
    flexWrap: 'nowrap',
  },
  text: {
    fontSize: 14,
    lineHeight: 18,
    color: colorsTurbo['brand-default'],
    fontWeight: '700',
    fontFamily: 'SF Pro Rounded',
  },
}));

export const TextBadge = ({
  type = 'pin',
  style,
}: {
  type?: 'pin' | 'folded';
  style?: ViewStyle;
}) => {
  const { styles } = useThemeTurbo({ getStyle });
  const { t } = useTranslation();
  const text = type === 'folded' ? t('global.folded') : t('global.pin');

  return (
    <View style={[styles.root, style]}>
      <Text style={styles.text} numberOfLines={1}>
        {text}
      </Text>
    </View>
  );
};
