import { PERPS_PRO_NUMBER_STYLE } from '../common/perpsProNumberText';
import RcIconAvailableAdd from '@/assets2024/icons/perps/PerpsProAvailableAdd.svg';
import RcIconAvailableSwap from '@/assets2024/icons/perps/PerpsProAvailableSwap.svg';
import { PERPS_MINI_USD_VALUE } from '@/constant/perps';
import { Text, type TextInput } from '@/components/Typography';
import { useTheme2024 } from '@/hooks/theme';
import { createGetStyles2024 } from '@/utils/styles';
import React, {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';
import { Pressable, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import type { PerpsProBboStrategy } from '../../model/bbo';
import type { PerpsProColumnLayout } from '../../model/layout';
import {
  getPerpsProPriceInputMaxDecimals,
  resolvePerpsProMinimumOrderAmount,
  sanitizePerpsProPriceEditingInput,
  sanitizePerpsProPriceInput,
  type PerpsProTradeTif,
} from '../../model/trade';
import { PERPS_PRO_TWAP_MIN_NOTIONAL } from '../../model/twapOrder';
import { getPerpsProTradeDisplayReferencePrice } from '../../model/tradeProjection';
import type { PerpsProTradeController } from '../../scene/usePerpsProTrade';
import { formatPerpsProDecimal } from '../../utils/format';
import { PerpsProSelectCaret } from '../common/PerpsProSelectCaret';
import { usePerpsProDismissKeyboard } from '../common/usePerpsProDismissKeyboard';
import { PerpsProLeverageSheet } from '../positions/PerpsProLeverageSheet';
import { PerpsProBboSheet } from './PerpsProBboSheet';
import { PerpsProMarginModeSheet } from './PerpsProMarginModeSheet';
import { PerpsProOrderTypeSheet } from './PerpsProOrderTypeSheet';
import { PerpsProTradeAmountField } from './PerpsProTradeAmountField';
import { PerpsProTradeAmountSlider } from './PerpsProTradeAmountSlider';
import { PerpsProTradeBboField } from './PerpsProTradeBboField';
import { PerpsProTradePriceField } from './PerpsProTradePriceField';
import { PerpsProTifSheet } from './PerpsProTifSheet';
import { PerpsProScaleOrderFields } from './PerpsProScaleOrderFields';
import { PerpsProScaleDistributionSheet } from './PerpsProScaleDistributionSheet';
import { PerpsProTpSlFields } from './PerpsProTpSlFields';
import {
  PerpsProTradeButton,
  PerpsProTradeCheckbox,
  PerpsProTradeSelect,
  PerpsProTradeSummaryRow,
} from './PerpsProTradePrimitives';

import { PerpsProTwapFields, PerpsProTwapHint } from './PerpsProTwapFields';
import { PerpsProTwapDurationSheet } from './PerpsProTwapDurationSheet';

type Sheet =
  | 'bbo'
  | 'leverage'
  | 'margin'
  | 'orderType'
  | 'tif'
  | 'duration'
  | 'distribution'
  | null;

const bboLabels: Record<PerpsProBboStrategy, string> = {
  cp1: 'Counterparty 1',
  cp5: 'Counterparty 5',
  q1: 'Queue 1',
  q5: 'Queue 5',
};
const bboOptions = (Object.keys(bboLabels) as PerpsProBboStrategy[]).map(
  value => ({ label: bboLabels[value], value }),
);
const tifLabels: Record<PerpsProTradeTif, string> = {
  Alo: 'ALO',
  Gtc: 'GTC',
  Ioc: 'IOC',
};

type PerpsProTradeFormProps = {
  columnLayout?: PerpsProColumnLayout;
  addFundsMode?: 'deposit' | 'swap';
  configurationReady?: boolean;
  controller: PerpsProTradeController;
  onAddFunds: () => void;
};

const PerpsProTradeFormComponent: React.FC<PerpsProTradeFormProps> = ({
  columnLayout,
  addFundsMode = 'deposit',
  configurationReady = true,
  controller,
  onAddFunds,
}) => {
  const { colors2024, styles } = useTheme2024({ getStyle });
  const { t } = useTranslation();
  const [sheet, setSheet] = useState<Sheet>(null);
  const amountInputRef = useRef<TextInput>(null);
  const triggerPriceInputRef = useRef<TextInput>(null);
  const requestReviewRef = useRef(controller.requestReview);
  requestReviewRef.current = controller.requestReview;
  const dismissKeyboardThen = usePerpsProDismissKeyboard();
  const openSheet = useCallback(
    (nextSheet: Exclude<Sheet, null>) =>
      dismissKeyboardThen(() => setSheet(nextSheet)),
    [dismissKeyboardThen],
  );
  useEffect(() => {
    if (!configurationReady) {
      setSheet(null);
    }
  }, [configurationReady]);
  const { form, market } = controller;
  const canEditOrder =
    configurationReady || (form.orderType === 'scale' && !!market);
  const closeSheet = useCallback(() => setSheet(null), []);
  const visibleSheets = {
    duration: sheet === 'duration' && form.orderType === 'twap',
    orderType: !!market && sheet === 'orderType',
    distribution: canEditOrder && sheet === 'distribution',
    margin: configurationReady && sheet === 'margin',
    tif: canEditOrder && sheet === 'tif',
    bbo: configurationReady && sheet === 'bbo',
    leverage: configurationReady && sheet === 'leverage',
  };
  // Mount in the opening render. Keep each committed sheet in its original
  // slot afterwards so it can finish dismissing and safely reopen.
  const retainedSheets = useRef<Partial<typeof visibleSheets>>({});
  const visibleSheet = sheet && visibleSheets[sheet] ? sheet : null;
  useLayoutEffect(() => {
    if (visibleSheet) {
      retainedSheets.current[visibleSheet] = true;
    }
  }, [visibleSheet]);
  const shouldMountSheet = (name: NonNullable<Sheet>) =>
    visibleSheets[name] || retainedSheets.current[name];

  const priceSzDecimals = market?.marketData.szDecimals ?? 0;
  const priceInputMaxDecimals =
    getPerpsProPriceInputMaxDecimals(priceSzDecimals);
  const normalizePriceEditingInput = useCallback(
    (value: string) =>
      sanitizePerpsProPriceEditingInput(value, priceSzDecimals),
    [priceSzDecimals],
  );
  const canonicalizePriceInput = useCallback(
    (value: string) => sanitizePerpsProPriceInput(value, priceSzDecimals),
    [priceSzDecimals],
  );
  const getMinimumAmount = useCallback(
    (includeBaseConversion = false) => {
      if ((form.reduceOnly && form.orderType !== 'twap') || !market) {
        return null;
      }
      const minimum = resolvePerpsProMinimumOrderAmount({
        minimumQuoteAmount:
          form.orderType === 'twap'
            ? PERPS_PRO_TWAP_MIN_NOTIONAL
            : PERPS_MINI_USD_VALUE,
        price:
          getPerpsProTradeDisplayReferencePrice({
            form,
            marketPrice:
              form.orderType === 'twap'
                ? market.marketData.midPx || ''
                : market.marketData.midPx || market.marketData.markPx || '',
          }) || '',
        szDecimals: market.marketData.szDecimals,
      });
      if (!minimum) {
        return null;
      }
      return form.amountUnit === 'base'
        ? `${minimum.minimumBaseSize} ${market.displayBase}`
        : `${minimum.displayQuoteAmount} ${market.quoteAsset}${
            includeBaseConversion
              ? ` ≈ ${minimum.minimumBaseSize} ${market.displayBase}`
              : ''
          }`;
    },
    [form, market],
  );
  const getKeyboardMinimum = useCallback(
    () => getMinimumAmount(),
    [getMinimumAmount],
  );
  const showTwapMinimum =
    form.orderType === 'twap' &&
    (!!form.amount || controller.percentage > 0) &&
    controller.getTwapValidation('buy').amountError === 'amountTooSmall';
  const quoteAsset = market?.quoteAsset ?? '-';
  const amountLabel = `${t('page.perps.pro.trade.amount')}(${
    controller.amountUnitLabel
  })`;
  const orderTypeLabel = t(`page.perps.pro.trade.${form.orderType}`);
  const marginLabel = !configurationReady
    ? '--'
    : controller.marginMode === 'cross'
    ? t('page.perps.pro.positions.cross')
    : t('page.perps.pro.trade.isolated');
  const requestOrder = useCallback(
    (side: 'buy' | 'sell') => {
      const triggerPrice = Number(controller.form.triggerPrice);
      if (
        controller.form.orderType === 'conditional' &&
        (!Number.isFinite(triggerPrice) || triggerPrice <= 0)
      ) {
        triggerPriceInputRef.current?.focus();
        return;
      }
      const manualAmount = Number(controller.form.amount);
      if (
        controller.amountSource === 'manual' &&
        (!Number.isFinite(manualAmount) || manualAmount <= 0)
      ) {
        amountInputRef.current?.focus();
        return;
      }
      dismissKeyboardThen(() => requestReviewRef.current(side));
    },
    [controller, dismissKeyboardThen],
  );
  const amountField =
    form.orderType === 'scale' ? null : (
      <PerpsProTradeAmountField
        invalid={showTwapMinimum}
        getKeyboardMinimum={getKeyboardMinimum}
        label={amountLabel}
        maxDecimals={controller.amountDecimals}
        onBlur={controller.endAmountEntry}
        onChangeText={controller.setAmount}
        onFocus={controller.beginAmountEntry}
        onToggleUnit={controller.toggleAmountUnit}
        ref={amountInputRef}
        unit={controller.amountUnitLabel}
        value={form.amount}
      />
    );
  return (
    <View
      pointerEvents={controller.pending ? 'none' : 'auto'}
      style={styles.container}
      testID="perps-pro-trade-form">
      <View style={styles.inputGroup}>
        <View style={styles.doubleRow}>
          <PerpsProTradeSelect
            disabled={!configurationReady}
            label={marginLabel}
            onPress={() => {
              dismissKeyboardThen(() => {
                if (controller.marginModeDisabledReason) {
                  controller.setMarginMode(
                    controller.marginMode === 'cross' ? 'isolated' : 'cross',
                  );
                } else {
                  setSheet('margin');
                }
              });
            }}
            showCaret={false}
            style={styles.flexItem}
            // Locked modes stay pressable so setMarginMode can explain why.
            textStyle={
              controller.marginModeDisabledReason
                ? styles.lockedMarginText
                : undefined
            }
          />
          <PerpsProTradeSelect
            disabled={!configurationReady}
            label={configurationReady ? `${controller.leverage}x` : '--'}
            onPress={() => openSheet('leverage')}
            textStyle={PERPS_PRO_NUMBER_STYLE}
            showCaret={false}
            style={styles.flexItem}
          />
        </View>
        <PerpsProTradeSelect
          disabled={!market}
          label={orderTypeLabel}
          onPress={() => openSheet('orderType')}
        />
      </View>
      <View
        style={styles.inputGroup}
        pointerEvents={canEditOrder ? 'auto' : 'none'}
        accessibilityState={{ disabled: !canEditOrder }}
        testID="perps-pro-trade-inputs">
        {form.orderType === 'scale' ? (
          <PerpsProScaleOrderFields
            amountInputRef={amountInputRef}
            controller={controller}
            onDistributionHelp={() => openSheet('distribution')}
            onTif={() => openSheet('tif')}
          />
        ) : null}
        {form.orderType === 'limit' ? (
          form.bboEnabled ? (
            <PerpsProTradeBboField
              onPressStrategy={() => openSheet('bbo')}
              onPressToggle={controller.disableBbo}
              strategyLabel={
                form.bboStrategy ? bboLabels[form.bboStrategy] : '-'
              }
            />
          ) : (
            <PerpsProTradePriceField
              editable={configurationReady}
              fillRevision={
                controller.priceFillFeedback?.field === 'limitPrice'
                  ? controller.priceFillFeedback.revision
                  : 0
              }
              label={`${t('page.perps.pro.trade.price')}(${quoteAsset})`}
              canonicalizeValueOnBlur={canonicalizePriceInput}
              maxDecimals={priceInputMaxDecimals}
              normalizeValue={normalizePriceEditingInput}
              onChangeText={value => controller.setPrice('limitPrice', value)}
              onPressSuffix={
                form.attachedTpSl.enabled || form.tif !== 'Gtc'
                  ? undefined
                  : () => controller.enableBbo('cp1')
              }
              suffix="BBO"
              value={form.limitPrice}
            />
          )
        ) : null}
        {form.orderType === 'conditional' ? (
          <>
            <PerpsProTradePriceField
              editable={configurationReady}
              fillRevision={
                controller.priceFillFeedback?.field === 'triggerPrice'
                  ? controller.priceFillFeedback.revision
                  : 0
              }
              label={`${t('page.perps.pro.trade.triggerPrice')}(${quoteAsset})`}
              canonicalizeValueOnBlur={canonicalizePriceInput}
              maxDecimals={priceInputMaxDecimals}
              normalizeValue={normalizePriceEditingInput}
              onChangeText={value => controller.setPrice('triggerPrice', value)}
              ref={triggerPriceInputRef}
              value={form.triggerPrice}
            />
            <PerpsProTradePriceField
              editable={
                configurationReady && form.conditionalExecution === 'limit'
              }
              label={
                form.conditionalExecution === 'limit'
                  ? `${t('page.perps.pro.trade.price')}(${quoteAsset})`
                  : t('page.perps.pro.trade.marketPrice')
              }
              canonicalizeValueOnBlur={canonicalizePriceInput}
              maxDecimals={priceInputMaxDecimals}
              normalizeValue={normalizePriceEditingInput}
              onChangeText={value =>
                controller.setPrice('conditionalLimitPrice', value)
              }
              onPressSuffix={() =>
                controller.setConditionalExecution(
                  form.conditionalExecution === 'limit' ? 'market' : 'limit',
                )
              }
              suffix={
                form.conditionalExecution === 'limit'
                  ? t('page.perps.pro.trade.limit')
                  : t('page.perps.pro.trade.market')
              }
              value={
                form.conditionalExecution === 'limit'
                  ? form.conditionalLimitPrice
                  : ''
              }
              displayMarketPrice={form.conditionalExecution === 'market'}
              variant="conditionalExecution"
            />
          </>
        ) : null}
        {amountField ? (
          <>
            {form.orderType === 'twap' ? (
              <View
                collapsable={false}
                pointerEvents="box-none"
                style={styles.amountWithHint}
                testID="perps-pro-twap-amount-anchor">
                {amountField}
                {showTwapMinimum ? (
                  <PerpsProTwapHint columnLayout={columnLayout}>
                    {t('page.perps.pro.twap.minimum', {
                      amount:
                        getMinimumAmount(true) ??
                        `${PERPS_PRO_TWAP_MIN_NOTIONAL} USD`,
                    })}
                  </PerpsProTwapHint>
                ) : null}
              </View>
            ) : (
              amountField
            )}
            {controller.showAmountConversion && controller.resolvedAmount ? (
              <Text style={styles.convertedAmount}>
                ≈{' '}
                {form.amountUnit === 'quote'
                  ? `${formatPerpsProDecimal(
                      controller.resolvedAmount.baseSize,
                      market?.marketData.szDecimals,
                    )} ${market?.displayBase ?? '-'}`
                  : `${formatPerpsProDecimal(
                      controller.resolvedAmount.quoteAmount,
                      2,
                    )} ${quoteAsset}`}
              </Text>
            ) : null}
            <PerpsProTradeAmountSlider
              draggingContainerStyle={
                form.orderType === 'twap'
                  ? styles.twapSliderDragging
                  : undefined
              }
              onChange={
                configurationReady ? controller.setPercentage : undefined
              }
              value={controller.percentage}
            />
          </>
        ) : null}
        {form.orderType === 'twap' ? (
          <PerpsProTwapFields
            controller={controller}
            onSelectTime={() => openSheet('duration')}
          />
        ) : null}
      </View>
      <View
        pointerEvents={canEditOrder ? 'auto' : 'none'}
        style={[
          styles.optionsGroup,
          form.orderType === 'scale' && styles.scaleOptions,
        ]}>
        {form.orderType === 'twap' ? (
          <View style={styles.twapOptions}>
            <PerpsProTradeCheckbox
              checked={form.twapRandomize}
              explanationKey="randomize"
              label={t('page.perps.pro.twap.randomize')}
              onPress={() =>
                controller.patchForm({ twapRandomize: !form.twapRandomize })
              }
            />
            <PerpsProTradeCheckbox
              checked={form.reduceOnly}
              disabled={
                !configurationReady ||
                controller.reduceOnlyAvailability.checkboxDisabled
              }
              explanationKey="reduceOnly"
              label={t('page.perps.pro.trade.reduceOnly')}
              onPress={() =>
                controller.patchForm({ reduceOnly: !form.reduceOnly })
              }
            />
          </View>
        ) : null}
        <PerpsProTradeSummaryRow
          label={t('page.perps.pro.trade.available')}
          onPressValue={configurationReady ? onAddFunds : undefined}
          trailing={
            addFundsMode === 'swap' ? (
              <RcIconAvailableSwap
                color={colors2024['neutral-title-1']}
                height={16}
                testID="perps-pro-trade-available-swap"
                width={16}
              />
            ) : (
              <RcIconAvailableAdd
                color={colors2024['neutral-title-1']}
                height={16}
                width={16}
              />
            )
          }
          value={
            configurationReady
              ? `${formatPerpsProDecimal(
                  controller.availableQuote,
                  2,
                )} ${quoteAsset}`
              : `-- ${quoteAsset}`
          }
          valueTestID="perps-pro-trade-available-deposit"
        />
        {controller.attachedTpSlExecutionEnabled &&
        form.orderType !== 'scale' &&
        form.orderType !== 'twap' ? (
          <PerpsProTpSlFields
            controller={controller.tpSl}
            draft={form.attachedTpSl}
            pxDecimals={market?.marketData.pxDecimals ?? 2}
            quoteAsset={quoteAsset}
            szDecimals={priceSzDecimals}
            slFillRevision={
              controller.priceFillFeedback?.field === 'sl'
                ? controller.priceFillFeedback.revision
                : 0
            }
            tpFillRevision={
              controller.priceFillFeedback?.field === 'tp'
                ? controller.priceFillFeedback.revision
                : 0
            }
          />
        ) : null}
        {form.orderType !== 'twap' ? (
          <View style={styles.optionRow}>
            <PerpsProTradeCheckbox
              checked={form.reduceOnly}
              disabled={
                !configurationReady ||
                controller.reduceOnlyAvailability.checkboxDisabled
              }
              explanationKey="reduceOnly"
              label={t('page.perps.pro.trade.reduceOnly')}
              onPress={() => {
                const reduceOnly = !form.reduceOnly;
                controller.patchForm({
                  attachedTpSl: reduceOnly
                    ? { ...form.attachedTpSl, enabled: false }
                    : form.attachedTpSl,
                  reduceOnly,
                });
              }}
            />
            {form.orderType === 'limit' ? (
              <Pressable
                disabled={!configurationReady}
                onPress={() => openSheet('tif')}
                style={styles.tif}
                testID="perps-pro-trade-tif-trigger">
                <Text style={styles.tifText}>{tifLabels[form.tif]}</Text>
                <PerpsProSelectCaret
                  color={colors2024['neutral-secondary']}
                  testID="perps-pro-trade-tif-caret"
                />
              </Pressable>
            ) : null}
          </View>
        ) : null}
      </View>
      <View style={styles.orderGroups}>
        {(['buy', 'sell'] as const).map(side => {
          const resolvedLiquidationPrice =
            controller.getEstimatedLiquidationPrice(side);
          const liquidationPrice = configurationReady
            ? resolvedLiquidationPrice
            : resolvedLiquidationPrice == null
            ? null
            : '--';
          const sliderAmount = configurationReady
            ? controller.getSliderButtonDisplayAmount(side)
            : null;
          return (
            <View key={side} style={styles.orderGroup}>
              {form.orderType !== 'scale' ? (
                <View style={styles.orderSummary}>
                  {liquidationPrice != null ? (
                    <PerpsProTradeSummaryRow
                      dottedLabel
                      explanationKey="estimatedLiquidationPrice"
                      label={t('page.perps.pro.trade.liquidationPrice')}
                      value={
                        liquidationPrice === '--'
                          ? '--'
                          : `${formatPerpsProDecimal(
                              liquidationPrice,
                              market?.marketData.pxDecimals ?? 2,
                            )} ${quoteAsset}`
                      }
                    />
                  ) : null}
                  <PerpsProTradeSummaryRow
                    label={t('page.perps.pro.trade.max')}
                    value={
                      configurationReady
                        ? `${formatPerpsProDecimal(
                            controller.getMaxDisplayAmount(side),
                            form.amountUnit === 'base'
                              ? market?.marketData.szDecimals
                              : 2,
                          )} ${controller.amountUnitLabel}`
                        : `-- ${controller.amountUnitLabel}`
                    }
                  />
                  <PerpsProTradeSummaryRow
                    dottedLabel
                    explanationKey="cost"
                    label={t('page.perps.pro.trade.cost')}
                    value={
                      configurationReady
                        ? `${formatPerpsProDecimal(
                            controller.getCostDisplayAmount(side),
                            2,
                          )} ${quoteAsset}`
                        : `-- ${quoteAsset}`
                    }
                  />
                </View>
              ) : null}
              <PerpsProTradeButton
                disabled={controller.pending || !canEditOrder}
                label={
                  form.orderType === 'scale'
                    ? t(
                        `page.perps.pro.scaleOrder.${
                          side === 'buy' ? 'previewBuy' : 'previewSell'
                        }`,
                      )
                    : t(
                        `page.perps.pro.trade.${
                          side === 'buy' ? 'buyLong' : 'sellShort'
                        }`,
                      )
                }
                onPress={() => requestOrder(side)}
                side={side}
                subtitle={
                  sliderAmount == null || form.orderType === 'scale'
                    ? undefined
                    : `≈${formatPerpsProDecimal(
                        sliderAmount,
                        form.amountUnit === 'base'
                          ? market?.marketData.szDecimals
                          : 2,
                      )} ${controller.amountUnitLabel}`
                }
              />
            </View>
          );
        })}
      </View>

      {shouldMountSheet('duration') ? (
        <PerpsProTwapDurationSheet
          visible={visibleSheets.duration}
          value={form.twapDuration}
          onClose={closeSheet}
          onConfirm={twapDuration => controller.patchForm({ twapDuration })}
        />
      ) : null}
      {shouldMountSheet('orderType') ? (
        <PerpsProOrderTypeSheet
          onClose={closeSheet}
          onSelect={controller.setOrderType}
          selected={form.orderType}
          visible={visibleSheets.orderType}
        />
      ) : null}
      {shouldMountSheet('distribution') ? (
        <PerpsProScaleDistributionSheet
          visible={visibleSheets.distribution}
          onClose={closeSheet}
        />
      ) : null}
      {shouldMountSheet('margin') ? (
        <PerpsProMarginModeSheet
          disabledValues={
            controller.marginModeDisabledReason
              ? [controller.marginMode === 'cross' ? 'isolated' : 'cross']
              : []
          }
          marketName={market?.displayBase ?? '-'}
          onClose={closeSheet}
          onSelect={controller.setMarginMode}
          pending={controller.leveragePending}
          selected={controller.marginMode}
          visible={visibleSheets.margin}
        />
      ) : null}
      {shouldMountSheet('tif') ? (
        <PerpsProTifSheet
          onClose={closeSheet}
          onSelect={controller.setTif}
          selected={form.tif}
          visible={visibleSheets.tif}
        />
      ) : null}
      {shouldMountSheet('bbo') ? (
        <PerpsProBboSheet
          onClose={closeSheet}
          onSelect={controller.enableBbo}
          options={bboOptions}
          selected={form.bboStrategy}
          visible={visibleSheets.bbo}
        />
      ) : null}
      {shouldMountSheet('leverage') ? (
        <PerpsProLeverageSheet
          currentLeverage={controller.leverage}
          maxLeverage={market?.marketData.maxLeverage ?? 1}
          onClose={closeSheet}
          onConfirm={async value => {
            if (await controller.confirmLeverage(value)) {
              setSheet(null);
            }
          }}
          pending={controller.leveragePending}
          visible={visibleSheets.leverage}
        />
      ) : null}
    </View>
  );
};

export const PerpsProTradeForm = React.memo(PerpsProTradeFormComponent);

PerpsProTradeForm.displayName = 'PerpsProTradeForm';

const getStyle = createGetStyles2024(({ colors2024 }) => ({
  container: { gap: 8, minHeight: 416 },
  inputGroup: { gap: 8 },
  // Changing stacking order mid-edit can detach the focused or touched native view.
  amountWithHint: { zIndex: 1 },
  twapSliderDragging: { zIndex: 2 },
  doubleRow: { flexDirection: 'row', gap: 8 },
  flexItem: { flex: 1, minWidth: 0 },
  lockedMarginText: { color: colors2024['neutral-secondary'] },
  twapOptions: { gap: 8 },
  optionsGroup: { gap: 8, marginTop: 8 },
  scaleOptions: { flexDirection: 'column-reverse', gap: 4 },
  convertedAmount: {
    ...PERPS_PRO_NUMBER_STYLE,
    color: colors2024['neutral-secondary'],
    fontFamily: 'SF Pro Rounded',
    fontSize: 12,
    lineHeight: 16,
    marginTop: -4,
    textAlign: 'center',
  },
  optionRow: {
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  tif: { alignItems: 'center', flexDirection: 'row', gap: 4, height: 18 },
  tifText: {
    color: colors2024['neutral-body'],
    fontFamily: 'SF Pro Rounded',
    fontSize: 12,
    lineHeight: 16,
  },
  orderGroups: { gap: 16, marginTop: 8 },
  orderGroup: { gap: 8 },
  orderSummary: { gap: 4 },
}));
