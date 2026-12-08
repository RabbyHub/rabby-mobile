import { useThemeTurbo } from '@/hooks/theme';
import { createGetStylesTurbo } from '@/utils/styles';
import React from 'react';
import { View } from 'react-native';
import { Text } from '@/components/Typography';
import { MarketData } from '@/hooks/perps/usePerpsStore';
import { formatPerpsCoin } from '@/utils/perps';

export const PerpsDisplayCoinName: React.FC<{
  item?: MarketData;
  coin?: string;
}> = ({ item, coin = '' }) => {
  const { styles } = useThemeTurbo({ getStyle });
  if (!item && !coin) {
    return null;
  }
  const baseCoin = formatPerpsCoin(item?.displayName || item?.name || coin);
  const quoteCoin = item?.quoteAsset || 'USDC';

  return (
    <View style={styles.container}>
      <Text style={styles.base}>{baseCoin}</Text>
      <Text style={styles.quote}>/{quoteCoin}</Text>
    </View>
  );
};

const getStyle = createGetStylesTurbo(({ colorsTurbo }) => ({
  container: {
    flexDirection: 'row',
    alignItems: 'flex-end',
  },
  base: {
    fontFamily: 'SF Pro Rounded',
    fontSize: 16,
    lineHeight: 20,
    fontWeight: '700',
    color: colorsTurbo['neutral-title-1'],
  },
  quote: {
    fontFamily: 'SF Pro Rounded',
    fontSize: 14,
    lineHeight: 18,
    fontWeight: '700',
    color: colorsTurbo['neutral-info'],
  },
}));
