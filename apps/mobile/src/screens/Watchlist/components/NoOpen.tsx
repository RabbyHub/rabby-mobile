import { View } from 'react-native';
import { Text } from '@/components/Typography';

import { useThemeTurbo } from '@/hooks/theme';
import { createGetStylesTurbo } from '@/utils/styles';
import { useTranslation } from 'react-i18next';
export const NoOpen = () => {
  const { t } = useTranslation();
  const { styles } = useThemeTurbo({ getStyle: getStyles });
  return (
    <View style={[styles.noOpenContainer]}>
      <Text ellipsizeMode="tail" numberOfLines={1} style={styles.noOpenText}>
        {t('page.market.noOpen')}
      </Text>
    </View>
  );
};

const getStyles = createGetStylesTurbo(({ colorsTurbo }) => ({
  noOpenContainer: {
    borderRadius: 6,
    borderCurve: 'continuous',
    backgroundColor: colorsTurbo['neutral-bg-5'],
    width: 68,
    height: 28,
    alignItems: 'center',
    justifyContent: 'center',
  },
  noOpenText: {
    maxWidth: 68,
    textAlign: 'center',
    fontSize: 12,
    fontWeight: '500',
    color: colorsTurbo['neutral-secondary'],
    fontFamily: 'SF Pro Rounded',
    lineHeight: 16,
  },
}));
