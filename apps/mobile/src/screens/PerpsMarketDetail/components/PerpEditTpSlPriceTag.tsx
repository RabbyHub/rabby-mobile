import React, { useEffect, useMemo } from 'react';
import { Trans, useTranslation } from 'react-i18next';
import {
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  TouchableOpacity,
  View,
} from 'react-native';

import { TrackedModal } from '@/components/Modal/TrackedModal';
import { SimplePositionTpSlModal } from './SimplePositionTpSlModal';
import { Button } from '@/components2024/Button';
import { useThemeTurbo } from '@/hooks/theme';
import { MODAL_GATE_IDS } from '@/utils/modalGate';
import { formatUsdValue, splitNumberByStep } from '@/utils/number';
import { createGetStylesTurbo } from '@/utils/styles';
import { useMemoizedFn, useRequest } from 'ahooks';
import IconPerpEdit from '@/assets2024/icons/perps/IconPerpEdit.svg';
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
import RcIconCloseCC from '@/assets2024/icons/perps/IconCloseCC.svg';
import { CircleSpinnerCC } from '@/components2024/CircleSpinner/CircleSpinnerCC';
import { Text, TextInput } from '@/components/Typography';
import {
  BOTTOM_BUTTON_SINGLE_HEIGHT,
  BOTTOM_BUTTON_TITLE_STYLE,
  BOTTOM_BUTTON_TOP_OFFSET,
} from '@/constant/layout';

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

// Keep the open-position editor on its existing native Modal path.
function TpSlEditorModal({
  position,
  children,
  onCloseStart,
  inputFocused,
  ...props
}: React.PropsWithChildren<{
  position: boolean;
  visible: boolean;
  onRequestClose: () => void;
  onShow?: () => void;
  onDismiss?: () => void;
  onCloseStart?: () => void;
  inputFocused: boolean;
}>) {
  if (position) {
    return (
      <SimplePositionTpSlModal
        modalId={MODAL_GATE_IDS.perpsEditTpSlPrice}
        onCloseStart={onCloseStart}
        inputFocused={inputFocused}
        {...props}>
        {children}
      </SimplePositionTpSlModal>
    );
  }
  return (
    <TrackedModal
      modalId={MODAL_GATE_IDS.perpsEditTpSlPrice}
      transparent
      animationType="fade"
      {...props}>
      <KeyboardAvoidingView
        style={legacyModalStyles.keyboardAvoidView}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        enabled={Platform.OS === 'ios'}>
        <TouchableOpacity
          // The overlay wraps the card: press feedback would dim the whole
          // editor right before the native fade-out starts.
          activeOpacity={1}
          style={legacyModalStyles.modalOverlay}
          onPress={props.onRequestClose}>
          {children}
        </TouchableOpacity>
      </KeyboardAvoidingView>
    </TrackedModal>
  );
}

