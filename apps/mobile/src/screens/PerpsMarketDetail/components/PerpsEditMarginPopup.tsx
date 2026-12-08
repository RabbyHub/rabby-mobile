import { AssetAvatar, Tip } from '@/components';
import AutoLockView from '@/components/AutoLockView';
import { AppBottomSheetModal } from '@/components/customized/BottomSheet';
import { Button } from '@/components2024/Button';
import RcIconInfoCC from '@/assets2024/icons/perps/IconInfoCC.svg';
import RcIconTipsLightCC from '@/assets2024/icons/perps/IconTipsLightCC.svg';
import { makeBottomSheetProps } from '@/components/GlobalBottomSheetModal/utils-help';
import BigNumber from 'bignumber.js';
import { useThemeTurbo } from '@/hooks/theme';
import {
  formatPerpsNumber,
  formatPerpsUsdValue,
  formatUsdValue,
  splitNumberByStep,
} from '@/utils/number';
import {
  calLiquidationPrice,
  calTransferMarginRequired,
  formatPerpsPct,
} from '@/utils/perps';
import { createGetStylesTurbo } from '@/utils/styles';
import {
  BottomSheetScrollView,
  BottomSheetTextInput,
  BottomSheetScrollViewMethods,
} from '@gorhom/bottom-sheet';
import { useMemoizedFn, useRequest } from 'ahooks';
import React, { useEffect, useMemo, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import {
  Platform,
  TouchableOpacity,
  useWindowDimensions,
  View,
} from 'react-native';
const isAndroid = Platform.OS === 'android';
import { useUsdInput } from '@/hooks/useUsdInput';
import { PerpsSlider } from './PerpsSlider';
import { toast } from '@/components2024/Toast';
import { IS_IOS } from '@/core/native/utils';
import { AssetPriceInfo } from './PerpsPriceInfo';
import { WsActiveAssetCtx } from '@rabby-wallet/hyperliquid-sdk';
import { MarketData } from '@/hooks/perps/usePerpsStore';
import { calculateDistanceToLiquidation } from '@/screens/Perps/components/PerpsPositionSection/utils';
import { formatPerpsCoin } from '@/utils/perps';
import { Text } from '@/components/Typography';
import {
  BOTTOM_BUTTON_SINGLE_HEIGHT,
  BOTTOM_BUTTON_TITLE_STYLE,
  BOTTOM_BUTTON_TOP_OFFSET,
  getBottomButtonBottomOffset,
} from '@/constant/layout';

export const PerpsEditMarginPopup: React.FC<{
  visible: boolean;
  direction: 'Long' | 'Short';
  coin: string;
  coinLogo?: string;
  markPrice: number;
  entryPrice: number;
  leverage: number;
  leverageMax: number;
  pxDecimals: number;
  szDecimals: number;
  availableBalance: number;
  liquidationPx: number;
  positionSize: number;
  marginUsed: number;
  pnlPercent: number;
  pnl: number;
  marginMode: 'cross' | 'isolated';
  activeAssetCtx: WsActiveAssetCtx['ctx'] | null;
  currentAssetCtx: MarketData | null;
  handlePressRiskTag: () => void;
  onCancel: () => void;
  onConfirm: (action: 'add' | 'reduce', margin: number) => Promise<void>;
}> = ({
  visible,
  direction,
  coin,
  coinLogo,
  markPrice,
  leverage,
  leverageMax,
  pxDecimals,
  entryPrice,
  szDecimals,
  availableBalance,
  onCancel,
  onConfirm,
  liquidationPx,
  positionSize,
  marginUsed,
  marginMode,
  activeAssetCtx,
  currentAssetCtx,
  pnlPercent,
  pnl,
  handlePressRiskTag,
}) => {
  const modalRef = useRef<AppBottomSheetModal>(null);
  const scrollViewRef = useRef<BottomSheetScrollViewMethods>(null);

  const { styles, colorsTurbo } = useThemeTurbo({
    getStyle: getStyle,
  });

  const { t } = useTranslation();
  const bottomSheetProps = useMemo(
    () =>
      makeBottomSheetProps({ colors: colorsTurbo, linearGradientType: 'bg1' }),
    [colorsTurbo],
  );

  const {
    value: margin,
    displayedValue,
    onChangeText: setMargin,
  } = useUsdInput();

  const marginNormalized = useMemo(() => {
    const newMargin = margin.startsWith('$') ? margin.slice(1) : margin;
    return Number(newMargin);
  }, [margin]);

  const noChangeMargin = useMemo(() => {
    return marginNormalized.toFixed(2) === marginUsed.toFixed(2);
  }, [marginNormalized, marginUsed]);

  // 计算预估清算价格
  const estimatedLiquidationPrice = React.useMemo(() => {
    if (!margin || margin === '0' || noChangeMargin) {
      return '';
    }
    const marginNormalized = margin.startsWith('$') ? margin.slice(1) : margin;
    const newMargin = Number(marginNormalized);
    const nationalValue = Number(positionSize) * Number(markPrice);
    return calLiquidationPrice(
      markPrice,
      newMargin,
      direction,
      Number(positionSize),
      nationalValue,
      leverageMax,
    ).toFixed(pxDecimals);
  }, [
    markPrice,
    leverageMax,
    margin,
    direction,
    positionSize,
    pxDecimals,
    noChangeMargin,
  ]);

  const minMargin = useMemo(() => {
    const requiredMargin = calTransferMarginRequired(
      markPrice,
      positionSize,
      leverage,
    );
    return new BigNumber(Math.min(requiredMargin + 0.1, marginUsed))
      .decimalPlaces(2, BigNumber.ROUND_UP)
      .toNumber();
  }, [markPrice, positionSize, leverage, marginUsed]);

  const maxMargin = useMemo(() => {
    const noHaveBalance = availableBalance < 0.01;
    const max = noHaveBalance ? marginUsed : availableBalance + marginUsed;
    return new BigNumber(max).decimalPlaces(2, BigNumber.ROUND_DOWN).toNumber();
  }, [availableBalance, marginUsed]);

  const availableToReduce = useMemo(() => {
    // transfer_margin_required = max(initial_margin_required, 0.1 * total_position_value)
    const transferMarginRequired = calTransferMarginRequired(
      markPrice,
      positionSize,
      leverage,
    );
    return Math.max(marginUsed - transferMarginRequired, 0);
  }, [markPrice, positionSize, leverage, marginUsed]);

  // 验证 margin 输入
  const marginValidation = React.useMemo(() => {
    const marginValue = Number(margin) || 0;

    if (marginValue === 0) {
      return { isValid: false, error: null };
    }

    if (Number.isNaN(+marginValue)) {
      return {
        isValid: false,
        error: 'invalid_number',
        errorMessage: t(
          'page.perpsDetail.PerpsOpenPositionPopup.invalidNumber',
        ),
      };
    }

    if (marginValue < minMargin) {
      return {
        isValid: false,
        error: 'invalid_margin',
        errorMessage: t('page.perpsDetail.PerpsOpenPositionPopup.minMargin', {
          amount: `$${minMargin}`,
        }),
      };
    }

    if (marginValue > maxMargin) {
      return {
        isValid: false,
        error: 'invalid_margin',
        errorMessage: t('page.perpsDetail.PerpsOpenPositionPopup.maxMargin', {
          amount: `$${maxMargin}`,
        }),
      };
    }

    return { isValid: true, error: null };
  }, [margin, t, minMargin, maxMargin]);

  React.useEffect(() => {
    if (visible) {
      setMargin(marginUsed.toFixed(2));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible]);

  const canReduce = useMemo(() => {
    return availableToReduce > 0.01;
  }, [availableToReduce]);

  // Handle slider change
  const handleSliderChange = useMemoizedFn((value: number) => {
    setMargin(value.toFixed(2));
  });

  // Handle input focus - scroll to bottom
  const handleInputFocus = useMemoizedFn(() => {
    if (IS_IOS) {
      setTimeout(
        () => scrollViewRef.current?.scrollToEnd({ animated: false }),
        350,
      );
    } else {
      setTimeout(
        () => scrollViewRef.current?.scrollToEnd({ animated: true }),
        200,
      );
    }
  });

  const { height } = useWindowDimensions();
  const maxHeight = useMemo(() => {
    return Math.min(height - 100, 610);
  }, [height]);

  useEffect(() => {
    if (visible) {
      modalRef.current?.present();
    } else {
      modalRef.current?.close();
    }
  }, [visible]);

  const {
    runAsync: handleConfirm,
    cancel,
    loading,
  } = useRequest(
    async () => {
      const action = Number(margin) > marginUsed ? 'add' : 'reduce';
      const marginDiff = Math.abs(Number(margin) - marginUsed);
      await onConfirm(action, marginDiff);
    },
    {
      manual: true,
      onError(error: any) {
        console.error('Failed to update margin:', error);
        toast.error(error?.message || 'Failed to update margin');
      },
      onSuccess() {
        onCancel();
      },
    },
  );

  const displayName = currentAssetCtx?.displayName || coin;
  const quoteAsset = currentAssetCtx?.quoteAsset || 'USDC';

  return (
    <>
      <AppBottomSheetModal
        ref={modalRef}
        {...bottomSheetProps}
        onDismiss={onCancel}
        snapPoints={[maxHeight]}
        keyboardBehavior="interactive"
        keyboardBlurBehavior="restore">
        <AutoLockView style={[styles.container]}>
          <BottomSheetScrollView
            ref={scrollViewRef}
            contentContainerStyle={styles.scrollViewContent}>
            <View>
              <Text style={styles.title}>
                {t('page.perpsDetail.PerpsEditMarginPopup.title')}
              </Text>
            </View>
            <View>
              <AssetPriceInfo
                displayName={formatPerpsCoin(displayName)}
                quoteAsset={quoteAsset}
                activeAssetCtx={activeAssetCtx}
                currentAssetCtx={currentAssetCtx}
              />
            </View>
            <View style={styles.card}>
              <View style={styles.leftSection}>
                <View style={styles.coinInfoRow}>
                  <AssetAvatar logo={coinLogo} size={28} />
                  <Text style={styles.coinName}>
                    {formatPerpsCoin(displayName)}
                    <Text style={styles.quote}>{`/${
                      currentAssetCtx?.quoteAsset || 'USDC'
                    }`}</Text>
                  </Text>
                </View>
                <View style={styles.tagRow}>
                  <View
                    style={[
                      styles.leverageTag,
                      {
                        backgroundColor:
                          direction === 'Long'
                            ? colorsTurbo['green-light-1']
                            : colorsTurbo['red-light-1'],
                      },
                    ]}>
                    <Text
                      style={[
                        styles.leverageText,
                        direction === 'Long'
                          ? styles.longText
                          : styles.shortText,
                      ]}>
                      {direction} {`${leverage}x`}
                    </Text>
                  </View>
                  <View style={styles.crossTag}>
                    <Text style={styles.crossText}>
                      {marginMode === 'cross'
                        ? t('page.perpsDetail.PerpsPosition.cross')
                        : t('page.perpsDetail.PerpsPosition.isolated')}
                    </Text>
                  </View>
                </View>
              </View>
              <View style={styles.rightSection}>
                <Text style={styles.priceText}>
                  {formatUsdValue(Number(marginUsed))}
                </Text>
                <Text
                  style={[
                    styles.pnlText,
                    pnl >= 0 ? styles.pnlTextUp : styles.pnlTextDown,
                  ]}>
                  {pnl >= 0 ? '+' : '-'}${Math.abs(pnl || 0).toFixed(2)}
                </Text>
              </View>
            </View>

            {/* Margin Section */}
            <View style={styles.marginSection}>
              <View style={styles.marginQuoteLabel}>
                <Text style={styles.marginLabel}>
                  {t('page.perpsDetail.PerpsOpenPositionPopup.margin')}
                </Text>
                <Text style={styles.marginQuoteLabelText}>({quoteAsset})</Text>
              </View>

              <View style={styles.marginInputWrapper}>
                <TouchableOpacity
                  onPress={() => setMargin(minMargin.toString())}
                  style={styles.marginBtn}>
                  <Text style={styles.marginBtnText}>Min</Text>
                </TouchableOpacity>
                <BottomSheetTextInput
                  keyboardType="numeric"
                  style={[
                    styles.input,
                    !marginValidation.isValid && Number(margin) > 0
                      ? styles.inputError
                      : null,
                  ]}
                  placeholder={`$${marginUsed.toFixed(2)}`}
                  placeholderTextColor={colorsTurbo['neutral-info']}
                  value={Number(margin) > 0 ? displayedValue : ''}
                  onChangeText={setMargin}
                  onFocus={handleInputFocus}
                />
                <TouchableOpacity
                  onPress={() => setMargin(maxMargin.toString())}
                  style={styles.marginBtn}>
                  <Text style={styles.marginBtnText}>MAX</Text>
                </TouchableOpacity>
              </View>

              <View style={styles.marginAvailableWrapper}>
                <Text style={styles.marginAvailable}>
                  {formatPerpsNumber(
                    minMargin,
                    2,
                    undefined,
                    BigNumber.ROUND_DOWN,
                  )}
                </Text>
                <View style={styles.errorMsgContainer}>
                  {marginValidation.error ? (
                    <Text style={styles.errorMsg}>
                      {marginValidation.errorMessage}
                    </Text>
                  ) : null}
                </View>
                <Text style={styles.marginAvailable}>
                  {formatPerpsNumber(
                    maxMargin,
                    2,
                    undefined,
                    BigNumber.ROUND_DOWN,
                  )}
                </Text>
              </View>
              {/*
              {marginValidation.error ? (
                <View style={styles.marginAvailableWrapper}>
                  <Text style={styles.errorMsg}>
                    {marginValidation.errorMessage}
                  </Text>
                </View>
              ) : (
                <View style={styles.marginAvailableWrapper}>
                  {action === 'add' ? (
                    <Text style={styles.marginAvailable}>
                      {t('page.perpsDetail.PerpsEditMarginPopup.perpsBalance')}
                      {': '}
                      {formatPerpsUsdValue(
                        availableBalance,
                        BigNumber.ROUND_DOWN,
                      )}
                    </Text>
                  ) : (
                    <Text style={styles.marginAvailable}>
                      {t('page.perpsDetail.PerpsEditMarginPopup.available')}
                      {': '}
                      {formatPerpsUsdValue(
                        availableToReduce,
                        BigNumber.ROUND_DOWN,
                      )}
                    </Text>
                  )}
                </View>
              )} */}
              <PerpsSlider
                disabled={maxMargin <= minMargin}
                maxValue={maxMargin}
                step={0.01}
                minValue={Number(minMargin)}
                value={marginNormalized}
                onValueChange={handleSliderChange}
                showPercentage={false}
              />
            </View>
            <View style={styles.priceContainer}>
              <View style={styles.liqPriceRow}>
                <Text style={styles.liqPrice}>
                  {t('page.perpsDetail.PerpsEditMarginPopup.liqPrice')}
                </Text>
                <View style={styles.rowItem}>
                  <Text style={styles.liqPriceAmount}>
                    {`$${splitNumberByStep(Number(liquidationPx))}`}
                  </Text>
                  {margin && estimatedLiquidationPrice && (
                    <Text style={styles.liqPriceAmount}>
                      {`→ $${splitNumberByStep(
                        Number(estimatedLiquidationPrice),
                      )}`}
                    </Text>
                  )}
                </View>
              </View>
              <View style={styles.liqPriceRow}>
                <TouchableOpacity
                  style={styles.rowItem}
                  onPress={() => {
                    handlePressRiskTag?.();
                  }}>
                  <Text style={styles.liqPrice}>
                    {t('page.perpsDetail.PerpsEditMarginPopup.liqDistance')}
                  </Text>
                  <RcIconInfoCC
                    width={15}
                    height={15}
                    color={colorsTurbo['neutral-info']}
                  />
                </TouchableOpacity>
                <View style={styles.rowItem}>
                  <RcIconTipsLightCC
                    width={20}
                    height={20}
                    color={colorsTurbo['neutral-info']}
                  />
                  <Text style={styles.liqPriceAmount}>
                    {formatPerpsPct(
                      calculateDistanceToLiquidation(liquidationPx, markPrice),
                    )}
                  </Text>
                  {margin && estimatedLiquidationPrice && (
                    <Text style={styles.liqPriceAmount}>
                      {`→ ${formatPerpsPct(
                        calculateDistanceToLiquidation(
                          estimatedLiquidationPrice,
                          markPrice,
                        ),
                      )}`}
                    </Text>
                  )}
                </View>
              </View>
            </View>
          </BottomSheetScrollView>
          <View style={styles.footer}>
            <Button
              type="hyperliquid"
              title={t('global.confirm')}
              height={BOTTOM_BUTTON_SINGLE_HEIGHT}
              titleStyle={BOTTOM_BUTTON_TITLE_STYLE}
              loading={loading}
              disabled={!marginValidation.isValid || noChangeMargin}
              onPress={handleConfirm}
            />
          </View>
        </AutoLockView>
      </AppBottomSheetModal>
    </>
  );
};

const getStyle = createGetStylesTurbo(ctx => {
  const { colorsTurbo, isLight, safeAreaInsets } = ctx;
  return {
    container: {
      height: '100%',
      // paddingBottom: 56,
      // minHeight: 544,
    },
    scrollViewContent: {
      paddingHorizontal: 20,
    },
    formItem: {
      paddingHorizontal: 16,
      paddingVertical: 18,
      borderRadius: 16,
      borderCurve: 'continuous',
      backgroundColor: isLight
        ? colorsTurbo['neutral-bg-1']
        : colorsTurbo['neutral-bg-2'],
      minHeight: 156,

      display: 'flex',
      flexDirection: 'column',
      alignItems: 'center',
      gap: 5,

      marginBottom: 18,
    },
    formItemLabel: {
      fontSize: 16,
      lineHeight: 20,
      fontWeight: '700',
      color: colorsTurbo['neutral-title-1'],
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
      flex: 1,
      alignItems: 'center',
    },
    errorMsg: {
      fontFamily: 'SF Pro Rounded',
      fontSize: 14,
      fontWeight: '500',
      color: colorsTurbo['red-default'],
    },
    marginInputWrapper: {
      display: 'flex',
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
      marginBottom: -4,
    },
    input: {
      // fontFamily: 'SF Pro Rounded',
      fontSize: 36,
      paddingVertical: 0,
      // Android applies lineHeight as a text span narrower than the 36/900
      // glyph box, so each controlled slider update re-centers the digits.
      // Keep natural metrics in a fixed 42 box there, as Perps Pro does.
      ...(isAndroid
        ? {
            height: 42,
            includeFontPadding: false,
            textAlignVertical: 'center',
          }
        : { lineHeight: 42 }),
      fontWeight: '800',
      fontVariant: ['tabular-nums'],
      color: colorsTurbo['neutral-title-1'],
      flex: 1,
      textAlign: 'center',
      ...(!isAndroid && {
        fontFamily: 'SF Pro Rounded', // avoid some android phone show number not in center
      }),
      minWidth: 80,
    },
    inputError: {
      color: colorsTurbo['red-default'],
    },
    title: {
      fontFamily: 'SF Pro Rounded',
      fontSize: 20,
      lineHeight: 24,
      fontWeight: '800',
      color: colorsTurbo['neutral-title-1'],
      marginBottom: 6,
      textAlign: 'center',
    },
    currentPriceTitle: {
      fontFamily: 'SF Pro Rounded',
      fontSize: 14,
      lineHeight: 18,
      fontWeight: '500',
      color: colorsTurbo['neutral-secondary'],
      marginBottom: 16,
      textAlign: 'center',
    },
    content: {
      flex: 1,
      display: 'flex',
      flexDirection: 'column',
      gap: 4,
    },
    footer: {
      backgroundColor: colorsTurbo['neutral-bg-1'],
      paddingTop: BOTTOM_BUTTON_TOP_OFFSET,
      paddingHorizontal: 16,
      paddingBottom: getBottomButtonBottomOffset(safeAreaInsets.bottom),
    },
    liqPrice: {
      fontFamily: 'SF Pro Rounded',
      fontSize: 14,
      lineHeight: 18,
      fontWeight: '500',
      color: colorsTurbo['neutral-secondary'],
    },
    liqPriceAmount: {
      fontFamily: 'SF Pro Rounded',
      fontSize: 16,
      lineHeight: 20,
      fontWeight: '700',
      color: colorsTurbo['neutral-title-1'],
    },
    priceContainer: {
      paddingHorizontal: 16,
      borderWidth: 1,
      borderColor: colorsTurbo['neutral-line'],
      borderRadius: 16,
      borderCurve: 'continuous',
      marginBottom: 8,
    },
    liqPriceRow: {
      display: 'flex',
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
      paddingVertical: 16,
      justifyContent: 'space-between',
    },
    rowItem: {
      display: 'flex',
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
    },
    row: {
      display: 'flex',
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
    },
    name: {
      fontFamily: 'SF Pro Rounded',
      fontSize: 16,
      lineHeight: 20,
      fontWeight: '700',
      color: colorsTurbo['neutral-title-1'],
    },
    nameContainer: {
      display: 'flex',
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
    },
    volText: {
      fontFamily: 'SF Pro Rounded',
      fontSize: 14,
      lineHeight: 18,
      fontWeight: '500',
      color: colorsTurbo['neutral-secondary'],
    },
    price: {
      fontFamily: 'SF Pro Rounded',
      fontSize: 16,
      lineHeight: 20,
      fontWeight: '700',
      color: colorsTurbo['neutral-title-1'],
    },
    list: {
      borderRadius: 16,
      borderCurve: 'continuous',
      backgroundColor: colorsTurbo['neutral-bg-2'],
      marginBottom: 18,
    },
    listItem: {
      display: 'flex',
      flexDirection: 'row',
      alignItems: 'center',
      padding: 16,
      justifyContent: 'space-between',
    },
    listItemRow: {
      display: 'flex',
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
    },
    listSub: {
      padding: 12,
      backgroundColor: colorsTurbo['neutral-bg-2'],
      borderRadius: 6,
      borderCurve: 'continuous',
      marginTop: 12,
    },
    listSubItem: {
      display: 'flex',
      flexDirection: 'row',
      alignItems: 'center',
      minHeight: 28,
    },
    listSubItemLabel: {
      flex: 1,
      fontFamily: 'SF Pro Rounded',
      fontSize: 14,
      lineHeight: 18,
      fontWeight: '500',
      color: colorsTurbo['neutral-foot'],
    },
    listItemMain: {
      flex: 1,
      display: 'flex',
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
      minHeight: 20,
    },
    label: {
      fontFamily: 'SF Pro Rounded',
      fontSize: 14,
      lineHeight: 18,
      fontWeight: '500',
      color: colorsTurbo['neutral-foot'],
    },
    labelInfo: {
      color: colorsTurbo['neutral-info'],
    },
    value: {
      fontFamily: 'SF Pro Rounded',
      fontSize: 16,
      lineHeight: 20,
      fontWeight: '700',
      color: colorsTurbo['neutral-title-1'],
    },

    stepInputContainer: {
      // display: 'flex',
      // flexDirection: 'column',
      // gap: 2,
      // alignItems: 'flex-end',
      position: 'relative',
    },
    stepInputError: {
      position: 'absolute',
      bottom: -2,
      right: 0,
      left: 0,
      display: 'flex',
      flexDirection: 'row',
      justifyContent: 'flex-end',
      paddingRight: 16,
      // backgroundColor: 'red',
    },
    hasError: {
      color: colorsTurbo['red-default'],
    },
    availableBalanceWrapper: {
      display: 'flex',
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
    },
    maxButtonWrapper: {
      padding: 4,
      backgroundColor: colorsTurbo['brand-light-1'],
      borderRadius: 8,
      borderCurve: 'continuous',
    },
    maxButtonText: {
      color: colorsTurbo['brand-default'],
      fontSize: 14,
      fontWeight: '700',
      lineHeight: 18,
      fontFamily: 'SF Pro Rounded',
    },

    // New styles for redesigned UI
    directionToggle: {
      padding: 4,
      flexDirection: 'row',
      marginBottom: 16,
      borderRadius: 8,
      borderCurve: 'continuous',
      height: 42,
      overflow: 'hidden',
      backgroundColor: colorsTurbo['neutral-bg-2'],
    },
    directionButton: {
      flex: 1,
      // paddingVertical: 12,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: colorsTurbo['neutral-bg-2'],
    },
    directionButtonLeft: {
      borderTopLeftRadius: 8,
      borderBottomLeftRadius: 8,
      borderCurve: 'continuous',
    },
    directionButtonRight: {
      borderTopRightRadius: 8,
      borderBottomRightRadius: 8,
      borderCurve: 'continuous',
    },
    directionButtonText: {
      fontSize: 16,
      lineHeight: 20,
      fontWeight: '500',
      color: colorsTurbo['neutral-secondary'],
      fontFamily: 'SF Pro Rounded',
    },
    coinInfoLeft: {
      flex: 1,
    },
    coinInfoRight: {
      alignItems: 'flex-end',
    },
    coinName: {
      fontSize: 16,
      lineHeight: 20,
      fontWeight: '700',
      color: colorsTurbo['neutral-title-1'],
      fontFamily: 'SF Pro Rounded',
    },
    quote: {
      fontSize: 16,
      lineHeight: 20,
      fontWeight: '500',
      fontFamily: 'SF Pro Rounded',
      color: colorsTurbo['neutral-info'],
    },
    crossText: {
      fontFamily: 'SF Pro Rounded',
      fontSize: 12,
      lineHeight: 16,
      fontWeight: '500',
      color: colorsTurbo['neutral-foot'],
    },
    crossTag: {
      borderRadius: 4,
      borderCurve: 'continuous',
      paddingHorizontal: 4,
      height: 20,
      justifyContent: 'center',
      alignItems: 'center',
      backgroundColor: colorsTurbo['neutral-bg-5'],
    },
    coinDetail: {
      fontSize: 14,
      fontWeight: '500',
      color: colorsTurbo['neutral-secondary'],
      fontFamily: 'SF Pro Rounded',
    },
    rightSection: {
      alignItems: 'flex-end',
      gap: 4,
    },
    priceText: {
      fontFamily: 'SF Pro Rounded',
      fontSize: 16,
      lineHeight: 20,
      fontWeight: '700',
      color: colorsTurbo['neutral-title-1'],
    },
    pnlText: {
      fontFamily: 'SF Pro Rounded',
      fontSize: 14,
      lineHeight: 18,
      fontWeight: '500',
    },
    pnlTextUp: {
      color: colorsTurbo['green-default'],
    },
    pnlTextDown: {
      color: colorsTurbo['red-default'],
    },
    coinPrice: {
      fontSize: 18,
      fontWeight: '700',
      color: colorsTurbo['neutral-title-1'],
      fontFamily: 'SF Pro Rounded',
      marginBottom: 4,
    },
    coinChange: {
      fontSize: 14,
      fontWeight: '500',
      fontFamily: 'SF Pro Rounded',
    },
    coinChangePositive: {
      color: colorsTurbo['green-default'],
    },
    coinChangeNegative: {
      color: colorsTurbo['red-default'],
    },
    marginSection: {
      paddingVertical: 16,
      paddingHorizontal: 16,
      backgroundColor: colorsTurbo['neutral-bg-2'],
      borderRadius: 20,
      borderCurve: 'continuous',
      paddingBottom: 6,
      marginBottom: 12,
      display: 'flex',
      flexDirection: 'column',
      // alignItems: 'center',
    },
    marginQuoteLabel: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 2,
    },
    marginQuoteLabelText: {
      fontSize: 12,
      lineHeight: 16,
      fontWeight: '500',
      // marginBottom: 4,
      color: '#50D2C1',
      fontFamily: 'SF Pro Rounded',
    },
    marginBtn: {
      padding: 4,
      backgroundColor: 'rgba(80, 210, 193, 0.16)',
      borderRadius: 8,
      borderCurve: 'continuous',
    },
    marginBtnText: {
      fontSize: 14,
      lineHeight: 18,
      fontWeight: '700',
      color: '#50D2C1',
      fontFamily: 'SF Pro Rounded',
    },
    marginLabel: {
      fontSize: 20,
      lineHeight: 24,
      fontWeight: '800',
      // marginBottom: 4,
      color: '#50D2C1',
      fontFamily: 'SF Pro Rounded',
    },
    marginAvailableWrapper: {
      display: 'flex',
      flexDirection: 'row',
      alignItems: 'center',
      marginBottom: -8,
      gap: 4,
    },
    marginAvailable: {
      fontSize: 12,
      fontWeight: '500',
      color: colorsTurbo['neutral-secondary'],
      fontFamily: 'SF Pro Rounded',
    },
    leverageContainer: {
      backgroundColor: colorsTurbo['neutral-bg-5'],
      borderRadius: 4,
      borderCurve: 'continuous',
      paddingHorizontal: 4,
      paddingVertical: 1,
    },
    leverage: {
      fontFamily: 'SF Pro Rounded',
      fontSize: 14,
      lineHeight: 18,
      fontWeight: '500',
      color: colorsTurbo['neutral-secondary'],
    },
    priceChange: {
      fontFamily: 'SF Pro Rounded',
      fontSize: 14,
      lineHeight: 18,
      fontWeight: '500',
      color: colorsTurbo['green-default'],
    },
    priceChangeDown: {
      color: colorsTurbo['red-default'],
    },
    mainContent: {
      flexDirection: 'row',
      paddingHorizontal: 14,
      alignItems: 'center',
      justifyContent: 'space-between',
    },
    leftSection: {
      flexDirection: 'column',
      gap: 4,
      flex: 1,
    },
    coinInfoRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
    },
    tagRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
    },
    coinNameRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
    },
    leverageTag: {
      borderRadius: 4,
      borderCurve: 'continuous',
      paddingHorizontal: 4,
      height: 20,
      justifyContent: 'center',
      alignItems: 'center',
    },
    leverageText: {
      fontFamily: 'SF Pro Rounded',
      fontSize: 12,
      lineHeight: 16,
      fontWeight: '500',
    },
    longText: {
      color: colorsTurbo['green-default'],
    },
    shortText: {
      color: colorsTurbo['red-default'],
    },
    card: {
      marginTop: 16,
      borderRadius: 16,
      borderCurve: 'continuous',
      paddingVertical: 14,
      paddingHorizontal: 12,
      borderWidth: 1,
      borderColor: colorsTurbo['neutral-line'],
      backgroundColor: isLight
        ? colorsTurbo['neutral-bg-1']
        : colorsTurbo['neutral-bg-2'],
      display: 'flex',
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
      marginBottom: 16,
      gap: 8,
      ...(isLight
        ? {
            // shadow: 0 10px 11.9px 0 rgba(0, 0, 0, 0.02)
            shadowColor: '#000',
            shadowOffset: { width: 0, height: 10 },
            shadowOpacity: 0.02,
            shadowRadius: 11.9,
            // elevation: 3,
          }
        : null),
    },
    icon: {
      width: 46,
      height: 46,
      borderRadius: 1000,
      borderCurve: 'continuous',
      flexShrink: 0,
    },
    infoContainer: {
      display: 'flex',
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
    },
  };
});
