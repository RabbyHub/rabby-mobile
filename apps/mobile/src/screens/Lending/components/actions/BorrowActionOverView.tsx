import React from 'react';
import { View } from 'react-native';
import { useThemeTurbo } from '@/hooks/theme';
import { createGetStylesTurbo } from '@/utils/styles';
import { PopupDetailProps } from '../../type';
import HealthFactorText from '../HealthFactorText';
import { useTranslation } from 'react-i18next';
import { Text } from '@/components/Typography';

const BorrowActionOverView: React.FC<
  PopupDetailProps & {
    afterHF?: string;
  }
> = ({ userSummary, afterHF }) => {
  const { styles } = useThemeTurbo({ getStyle: getStyles });
  const { t } = useTranslation();
  const { healthFactor = '0' } = userSummary;

  return (
    <View style={styles.container}>
      <Text style={styles.header}>{t('page.Lending.popup.title')}</Text>
      <View style={styles.content}>
        <View style={[styles.item, styles.hfContainer]}>
          <Text style={styles.title}>{t('page.Lending.hf')}</Text>
          <Text style={styles.hfValue}>
            {afterHF ? (
              <>
                <HealthFactorText
                  limitless={healthFactor === '-1'}
                  healthFactor={healthFactor}
                />
                <Text style={styles.arrow}>→</Text>
                <HealthFactorText healthFactor={afterHF} />
              </>
            ) : (
              <HealthFactorText
                limitless={healthFactor === '-1'}
                healthFactor={healthFactor}
              />
            )}
          </Text>
        </View>
        <View style={[styles.item, styles.hfDescContainer]}>
          <Text style={styles.hfDesc}>
            {t('page.Lending.popup.liquidationAt')}
          </Text>
        </View>
      </View>
    </View>
  );
};

export default BorrowActionOverView;

const getStyles = createGetStylesTurbo(({ colorsTurbo }) => ({
  container: {
    position: 'relative',
    width: '100%',
    marginTop: 24,
  },
  arrow: {
    fontSize: 17,
    lineHeight: 22,
    fontWeight: '700',
    color: colorsTurbo['neutral-title-1'],
    fontFamily: 'SF Pro Rounded',
  },
  header: {
    color: colorsTurbo['neutral-title-1'],
    fontSize: 17,
    lineHeight: 22,
    fontWeight: '700',
    fontFamily: 'SF Pro Rounded',
  },
  content: {
    marginTop: 12,
    paddingVertical: 16,
    paddingTop: 20,
    paddingHorizontal: 20,
    borderWidth: 1,
    borderColor: colorsTurbo['neutral-line'],
    borderRadius: 16,
    borderCurve: 'continuous',
  },
  item: {
    width: '100%',
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 6,
  },
  title: {
    color: colorsTurbo['neutral-foot'],
    fontSize: 14,
    lineHeight: 18,
    fontWeight: '500',
    fontFamily: 'SF Pro Rounded',
  },
  hfContainer: {
    gap: 6,
  },
  hfValue: {
    fontSize: 17,
    lineHeight: 22,
    fontWeight: '700',
    fontFamily: 'SF Pro Rounded',
    paddingHorizontal: 4,
    paddingVertical: 1,
    borderRadius: 4,
    borderCurve: 'continuous',
    overflow: 'hidden',
    alignSelf: 'flex-start',
  },
  hfDesc: {
    color: colorsTurbo['neutral-body'],
    fontSize: 14,
    lineHeight: 18,
    fontWeight: '500',
    fontFamily: 'SF Pro Rounded',
  },
  hfDescContainer: {
    justifyContent: 'flex-end',
    marginTop: 8,
  },
}));
