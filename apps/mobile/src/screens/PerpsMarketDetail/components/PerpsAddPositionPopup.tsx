import RcIconInfoCC from '@/assets2024/icons/perps/IconInfoCC.svg';
import { AppBottomSheetModal } from '@/components/customized/BottomSheet';
import { Button } from '@/components2024/Button';
import { makeBottomSheetProps } from '@/components2024/GlobalBottomSheetModal/utils-help';
import { useTheme2024 } from '@/hooks/theme';
import { useTipsPopup } from '@/hooks/useTipsPopup';
import {
  formatPerpsNumber,
  formatPerpsUsdValue,
  formatUsdValue,
  splitNumberByStep,
} from '@/utils/number';
import { createGetStyles2024 } from '@/utils/styles';
import type { BottomSheetScrollViewMethods } from '@gorhom/bottom-sheet';
import { useMemoizedFn } from 'ahooks';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  TouchableOpacity,
  View,
  Platform,
  useWindowDimensions,
  type LayoutRectangle,
} from 'react-native';
import {
  PerpsKeyboardSheetContent,
  useRevealSectionOnFocus,
} from './PerpsKeyboardSheetContent';
import { PerpsSheetAmountInput } from './PerpsSheetAmountInput';
import { PerpsSlider } from './PerpsSlider';
import {
  PERPS_EXCHANGE_FEE_NUMBER,
  PERPS_MAX_NTL_VALUE,
  PERPS_MINI_USD_VALUE,
} from '@/constant/perps';
import {
  BOTTOM_BUTTON_SINGLE_HEIGHT,
  BOTTOM_BUTTON_TITLE_STYLE,
  BOTTOM_BUTTON_TOP_OFFSET,
  getBottomButtonBottomOffset,
} from '@/constant/layout';
import BigNumber from 'bignumber.js';
import { calLiquidationPrice, formatPerpsCoin } from '@/utils/perps';
import { AssetPriceInfo } from './PerpsPriceInfo';
import { WsActiveAssetCtx } from '@rabby-wallet/hyperliquid-sdk';
import { MarketData } from '@/hooks/perps/usePerpsStore';
import { useUsdInput } from '@/hooks/useUsdInput';
import { AssetAvatar } from '@/components';
import { DistanceToLiquidationTag } from '@/screens/Perps/components/PerpsPositionSection/DistanceToLiquidationTag';
import { resolvePerpsProProjectedTradeRisk } from '@/screens/PerpsPro/model/tradeRisk';
import { useCrossMarginAvailableAfterMaintenance } from '../hooks/useCrossMarginAvailable';
import { Text } from '@/components/Typography';
import { PerpsDisplayCoinName } from '@/screens/Perps/components/PerpsDisplayCoinName';

const isAndroid = Platform.OS === 'android';

