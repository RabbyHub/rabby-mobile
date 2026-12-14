import {
  getPerpsProDialogStyles,
  PERPS_PRO_DIALOG_FIELD,
  PERPS_PRO_DIALOG_FIELD_RADIUS,
  resolvePerpsProDialogCardBackground,
  resolvePerpsProDialogFieldBackground,
} from '../common/perpsProDialogVisual';
import { getPerpsProListRowStyles } from '../common/perpsProListVisual';
import { PerpsProDialogBackdrop } from '../common/PerpsProDialogBackdrop';
import { PERPS_PRO_NUMBER_STYLE } from '../common/perpsProNumberText';
import AutoLockView from '@/components/AutoLockView';
import { AppBottomSheetModal } from '@/components/customized/BottomSheet';
import { Text } from '@/components/Typography';
import { Button } from '@/components2024/Button';
import { makeBottomSheetProps } from '@/components/GlobalBottomSheetModal/utils-help';
import {
  BOTTOM_BUTTON_SINGLE_HEIGHT,
  BOTTOM_BUTTON_BOTTOM_OFFSET,
  getBottomButtonBottomOffset,
} from '@/constant/layout';
import { IS_ANDROID } from '@/core/native/utils';
import { useThemeTurbo } from '@/hooks/theme';
import { createGetStylesTurbo } from '@/utils/styles';
import { useRegisterBlockingModal } from '@/utils/modalGate';
import {
  BottomSheetScrollView,
  BottomSheetView,
  type BottomSheetBackdropProps,
  type BottomSheetScrollViewMethods,
} from '@gorhom/bottom-sheet';
import BigNumber from 'bignumber.js';
import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { Keyboard, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import {
  calculateOpenOrderEditEstimatedPnl,
  getOpenOrderEditDisplayAmount,
  type PerpsProConditionalOrderEditDraft,
} from '../../model/openOrderEdit';
import {
  getPerpsProAmountInputDecimals,
  getPerpsProPriceInputMaxDecimals,
  isPerpsProPriceProtocolValid,
  resolvePerpsProTradeAmount,
} from '../../model/trade';
import type { PerpsProOpenOrderEditEditorState } from '../../scene/usePerpsProOpenOrderEdit';
import { usePerpsProPositionMark } from '../../scene/usePerpsProPositionMark';
import {
  formatPerpsProDecimal,
  formatPerpsProPrice,
  formatPerpsProSignedDecimal,
} from '../../utils/format';
import { PerpsProSlider } from '../common/PerpsProSlider';
import { PerpsProDottedUnderlineText } from '../common/PerpsProDottedUnderlineText';
import { usePerpsProFieldExplanation } from '../common/PerpsProFieldExplanationContext';
import { usePerpsProDismissKeyboard } from '../common/usePerpsProDismissKeyboard';
import { PerpsProKeyboardSheetContext } from '../common/PerpsProKeyboardSheetContext';
import { PerpsProSheetKeyboardAnimation } from '../common/PerpsProSheetKeyboardAnimation';
import { usePerpsProSheetKeyboard } from '../common/usePerpsProSheetKeyboard';
import { usePerpsProSheetNavigationRegistration } from '../common/perpsProSheetNavigationRegistry';
import { usePerpsProSliderHaptics } from '../common/usePerpsProSliderHaptics';
import {
  PerpsProOpenOrderEditHeader,
  PerpsProOpenOrderEditDirection,
} from './PerpsProOpenOrderEditHeader';
import { PerpsProOpenOrderEditInput } from './PerpsProOpenOrderEditInput';

const MODAL_ID = 'perps-pro-conditional-order-edit';
// Figma 86609:346285: 30pt rows with 46pt and 56pt fields.
const SHEET_HEIGHT = 620;
const CONTENT_HEIGHT = SHEET_HEIGHT - 40;
const SheetContent = IS_ANDROID ? BottomSheetScrollView : BottomSheetView;

export const PerpsProConditionalOrderEditSheet: React.FC<{
  coveredByReview: boolean;
  editor: Extract<
    PerpsProOpenOrderEditEditorState,
    { category: 'conditional' }
  >;
  onClose: () => void;
  onReview: (draft: PerpsProConditionalOrderEditDraft) => void;
  position: Extract<
    PerpsProOpenOrderEditEditorState,
    { category: 'conditional' }
  >['position'];
  reviewRequesting?: boolean;
  visible: boolean;
}> = React.memo(
  ({
    coveredByReview,
    editor,
    onClose,
    onReview,
    position,
    reviewRequesting = false,
    visible,
  }) => {
    const modalRef = useRef<AppBottomSheetModal>(null);
    const scrollViewRef = useRef<BottomSheetScrollViewMethods>(null);
    const keyboard = usePerpsProSheetKeyboard({
      visible: visible && !coveredByReview,
      scrollViewRef,
    });
    const { colorsTurbo, styles } = useThemeTurbo({ getStyle });
    const { t } = useTranslation();
    const openFieldExplanation = usePerpsProFieldExplanation();
    const dismissKeyboardThen = usePerpsProDismissKeyboard();
    const liveMarket = usePerpsProPositionMark(editor.order.coin);
    const markPrice = liveMarket.markPrice || editor.market.markPrice;
    const initialTrigger = editor.order.triggerPrice || '';
    const initialLimit = editor.order.limitPrice || '';
    const initialSize = editor.order.remainingSize;
    const isTriggerLimit = editor.order.editKind === 'triggerLimit';
    const isPositionSize =
      editor.order.isPositionTpsl && new BigNumber(initialSize).isZero();
    const [triggerPrice, setTriggerPrice] = useState(initialTrigger);
    const [limitPrice, setLimitPrice] = useState(initialLimit);
    const [amountSource, setAmountSource] = useState<
      'initial' | 'manual' | 'slider'
    >('initial');
    const [manualAmount, setManualAmount] = useState('');
    const interactionLocked = coveredByReview || reviewRequesting;
    const renderBackdrop = useCallback(
      (props: BottomSheetBackdropProps) => (
        <PerpsProDialogBackdrop
          {...props}
          pressBehavior={interactionLocked ? 'none' : 'close'}
        />
      ),
      [interactionLocked],
    );
    const sliderSizeBasis = isPositionSize
      ? position?.baseSize || ''
      : initialSize;
    const initialPercent = sliderSizeBasis ? 100 : 0;
    const [percent, setPercent] = useState(initialPercent);
    const activePercent = amountSource === 'initial' ? initialPercent : percent;
    const sliderHaptics = usePerpsProSliderHaptics({
      disabled: interactionLocked || !sliderSizeBasis,
      maximumValue: 100,
      minimumValue: 0,
      step: 1,
      value: activePercent,
    });
    usePerpsProSheetNavigationRegistration({
      active: visible,
      dismiss: onClose,
      dismissible: !interactionLocked,
    });
    useRegisterBlockingModal(MODAL_ID, visible);

    useEffect(() => {
      if (visible) {
        modalRef.current?.present();
      } else {
        modalRef.current?.close();
      }
    }, [visible]);

    const sliderBaseSize = useMemo(() => {
      const size = new BigNumber(sliderSizeBasis || Number.NaN);
      if (!size.isFinite() || !size.gt(0) || percent <= 0) {
        return null;
      }
      const normalized = size
        .multipliedBy(percent)
        .dividedBy(100)
        .decimalPlaces(editor.market.szDecimals, BigNumber.ROUND_DOWN)
        .toFixed();
      return new BigNumber(normalized).gt(0) ? normalized : null;
    }, [editor.market.szDecimals, percent, sliderSizeBasis]);
    const amountReferencePrice =
      markPrice || limitPrice || triggerPrice || initialLimit || initialTrigger;
    const manualBaseSize = resolvePerpsProTradeAmount({
      amount: manualAmount,
      amountUnit: editor.amountUnit,
      price: amountReferencePrice,
      szDecimals: editor.market.szDecimals,
    })?.baseSize;
    const baseSize =
      amountSource === 'initial'
        ? initialSize
        : amountSource === 'slider'
        ? sliderBaseSize
        : manualBaseSize || null;
    const displayBaseSize =
      isPositionSize && amountSource === 'initial'
        ? position?.baseSize || ''
        : baseSize || '';
    const displayAmount = getOpenOrderEditDisplayAmount({
      amountUnit: editor.amountUnit,
      baseSize: displayBaseSize,
      referencePrice: amountReferencePrice,
    });
    const displayUnit =
      editor.amountUnit === 'base'
        ? editor.market.displayBase
        : editor.market.quoteAsset;
    const displayDecimals =
      editor.amountUnit === 'base' ? editor.market.szDecimals : 2;
    const amountValue =
      amountSource === 'manual'
        ? manualAmount
        : `${new BigNumber(activePercent)
            .decimalPlaces(2, BigNumber.ROUND_DOWN)
            .toFixed()
            .replace(/\.0+$/u, '')}% (≈${
            displayAmount
              ? formatPerpsProDecimal(displayAmount, displayDecimals)
              : '--'
          })`;
    const positionDisplayAmount = position
      ? getOpenOrderEditDisplayAmount({
          amountUnit: editor.amountUnit,
          baseSize: position.baseSize,
          referencePrice: amountReferencePrice,
        })
      : null;
    const estimatedPnl = position
      ? calculateOpenOrderEditEstimatedPnl({
          direction: position.direction,
          entryPrice: position.entryPrice,
          size: isPositionSize ? position.baseSize : baseSize || '',
          triggerPrice,
        })
      : null;
    const pnl = new BigNumber(estimatedPnl || 0);
    const triggerValue = new BigNumber(triggerPrice || Number.NaN);
    const limitValue = new BigNumber(limitPrice || Number.NaN);
    const sizeValue = new BigNumber(baseSize || Number.NaN);
    const canReview =
      triggerValue.isFinite() &&
      triggerValue.gt(0) &&
      isPerpsProPriceProtocolValid(triggerPrice, editor.market.szDecimals) &&
      (!isTriggerLimit || (limitValue.isFinite() && limitValue.gt(0))) &&
      (!isTriggerLimit ||
        isPerpsProPriceProtocolValid(limitPrice, editor.market.szDecimals)) &&
      sizeValue.isFinite() &&
      (sizeValue.gt(0) || (isPositionSize && sizeValue.isZero())) &&
      (!sizeValue.eq(initialSize) ||
        !triggerValue.eq(initialTrigger) ||
        (isTriggerLimit && !limitValue.eq(initialLimit)));

    const beginManualAmount = () => {
      if (amountSource === 'manual') {
        return;
      }
      setAmountSource('manual');
      setManualAmount('');
    };

    return (
      <AppBottomSheetModal
        ref={modalRef}
        {...makeBottomSheetProps({
          colors: colorsTurbo,
          linearGradientType: 'bg0',
        })}
        android_keyboardInputMode="adjustPan"
        backdropComponent={renderBackdrop}
        backgroundStyle={styles.background}
        enableDynamicSizing={false}
        enablePanDownToClose={!interactionLocked}
        handleIndicatorStyle={styles.handleIndicator}
        handleStyle={styles.handle}
        keyboardBehavior="interactive"
        keyboardBlurBehavior="restore"
        onDismiss={onClose}
        snapPoints={[
          SHEET_HEIGHT +
            styles.content.paddingBottom -
            BOTTOM_BUTTON_BOTTOM_OFFSET +
            keyboard.accessoryInset,
        ]}
        style={styles.modal}>
        <PerpsProKeyboardSheetContext.Provider value={keyboard.sheetId}>
          {IS_ANDROID && visible && !coveredByReview ? (
            <PerpsProSheetKeyboardAnimation
              onReadyChange={keyboard.onSheetReadyChange}
            />
          ) : null}
          <SheetContent
            {...(IS_ANDROID
              ? {
                  ref: scrollViewRef,
                  style: { marginBottom: keyboard.accessoryInset },
                  keyboardShouldPersistTaps: 'handled' as const,
                  onLayout: keyboard.ensureInputVisible,
                  onContentSizeChange: keyboard.ensureInputVisible,
                  onScrollBeginDrag: keyboard.cancelMeasurement,
                  showsVerticalScrollIndicator: false,
                }
              : {})}>
            <AutoLockView
              pointerEvents={interactionLocked ? 'none' : 'auto'}
              style={styles.container}
              testID="perps-pro-conditional-order-edit-content">
              <PerpsProOpenOrderEditHeader market={editor.market} />
              <View style={styles.card}>
                <View style={styles.entryRow}>
                  <Text style={styles.summaryLabel}>
                    {t('page.perps.pro.openOrders.entryPrice')} (
                    {editor.market.quoteAsset})
                  </Text>
                  <Text style={styles.summaryValue}>
                    {position
                      ? formatPerpsProPrice(
                          position.entryPrice,
                          editor.market.pxDecimals,
                        )
                      : '--'}
                  </Text>
                </View>
                <PerpsProOpenOrderEditDirection
                  order={editor.order}
                  style={styles.direction}
                />
                <View style={styles.form}>
                  <PerpsProOpenOrderEditInput
                    accessibilityLabel={t(
                      'page.perps.pro.openOrders.triggerPrice',
                    )}
                    currentValue={`Current ${formatPerpsProPrice(
                      initialTrigger,
                      editor.market.pxDecimals,
                    )}`}
                    label={t('page.perps.pro.openOrders.triggerPrice')}
                    maxDecimals={getPerpsProPriceInputMaxDecimals(
                      editor.market.szDecimals,
                    )}
                    onChangeText={setTriggerPrice}
                    priceSzDecimals={editor.market.szDecimals}
                    testID="perps-pro-conditional-order-edit-trigger"
                    unit={editor.market.quoteAsset}
                    value={triggerPrice}
                  />
                  <View style={styles.executionRow}>
                    <View style={styles.executionPrice}>
                      {isTriggerLimit ? (
                        <PerpsProOpenOrderEditInput
                          accessibilityLabel={t(
                            'page.perps.pro.openOrders.limitPrice',
                          )}
                          currentValue={`Current ${formatPerpsProPrice(
                            initialLimit,
                            editor.market.pxDecimals,
                          )}`}
                          label={t('page.perps.pro.openOrders.limitPrice')}
                          maxDecimals={getPerpsProPriceInputMaxDecimals(
                            editor.market.szDecimals,
                          )}
                          onChangeText={setLimitPrice}
                          priceSzDecimals={editor.market.szDecimals}
                          testID="perps-pro-conditional-order-edit-limit"
                          unit={editor.market.quoteAsset}
                          value={limitPrice}
                        />
                      ) : (
                        <PerpsProOpenOrderEditInput
                          accessibilityLabel={t(
                            'page.perps.pro.openOrders.price',
                          )}
                          disabled
                          maxDecimals={0}
                          onChangeText={() => undefined}
                          testID="perps-pro-conditional-order-edit-market"
                          value={t('page.perps.pro.openOrders.marketPrice')}
                        />
                      )}
                    </View>
                    <View style={styles.executionType}>
                      <Text style={styles.executionTypeText}>
                        {t(
                          isTriggerLimit
                            ? 'page.perps.pro.trade.limit'
                            : 'page.perps.pro.trade.market',
                        )}
                      </Text>
                    </View>
                  </View>
                  <View style={styles.amountGroup}>
                    <PerpsProOpenOrderEditInput
                      accessibilityLabel={t('page.perps.pro.openOrders.amount')}
                      label={t('page.perps.pro.openOrders.amount')}
                      maxDecimals={getPerpsProAmountInputDecimals({
                        amountUnit: editor.amountUnit,
                        szDecimals: editor.market.szDecimals,
                      })}
                      onChangeText={value => {
                        setAmountSource('manual');
                        setManualAmount(value);
                      }}
                      onFocus={beginManualAmount}
                      testID="perps-pro-conditional-order-edit-amount"
                      unit={displayUnit}
                      value={amountValue}
                    />
                    <View style={styles.slider}>
                      <PerpsProSlider
                        appearance="order-dialog"
                        dimWhenDisabled={false}
                        disabled={interactionLocked || !sliderSizeBasis}
                        maximumValue={100}
                        minimumValue={0}
                        onSlidingComplete={sliderHaptics.onSlidingComplete}
                        onSlidingStart={value => {
                          Keyboard.dismiss();
                          sliderHaptics.onSlidingStart(value);
                        }}
                        onValueChange={value => {
                          const rounded = Math.round(value);
                          sliderHaptics.onValueChange(rounded);
                          setAmountSource('slider');
                          setPercent(rounded);
                        }}
                        pointCount={5}
                        step={1}
                        tone="neutral"
                        value={activePercent}
                      />
                    </View>
                  </View>
                </View>
                <View style={styles.summary}>
                  <View style={styles.summaryRow}>
                    <Text style={styles.summaryLabel}>
                      {t('page.perps.pro.openOrders.positionAmount')}
                    </Text>
                    <Text style={styles.summaryValue}>
                      {positionDisplayAmount
                        ? formatPerpsProDecimal(
                            positionDisplayAmount,
                            displayDecimals,
                          )
                        : '--'}
                      {positionDisplayAmount ? ` ${displayUnit}` : ''}
                    </Text>
                  </View>
                  <View style={styles.summaryRow}>
                    <PerpsProDottedUnderlineText
                      accessibilityLabel={t(
                        'page.perps.pro.openOrders.estimatedPnl',
                      )}
                      onPress={() => openFieldExplanation('estimatedPnl')}
                      style={styles.summaryLabel}>
                      {t('page.perps.pro.openOrders.estimatedPnl')}
                    </PerpsProDottedUnderlineText>
                    <Text
                      style={
                        pnl.gt(0)
                          ? styles.positiveValue
                          : pnl.lt(0)
                          ? styles.negativeValue
                          : styles.summaryValue
                      }>
                      {estimatedPnl
                        ? `${formatPerpsProSignedDecimal(estimatedPnl, 2)} ${
                            editor.market.quoteAsset
                          }`
                        : '--'}
                    </Text>
                  </View>
                </View>
              </View>
              <View
                style={styles.footer}
                testID="perps-pro-conditional-order-edit-footer">
                <Button
                  buttonStyle={[
                    styles.button,
                    (!canReview || interactionLocked) && styles.buttonDisabled,
                  ]}
                  disabledTitleStyle={styles.buttonDisabledTitle}
                  disabled={!canReview || interactionLocked}
                  height={BOTTOM_BUTTON_SINGLE_HEIGHT}
                  onPress={() =>
                    dismissKeyboardThen(() => {
                      if (!baseSize) {
                        return;
                      }
                      onReview({
                        baseSize,
                        limitPrice: isTriggerLimit ? limitPrice : null,
                        triggerPrice,
                      });
                    })
                  }
                  testID="perps-pro-conditional-order-edit-confirm"
                  title={t('global.confirm')}
                  titleStyle={styles.buttonTitle}
                  type="primary"
                />
              </View>
            </AutoLockView>
          </SheetContent>
        </PerpsProKeyboardSheetContext.Provider>
      </AppBottomSheetModal>
    );
  },
);

PerpsProConditionalOrderEditSheet.displayName =
  'PerpsProConditionalOrderEditSheet';

const getStyle = createGetStylesTurbo(
  ({ colorsTurbo, isLight, safeAreaInsets }) => ({
    ...getPerpsProDialogStyles(colorsTurbo, safeAreaInsets.bottom, isLight),
    container: {
      height:
        CONTENT_HEIGHT +
        getBottomButtonBottomOffset(safeAreaInsets.bottom) -
        BOTTOM_BUTTON_BOTTOM_OFFSET,
      paddingHorizontal: 16,
      paddingTop: 8,
      position: 'relative',
    },
    // Figma 86609:346291: 30pt summary rows, 12pt insets and 8pt card padding.
    entryRow: {
      ...getPerpsProListRowStyles(colorsTurbo).listRow,
      paddingHorizontal: 12,
    },
    card: {
      backgroundColor: resolvePerpsProDialogCardBackground(
        colorsTurbo,
        isLight,
      ),
      borderRadius: 12,
      borderCurve: 'continuous',
      paddingVertical: 8,
      marginTop: 24,
    },
    direction: { paddingHorizontal: 12, paddingVertical: 6 },
    form: { gap: 20, marginTop: 20, paddingHorizontal: 12 },
    executionRow: { flexDirection: 'row', gap: 8 },
    executionPrice: { flex: 1, minWidth: 0 },
    executionType: {
      width: 100,
      height: PERPS_PRO_DIALOG_FIELD.height,
      borderRadius: PERPS_PRO_DIALOG_FIELD_RADIUS,
      borderCurve: 'continuous',
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: resolvePerpsProDialogFieldBackground(
        colorsTurbo,
        isLight,
      ),
    },
    executionTypeText: {
      color: colorsTurbo['neutral-secondary'],
      fontFamily: 'SF Pro Rounded',
      fontSize: 14,
      fontWeight: '500',
      lineHeight: 18,
    },
    amountGroup: { gap: 10 },
    // Keeps the 329pt order-dialog rail of Figma 86609:346330.
    slider: { paddingHorizontal: 4 },
    summary: { marginTop: 8, paddingHorizontal: 12 },
    summaryRow: getPerpsProListRowStyles(colorsTurbo).listRow,
    summaryLabel: getPerpsProListRowStyles(colorsTurbo).listLabel,
    summaryValue: {
      ...PERPS_PRO_NUMBER_STYLE,
      ...getPerpsProListRowStyles(colorsTurbo).listValue,
      maxWidth: '64%',
      textAlign: 'right',
    },
    positiveValue: {
      ...PERPS_PRO_NUMBER_STYLE,
      ...getPerpsProListRowStyles(colorsTurbo).listValue,
      color: colorsTurbo['green-default'],
    },
    negativeValue: {
      ...PERPS_PRO_NUMBER_STYLE,
      ...getPerpsProListRowStyles(colorsTurbo).listValue,
      color: colorsTurbo['red-default'],
    },
    footer: {
      left: 20,
      position: 'absolute',
      right: 20,
      top: 492,
    },
  }),
);
