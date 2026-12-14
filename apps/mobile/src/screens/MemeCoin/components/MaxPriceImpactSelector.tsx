import React from 'react';
import { TouchableOpacity, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { Text } from '@/components/Typography';
import { useThemeTurbo } from '@/hooks/theme';
import { createGetStylesTurbo } from '@/utils/styles';
import {
  MAX_PRICE_IMPACT_OPTIONS,
  type MaxPriceImpactPct,
} from '../ui/helpers';

export const MaxPriceImpactSelector = ({
  value,
  onChange,
}: {
  value: MaxPriceImpactPct;
  onChange: (value: MaxPriceImpactPct) => void;
}) => {
  const { t } = useTranslation();
  const { styles } = useThemeTurbo({ getStyle });

  return (
    <View style={styles.row}>
      <Text style={styles.label}>{t('page.memeCoin.maxPriceImpact')}</Text>
      <View style={styles.control}>
        {MAX_PRICE_IMPACT_OPTIONS.map(option => {
          const active = option === value;
          return (
            <TouchableOpacity
              key={option}
              activeOpacity={0.8}
              onPress={() => onChange(option)}
              style={[styles.segment, active && styles.segmentActive]}>
              <Text style={active ? styles.textActive : styles.text}>
                {option}%
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>
    </View>
  );
};

const getStyle = createGetStylesTurbo(({ colorsTurbo, isLight }) => ({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  label: {
    fontFamily: 'SF Pro Rounded',
    fontSize: 14,
    lineHeight: 18,
    fontWeight: '500',
    color: colorsTurbo['neutral-secondary'],
  },
  control: {
    flexDirection: 'row',
    padding: 2,
    borderRadius: 10,
    borderCurve: 'continuous',
    // dark bg-0 is the bottom bar's own colour, which would hide the track
    backgroundColor: colorsTurbo[isLight ? 'neutral-bg-0' : 'neutral-bg-2'],
  },
  segment: {
    width: 60,
    height: 34,
    borderRadius: 8,
    borderCurve: 'continuous',
    borderWidth: 1.5,
    borderColor: 'transparent',
    alignItems: 'center',
    justifyContent: 'center',
  },
  segmentActive: {
    borderColor: colorsTurbo['brand-light-2'],
    backgroundColor: colorsTurbo['brand-light-1'],
  },
  text: {
    fontFamily: 'SF Pro Rounded',
    fontSize: 14,
    lineHeight: 18,
    fontWeight: '500',
    color: colorsTurbo['neutral-secondary'],
  },
  textActive: {
    fontFamily: 'SF Pro Rounded',
    fontSize: 14,
    lineHeight: 18,
    fontWeight: '700',
    color: colorsTurbo['brand-default'],
  },
}));