export const PerpsAddPositionPopup: React.FC<{
  visible?: boolean;
  coin: string;
  coinLogo: string;
  providerFee: number;
  availableBalance: number;
  activeAssetCtx: WsActiveAssetCtx['ctx'] | null;
  currentAssetCtx: MarketData | null;
  direction: 'Long' | 'Short';
  positionSize: string;
  entryPrice: number;
  positionValue: number;
  szDecimals: number;
  pxDecimals: number;
  marginMode: 'cross' | 'isolated';
  marginUsed: number;
  liquidationPx: number;
  handlePressRiskTag: () => void;
  leverage: number;
  pnl: number;
  pnlPercent: number;
  markPrice: number;
  leverageRang: [number, number]; // [min, max]
  quoteAsset?: string;
  onDepositPress?(): void;
  onSwapPress?(): void;
  onCancel: () => void;
  onConfirm: () => void;
  handleAddPosition: (tradeSize: string) => Promise<void>;
}> = ({
  visible,
  coin,
  coinLogo,
  providerFee,
  activeAssetCtx,
  currentAssetCtx,
  leverage,
  direction,
  positionSize,
  entryPrice,
  positionValue,
  marginMode,
  marginUsed,
  liquidationPx,
  availableBalance,
  handlePressRiskTag,
  leverageRang,
  markPrice,
  szDecimals,
  pnl,
  pnlPercent,
  pxDecimals,
  quoteAsset = 'USDC',
  onDepositPress,
  onSwapPress,
  onCancel,
  onConfirm,
  handleAddPosition,
}) => {
  const modalRef = useRef<AppBottomSheetModal>(null);
  const scrollViewRef = useRef<BottomSheetScrollViewMethods>(null);
  const amountSectionRef = useRef<LayoutRectangle | null>(null);
  const { onViewportLayout, reveal } = useRevealSectionOnFocus(scrollViewRef);

  const { styles, colors2024 } = useTheme2024({
    getStyle: getStyle,
  });

  const { t } = useTranslation();
  const { showTipsPopup } = useTipsPopup();

  const [loading, setLoading] = useState<boolean>(false);
  const {
    value: margin,
    displayedValue,
    onChangeText: setMargin,
  } = useUsdInput();

  const addMargin = useMemo(() => {
    return Number(margin) || 0;
  }, [margin]);

  const addPosition = useMemoizedFn(async () => {
    setLoading(true);
    try {
      await handleAddPosition(tradeSize);
      onConfirm();
    } finally {
      setLoading(false);
    }
  });

  const bothFee = React.useMemo(() => {
    return providerFee + PERPS_EXCHANGE_FEE_NUMBER;
  }, [providerFee]);

  // Adding consumes margin plus taker fees charged on the notional
  // (margin × leverage), and the availableToTrade snapshot can be slightly
  // stale by fill time — margin set to the full balance gets rejected by the
  // exchange with "insufficient margin". Reserve the fee cost plus a small
  // drift cushion, so the slider's 100% maps to a margin that still clears.
  const maxSliderMargin = React.useMemo(() => {
    return BigNumber.max(
      new BigNumber(availableBalance)
        .div(1 + bothFee * leverage + 0.001)
        .decimalPlaces(2, BigNumber.ROUND_DOWN),
      0,
    ).toNumber();
  }, [availableBalance, bothFee, leverage]);

  // Calculate slider percentage
  const sliderPercentage = React.useMemo(() => {
    if (addMargin === 0 || maxSliderMargin === 0) {
      return 0;
    }
    return Math.min((addMargin / maxSliderMargin) * 100, 100);
  }, [addMargin, maxSliderMargin]);

  // Handle slider change
  const handleSliderChange = useMemoizedFn((value: number) => {
    const newMargin = (maxSliderMargin * value) / 100;
    // Fixed decimals: dropping trailing zeros would move the amount per step.
    setMargin(new BigNumber(newMargin).toFixed(2, BigNumber.ROUND_DOWN));
  });

  // 计算交易金额
  const tradeAmount = React.useMemo(() => {
    return addMargin * leverage;
  }, [addMargin, leverage]);

  // 计算交易数量
  const tradeSize = React.useMemo(() => {
    if (!markPrice || !tradeAmount) {
      return '0';
    }
    return Number(tradeAmount / markPrice).toFixed(szDecimals);
  }, [markPrice, tradeAmount, szDecimals]);

  const totalSize = React.useMemo(() => {
    return (Number(tradeSize) + Number(positionSize)).toFixed(szDecimals);
  }, [tradeSize, positionSize, szDecimals]);

  // 验证 margin 输入
  const marginValidation = React.useMemo(() => {
    const marginValue = addMargin;
    const usdValue = marginValue * leverage;
    const sizeValue = Number(tradeSize) * markPrice;
    const maxValue = PERPS_MAX_NTL_VALUE;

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

    if (marginValue > availableBalance) {
      return {
        isValid: false,
        error: 'insufficient_balance',
        errorMessage: t(
          'page.perpsDetail.PerpsOpenPositionPopup.insufficientBalance',
        ),
      };
    }

    if (sizeValue < PERPS_MINI_USD_VALUE) {
      // 最小订单限制 $10
      return {
        isValid: false,
        error: 'minimum_limit',
        errorMessage: t(
          'page.perpsDetail.PerpsOpenPositionPopup.minimumOrderSize',
        ),
      };
    }

    if (usdValue > maxValue) {
      return {
        isValid: false,
        error: 'maximum_limit',
        errorMessage: t(
          'page.perpsDetail.PerpsOpenPositionPopup.maximumOrderSize',
          {
            amount: `$${maxValue}`,
          },
        ),
      };
    }

    return { isValid: true, error: null };
  }, [addMargin, leverage, tradeSize, markPrice, availableBalance, t]);

  useEffect(() => {
    if (!visible) {
      setLoading(false);
      setMargin('');
    }
  }, [visible, setMargin]);

  // 对齐 Pro:全仓可用保证金按账户模式(unified/标准/PM)解析;
  // 弹窗隐藏时冻结订阅,避免热数据帧唤醒隐藏子树
  const crossMarginAvailableAfterMaintenance =
    useCrossMarginAvailableAfterMaintenance({
      dexId: currentAssetCtx?.dexId ?? '',
      quoteAsset,
      enabled: !!visible,
    });

  // 计算预估清算价格;全仓分支复用 Pro 的组合仓位推导。
  // 无法得出有效估算(未输入金额、账户数据未就绪、无正清算价)时返回 null,展示为 "-"
  const estimatedLiquidationPrice = React.useMemo(() => {
    if (!visible || !markPrice || !leverage) {
      return null;
    }
    const maxLeverage = leverageRang[1];
    if (marginMode === 'cross') {
      const risk = resolvePerpsProProjectedTradeRisk({
        baseSize: tradeSize,
        calculateLiquidationPrice: calLiquidationPrice,
        crossMarginAvailableAfterMaintenance,
        currentPosition: {
          entryPx: String(entryPrice),
          marginUsed: String(marginUsed),
          positionValue: String(positionValue),
          szi: direction === 'Long' ? positionSize : `-${positionSize}`,
        },
        entryPrice: String(markPrice),
        leverage,
        marginMode: 'cross',
        markPrice: String(markPrice),
        maxLeverage,
        pxDecimals,
        side: direction === 'Long' ? 'buy' : 'sell',
      });
      return risk?.liquidationPrice ?? null;
    }
    const liqPrice = calLiquidationPrice(
      markPrice,
      Number(addMargin + marginUsed),
      direction,
      Number(tradeSize) + Number(positionSize),
      Number(tradeAmount) + Number(positionSize) * Number(markPrice),
      maxLeverage,
    );
    return liqPrice > 0 ? liqPrice.toFixed(pxDecimals) : null;
  }, [
    visible,
    crossMarginAvailableAfterMaintenance,
    marginMode,
    markPrice,
    leverage,
    leverageRang,
    addMargin,
    direction,
    tradeSize,
    pxDecimals,
    tradeAmount,
    positionSize,
    marginUsed,
    entryPrice,
    positionValue,
  ]);

  const { height } = useWindowDimensions();
  const maxHeight = useMemo(() => {
    return Math.min(height - 100, 622);
  }, [height]);

  useEffect(() => {
    if (visible) {
      modalRef.current?.present();
    } else {
      modalRef.current?.close();
    }
  }, [visible]);

  const displayName = currentAssetCtx?.displayName || coin;

  return (
    <AppBottomSheetModal
      ref={modalRef}
      {...makeBottomSheetProps({
        colors: colors2024,
        linearGradientType: 'bg1',
      })}
      onDismiss={onCancel}
      keyboardBehavior="interactive"
      keyboardBlurBehavior="restore"
      snapPoints={[maxHeight]}>
      <PerpsKeyboardSheetContent
        visible={!!visible}
        scrollViewRef={scrollViewRef}
        contentContainerStyle={styles.scrollViewContent}
        onViewportLayout={onViewportLayout}
        footer={
          <View style={styles.footer}>
            <Button
              type="hyperliquid"
              title={t('page.perpsDetail.PerpsClosePositionPopup.confirm')}
              height={BOTTOM_BUTTON_SINGLE_HEIGHT}
              titleStyle={BOTTOM_BUTTON_TITLE_STYLE}
              loading={loading}
              disabled={!marginValidation.isValid}
              onPress={addPosition}
            />
          </View>
        }>
        <View>
          <Text style={styles.title}>
            {direction === 'Long'
              ? t('page.perpsDetail.PerpsAddPositionPopup.addToLong')
              : t('page.perpsDetail.PerpsAddPositionPopup.addToShort')}{' '}
            {formatPerpsCoin(displayName)}
          </Text>
        </View>

        <AssetPriceInfo
          displayName={formatPerpsCoin(displayName)}
          quoteAsset={quoteAsset}
          activeAssetCtx={activeAssetCtx}
          currentAssetCtx={currentAssetCtx}
        />

        {/* Coin Info */}
        <View style={styles.card}>
          <View style={styles.leftSection}>
            <View style={styles.coinInfoRow}>
              <AssetAvatar logo={coinLogo} size={28} />
              <PerpsDisplayCoinName
                item={currentAssetCtx || undefined}
                coin={coin}
              />
            </View>
            <View style={styles.tagRow}>
              <View
                style={[
                  styles.leverageTag,
                  {
                    backgroundColor:
                      direction === 'Long'
                        ? colors2024['green-light-1']
                        : colors2024['red-light-1'],
                  },
                ]}>
                <Text
                  style={[
                    styles.leverageText,
                    direction === 'Long' ? styles.longText : styles.shortText,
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
              <DistanceToLiquidationTag
                liquidationPrice={liquidationPx}
                markPrice={markPrice}
                onPress={handlePressRiskTag}
              />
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

        <View
          style={styles.amountSection}
          onLayout={event => {
            amountSectionRef.current = event.nativeEvent.layout;
          }}>
          <View style={styles.amountHeader}>
            <View style={styles.marginQuoteLabel}>
              <Text style={styles.marginLabel}>
                {t('page.perpsDetail.PerpsOpenPositionPopup.margin')}
              </Text>
              <Text style={styles.marginQuoteLabelText}>({quoteAsset})</Text>
            </View>
          </View>
          <View style={styles.amountValueRow}>
            <View style={styles.amountValueContainer}>
              <Text style={styles.amountValue}>
                {splitNumberByStep(availableBalance.toFixed(2))}
              </Text>
              <View style={styles.availableRow}>
                <Text style={styles.totalLabel}>
                  {t('page.perpsDetail.PerpsEditMarginPopup.available')}
                </Text>
                {(marginValidation.error === 'insufficient_balance' ||
                  availableBalance < 0.1) && (
                  <TouchableOpacity
                    onPress={
                      quoteAsset === 'USDC' ? onDepositPress : onSwapPress
                    }>
                    <Text style={styles.entryLink}>
                      {quoteAsset === 'USDC'
                        ? t('page.perps.PerpsSpotSwap.toDepositEntry')
                        : t('page.perps.PerpsSpotSwap.toSwapEntry')}
                    </Text>
                  </TouchableOpacity>
                )}
              </View>
            </View>
            <PerpsSheetAmountInput
              summary={{
                label: t('page.perpsDetail.PerpsOpenPositionPopup.margin'),
                value: Number(margin) > 0 ? displayedValue : '$0',
              }}
              onFocus={() => reveal(amountSectionRef)}
              keyboardType="numeric"
              style={[
                styles.input,
                !marginValidation.isValid && Number(margin) > 0
                  ? styles.inputError
                  : null,
              ]}
              placeholderTextColor={colors2024['neutral-info']}
              placeholder="0"
              value={Number(margin) > 0 ? margin : ''}
              onChangeText={setMargin}
            />
          </View>
          <View style={styles.minimumWarningContainer}>
            {marginValidation.error ? (
              <Text style={styles.minimumWarning}>
                {marginValidation.errorMessage}
              </Text>
            ) : null}
          </View>
          <View style={styles.slider}>
            <PerpsSlider
              showNodes
              value={sliderPercentage}
              onValueChange={handleSliderChange}
            />
          </View>
        </View>

        <View style={styles.listCard}>
          <View style={styles.sizeCard}>
            <View style={styles.listItemMain}>
              <Text style={styles.label}>
                {t('page.perpsDetail.PerpsAddPositionPopup.addSize')}
              </Text>
            </View>
            <View>
              <Text style={styles.value}>
                {formatPerpsUsdValue(
                  Number(tradeSize) * markPrice,
                  BigNumber.ROUND_DOWN,
                )}{' '}
                = {tradeSize} {formatPerpsCoin(displayName)}
              </Text>
            </View>
          </View>
          <View style={styles.sizeCard}>
            <TouchableOpacity
              onPress={() => {
                showTipsPopup({
                  title: t('page.perpsDetail.PerpsOpenPositionPopup.size'),
                  desc: t('page.perpsDetail.PerpsOpenPositionPopup.sizeTips'),
                  buttonType: 'hyperliquid',
                });
              }}>
              <View style={styles.listItemMain}>
                <Text style={styles.label}>
                  {t('page.perpsDetail.PerpsAddPositionPopup.totalSize')}
                </Text>
                <RcIconInfoCC
                  width={18}
                  height={18}
                  color={colors2024['neutral-info']}
                />
              </View>
            </TouchableOpacity>
            <View>
              <Text style={styles.value}>
                {formatPerpsUsdValue(
                  Number(totalSize) * markPrice,
                  BigNumber.ROUND_DOWN,
                )}{' '}
                = {totalSize} {formatPerpsCoin(displayName)}
              </Text>
            </View>
          </View>
          <View style={styles.sizeCard}>
            <TouchableOpacity
              onPress={() => {
                showTipsPopup({
                  title: t(
                    'page.perpsDetail.PerpsOpenPositionCheckPopup.estLqPrice',
                  ),
                  desc: t(
                    'page.perpsDetail.PerpsOpenPositionCheckPopup.liquidationPriceTips',
                  ),
                  buttonType: 'hyperliquid',
                });
              }}>
              <View style={styles.listItemMain}>
                <Text style={styles.label}>
                  {t('page.perpsDetail.PerpsEditMarginPopup.liqPrice')}
                </Text>
                <RcIconInfoCC
                  width={18}
                  height={18}
                  color={colors2024['neutral-info']}
                />
              </View>
            </TouchableOpacity>
            <View>
              <Text style={styles.value}>
                {estimatedLiquidationPrice
                  ? `$${formatPerpsNumber(
                      estimatedLiquidationPrice,
                      pxDecimals,
                    )}`
                  : '-'}
              </Text>
            </View>
          </View>
        </View>
      </PerpsKeyboardSheetContent>
    </AppBottomSheetModal>
  );
};

const getStyle = createGetStyles2024(ctx => {
  const { colors2024, isLight, safeAreaInsets } = ctx;
  return {
    footer: {
      backgroundColor: colors2024['neutral-bg-1'],
      paddingTop: BOTTOM_BUTTON_TOP_OFFSET,
      paddingHorizontal: 16,
      paddingBottom: getBottomButtonBottomOffset(safeAreaInsets.bottom),
    },
    scrollViewContent: {
      paddingHorizontal: 20,
    },
    // Keeps the slider's previous 40-high slot in this card.
    slider: { marginVertical: 11 },
    title: {
      fontFamily: 'SF Pro Rounded',
      fontSize: 20,
      lineHeight: 24,
      fontWeight: '800',
      color: colors2024['neutral-title-1'],
      marginBottom: 6,
      textAlign: 'center',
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
      color: colors2024['green-default'],
    },
    shortText: {
      color: colors2024['red-default'],
    },
    card: {
      marginTop: 12,
      borderRadius: 16,
      borderCurve: 'continuous',
      paddingVertical: 14,
      paddingHorizontal: 12,
      borderWidth: 1,
      borderColor: colors2024['neutral-line'],
      backgroundColor: isLight
        ? colors2024['neutral-bg-1']
        : colors2024['neutral-bg-2'],
      display: 'flex',
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
      marginBottom: 4,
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
    coinName: {
      fontSize: 16,
      lineHeight: 20,
      fontWeight: '700',
      color: colors2024['neutral-title-1'],
      fontFamily: 'SF Pro Rounded',
    },
    crossText: {
      fontFamily: 'SF Pro Rounded',
      fontSize: 12,
      lineHeight: 16,
      fontWeight: '500',
      color: colors2024['neutral-foot'],
    },
    crossTag: {
      borderRadius: 4,
      borderCurve: 'continuous',
      paddingHorizontal: 4,
      height: 20,
      justifyContent: 'center',
      alignItems: 'center',
      backgroundColor: colors2024['neutral-bg-5'],
    },
    amountSection: {
      backgroundColor: colors2024['neutral-bg-2'],
      borderWidth: 1,
      borderColor: colors2024['neutral-line'],
      borderRadius: 20,
      borderCurve: 'continuous',
      paddingVertical: 16,
      paddingBottom: 6,
      paddingHorizontal: 20,
      marginTop: 12,
      marginBottom: 12,
    },
    amountHeader: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
      // marginBottom: 4,
    },
    marginQuoteLabel: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 2,
    },
    marginLabel: {
      fontSize: 20,
      lineHeight: 24,
      fontWeight: '800',
      // marginBottom: 4,
      color: '#50D2C1',
      fontFamily: 'SF Pro Rounded',
    },
    marginQuoteLabelText: {
      fontSize: 12,
      lineHeight: 16,
      fontWeight: '500',
      // marginBottom: 4,
      color: '#50D2C1',
      fontFamily: 'SF Pro Rounded',
    },
    amountLabel: {
      fontFamily: 'SF Pro Rounded',
      fontSize: 20,
      lineHeight: 24,
      fontWeight: '800',
      color: '#50D2C1',
    },
    percentageText: {
      fontFamily: 'SF Pro Rounded',
      fontSize: 36,
      lineHeight: 42,
      fontWeight: '800',
      color: colors2024['neutral-title-1'],
    },
    input: {
      fontSize: 36,
      paddingVertical: 0,
      lineHeight: 42,
      fontWeight: '800',
      fontVariant: ['tabular-nums'],
      color: colors2024['neutral-title-1'],
      flex: 1,
      textAlign: 'right',
      ...(!isAndroid && {
        fontFamily: 'SF Pro Rounded', // avoid some android phone show number not in center
      }),
      minWidth: 80,
    },
    inputError: {
      color: colors2024['red-default'],
    },
    amountValueContainer: {
      flexDirection: 'column',
      alignItems: 'flex-start',
      marginTop: 16,
      // gap: 4,
    },
    availableRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
    },
    entryLink: {
      color: '#50D2C1',
      fontSize: 13,
      fontWeight: '700',
      fontFamily: 'SF Pro Rounded',
    },
    amountValueRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      height: 42,
    },
    amountValue: {
      fontFamily: 'SF Pro Rounded',
      fontSize: 20,
      lineHeight: 24,
      fontWeight: '800',
      color: colors2024['neutral-title-1'],
    },
    totalLabel: {
      fontFamily: 'SF Pro Rounded',
      fontSize: 14,
      lineHeight: 18,
      fontWeight: '700',
      color: colors2024['neutral-info'],
    },
    minimumWarning: {
      fontFamily: 'SF Pro Rounded',
      fontSize: 14,
      lineHeight: 18,
      fontWeight: '500',
      color: colors2024['red-default'],
    },
    minimumWarningContainer: {
      marginBottom: -4,
      // marginTop: -4,
      height: 14,
      alignItems: 'flex-end',
    },
    sizeCard: {
      width: '100%',
      flexDirection: 'row',
      alignItems: 'center',
      paddingVertical: 12,
      justifyContent: 'space-between',
    },
    value: {
      fontFamily: 'SF Pro Rounded',
      fontSize: 17,
      lineHeight: 22,
      fontWeight: '700',
      fontVariant: ['tabular-nums'],
      color: colors2024['neutral-title-1'],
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
      color: colors2024['neutral-foot'],
    },
    listCard: {
      borderWidth: 1,
      borderColor: colors2024['neutral-line'],
      borderRadius: 16,
      borderCurve: 'continuous',
      paddingHorizontal: 16,
      // paddingVertical: 16,
      flexDirection: 'column',
      // gap: 12,
      width: '100%',
      alignContent: 'center',
      alignItems: 'center',
      marginBottom: 10,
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
      color: colors2024['neutral-title-1'],
    },
    pnlText: {
      fontFamily: 'SF Pro Rounded',
      fontSize: 14,
      lineHeight: 18,
      fontWeight: '500',
    },
    pnlTextUp: {
      color: colors2024['green-default'],
    },
    pnlTextDown: {
      color: colors2024['red-default'],
    },
    pnlLabel: {
      fontFamily: 'SF Pro Rounded',
      fontSize: 14,
      lineHeight: 18,
      fontWeight: '500',
      color: colors2024['neutral-foot'],
    },
    pnlValue: {
      fontFamily: 'SF Pro Rounded',
      color: colors2024['neutral-title-1'],
      fontSize: 17,
      lineHeight: 22,
      fontWeight: '800',
    },
    red: {
      color: colors2024['red-default'],
    },
    green: {
      color: colors2024['green-default'],
    },
    feeContainer: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 4,
      marginBottom: 20,
    },
    fee: {
      fontSize: 14,
      lineHeight: 18,
      fontWeight: '400',
      fontFamily: 'SF Pro Rounded',
      color: colors2024['neutral-foot'],
    },
  };
});
