import React, { useEffect, useMemo } from 'react';
import { Trans, useTranslation } from 'react-i18next';
import { Platform, TouchableOpacity, View } from 'react-native';

import { PerpsProBottomSheetTextInput } from '@/screens/PerpsPro/components/common/PerpsProBottomSheetTextInput';
import { PERPS_PRO_ANDROID_SINGLE_LINE_INPUT_STYLE } from '@/screens/PerpsPro/components/common/perpsProSingleLineInput';
import { SIMPLE_ACCOUNT_COLORS } from './account/visual';
import { PerpsAccentButton } from './PerpsAccentButton';
import { PerpsTpSlEditorSheet } from './PerpsTpSlEditorSheet';
import { useTheme2024 } from '@/hooks/theme';
import { formatUsdValue, splitNumberByStep } from '@/utils/number';
import { createGetStyles2024 } from '@/utils/styles';
import { useMemoizedFn, useRequest } from 'ahooks';
import LimitEdit from '@/assets2024/icons/perps/PerpsSimpleAccount/limit-edit.svg';
import PositionEdit from '@/assets2024/icons/perps/PerpsSimpleAccount/tpsl-edit.svg';
import PositionCancel from '@/assets2024/icons/perps/PerpsSimpleAccount/tpsl-cancel.svg';
import IconPerpDelete from '@/assets2024/icons/perps/IconTagClearCC.svg';
import { toast } from '@/components2024/Toast';
import { useSlTpUsdInput } from '@/hooks/useUsdInput';
import {
  formatPerpsCoin,
  formatPerpsPct,
  formatTpOrSlPrice,
} from '@/utils/perps';
import { CircleSpinnerCC } from '@/components2024/CircleSpinner/CircleSpinnerCC';
import { Text, type TextInput } from '@/components/Typography';

interface Props {
  variant?: 'position';
  estimatedPnl?: number | null;
  coin: string;
  handleActionApproveStatus?: () => Promise<void>;
  entryPrice?: number;
  markPrice: number;
  initTpOrSlPrice: string;
  direction: 'Long' | 'Short';
  size: number;
  margin: number;
  leverage: number;
  liqPrice: number;
  pxDecimals: number;
  szDecimals: number;
  actionType: 'tp' | 'sl';
  quoteAsset: string;
  type: 'openPosition' | 'hasPosition';
  handleSetAutoClose: (price: string) => Promise<void | boolean>;
  actionPending?: boolean;
  /** Position tags only: swap the X for the shared spinner while cancelling. */
  cancelPending?: boolean;
  handleCancelAutoClose: () => Promise<void>;
}

const PRICE_GAIN_QUICK_OPTIONS = [
  {
    label: '5%',
    value: 5,
  },
  {
    label: '10%',
    value: 10,
  },
  {
    label: '25%',
    value: 25,
  },
  {
    label: '50%',
    value: 50,
  },
];

