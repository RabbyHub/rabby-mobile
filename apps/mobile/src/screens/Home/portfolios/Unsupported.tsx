import React from 'react';
import { StyleSheet, ViewStyle } from 'react-native';

import { Card } from '@/components';

import { PortfolioHeader } from '../components/PortfolioDetail';
import { IProtocolPortfolio } from '@/store/protocols';
import { AppColorsVariants } from '@/constant/theme';
import { useTheme2024 } from '@/hooks/theme';
import { Text } from '@/components/Typography';

export default React.memo(
  ({
    name,
    data,
    style,
  }: {
    name: string;
    data: IProtocolPortfolio;
    style?: ViewStyle;
  }) => {
    const { classicalColors: colors } = useTheme2024();
    const styles = React.useMemo(() => getStyle(colors), [colors]);

    return (
      <Card style={style}>
        <PortfolioHeader data={data} name={name} showDescription />
        <Text style={styles.unsupported}>Unsupported pool type</Text>
      </Card>
    );
  },
);

const getStyle = (colors: AppColorsVariants) =>
  StyleSheet.create({
    unsupported: {
      marginTop: 10,
      fontSize: 12,
      fontWeight: '500',
      color: colors['neutral-line'],
      textAlign: 'center',
    },
  });
