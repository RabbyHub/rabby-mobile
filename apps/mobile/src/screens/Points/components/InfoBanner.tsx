import { View } from 'react-native';
import { useThemeTurbo } from '@/hooks/theme';
import { useTranslation } from 'react-i18next';
import RcIconPointsStar from '@/assets2024/icons/points/rabby-points-star.svg';
import RcIconClaimComingCC from '@/assets2024/icons/points/claim-coming-cc.svg';
import { createGetStylesTurbo } from '@/utils/styles';
import { Text } from '@/components/Typography';

export const InfoBanner = () => {
  const { styles, colorsTurbo } = useThemeTurbo({ getStyle: getStyles });
  const { t } = useTranslation();

  return (
    <View style={styles.banner}>
      <RcIconPointsStar />
      <View>
        <Text style={styles.bannerTitle}>
          {t('page.rabbyPoints.titleWithStar')}
        </Text>
        <RcIconClaimComingCC color={colorsTurbo['neutral-body']} />
      </View>
    </View>
  );
};

const getStyles = createGetStylesTurbo(ctx => ({
  banner: {
    borderRadius: 12,
    borderCurve: 'continuous',
    padding: 20,
    backgroundColor: ctx.colorsTurbo['brand-light-1'],
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    height: 90,
  },
  bannerTitle: {
    fontSize: 18,
    fontFamily: 'SF Pro Rounded',
    fontWeight: '800',
    color: ctx.colorsTurbo['neutral-title-1'],
    lineHeight: 22,
    marginBottom: 6,
  },
}));
