import { Text } from '@/components/Typography';
import { usePerpsPortfolioBreakdown } from '@/hooks/perps/usePerpsPortfolioBreakdown';
import { useThemeTurbo } from '@/hooks/theme';
import { useHideTipsPopup, useShowTipsPopup } from '@/hooks/useTipsPopup';
import { formatAssetUsdValue } from '@/utils/number';
import { createGetStylesTurbo } from '@/utils/styles';
import { useIsFocused } from '@react-navigation/native';
import { useMemoizedFn } from 'ahooks';
import React, { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { PERPS_PORTFOLIO_BREAKDOWN_TIPS_OWNER } from '../constants';

export const PerpsPortfolioBreakdownExplanationContent: React.FC<{
  desc: string;
  rows: { label: string; value: number }[];
}> = ({ desc, rows }) => {
  const { styles } = useThemeTurbo({ getStyle });

  return (
    <View
      style={styles.breakdownContainer}
      testID="perps-portfolio-breakdown-content">
      <Text style={styles.breakdownDesc}>{desc}</Text>
      <View style={styles.breakdownCard}>
        {rows.map(row => (
          <View key={row.label} style={styles.breakdownRow}>
            <Text style={styles.breakdownLabel}>{row.label}</Text>
            <Text style={styles.breakdownValue}>
              {formatAssetUsdValue(row.value)}
            </Text>
          </View>
        ))}
      </View>
    </View>
  );
};

export const useShowPerpsPortfolioBreakdown = () => {
  const { t } = useTranslation();
  const showTipsPopup = useShowTipsPopup();
  const hideTipsPopup = useHideTipsPopup(PERPS_PORTFOLIO_BREAKDOWN_TIPS_OWNER);
  const { breakdownMode, getBreakdownValues } = usePerpsPortfolioBreakdown();

  // The tips sheet lives on the global navigation layer — it does NOT go
  // away when this screen is popped (e.g. iOS edge-swipe back). Close our
  // own popup (owner-scoped) on blur and on unmount.
  const isFocused = useIsFocused();
  useEffect(() => {
    if (!isFocused) {
      hideTipsPopup();
    }
    return () => hideTipsPopup();
  }, [isFocused, hideTipsPopup]);

  const showPortfolioBreakdown = useMemoizedFn((portfolioValue: number) => {
    const { perpsValue, secondaryValue, stakingValue } =
      getBreakdownValues(portfolioValue);
    const titleKey = {
      manual: 'page.perps.PerpsCard.manualAccount',
      unified: 'page.perps.PerpsCard.unifiedAccount',
      portfolioMargin: 'page.perps.PerpsCard.portfolioMarginAccount',
    }[breakdownMode];
    const descKey = {
      manual: 'page.perps.PerpsCard.manualAccountDesc',
      unified: 'page.perps.PerpsCard.unifiedAccountDesc',
      portfolioMargin: 'page.perps.PerpsCard.portfolioMarginAccountDesc',
    }[breakdownMode];
    const secondaryLabelKey = {
      manual: 'page.perps.PerpsCard.breakdownSpot',
      unified: 'page.perps.PerpsCard.breakdownOtherAssets',
      portfolioMargin: 'page.perps.PerpsCard.breakdownNetOtherAssets',
    }[breakdownMode];
    const rows = [
      {
        label: t('page.perps.PerpsCard.breakdownPerps'),
        value: perpsValue,
      },
      { label: t(secondaryLabelKey), value: secondaryValue },
    ];
    if (stakingValue != null && stakingValue > 0) {
      rows.push({
        label: t('page.perps.PerpsCard.breakdownStaking'),
        value: stakingValue,
      });
    }

    showTipsPopup({
      title: t(titleKey),
      bgType: 'bg0',
      desc: (
        <PerpsPortfolioBreakdownExplanationContent
          desc={t(descKey)}
          rows={rows}
        />
      ),
      buttonType: 'hyperliquid',
      buttonTitle: t('page.perps.pro.funding.gotIt'),
      retainContentOnClose: true,
      enablePanDownToClose: true,
      owner: PERPS_PORTFOLIO_BREAKDOWN_TIPS_OWNER,
    });
  });

  return { showPortfolioBreakdown };
};

const getStyle = createGetStylesTurbo(({ colorsTurbo, isLight }) => ({
  breakdownContainer: {
    marginTop: 8,
    gap: 16,
  },
  breakdownDesc: {
    fontFamily: 'SF Pro Rounded',
    fontSize: 16,
    lineHeight: 20,
    fontWeight: '400',
    color: colorsTurbo['neutral-secondary'],
    textAlign: 'center',
  },
  breakdownCard: {
    // Light: white card on the sheet's gray bg-0 (Figma). Dark: bg-1 is
    // nearly identical to bg-0 and the card disappears — step up to bg-2.
    backgroundColor: isLight
      ? colorsTurbo['neutral-bg-1']
      : colorsTurbo['neutral-bg-2'],
    borderRadius: 12,
    borderCurve: 'continuous',
    paddingHorizontal: 16,
    paddingVertical: 4,
  },
  breakdownRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 12,
  },
  breakdownLabel: {
    fontFamily: 'SF Pro Rounded',
    fontSize: 14,
    lineHeight: 18,
    fontWeight: '500',
    color: colorsTurbo['neutral-secondary'],
  },
  breakdownValue: {
    fontFamily: 'SF Pro Rounded',
    fontSize: 14,
    lineHeight: 18,
    fontWeight: '700',
    color: colorsTurbo['neutral-title-1'],
  },
}));
