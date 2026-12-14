import React from 'react';
import { StyleSheet, View } from 'react-native';
import LinearGradient from 'react-native-linear-gradient';
import { useTranslation } from 'react-i18next';
import { colord } from 'colord';
import { PerpsProMarketLogo } from '@/screens/PerpsPro/components/market/PerpsProMarketLogo';
import UnavailableIcon from '@/assets2024/icons/stocks/perps-unavailable.svg';
import { useThemeTurbo } from '@/hooks/theme';
import { StockText } from './visual';

// A stock without a contract has no Perps market or quote subscription.
export function StockUnavailablePerpsCard({
  symbol,
  companyLogoUrls,
}: {
  symbol: string;
  companyLogoUrls: readonly string[];
}) {
  const { colorsTurbo: c, isLight } = useThemeTurbo();
  const { t } = useTranslation();
  const background = c['neutral-bg-4'];
  return (
    <View style={styles.card}>
      <LinearGradient
        pointerEvents="none"
        colors={[background, colord(background).alpha(0.2).toRgbString()]}
        style={StyleSheet.absoluteFill}
      />
      <View style={styles.label}>
        <View style={styles.iconSlot}>
          <UnavailableIcon color={c['neutral-info']} />
        </View>
        <StockText
          size={12}
          height={16}
          weight="medium"
          color={c['neutral-secondary']}>
          Rabby Perps
        </StockText>
      </View>
      <View style={styles.row}>
        <PerpsProMarketLogo
          size={36}
          isLight={isLight}
          marketKey={symbol}
          fallbackLogoUrls={companyLogoUrls}
        />
        <View style={styles.copy}>
          <StockText size={16} height={20} weight="bold">
            {t('page.stocks.perpsUnavailable', { symbol })}
          </StockText>
          <StockText color={c['neutral-secondary']}>
            {t('page.stocks.perpsLaunchHint')}
          </StockText>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    paddingHorizontal: 12,
    paddingVertical: 16,
    borderRadius: 12,
    overflow: 'hidden',
    gap: 14,
  },
  label: { flexDirection: 'row', alignItems: 'center', gap: 2 },
  iconSlot: {
    width: 16,
    height: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  copy: { flex: 1, gap: 4 },
});