const legacyModalStyles = StyleSheet.create({
  keyboardAvoidView: {
    height: '100%',
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.6)',
    width: '100%',
    height: '100%',
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 16,
  },
});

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
  const [inputFocused, setInputFocused] = React.useState(false);
  const pressInFlight = React.useRef(false);
  const mounted = React.useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  const { t } = useTranslation();
  const { styles, colorsTurbo, isLight } = useThemeTurbo({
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

  const autoCloseInputRef = React.useRef<any>(null);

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
        if (result !== false) {
          setModalVisible(false);
        }
      },
    },
  );

  const resetDraft = useMemoizedFn(() => {
    setAutoClosePrice('');
    setActiveOption(0);
  });

  React.useEffect(() => {
    if (!modalVisible) {
      // The draft stays intact while the editor fades out; the next open
      // resets it.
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

  useEffect(() => {
    if (modalVisible && type === 'hasPosition' && variant !== 'position') {
      // Increase delay to wait for modal animation to complete
      const timer = setTimeout(() => {
        autoCloseInputRef.current?.focus();
      }, 300);

      return () => clearTimeout(timer);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [modalVisible]);

  const EditIcon = variant === 'position' ? PositionEdit : IconPerpEdit;
  const CancelIcon = variant === 'position' ? PositionCancel : IconPerpDelete;
  const constrainPosition = variant === 'position' && Platform.OS === 'ios';
  const BodyContainer = constrainPosition ? ScrollView : View;
  const showCancelSpinner =
    variant === 'position' && cancelPending && !!initTpOrSlPrice;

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
          ) {
            return;
          }
          pressInFlight.current = true;
          try {
            await handleActionApproveStatus?.();
            if (!mounted.current) {
              return;
            }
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
          <Text style={[styles.tagText, disableEdit && styles.tagTextDisabled]}>
            {initTpOrSlPrice ? `$${splitNumberByStep(initTpOrSlPrice)}` : '-'}
          </Text>
        )}
        {showCancelSpinner ? (
          <CircleSpinnerCC size={16} color={colorsTurbo['neutral-secondary']} />
        ) : initTpOrSlPrice ? (
          <CancelIcon
            width={16}
            height={16}
            color={colorsTurbo['neutral-secondary']}
          />
        ) : (
          <EditIcon
            width={16}
            height={16}
            color={
              variant === 'position'
                ? colorsTurbo['neutral-foot']
                : disableEdit
                ? 'rgba(80, 210, 193, .5)'
                : isLight
                ? colorsTurbo['neutral-title-1']
                : '#50D2C1'
            }
          />
        )}
      </TouchableOpacity>
      <TpSlEditorModal
        position={variant === 'position'}
        visible={modalVisible}
        inputFocused={inputFocused}
        onShow={
          variant === 'position'
            ? () => {
                if (!loading) {
                  autoCloseInputRef.current?.focus();
                }
              }
            : undefined
        }
        onCloseStart={() => autoCloseInputRef.current?.blur()}
        onDismiss={variant === 'position' ? resetDraft : undefined}
        onRequestClose={() => {
          if (!loading) {
            setModalVisible(false);
          }
        }}>
        <TouchableOpacity
          activeOpacity={1}
          style={[styles.modal, constrainPosition && styles.constrained]}
          onPress={evt => {
            evt.stopPropagation();
          }}>
          <View
            style={[styles.container, constrainPosition && styles.constrained]}>
            <View
              style={[styles.inner, constrainPosition && styles.constrained]}>
              <TouchableOpacity
                style={styles.closeButton}
                onPress={() => {
                  setModalVisible(false);
                }}>
                <RcIconCloseCC
                  width={20}
                  height={20}
                  color={colorsTurbo['neutral-secondary']}
                />
              </TouchableOpacity>
              <View style={styles.header}>
                <Text style={styles.title}>
                  {direction} {formatPerpsCoin(coin)}
                </Text>
                {type === 'openPosition' ? (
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
                        entryPrice: `$${splitNumberByStep(
                          entryPrice || markPrice,
                        )}`,
                        price: `$${splitNumberByStep(markPrice)}`,
                      }}
                      components={{
                        1: <Text style={styles.subTitlePrice} />,
                        2: <Text style={styles.subTitlePrice} />,
                      }}
                    />
                  </Text>
                )}
              </View>
              <BodyContainer
                {...(constrainPosition
                  ? {
                      style: styles.scrollBody,
                      contentContainerStyle: [
                        styles.body,
                        styles.scrollBodyContent,
                      ],
                      keyboardShouldPersistTaps: 'handled' as const,
                    }
                  : { style: styles.body })}>
                <Text style={styles.bodyTitle}>
                  {actionType === 'tp'
                    ? t('page.perpsDetail.PerpsAutoCloseModal.takeProfitWhen')
                    : t('page.perpsDetail.PerpsAutoCloseModal.stopLossWhen')}
                </Text>
                <View style={styles.formRow}>
                  {PRICE_GAIN_QUICK_OPTIONS.map(option => (
                    <View
                      style={StyleSheet.flatten([
                        styles.formItemQuickOption,
                        activeOption === option.value
                          ? {
                              backgroundColor: 'rgba(80, 210, 193, 0.12)',
                              borderColor: '#50D2C1',
                            }
                          : null,
                      ])}>
                      <TouchableOpacity
                        key={option.value}
                        onPress={() => {
                          handleQuickOptionPress(option.value);
                        }}>
                        <Text
                          style={StyleSheet.flatten([
                            styles.formItemQuickTitle,
                            activeOption === option.value &&
                              styles.formItemQuickTitleActive,
                          ])}>
                          {actionType === 'tp' ? '+' : '-'} {option.label}
                        </Text>
                      </TouchableOpacity>
                    </View>
                  ))}
                </View>
                <View style={styles.formRow}>
                  <View style={styles.formItemHalf}>
                    <Text style={styles.formItemLabel}>
                      {direction === 'Long'
                        ? actionType === 'tp'
                          ? t('page.perpsDetail.PerpsAutoCloseModal.priceAbove')
                          : t('page.perpsDetail.PerpsAutoCloseModal.priceBelow')
                        : actionType === 'tp'
                        ? t('page.perpsDetail.PerpsAutoCloseModal.priceBelow')
                        : t('page.perpsDetail.PerpsAutoCloseModal.priceAbove')}
                    </Text>
                    <TextInput
                      keyboardType="numeric"
                      style={[
                        styles.input,
                        priceValidation.error ? styles.inputError : null,
                      ]}
                      placeholder="$0"
                      value={displayedAutoClosePrice}
                      onChangeText={handlePriceChange}
                      onFocus={
                        constrainPosition
                          ? () => setInputFocused(true)
                          : undefined
                      }
                      onBlur={
                        constrainPosition
                          ? () => setInputFocused(false)
                          : undefined
                      }
                      ref={autoCloseInputRef}
                    />
                  </View>
                </View>

                <View style={styles.pnlTextWrapper}>
                  {priceValidation.error ? (
                    <Text style={styles.errorMsg}>
                      {priceValidation.errorMessage}
                    </Text>
                  ) : null}
                </View>

                <View style={styles.pnlCardWrapper}>
                  <View style={styles.pnlCardWrapperItem}>
                    <Text style={[styles.pnlText]}>
                      {gainOrLoss === 'gain'
                        ? t('page.perpsDetail.PerpsAutoCloseModal.youGainRoi')
                        : t('page.perpsDetail.PerpsAutoCloseModal.youLossRoi')}
                      :
                    </Text>
                    {priceValidation.error || priceIsEmptyValue ? (
                      <Text style={styles.infoText}>-</Text>
                    ) : (
                      <Text
                        style={[
                          styles.infoText,
                          {
                            color:
                              gainOrLoss === 'gain'
                                ? colorsTurbo['green-default']
                                : colorsTurbo['red-default'],
                          },
                        ]}>
                        {gainOrLoss === 'gain' ? '+' : '-'}
                        {formatPerpsPct(Math.abs(Number(gainPct)))}
                      </Text>
                    )}
                  </View>
                  <View style={styles.pnlCardWrapperItem}>
                    <Text style={[styles.pnlText]}>
                      {actionType === 'tp'
                        ? t(
                            'page.perpsDetail.PerpsAutoCloseModal.takeProfitExpectedPNL',
                          )
                        : t(
                            'page.perpsDetail.PerpsAutoCloseModal.stopLossExpectedPNL',
                          )}
                      :
                    </Text>
                    {priceValidation.error || priceIsEmptyValue ? (
                      <Text style={styles.infoText}>-</Text>
                    ) : (
                      <Text
                        style={[
                          styles.infoText,
                          {
                            color:
                              gainOrLoss === 'gain'
                                ? colorsTurbo['green-default']
                                : colorsTurbo['red-default'],
                          },
                        ]}>
                        {gainOrLoss === 'gain' ? '+' : '-'}
                        {formatUsdValue(Math.abs(Number(calculatedPnl)))}
                      </Text>
                    )}
                  </View>
                </View>
              </BodyContainer>
              <View style={styles.footer}>
                <Button
                  type="hyperliquid"
                  loading={loading}
                  title={t('global.confirm')}
                  disabled={!isValidPrice}
                  onPress={handleConfirm}
                  height={BOTTOM_BUTTON_SINGLE_HEIGHT}
                  titleStyle={BOTTOM_BUTTON_TITLE_STYLE}
                  containerStyle={styles.containerStyle}
                />
              </View>
            </View>
          </View>
        </TouchableOpacity>
      </TpSlEditorModal>
    </>
  );
};

