import { MarketData } from '@/hooks/perps/usePerpsStore';
import { useThemeTurbo } from '@/hooks/theme';
import { createGetStylesTurbo } from '@/utils/styles';
import React, { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';
import { WsActiveAssetCtx } from '@rabby-wallet/hyperliquid-sdk';
import { splitNumberByStep } from '@/utils/number';
import { Text } from '@/components/Typography';

interface AssetPriceInfoProps {
  activeAssetCtx?: WsActiveAssetCtx['ctx'] | null;
  currentAssetCtx?: MarketData | null;
  displayName: string;
  quoteAsset: string;
}

export const AssetPriceInfo = ({
  activeAssetCtx,
  currentAssetCtx,
  displayName,
  quoteAsset,
}: AssetPriceInfoProps) => {
  const { t } = useTranslation();
  const { styles, colorsTurbo } = useThemeTurbo({ getStyle });
  const markPrice = useMemo(() => {
    return Number(activeAssetCtx?.markPx || currentAssetCtx?.markPx || 0);
  }, [activeAssetCtx, currentAssetCtx]);

  return (
    <View style={styles.section}>
      <Text style={styles.quote}>
        {displayName}/{quoteAsset}
      </Text>
      <Text style={styles.price}>{`$${splitNumberByStep(markPrice)}`}</Text>
    </View>
  );
};

const getStyle = createGetStylesTurbo(({ colorsTurbo, isLight }) => ({
  section: {
    alignItems: 'center',
    justifyContent: 'center',
    flex: 1,
    flexDirection: 'row',
  },
  price: {
    marginLeft: 4,
    fontSize: 12,
    lineHeight: 16,
    fontWeight: '700',
    fontFamily: 'SF Pro Rounded',
    color: colorsTurbo['neutral-title-1'],
  },
  name: {
    marginLeft: 4,
    fontSize: 14,
    lineHeight: 18,
    fontWeight: '500',
    fontFamily: 'SF Pro Rounded',
    color: colorsTurbo['neutral-title-1'],
  },
  quote: {
    fontSize: 12,
    lineHeight: 16,
    fontWeight: '500',
    fontFamily: 'SF Pro Rounded',
    color: colorsTurbo['neutral-secondary'],
  },
  icon: {
    width: 24,
    height: 24,
    borderRadius: 1000,
    borderCurve: 'continuous',
  },
  positive: {
    color: colorsTurbo['green-default'],
  },
  negative: {
    color: colorsTurbo['red-default'],
  },
}));
