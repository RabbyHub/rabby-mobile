import React from 'react';
import { useTranslation } from 'react-i18next';

import { Text } from '@/components';
import { useThemeTurbo } from '@/hooks/theme';
import { createGetStylesTurbo } from '@/utils/styles';
import { StyleProp, View, ViewStyle, TouchableOpacity } from 'react-native';
import RcIconRightArrowCC from '@/assets2024/icons/copyTrading/IconRrightArrowCC.svg';

interface HeaderBalanceCardProps {
  amount: string;
  usdValue: string;
  percentChange: string;
  isLoss: boolean;
  is24hNoChange: boolean;
  style?: StyleProp<ViewStyle>;
  onPress?: () => void;
}

const HeaderBalanceCard = ({
  amount,
  usdValue,
  percentChange,
  isLoss,
  is24hNoChange,
  onPress,
  style,
}: HeaderBalanceCardProps) => {
  const { styles, colorsTurbo } = useThemeTurbo({ getStyle: getStyles });
  const { t } = useTranslation();

  return (
    <TouchableOpacity
      style={[
        styles.container,
        {
          backgroundColor: isLoss
            ? colorsTurbo['red-light-1']
            : colorsTurbo['green-light-1'],
        },
        style,
      ]}
      onPress={onPress}>
      <View style={styles.left}>
        <Text style={styles.title}>{t('page.tokenDetail.balance')}: </Text>
        <View style={styles.textContainer}>
          <Text style={styles.amount}>{amount}</Text>
          <Text style={styles.usdValue}> ≈${usdValue}</Text>
          {!!percentChange && (
            <Text
              style={[
                styles.percentChange,
                {
                  color: is24hNoChange
                    ? colorsTurbo['neutral-foot']
                    : isLoss
                    ? colorsTurbo['red-default']
                    : colorsTurbo['green-default'],
                },
              ]}>
              {`(${is24hNoChange ? '' : isLoss ? '-' : '+'}${percentChange})`}
            </Text>
          )}
        </View>
      </View>
      <RcIconRightArrowCC
        width={16}
        height={16}
        color={colorsTurbo['neutral-foot']}
      />
    </TouchableOpacity>
  );
};

export default HeaderBalanceCard;

const getStyles = createGetStylesTurbo(({ colorsTurbo }) => ({
  container: {
    position: 'relative',
    height: 42,
    borderRadius: 6,
    borderCurve: 'continuous',
    backgroundColor: colorsTurbo['green-light-1'],
    paddingHorizontal: 16,
    paddingVertical: 10,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  left: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
  },
  textContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    marginLeft: 2,
  },
  percentChange: {
    fontSize: 14,
    lineHeight: 18,
    fontFamily: 'SF Pro Rounded',
    fontWeight: '500',
    color: colorsTurbo['neutral-foot'],
    marginLeft: 2,
  },
  title: {
    fontSize: 14,
    lineHeight: 18,
    fontFamily: 'SF Pro Rounded',
    fontWeight: '500',
    color: colorsTurbo['neutral-title-1'],
  },
  amount: {
    fontSize: 14,
    lineHeight: 18,
    fontFamily: 'SF Pro Rounded',
    fontWeight: '700',
    color: colorsTurbo['neutral-title-1'],
  },
  usdValue: {
    fontSize: 14,
    lineHeight: 18,
    fontFamily: 'SF Pro Rounded',
    fontWeight: '500',
    color: colorsTurbo['neutral-title-1'],
  },
}));