const getStyle = createGetStylesTurbo(({ colorsTurbo, isLight }) => ({
  positionTag: {
    paddingVertical: 1,
    paddingLeft: 12,
    paddingRight: 6,
    backgroundColor: colorsTurbo['neutral-bg-5'],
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
    color: colorsTurbo['neutral-title-1'],
    textAlign: 'right',
  },
  positionEmptyPrice: { color: colorsTurbo['neutral-foot'] },
  positionPnl: {
    fontFamily: 'SF Pro Rounded',
    fontWeight: '500',
    fontSize: 12,
    lineHeight: 16,
    color: colorsTurbo['neutral-foot'],
    textAlign: 'right',
  },
  positionGreen: { color: colorsTurbo['green-default'] },
  positionRed: { color: colorsTurbo['red-default'] },
  tagContainer: {
    borderRadius: 100,
    borderCurve: 'continuous',
    backgroundColor: 'rgba(80, 210, 193, 0.12)',
    paddingVertical: 4,
    paddingLeft: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingRight: 6,
  },
  tagText: {
    fontSize: 14,
    lineHeight: 18,
    fontWeight: '700',
    color: isLight ? colorsTurbo['neutral-title-1'] : '#50D2C1',
    fontFamily: 'SF Pro Rounded',
  },
  tagTextDisabled: {
    opacity: 0.5,
  },
  constrained: { maxHeight: '100%', flexShrink: 1 },
  scrollBody: { width: '100%', flexShrink: 1, marginBottom: 20 },
  scrollBodyContent: { marginBottom: 0 },
  container: {
    width: '100%',
    backgroundColor: colorsTurbo['neutral-bg-0'],
    borderRadius: 24,
    borderCurve: 'continuous',
  },

  inner: {
    width: '100%',
    alignItems: 'center',
    paddingHorizontal: 20,
    position: 'relative',
  },

  closeButton: {
    position: 'absolute',
    right: 20,
    top: 20,
  },

  footer: {
    display: 'flex',
    flexDirection: 'row',
    alignItems: 'center',
    paddingTop: BOTTOM_BUTTON_TOP_OFFSET,
    marginBottom: 36,
  },

  header: {
    marginTop: 36,
    marginBottom: 16,
  },

  title: {
    fontFamily: 'SF Pro Rounded',
    fontSize: 20,
    lineHeight: 24,
    fontWeight: '800',
    color: colorsTurbo['neutral-title-1'],
    marginBottom: 8,
    textAlign: 'center',
  },

  subTitle: {
    fontFamily: 'SF Pro Rounded',
    fontSize: 12,
    lineHeight: 16,
    fontWeight: '500',
    color: colorsTurbo['neutral-secondary'],
    textAlign: 'center',
  },
  subTitlePrice: {
    color: colorsTurbo['neutral-title-1'],
    fontWeight: '700',
  },

  body: {
    width: '100%',
    display: 'flex',
    flexDirection: 'column',
    gap: 8,
    alignItems: 'flex-start',
    marginBottom: 20,
  },

  bodyTitle: {
    fontFamily: 'SF Pro Rounded',
    fontSize: 17,
    lineHeight: 22,
    fontStyle: 'normal',
    fontWeight: '700',
    color: colorsTurbo['neutral-title-1'],
    textAlign: 'left',
  },

  formRow: {
    flexDirection: 'row',
    gap: 8,
    width: '100%',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
  },

  formItemQuickOption: {
    flex: 1,
    width: 0,
    alignItems: 'center',
    height: 40,
    justifyContent: 'center',
    borderRadius: 6,
    borderCurve: 'continuous',
    backgroundColor: colorsTurbo['neutral-bg-5'],
    borderWidth: 1,
    borderColor: 'transparent',
  },

  formItemQuickTitleActive: {
    fontWeight: 700,
    color: isLight ? colorsTurbo['neutral-title-1'] : '#50D2C1',
  },

  formItemQuickTitle: {
    fontFamily: 'SF Pro Rounded',
    fontSize: 14,
    lineHeight: 18,
    fontWeight: '500',
    color: colorsTurbo['neutral-body'],
  },

  formItemHalf: {
    flex: 1,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 12,
    borderCurve: 'continuous',
    backgroundColor: colorsTurbo['neutral-bg-5'],
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'flex-start',
    gap: 4,
  },

  gainInputWrapper: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    width: '100%',
    position: 'relative',
  },
  percentSymbol: {
    position: 'absolute',
    right: 10,
    fontFamily: 'SF Pro Rounded',
    fontSize: 16,
    lineHeight: 20,
    fontWeight: '700',
    color: colorsTurbo['neutral-title-1'],
  },

  modal: {
    width: '100%',
    position: 'relative',
  },

  pnlCardWrapper: {
    flexDirection: 'column',
    alignItems: 'center',
    width: '100%',
    backgroundColor: isLight
      ? colorsTurbo['neutral-bg-1']
      : colorsTurbo['neutral-bg-2'],
    borderRadius: 16,
    borderCurve: 'continuous',
    // marginTop: 12,
    gap: 16,
    padding: 16,
  },

  pnlCardWrapperItem: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    width: '100%',
  },

  pnlText: {
    fontFamily: 'SF Pro Rounded',
    fontSize: 14,
    lineHeight: 18,
    fontWeight: '500',
    color: colorsTurbo['neutral-foot'],
  },

  pnlValueText: {
    fontFamily: 'SF Pro Rounded',
    fontSize: 17,
    lineHeight: 22,
    fontWeight: '800',
  },

  infoText: {
    fontFamily: 'SF Pro Rounded',
    fontSize: 17,
    lineHeight: 22,
    fontWeight: '800',
    color: colorsTurbo['neutral-info'],
  },

  description: {
    fontFamily: 'SF Pro Rounded',
    fontSize: 16,
    lineHeight: 20,
    fontStyle: 'normal',
    fontWeight: '700',
    color: colorsTurbo['neutral-body'],
    marginBottom: 32,
    marginTop: 12,
    paddingHorizontal: 20,
    textAlign: 'center',
  },
  accountContainer: {
    marginHorizontal: 5,
    marginBottom: 28,
    alignSelf: 'stretch',
  },

  containerStyle: {
    // width: '100%',
    // height: 40,
    height: BOTTOM_BUTTON_SINGLE_HEIGHT,
    flex: 1,
  },
  buttonStyle: {},

  formItemLabel: {
    fontSize: 12,
    lineHeight: 16,
    fontWeight: '500',
    color: colorsTurbo['neutral-secondary'],
    fontFamily: 'SF Pro Rounded',
    textAlign: 'center',
  },
  formItemDesc: {
    fontSize: 14,
    lineHeight: 18,
    fontWeight: '500',
    color: colorsTurbo['neutral-secondary'],
    fontFamily: 'SF Pro Rounded',
  },
  errorMsgContainer: {
    minHeight: 18,
  },
  errorMsg: {
    fontFamily: 'SF Pro Rounded',
    fontSize: 14,
    lineHeight: 18,
    fontWeight: '500',
    color: colorsTurbo['red-default'],
  },
  pnlTextWrapper: {
    flexDirection: 'row',
    alignItems: 'center',
    width: '100%',
    gap: 4,
    // paddingHorizontal: 6,
  },
  errorMsgWarning: {
    color: colorsTurbo['orange-default'],
  },
  errorMsgGreen: {
    color: colorsTurbo['green-default'],
  },
  youGainOrLossText: {
    fontSize: 14,
    lineHeight: 18,
    fontWeight: '500',
    color: colorsTurbo['neutral-foot'],
  },
  youGainOrLossValueText: {
    fontSize: 16,
    lineHeight: 20,
    fontWeight: '700',
    color: colorsTurbo['green-default'],
  },
  input: {
    ...(Platform.OS === 'ios' && {
      fontFamily: 'SF Pro Rounded', // avoid some android phone show number not in center
    }),
    paddingVertical: 0,
    paddingHorizontal: 0,
    fontSize: 16,
    lineHeight: 20,
    fontWeight: '700',
    width: '100%',
    color: colorsTurbo['neutral-title-1'],
    textAlign: 'left',
  },
  inputError: {
    color: colorsTurbo['red-default'],
  },
}));