export const PerpEditTpSlPriceTag: React.FC<Props> = ({
  coin,
  variant,
  estimatedPnl,
  handleActionApproveStatus,
  entryPrice,
  markPrice,
  initTpOrSlPrice,
  direction,
  size,
  margin,
  leverage,
  liqPrice,
  pxDecimals,
  szDecimals,
  actionType,
  type,
  quoteAsset,
  handleSetAutoClose,
  actionPending = false,
  cancelPending = false,
  handleCancelAutoClose,
}) => {
  const [modalVisible, setModalVisible] = React.useState(false);
  const pressInFlight = React.useRef(false);
  const mounted = React.useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  const { t } = useTranslation();
  const { styles, colors2024 } = useTheme2024({
    getStyle,
  });
  const {
    value: autoClosePrice,
    onChangeText: setAutoClosePrice,
    displayedValue: displayedAutoClosePrice,
  } = useSlTpUsdInput({ szDecimals });

  const [activeOption, setActiveOption] = React.useState<number>(0);

  const priceIsEmptyValue = useMemo(() => {
    return !autoClosePrice || !Number(autoClosePrice);
  }, [autoClosePrice]);

  const autoCloseInputRef = React.useRef<TextInput>(null);

  const disableEdit = useMemo(() => {
    return !size || !margin;
  }, [size, margin]);

  // Calculate gain percentage from price
  const calculatedPnl = React.useMemo(() => {
    if (!autoClosePrice) {
      return '';
    }
    const costPrice =
      type === 'openPosition' ? markPrice : entryPrice || markPrice;
    const pnlUsdValue =
      direction === 'Long'
        ? (Number(autoClosePrice) - costPrice) * size
        : (costPrice - Number(autoClosePrice)) * size;
    return pnlUsdValue;
  }, [autoClosePrice, markPrice, size, type, direction, entryPrice]);

  const gainOrLoss = useMemo(() => {
    return Number(calculatedPnl) >= 0 ? 'gain' : 'loss';
  }, [calculatedPnl]);

  const gainPct = useMemo(() => {
    const costPrice =
      type === 'openPosition' ? markPrice : entryPrice || markPrice;
    const costMargin = (costPrice * size) / leverage;
    return Number(calculatedPnl) / costMargin;
  }, [calculatedPnl, size, leverage, type, entryPrice, markPrice]);

  // Handle price input change
  const handlePriceChange = useMemoizedFn((v: string) => {
    setActiveOption(0);
    setAutoClosePrice(v);
  });

  // 验证价格输入
  const priceValidation = React.useMemo(() => {
    const autoCloseValue = Number(autoClosePrice) || 0;
    const resObj = {
      isValid: true,
      error: '',
      errorMessage: '',
    };

    if (!autoCloseValue) {
      resObj.isValid = false;
      return resObj;
    }

    // 验证止盈价格
    if (actionType === 'tp') {
      if (direction === 'Long' && autoCloseValue <= markPrice) {
        resObj.isValid = false;
        resObj.error = 'invalid_tp_long';
        resObj.errorMessage = t(
          'page.perps.PerpsAutoCloseModal.takeProfitTipsLong',
        );
      }
      if (direction === 'Short' && autoCloseValue >= markPrice) {
        resObj.isValid = false;
        resObj.error = 'invalid_tp_short';
        resObj.errorMessage = t(
          'page.perps.PerpsAutoCloseModal.takeProfitTipsShort',
        );
      }
    }

    // 验证止损价格
    if (actionType === 'sl') {
      if (direction === 'Long' && autoCloseValue >= markPrice) {
        resObj.isValid = false;
        resObj.error = 'invalid_sl_long';
        resObj.errorMessage = t(
          'page.perps.PerpsAutoCloseModal.stopLossTipsLong',
        );
      } else if (direction === 'Long' && autoCloseValue < liqPrice) {
        // warning
        resObj.isValid = false;
        resObj.error = 'invalid_sl_liquidation';
        resObj.errorMessage = t(
          'page.perps.PerpsAutoCloseModal.stopLossTipsLongLiquidation',
          {
            price: `$${splitNumberByStep(liqPrice.toFixed(pxDecimals))}`,
          },
        );
      }
      if (direction === 'Short' && autoCloseValue <= markPrice) {
        resObj.isValid = false;
        resObj.error = 'invalid_sl_short';
        resObj.errorMessage = t(
          'page.perps.PerpsAutoCloseModal.stopLossTipsShort',
        );
      } else if (direction === 'Short' && autoCloseValue > liqPrice) {
        // warning
        resObj.isValid = false;
        resObj.error = 'invalid_sl_liquidation';
        resObj.errorMessage = t(
          'page.perps.PerpsAutoCloseModal.stopLossTipsShortLiquidation',
          {
            price: `$${splitNumberByStep(liqPrice.toFixed(pxDecimals))}`,
          },
        );
      }
    }

    return resObj;
  }, [
    autoClosePrice,
    direction,
    markPrice,
    t,
    liqPrice,
    pxDecimals,
    actionType,
  ]);

  const isValidPrice = priceValidation.isValid;

  const {
    runAsync: handleConfirm,
    cancel,
    loading,
  } = useRequest(
    async () => {
      return handleSetAutoClose(autoClosePrice);
    },
    {
      manual: true,
      onError(error: any) {
        console.error('Failed to set auto close:', error);
        toast.error(error.message || 'Failed to set auto close');
      },
      onSuccess(result) {
        if (result !== false) setModalVisible(false);
      },
    },
  );

  const resetDraft = useMemoizedFn(() => {
    setAutoClosePrice('');
    setActiveOption(0);
  });

  React.useEffect(() => {
    if (!modalVisible) {
      // The draft stays intact while the sheet closes; onDismiss resets it.
      cancel();
    }
  }, [cancel, modalVisible]);

  const handleQuickOptionPress = useMemoizedFn((pct: number) => {
    setActiveOption(pct);
    const pctValue = Number(pct) / 100;
    const costPrice =
      type === 'openPosition' ? markPrice : entryPrice || markPrice;
    const costValue = (costPrice * size) / Number(leverage);
    const pnlUsdValue = costValue * pctValue;
    const priceDifference = Number((pnlUsdValue / size).toFixed(pxDecimals));

    if (actionType === 'tp') {
      const newPrice =
        direction === 'Long'
          ? costPrice + priceDifference
          : costPrice - priceDifference;
      const newPriceStr = formatTpOrSlPrice(newPrice, szDecimals);
      setAutoClosePrice(newPriceStr);
    } else {
      const newPrice =
        direction === 'Long'
          ? costPrice - priceDifference
          : costPrice + priceDifference;
      const newPriceStr = formatTpOrSlPrice(newPrice, szDecimals);
      setAutoClosePrice(newPriceStr);
    }
  });

  React.useEffect(() => {
    if (modalVisible) {
      if (initTpOrSlPrice) {
        setAutoClosePrice(initTpOrSlPrice);
      } else {
        if (type === 'openPosition') {
          handleQuickOptionPress(PRICE_GAIN_QUICK_OPTIONS[0]!.value);
        }
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [modalVisible]);

  const CancelIcon = variant === 'position' ? PositionCancel : IconPerpDelete;
  const showCancelSpinner =
    variant === 'position' && cancelPending && !!initTpOrSlPrice;

  const renderPnlValue = (absoluteValue: string) =>
    priceValidation.error || priceIsEmptyValue ? (
      <Text style={styles.pnlValue}>-</Text>
    ) : (
      <Text
        style={[
          styles.pnlValue,
          gainOrLoss === 'gain' ? styles.pnlGain : styles.pnlLoss,
        ]}>
        {gainOrLoss === 'gain' ? '+' : '-'}
        {absoluteValue}
      </Text>
    );

  return (
    <>
      <TouchableOpacity
        disabled={actionPending}
        accessibilityRole="button"
        accessibilityState={{
          busy: showCancelSpinner,
          disabled: actionPending,
        }}
        style={[
          styles.tagContainer,
          variant === 'position' && styles.positionTag,
          variant === 'position' && !!initTpOrSlPrice && styles.positionSetTag,
        ]}
        onPress={async () => {
          if (
            variant === 'position' &&
            (actionPending || pressInFlight.current)
          )
            return;
          pressInFlight.current = true;
          try {
            await handleActionApproveStatus?.();
            if (!mounted.current) return;
            if (initTpOrSlPrice) {
              await handleCancelAutoClose();
              return;
            }
            if (disableEdit) {
              toast.error(t('page.perps.PerpsAutoCloseModal.noPosition'));
              return;
            }
            resetDraft();
            setModalVisible(true);
          } finally {
            pressInFlight.current = false;
          }
        }}>
        {variant === 'position' ? (
          <View style={styles.positionContent}>
            <Text
              style={[
                styles.tagText,
                styles.positionPrice,
                !initTpOrSlPrice && styles.positionEmptyPrice,
              ]}>
              {initTpOrSlPrice
                ? `${splitNumberByStep(initTpOrSlPrice)} ${quoteAsset}`
                : '-'}
            </Text>
            {!!initTpOrSlPrice && estimatedPnl != null && (
              <Text style={styles.positionPnl}>
                {t('page.perpsDetail.simpleAccount.estimatedPnl')}{' '}
                <Text
                  style={
                    estimatedPnl >= 0
                      ? styles.positionGreen
                      : styles.positionRed
                  }>
                  {estimatedPnl >= 0 ? '+' : '-'}
                  {formatUsdValue(Math.abs(estimatedPnl))}
                </Text>
              </Text>
            )}
          </View>
        ) : (
          <Text style={[styles.tagText, disableEdit && styles.tagDisabled]}>
            {initTpOrSlPrice ? `$${splitNumberByStep(initTpOrSlPrice)}` : '-'}
          </Text>
        )}
        {showCancelSpinner ? (
          <CircleSpinnerCC size={16} color={colors2024['neutral-secondary']} />
        ) : initTpOrSlPrice ? (
          <CancelIcon
            width={16}
            height={16}
            color={colors2024['neutral-secondary']}
          />
        ) : variant === 'position' ? (
          <PositionEdit
            width={16}
            height={16}
            color={colors2024['neutral-foot']}
          />
        ) : (
          <View style={disableEdit && styles.tagDisabled}>
            <LimitEdit width={15} height={15} />
          </View>
        )}
      </TouchableOpacity>
      <PerpsTpSlEditorSheet
        visible={modalVisible}
        submitting={loading}
        inputRef={autoCloseInputRef}
        title={`${direction} ${formatPerpsCoin(coin)}`}
        subtitle={
          type === 'openPosition' ? (
            <Text style={styles.subTitle}>
              {formatPerpsCoin(coin)}/{quoteAsset}{' '}
              <Text style={styles.subTitlePrice}>{`$${splitNumberByStep(
                markPrice,
              )}`}</Text>
            </Text>
          ) : (
            <Text style={styles.subTitle}>
              <Trans
                i18nKey="page.perpsDetail.PerpsAutoCloseModal.EntryAndCurrentPriceTpl"
                values={{
                  entryPrice: `$${splitNumberByStep(entryPrice || markPrice)}`,
                  price: `$${splitNumberByStep(markPrice)}`,
                }}
                components={{
                  1: <Text style={styles.subTitlePrice} />,
                  2: <Text style={styles.subTitlePrice} />,
                }}
              />
            </Text>
          )
        }
        footer={
          <PerpsAccentButton
            title={t('global.confirm')}
            loading={loading}
            disabled={!isValidPrice}
            onPress={() => {
              // Still tappable while the sheet slides out: never submit twice.
              if (modalVisible) {
                return handleConfirm();
              }
            }}
          />
        }
        onClose={() => setModalVisible(false)}
        onDismiss={() => {
          setModalVisible(false);
          resetDraft();
        }}>
        <View style={styles.section}>
          <Text style={styles.bodyTitle}>
            {actionType === 'tp'
              ? t('page.perpsDetail.PerpsAutoCloseModal.takeProfitWhen')
              : t('page.perpsDetail.PerpsAutoCloseModal.stopLossWhen')}
          </Text>
          <View style={styles.quickRow}>
            {PRICE_GAIN_QUICK_OPTIONS.map(option => {
              const active = activeOption === option.value;
              return (
                <TouchableOpacity
                  key={option.value}
                  style={[styles.quickOption, active && styles.quickActive]}
                  onPress={() => handleQuickOptionPress(option.value)}>
                  <Text
                    style={[
                      styles.quickTitle,
                      active && styles.quickTitleActive,
                    ]}>
                    {actionType === 'tp' ? '+' : '-'} {option.label}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>
          <View style={styles.inputCard}>
            <Text style={styles.inputLabel}>
              {(direction === 'Long') === (actionType === 'tp')
                ? t('page.perpsDetail.PerpsAutoCloseModal.priceAbove')
                : t('page.perpsDetail.PerpsAutoCloseModal.priceBelow')}
            </Text>
            <PerpsProBottomSheetTextInput
              ref={autoCloseInputRef}
              keyboardType="numeric"
              cursorColor={SIMPLE_ACCOUNT_COLORS.cursor}
              selectionColor={SIMPLE_ACCOUNT_COLORS.cursor}
              style={[
                styles.input,
                PERPS_PRO_ANDROID_SINGLE_LINE_INPUT_STYLE,
                priceValidation.error ? styles.inputError : null,
              ]}
              placeholder="$0"
              placeholderTextColor={colors2024['neutral-info']}
              value={displayedAutoClosePrice}
              onChangeText={handlePriceChange}
              testID="perps-tpsl-editor-input"
            />
          </View>
        </View>

        {/* The error takes the gap between the cards, so nothing jumps. */}
        <View style={styles.errorRow}>
          {priceValidation.error ? (
            <Text style={styles.errorMsg}>{priceValidation.errorMessage}</Text>
          ) : null}
        </View>

        <View style={styles.pnlCard}>
          <View style={styles.pnlRow}>
            <Text style={styles.pnlLabel}>
              {gainOrLoss === 'gain'
                ? t('page.perpsDetail.PerpsAutoCloseModal.youGainRoi')
                : t('page.perpsDetail.PerpsAutoCloseModal.youLossRoi')}
              :
            </Text>
            {renderPnlValue(formatPerpsPct(Math.abs(Number(gainPct))))}
          </View>
          <View style={styles.pnlRow}>
            <Text style={styles.pnlLabel}>
              {actionType === 'tp'
                ? t(
                    'page.perpsDetail.PerpsAutoCloseModal.takeProfitExpectedPNL',
                  )
                : t('page.perpsDetail.PerpsAutoCloseModal.stopLossExpectedPNL')}
              :
            </Text>
            {renderPnlValue(formatUsdValue(Math.abs(Number(calculatedPnl))))}
          </View>
        </View>
      </PerpsTpSlEditorSheet>
    </>
  );
};

const getStyle = createGetStyles2024(({ colors2024, isLight }) => ({
  positionTag: {
    gap: 5,
    paddingVertical: 1,
    paddingLeft: 12,
    paddingRight: 6,
    backgroundColor: colors2024['neutral-bg-5'],
    minHeight: 20,
    flexShrink: 1,
  },
  positionSetTag: {
    borderRadius: 10,
    borderCurve: 'continuous',
    paddingVertical: 2,
    minHeight: 40,
  },
  positionContent: { alignItems: 'flex-end', gap: 2, flexShrink: 1 },
  positionPrice: {
    fontFamily: 'SF Pro Rounded',
    fontWeight: '700',
    fontSize: 14,
    lineHeight: 18,
    color: colors2024['neutral-title-1'],
    textAlign: 'right',
  },
  positionEmptyPrice: { color: colors2024['neutral-foot'] },
  positionPnl: {
    fontFamily: 'SF Pro Rounded',
    fontWeight: '500',
    fontSize: 12,
    lineHeight: 16,
    color: colors2024['neutral-foot'],
    textAlign: 'right',
  },
  positionGreen: { color: colors2024['green-default'] },
  positionRed: { color: colors2024['red-default'] },
  // Figma 91343:81
  tagContainer: {
    borderRadius: 11,
    borderCurve: 'continuous',
    backgroundColor: SIMPLE_ACCOUNT_COLORS.limitBackground,
    minHeight: 22,
    paddingVertical: 2,
    paddingHorizontal: 8,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  tagText: {
    fontSize: 14,
    lineHeight: 18,
    fontWeight: '700',
    color: SIMPLE_ACCOUNT_COLORS.limit,
    fontFamily: 'SF Pro Rounded',
  },
  tagDisabled: { opacity: 0.5 },

  // Figma 91075:344398
  subTitle: {
    fontFamily: 'SF Pro Rounded',
    fontSize: 12,
    lineHeight: 16,
    fontWeight: '500',
    color: colors2024['neutral-secondary'],
    textAlign: 'center',
  },
  subTitlePrice: {
    fontFamily: 'SF Pro Rounded',
    fontWeight: '700',
    color: colors2024['neutral-title-1'],
  },
  section: { gap: 8 },
  bodyTitle: {
    fontFamily: 'SF Pro Rounded',
    fontSize: 16,
    lineHeight: 20,
    fontWeight: '700',
    color: colors2024['neutral-title-1'],
  },
  quickRow: { flexDirection: 'row', gap: 8 },
  quickOption: {
    flex: 1,
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 6,
    borderCurve: 'continuous',
    borderWidth: 1,
    borderColor: 'transparent',
    backgroundColor: colors2024['neutral-bg-5'],
  },
  quickActive: {
    backgroundColor: 'rgba(80, 210, 193, 0.12)',
    borderColor: '#50D2C1',
  },
  quickTitle: {
    fontFamily: 'SF Pro Rounded',
    fontSize: 14,
    lineHeight: 18,
    fontWeight: '500',
    color: colors2024['neutral-body'],
  },
  quickTitleActive: {
    fontFamily: 'SF Pro Rounded',
    fontWeight: '700',
    color: isLight ? colors2024['neutral-title-1'] : '#50D2C1',
  },
  inputCard: {
    alignItems: 'center',
    gap: 4,
    paddingVertical: 24,
    paddingHorizontal: 12,
    borderRadius: 12,
    borderCurve: 'continuous',
    backgroundColor: colors2024['neutral-bg-5'],
  },
  inputLabel: {
    fontFamily: 'SF Pro Rounded',
    fontSize: 14,
    lineHeight: 18,
    fontWeight: '400',
    color: colors2024['neutral-secondary'],
  },
  input: {
    width: '100%',
    padding: 0,
    fontFamily: 'SF Pro Rounded',
    fontSize: 36,
    fontWeight: '700',
    color: colors2024['neutral-title-1'],
    textAlign: 'center',
    // Android's natural line is taller than 42; keep it whole in a 42 slot.
    ...(Platform.OS === 'android'
      ? { height: 54, marginVertical: -6 }
      : { height: 42, lineHeight: 42 }),
  },
  inputError: { color: colors2024['red-default'] },
  errorRow: {
    minHeight: 24,
    alignItems: 'center',
    justifyContent: 'center',
  },
  errorMsg: {
    fontFamily: 'SF Pro Rounded',
    fontSize: 14,
    lineHeight: 18,
    fontWeight: '500',
    color: colors2024['red-default'],
    textAlign: 'center',
  },
  pnlCard: {
    paddingVertical: 12,
    paddingHorizontal: 16,
    borderRadius: 14,
    borderCurve: 'continuous',
    borderWidth: 1,
    borderColor: colors2024['neutral-bg-5'],
    backgroundColor: colors2024['neutral-bg-1'],
  },
  pnlRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    paddingVertical: 6,
  },
  pnlLabel: {
    fontFamily: 'SF Pro Rounded',
    fontSize: 14,
    lineHeight: 18,
    fontWeight: '400',
    color: colors2024['neutral-secondary'],
    flexShrink: 1,
  },
  pnlValue: {
    fontFamily: 'SF Pro Rounded',
    fontSize: 14,
    lineHeight: 18,
    fontWeight: '700',
    color: colors2024['neutral-info'],
  },
  pnlGain: { color: colors2024['green-default'] },
  pnlLoss: { color: colors2024['red-default'] },
}));
