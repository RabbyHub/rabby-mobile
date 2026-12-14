import RcIconRabby from '@/assets2024/icons/common/rabby-wallet.svg';
import RcIconHyper from '@/assets2024/icons/perps/IconHyper.svg';
import { Text } from '@/components/Typography';
import { useThemeTurbo } from '@/hooks/theme';
import { useShowTipsPopup } from '@/hooks/useTipsPopup';
import { createGetStylesTurbo } from '@/utils/styles';
import {
  getRabbyFillFeeRate,
  type PerpsFillFeeSnapshot,
} from '@/utils/perpsFillFee';
import React, { useCallback } from 'react';
import { Trans, useTranslation } from 'react-i18next';
import { View } from 'react-native';

export type PerpsTradeFeeExplanationVariant = 'default' | 'pro';

type PerpsTradeFeeExplanationContentProps = {
  rabbyFeeRate: string;
  isLiquidation: boolean;
  variant?: PerpsTradeFeeExplanationVariant;
};

type UseShowPerpsTradeFeeExplanationOptions = {
  owner?: string;
  variant?: PerpsTradeFeeExplanationVariant;
};

export const PerpsTradeFeeExplanationContent: React.FC<
  PerpsTradeFeeExplanationContentProps
> = ({ rabbyFeeRate, isLiquidation, variant = 'default' }) => {
  const { styles } = useThemeTurbo({ getStyle });
  const { t } = useTranslation();
  const feeBoldStyle = variant === 'pro' ? styles.feeBoldPro : styles.feeBold;

  return (
    <View testID="perps-trade-fee-explanation-content">
      <Text style={styles.feeDesc}>
        <Trans
          i18nKey="page.perps.historyDetail.feeDesc"
          components={{
            1: <Text style={feeBoldStyle} />,
            2: <Text style={feeBoldStyle} />,
          }}
        />
      </Text>
      <View style={styles.feeTable}>
        <View style={styles.feeRow}>
          <View style={styles.feeRowLeft}>
            <RcIconHyper width={20} height={20} />
            <Text style={styles.feeRowLabel}>
              {t('page.perps.historyDetail.feeHyperliquid')}
            </Text>
          </View>
          <Text style={styles.feeRowValue}>0.045%</Text>
        </View>
        {!isLiquidation ? (
          <View style={styles.feeRow}>
            <View style={styles.feeRowLeft} testID="perps-trade-fee-rabby-left">
              <RcIconRabby width={20} height={20} />
              <Text style={styles.feeRowLabel}>
                {t('page.perps.historyDetail.feeRabby')}
              </Text>
            </View>
            <View
              style={styles.feeRowRight}
              testID="perps-trade-fee-rabby-right">
              <Text style={styles.feeRowValue}>{rabbyFeeRate}</Text>
            </View>
          </View>
        ) : null}
      </View>
    </View>
  );
};

export const useShowPerpsTradeFeeExplanation = ({
  owner,
  variant = 'default',
}: UseShowPerpsTradeFeeExplanationOptions = {}) => {
  const { t } = useTranslation();
  const showTipsPopup = useShowTipsPopup();

  return useCallback(
    (isLiquidation: boolean, fill: PerpsFillFeeSnapshot | null) => {
      showTipsPopup({
        title: t('page.perps.historyDetail.feeTitle'),
        desc: (
          <PerpsTradeFeeExplanationContent
            rabbyFeeRate={getRabbyFillFeeRate(fill)}
            isLiquidation={isLiquidation}
            variant={variant}
          />
        ),
        buttonType: 'hyperliquid',
        buttonTitle: t('page.perps.pro.funding.gotIt'),
        retainContentOnClose: true,
        owner,
      });
    },
    [owner, showTipsPopup, t, variant],
  );
};

const getStyle = createGetStylesTurbo(({ colorsTurbo }) => ({
  feeDesc: {
    color: colorsTurbo['neutral-secondary'],
    fontFamily: 'SF Pro Rounded',
    fontSize: 14,
    fontWeight: '400',
    lineHeight: 18,
    marginBottom: 20,
    textAlign: 'center',
  },
  feeBold: {
    color: colorsTurbo['neutral-title-1'],
    fontSize: 16,
    fontWeight: '700',
    lineHeight: 20,
  },
  feeBoldPro: {
    color: colorsTurbo['neutral-title-1'],
    fontFamily: 'SF Pro Rounded',
    fontSize: 16,
    fontWeight: '700',
    lineHeight: 20,
  },
  feeTable: {
    backgroundColor: colorsTurbo['neutral-bg-2'],
    borderRadius: 12,
    borderCurve: 'continuous',
    overflow: 'hidden',
  },
  feeRow: {
    alignItems: 'center',
    borderBottomColor: colorsTurbo['neutral-line'],
    borderBottomWidth: 0.5,
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 14,
  },
  feeRowLeft: {
    alignItems: 'center',
    flexDirection: 'row',
    flexShrink: 0,
    gap: 8,
  },
  feeRowLabel: {
    color: colorsTurbo['neutral-title-1'],
    fontFamily: 'SF Pro Rounded',
    fontSize: 14,
    fontWeight: '500',
    lineHeight: 18,
  },
  feeRowValue: {
    color: colorsTurbo['neutral-title-1'],
    fontFamily: 'SF Pro Rounded',
    fontSize: 14,
    fontWeight: '700',
    lineHeight: 18,
  },
  feeRowRight: {
    alignItems: 'flex-end',
    flex: 1,
    marginLeft: 12,
    minWidth: 0,
  },
}));
