import React from 'react';
import { Pressable, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import RcArrowRight2CC from '@/assets/icons/common/right-2-cc.svg';
import RefreshIcon from '@/assets2024/icons/bridge/IconRefreshCC.svg';
import Arrow from '@/assets2024/icons/common/arrow-right-cc.svg';
import ErrorIcon from '@/assets2024/icons/common/warning-circle-cc.svg';
import WarningIcon from '@/assets2024/icons/swap/waring.svg';
import { Text } from '@/components/Typography';
import { ThemeColors2024 } from '@/constant/theme';
import { useTheme2024 } from '@/hooks/theme';
import { createGetStyles2024 } from '@/utils/styles';
import { QuoteConfirmHint } from './QuoteConfirmHint';
import { confirmLabels, type QuoteConfirmReason } from './quoteConfirmation';
import type { QuoteRisk, QuoteStatus } from './quoteDisplay';

type Props = {
  status?: QuoteStatus;
  confirmReason?: QuoteConfirmReason;
  title: string;
  risk?: QuoteRisk;
  impact?: string;
  slippage: string;
  onOpen: () => void;
  onRetry: () => void;
};

export function QuoteEntry({
  status,
  confirmReason: block,
  title,
  risk,
  impact,
  slippage,
  onOpen,
  onRetry,
}: Props) {
  const { t } = useTranslation();
  const { styles, colors2024 } = useTheme2024({ getStyle });
  if (!status) {
    return block ? <QuoteConfirmHint reason={block} /> : null;
  }

  if (status === 'loading') {
    return null;
  }

  if (status !== 'ready') {
    const message = (
      <>
        <ErrorIcon width={16} height={16} color={colors2024['red-default']} />
        <Text style={styles.status} accessibilityLiveRegion="polite">
          {t(confirmLabels[status])}
        </Text>
      </>
    );
    if (status === 'insufficient') {
      return <View style={styles.row}>{message}</View>;
    }
    return (
      <View style={styles.row}>
        <Pressable
          accessibilityRole="button"
          style={styles.noQuote}
          onPress={onOpen}>
          {message}
          <Arrow width={14} height={14} color={colors2024['red-default']} />
        </Pressable>
        <Pressable
          accessibilityRole="button"
          hitSlop={6}
          style={styles.retry}
          onPress={onRetry}>
          <RefreshIcon
            width={18}
            height={18}
            color={colors2024['brand-default']}
          />
          <Text style={styles.retryText}>{t('page.swap.retryQuote')}</Text>
        </Pressable>
      </View>
    );
  }

  const isDetail = !block && !risk;
  const label = block
    ? t(confirmLabels[block])
    : risk === 'price'
    ? t('page.bridge.price-impact')
    : risk === 'gas'
    ? t('page.swap.highGasFee')
    : risk === 'low'
    ? t('page.swap.lowSlippage')
    : risk === 'high'
    ? t('page.swap.highSlippage')
    : title;
  const value =
    risk === 'price'
      ? impact
      : risk === 'high' || risk === 'low'
      ? slippage + '%'
      : null;
  return (
    <View style={[styles.row, isDetail && styles.detailRow]}>
      <Pressable
        accessibilityRole="button"
        hitSlop={5}
        onPress={onOpen}
        style={[styles.entry, block ? styles.blocked : risk && styles.warning]}>
        {block ? (
          <ErrorIcon width={16} height={16} color={colors2024['red-default']} />
        ) : risk ? (
          <WarningIcon width={23} height={22} />
        ) : null}
        <Text
          accessibilityLiveRegion="polite"
          numberOfLines={block ? undefined : 2}
          style={[
            styles.title,
            block
              ? styles.error
              : risk
              ? styles.warningText
              : styles.detailText,
          ]}>
          {label}
          {!block && !!value && <Text style={styles.amount}> {value}</Text>}
        </Text>
        {isDetail ? (
          <RcArrowRight2CC
            width={12}
            height={12}
            color={ThemeColors2024.dark['neutral-foot']}
          />
        ) : (
          <Arrow
            width={14}
            height={14}
            color={
              block ? colors2024['red-default'] : colors2024['orange-default']
            }
          />
        )}
      </Pressable>
    </View>
  );
}

const getStyle = createGetStyles2024(({ colors2024 }) => ({
  row: {
    marginTop: 11,
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  detailRow: {
    marginTop: 7,
  },
  entry: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    minHeight: 36,
    paddingHorizontal: 14,
    paddingVertical: 6,
    flexShrink: 1,
  },
  title: {
    fontFamily: 'SF Pro Rounded',
    fontWeight: '700',
    fontSize: 15,
    lineHeight: 18,
    flexShrink: 1,
    textAlign: 'center',
  },
  detailText: {
    fontFamily: 'SF Pro Rounded',
    fontWeight: '500',
    fontSize: 14,
    color: colors2024['neutral-secondary'],
  },
  blocked: {
    gap: 6,
  },
  warning: {
    minHeight: 34,
    paddingVertical: 5,
  },
  warningText: {
    fontSize: 14,
    fontWeight: '500',
    color: colors2024['orange-default'],
  },
  amount: {
    fontFamily: 'SF Pro Rounded',
    fontWeight: '700',
    fontSize: 14,
    color: colors2024['orange-default'],
  },
  status: {
    fontFamily: 'SF Pro Rounded',
    fontWeight: '600',
    fontSize: 15,
    lineHeight: 18,
    color: colors2024['red-default'],
    flexShrink: 1,
  },
  error: { color: colors2024['red-default'] },
  noQuote: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    minHeight: 44,
    flexShrink: 1,
  },
  retry: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginLeft: 6,
    minHeight: 32,
    paddingHorizontal: 12,
    borderRadius: 16,
    backgroundColor: colors2024['brand-light-1'],
  },
  retryText: {
    fontFamily: 'SF Pro Rounded',
    fontSize: 14,
    fontWeight: '700',
    lineHeight: 18,
    color: colors2024['brand-default'],
  },
}));
