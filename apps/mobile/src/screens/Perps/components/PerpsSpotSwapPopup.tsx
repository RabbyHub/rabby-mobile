/* eslint-disable react-native/no-inline-styles */
import { AppBottomSheetModal } from '@/components/customized/BottomSheet';
import { Button } from '@/components2024/Button';
import { makeBottomSheetProps } from '@/components2024/GlobalBottomSheetModal/utils-help';
import { useTheme2024 } from '@/hooks/theme';
import { createGetStyles2024 } from '@/utils/styles';
import type { PerpsQuoteAsset } from '@/constant/perps';
import { usePerpsAccount } from '@/hooks/perps/usePerpsAccount';
import { perpsStore } from '@/hooks/perps/usePerpsStore';
import { getSpotBalanceKey } from '@/utils/perps';
import { useUsdInput } from '@/hooks/useUsdInput';
import { BottomSheetTextInput, BottomSheetView } from '@gorhom/bottom-sheet';
import { PerpsProInputAccessory } from '@/screens/PerpsPro/components/common/PerpsProInputAccessory';
import { usePerpsProKeyboardInput } from '@/screens/PerpsPro/components/common/usePerpsProKeyboardInput';
import React, { useCallback, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  View,
  TouchableOpacity,
  Platform,
  Keyboard,
  Pressable,
  type StyleProp,
  type TextStyle,
  type TextInputProps,
} from 'react-native';
import { Text } from '@/components/Typography';
import { Tip } from '@/components/Tip';
import { apisPerps } from '@/core/apis';
import RcIconUSDC from '@/assets2024/icons/perps/IconUSDC.svg';
import RcIconUSDT from '@/assets2024/icons/perps/IconUSDT.svg';
import RcIconUSDH from '@/assets2024/icons/perps/IconUSDH.svg';
import RcIconUSDE from '@/assets2024/icons/perps/IconUSDE.svg';
import BigNumber from 'bignumber.js';
import { RcIconSwapBottomArrow } from '@/assets/icons/swap';
import RcIconSwapDeposit from '@/assets2024/icons/perps/IconSwapDeposit.svg';
import { RcIconInfoFill1CC } from '@/assets/icons/common';
import {
  BOTTOM_BUTTON_SINGLE_HEIGHT,
  BOTTOM_BUTTON_TITLE_STYLE,
  BOTTOM_BUTTON_TOP_OFFSET,
  getBottomButtonBottomOffset,
} from '@/constant/layout';
import {
  PERPS_SPOT_SWAP_COINS,
  resolvePerpsSpotSwapFromOptions,
  resolvePerpsSpotSwapPairAfterSelection,
  resolvePerpsSpotSwapPreset,
} from './perpsSpotSwapPreset';

const COIN_ICONS: Record<string, (size: number) => React.ReactNode> = {
  USDC: (s: number) => <RcIconUSDC width={s} height={s} />,
  USDT: (s: number) => <RcIconUSDT width={s} height={s} />,
  USDH: (s: number) => <RcIconUSDH width={s} height={s} />,
  USDE: (s: number) => <RcIconUSDE width={s} height={s} />,
};

type SpotStableCoin = 'USDT' | 'USDH' | 'USDE';

const ALL_COINS = PERPS_SPOT_SWAP_COINS;
const STABLECOIN_SLIPPAGE = 0.01;

const getSpotBalanceFromMap = (
  balancesMap: Record<string, { available?: string | number } | undefined>,
  coin: PerpsQuoteAsset,
) => {
  const balance = balancesMap[getSpotBalanceKey(coin)];
  return balance ? Number(balance.available) || 0 : 0;
};

const isSpotStableCoin = (coin: string): coin is SpotStableCoin =>
  coin === 'USDT' || coin === 'USDH' || coin === 'USDE';

// Spot market coin identifiers for getAllMids (based on USDC)
export const SPOT_STABLE_COIN_NAME: Record<SpotStableCoin, string> = {
  USDE: '@150',
  USDT: '@166',
  USDH: '@230',
};

export const PerpsSpotSwapPopup: React.FC<{
  visible?: boolean;
  inputTextStyle?: StyleProp<TextStyle>;
  inputColorProps?: Pick<TextInputProps, 'cursorColor' | 'selectionColor'>;
  tooltipTextStyle?: StyleProp<TextStyle>;
  sourceAsset?: PerpsQuoteAsset;
  targetAsset?: PerpsQuoteAsset;
  disableSwitch?: boolean;
  onClose(): void;
  onSwapSuccess?(): void;
  onDepositPress?(): void;
  onSpotOrder?(params: {
    coin: SpotStableCoin;
    isBuy: boolean;
    size: string;
    limitPx: string;
  }): Promise<unknown>;
}> = ({
  visible,
  inputTextStyle,
  inputColorProps,
  tooltipTextStyle,
  sourceAsset,
  targetAsset,
  disableSwitch,
  onClose,
  onSwapSuccess,
  onDepositPress,
  onSpotOrder,
}) => {
  const modalRef = useRef<AppBottomSheetModal>(null);
  const inputRef = useRef<React.ElementRef<typeof BottomSheetTextInput>>(null);
  const keyboard = usePerpsProKeyboardInput(inputRef, { enabled: !!visible });
  const { styles, colors2024 } = useTheme2024({ getStyle });
  const { t } = useTranslation();
  const { spotBalancesMap, getSpotBalance } = usePerpsAccount();
  const [isLoading, setIsLoading] = useState(false);
  const [tipVisible, setTipVisible] = useState(false);
  const hideTip = useCallback(() => setTipVisible(false), []);

  const [fromCoin, setFromCoin] = useState<PerpsQuoteAsset>('USDC');
  const [toCoin, setToCoin] = useState<PerpsQuoteAsset>(targetAsset || 'USDT');
  const [showFromDropdown, setShowFromDropdown] = useState(false);
  const [showToDropdown, setShowToDropdown] = useState(false);

  const { value: amount, onChangeText: setAmount } = useUsdInput();

  // Mid prices for stablecoins (relative to USDC)
  const [midPrices, setMidPrices] = useState<Record<string, number>>({});

  // Sort coins by balance descending to pick defaults
  const sortedByBalance = useMemo(() => {
    return [...ALL_COINS].sort((a, b) => {
      const balA = getSpotBalance(a);
      const balB = getSpotBalance(b);
      return balB - balA;
    });
  }, [getSpotBalance]);

  // Fetch mid prices when popup opens (with 30s TTL cache)
  const lastFetchTimeRef = useRef(0);
  const fetchMidPrices = useCallback(async () => {
    if (Date.now() - lastFetchTimeRef.current < 30000) {
      return;
    }
    try {
      const sdk = apisPerps.getPerpsSDK();
      const mids = await sdk.info.getAllMids();
      const prices: Record<string, number> = {};
      for (const [coin, midKey] of Object.entries(SPOT_STABLE_COIN_NAME)) {
        const px = mids[midKey];
        if (px) {
          prices[coin] = Number(px);
        }
      }
      setMidPrices(prices);
      lastFetchTimeRef.current = Date.now();
    } catch (e) {
      console.error('Failed to fetch mid prices:', e);
    }
  }, []);

  React.useEffect(() => {
    if (visible) {
      modalRef.current?.present();
      setShowFromDropdown(false);
      setShowToDropdown(false);
      setAmount('');
      fetchMidPrices();

      const preset = resolvePerpsSpotSwapPreset({ sourceAsset, targetAsset });
      if (preset) {
        setFromCoin(preset.fromCoin);
        setToCoin(preset.toCoin);
      } else {
        // Read from the latest source snapshot so reopening after an inactive
        // StoreActivityBoundary does not seed the pair from a stale retained
        // snapshot before layout-effect catch-up commits.
        const latestBalancesMap =
          perpsStore.getState().spotState.balancesMap || {};
        const latestSortedByBalance = [...ALL_COINS].sort((a, b) => {
          const balA = getSpotBalanceFromMap(latestBalancesMap, a);
          const balB = getSpotBalanceFromMap(latestBalancesMap, b);
          return balB - balA;
        });

        // USDC is the only hub — either from=USDC (buy) or to=USDC (sell).
        const top1 = latestSortedByBalance[0];
        const top2 = latestSortedByBalance[1];
        const top1Balance = top1
          ? getSpotBalanceFromMap(latestBalancesMap, top1)
          : 0;

        if (top1 === 'USDC' && top1Balance > 0 && top2) {
          // USDC has highest balance → default to buying the 2nd-highest coin
          setFromCoin('USDC');
          setToCoin(top2);
        } else if (top1 && top1 !== 'USDC' && top1Balance > 0) {
          // A non-USDC stablecoin has highest balance → default to selling it for USDC
          setFromCoin(top1);
          setToCoin('USDC');
        } else {
          // No balance → default
          setFromCoin('USDC');
          setToCoin('USDT');
        }
      }
    } else {
      modalRef.current?.dismiss();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible, sourceAsset, targetAsset]);

  const fromBalance = useMemo(() => {
    return getSpotBalance(fromCoin);
  }, [fromCoin, getSpotBalance]);

  const toOptions = ALL_COINS;

  // From: depends on Swap To selection
  // To=USDC → From can be any non-USDC; To=non-USDC → From must be USDC
  const fromOptions = useMemo(() => {
    return resolvePerpsSpotSwapFromOptions({
      editableSource: !!sourceAsset && !disableSwitch,
      toCoin,
    });
  }, [disableSwitch, sourceAsset, toCoin]);

  const handleFromChange = useCallback(
    (coin: PerpsQuoteAsset) => {
      const pair = resolvePerpsSpotSwapPairAfterSelection({
        coin,
        currentFromCoin: fromCoin,
        currentToCoin: toCoin,
        side: 'from',
      });
      setFromCoin(pair.fromCoin);
      setToCoin(pair.toCoin);
      setShowFromDropdown(false);
    },
    [fromCoin, toCoin],
  );

  const handleToChange = useCallback(
    (coin: PerpsQuoteAsset) => {
      const pair = resolvePerpsSpotSwapPairAfterSelection({
        coin,
        currentFromCoin: fromCoin,
        currentToCoin: toCoin,
        side: 'to',
      });
      setFromCoin(pair.fromCoin);
      setToCoin(pair.toCoin);
      setShowToDropdown(false);
    },
    [fromCoin, toCoin],
  );

  const closeAllDropdowns = useCallback(() => {
    setShowFromDropdown(false);
    setShowToDropdown(false);
  }, []);

  const validation = useMemo(() => {
    const v = Number(amount) || 0;
    if (v === 0) {
      return { isValid: false, error: null };
    }
    if (Number.isNaN(+v)) {
      return {
        isValid: false,
        error: t('page.perps.PerpsSpotSwap.invalidAmount'),
      };
    }
    if (v < 15) {
      return {
        isValid: false,
        error: t('page.perps.PerpsSpotSwap.minimumAmount', {
          amount: 15,
        }),
      };
    }
    if (v > fromBalance) {
      return {
        isValid: false,
        error: t('page.perps.PerpsSpotSwap.insufficientBalance'),
      };
    }
    return { isValid: true, error: null };
  }, [amount, fromBalance, t]);

  // Get the mid price for the non-USDC coin in the pair
  const activeMidPrice = useMemo(() => {
    const nonUsdcCoin = fromCoin === 'USDC' ? toCoin : fromCoin;
    return midPrices[nonUsdcCoin] || 1;
  }, [fromCoin, toCoin, midPrices]);

  const estReceive = useMemo(() => {
    const v = Number(amount) || 0;
    if (v === 0) {
      return '0';
    }
    if (fromCoin === 'USDC') {
      // Buying toCoin: spend v USDC, receive v / midPrice toCoin
      return new BigNumber(v)
        .div(activeMidPrice)
        .toFixed(2, BigNumber.ROUND_DOWN);
    }
    // Selling fromCoin: spend v fromCoin, receive v * midPrice USDC
    return new BigNumber(v)
      .times(activeMidPrice)
      .toFixed(2, BigNumber.ROUND_DOWN);
  }, [amount, fromCoin, activeMidPrice]);

  const handleSwap = useCallback(async () => {
    if (!validation.isValid || !onSpotOrder) {
      return;
    }
    try {
      setIsLoading(true);
      Keyboard.dismiss();
      let result: unknown;
      if (fromCoin === 'USDC') {
        if (!isSpotStableCoin(toCoin)) {
          return;
        }
        // Buying toCoin with USDC: limitPx = midPrice * (1 + slippage)
        // ROUND_UP to honor at least the configured slippage tolerance
        const limitPx = new BigNumber(activeMidPrice)
          .times(1 + STABLECOIN_SLIPPAGE)
          .decimalPlaces(4, BigNumber.ROUND_UP)
          .toFixed();
        const size = new BigNumber(amount)
          .div(activeMidPrice)
          .decimalPlaces(2, BigNumber.ROUND_DOWN)
          .toFixed();
        result = await onSpotOrder({
          coin: toCoin,
          isBuy: true,
          size,
          limitPx,
        });
      } else {
        if (!isSpotStableCoin(fromCoin)) {
          return;
        }
        // Selling fromCoin for USDC: limitPx = midPrice * (1 - slippage)
        // ROUND_DOWN to honor at least the configured slippage tolerance
        const limitPx = new BigNumber(activeMidPrice)
          .times(1 - STABLECOIN_SLIPPAGE)
          .decimalPlaces(4, BigNumber.ROUND_DOWN)
          .toFixed();
        result = await onSpotOrder({
          coin: fromCoin,
          isBuy: false,
          size: new BigNumber(amount)
            .decimalPlaces(2, BigNumber.ROUND_DOWN)
            .toFixed(),
          limitPx,
        });
      }
      // onSpotOrder returns null/falsy on failure (toast already shown upstream);
      // only close and fire onSwapSuccess on truthy result.
      if (result) {
        onSwapSuccess?.();
        onClose();
      }
    } finally {
      setIsLoading(false);
    }
  }, [
    validation.isValid,
    amount,
    fromCoin,
    toCoin,
    activeMidPrice,
    onSpotOrder,
    onSwapSuccess,
    onClose,
  ]);

  const handleQuickAmount = useCallback(
    (pct: number) => {
      const val = new BigNumber(fromBalance)
        .times(pct)
        .decimalPlaces(2, BigNumber.ROUND_DOWN)
        .toFixed();
      setAmount(val);
    },
    [fromBalance, setAmount],
  );

  // Render a coin selector pill
  const renderTokenPill = (
    coin: string,
    onPress: () => void,
    hasDropdown: boolean,
    testID?: string,
  ) => {
    if (!hasDropdown) {
      return (
        <View style={styles.tokenPill} testID={testID}>
          {COIN_ICONS[coin]?.(26)}
          <Text style={styles.tokenPillText}>{coin}</Text>
        </View>
      );
    }
    return (
      <TouchableOpacity
        style={styles.tokenPill}
        onPress={onPress}
        testID={testID}>
        {COIN_ICONS[coin]?.(26)}
        <Text style={styles.tokenPillText}>{coin}</Text>
        <RcIconSwapBottomArrow />
      </TouchableOpacity>
    );
  };

  // Render dropdown with all coins, disabled ones greyed out
  const renderDropdown = (
    selected: PerpsQuoteAsset,
    selectableCoins: readonly PerpsQuoteAsset[],
    onSelect: (coin: PerpsQuoteAsset) => void,
  ) => (
    <View style={styles.dropdown}>
      {sortedByBalance.map(coin => {
        const isDisabled = !selectableCoins.includes(coin);
        const balVal = getSpotBalance(coin);
        return (
          <TouchableOpacity
            key={coin}
            style={[
              styles.dropdownItem,
              isDisabled && styles.dropdownItemDisabled,
            ]}
            disabled={isDisabled}
            onPress={() => onSelect(coin)}>
            <View style={styles.dropdownItemLeft}>
              {COIN_ICONS[coin]?.(20)}
              <Text
                style={[
                  styles.dropdownItemText,
                  isDisabled && styles.dropdownItemDisabled,
                ]}>
                {coin}
              </Text>
            </View>
            <Text
              style={[
                styles.dropdownItemBalance,
                isDisabled && styles.dropdownItemDisabled,
              ]}>
              {balVal > 0 ? new BigNumber(balVal).toFixed(2) : '0'}
            </Text>
          </TouchableOpacity>
        );
      })}
    </View>
  );

  return (
    <AppBottomSheetModal
      ref={modalRef}
      onDismiss={onClose}
      {...makeBottomSheetProps({
        colors: colors2024,
        linearGradientType: 'bg1',
      })}
      snapPoints={[480]}
      keyboardBehavior="interactive"
      keyboardBlurBehavior="restore">
      <BottomSheetView style={styles.container}>
        <Pressable onPress={closeAllDropdowns} style={{ flex: 1 }}>
          <Text style={styles.title}>
            {t('page.perps.PerpsSpotSwap.title')}
          </Text>

          {/* === Swap To === */}
          <View style={[styles.fieldSection, { zIndex: 2 }]}>
            <View style={styles.swapToRow}>
              <Text style={styles.fieldLabel}>
                {t('page.perps.PerpsSpotSwap.to')}
              </Text>
              {renderTokenPill(
                toCoin,
                () => {
                  if (disableSwitch) {
                    return;
                  }
                  Keyboard.dismiss();
                  setShowToDropdown(!showToDropdown);
                  setShowFromDropdown(false);
                },
                !disableSwitch,
                'perps-spot-swap-to-pill',
              )}
            </View>
            <View style={styles.dropdownAnchor}>
              {showToDropdown &&
                renderDropdown(toCoin, toOptions, handleToChange)}
            </View>
          </View>

          {/* === From === */}
          <View style={styles.fieldSection}>
            <View style={styles.inputContainer}>
              <View style={styles.formLabelRow}>
                <Text style={styles.fieldLabel}>
                  {t('page.perps.PerpsSpotSwap.from')}
                </Text>
                <View style={styles.balanceRow}>
                  <Text style={styles.balanceText}>
                    {t('page.perps.PerpsSpotSwap.balance')}:{' '}
                    {new BigNumber(fromBalance).toFixed(2)}
                  </Text>
                  {onDepositPress && fromCoin === 'USDC' && (
                    <TouchableOpacity
                      onPress={() => {
                        Keyboard.dismiss();
                        onDepositPress();
                      }}>
                      <RcIconSwapDeposit width={16} height={16} />
                    </TouchableOpacity>
                  )}
                </View>
              </View>
              <View
                style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
                <View style={styles.inputWrapper}>
                  <BottomSheetTextInput
                    {...keyboard}
                    ref={inputRef}
                    cursorColor={inputColorProps?.cursorColor}
                    selectionColor={inputColorProps?.selectionColor}
                    keyboardType="numeric"
                    style={[
                      styles.input,
                      inputTextStyle,
                      {
                        color: validation.error
                          ? colors2024['red-default']
                          : styles.input.color,
                      },
                    ]}
                    textAlignVertical="center"
                    placeholder="0"
                    placeholderTextColor={colors2024['neutral-info']}
                    value={amount}
                    onChangeText={setAmount}
                    numberOfLines={1}
                  />
                  <PerpsProInputAccessory
                    nativeID={keyboard.inputAccessoryViewID}
                  />
                </View>
                <View style={styles.divider} />
                {renderTokenPill(
                  fromCoin,
                  () => {
                    if (disableSwitch) {
                      return;
                    }
                    Keyboard.dismiss();
                    setShowFromDropdown(!showFromDropdown);
                    setShowToDropdown(false);
                  },
                  !disableSwitch,
                  'perps-spot-swap-from-pill',
                )}
              </View>
            </View>
            <View style={styles.dropdownAnchor}>
              {showFromDropdown &&
                renderDropdown(fromCoin, fromOptions, handleFromChange)}
            </View>

            {/* Quick amounts */}
            <View style={styles.quickAmountRow}>
              {[
                { label: '25%', value: 0.25 },
                { label: '50%', value: 0.5 },
                { label: '75%', value: 0.75 },
              ].map(item => (
                <TouchableOpacity
                  key={item.label}
                  style={styles.quickAmountBtn}
                  onPress={() => handleQuickAmount(item.value)}>
                  <Text style={styles.quickAmountText}>{item.label}</Text>
                </TouchableOpacity>
              ))}
              <TouchableOpacity
                style={styles.quickAmountBtn}
                onPress={() => handleQuickAmount(1)}>
                <Text style={styles.quickAmountText}>
                  {t('page.perps.PerpsSpotSwap.max')}
                </Text>
              </TouchableOpacity>
            </View>

            {/* Est receive & error */}
            <View style={styles.bottomInfo}>
              {Number(amount) > 0 && !validation.error ? (
                <TouchableOpacity
                  style={styles.estReceiveContainer}
                  onPress={() => {
                    Keyboard.dismiss();
                    setTipVisible(true);
                  }}>
                  <Text style={styles.estText}>
                    {t('page.perps.PerpsSpotSwap.estReceive', {
                      amount: estReceive,
                      coin: toCoin,
                    })}
                  </Text>
                  <Tip
                    isVisible={tipVisible}
                    onClose={hideTip}
                    content={
                      <View style={{ width: 280, padding: 8 }}>
                        <Text
                          style={[
                            { fontSize: 12, color: '#fff' },
                            tooltipTextStyle,
                          ]}>
                          {t('page.perps.PerpsSpotSwap.estReceiveTooltip')}
                        </Text>
                      </View>
                    }
                    placement="top">
                    <RcIconInfoFill1CC
                      color={colors2024['neutral-info']}
                      width={18}
                      height={18}
                    />
                  </Tip>
                </TouchableOpacity>
              ) : validation.error ? (
                <Text style={styles.errorText}>{validation.error}</Text>
              ) : null}
            </View>
          </View>

          <View style={styles.footer}>
            <Button
              type="hyperliquid"
              title={t('page.perps.PerpsSpotSwap.swapBtn')}
              height={BOTTOM_BUTTON_SINGLE_HEIGHT}
              titleStyle={BOTTOM_BUTTON_TITLE_STYLE}
              onPress={handleSwap}
              loading={isLoading}
              disabled={!validation.isValid}
            />
          </View>
        </Pressable>
      </BottomSheetView>
    </AppBottomSheetModal>
  );
};

const getStyle = createGetStyles2024(ctx => ({
  container: {
    height: '100%',
    backgroundColor: ctx.colors2024['neutral-bg-1'],
    paddingTop: BOTTOM_BUTTON_TOP_OFFSET,
    paddingHorizontal: 20,
    display: 'flex',
    flexDirection: 'column',
  },
  footer: {
    marginTop: 'auto',
    paddingTop: BOTTOM_BUTTON_TOP_OFFSET,
    paddingBottom: getBottomButtonBottomOffset(ctx.safeAreaInsets.bottom),
  },
  title: {
    fontFamily: 'SF Pro Rounded',
    fontSize: 20,
    lineHeight: 24,
    fontWeight: '800',
    color: ctx.colors2024['neutral-title-1'],
    marginBottom: 24,
    textAlign: 'center',
  },
  fieldSection: {
    marginBottom: 16,
    position: 'relative',
    zIndex: 1,
  },
  fieldLabel: {
    fontFamily: 'SF Pro Rounded',
    fontSize: 16,
    lineHeight: 20,
    fontWeight: '800',
    color: '#23C0B0',
  },

  // === Swap To row ===
  swapToRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: ctx.colors2024['neutral-bg-2'],
    borderRadius: 16,
    borderCurve: 'continuous',
    paddingVertical: 12,
    paddingHorizontal: 16,
  },

  // === From section ===
  formLabelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    // marginBottom: 8,
  },
  balanceRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  balanceText: {
    fontFamily: 'SF Pro Rounded',
    fontSize: 13,
    lineHeight: 16,
    fontWeight: '400',
    color: ctx.colors2024['neutral-foot'],
  },
  depositLink: {
    fontFamily: 'SF Pro Rounded',
    fontSize: 16,
    fontWeight: '700',
    color: '#50D2C1',
  },
  inputContainer: {
    // height: 92,
    borderRadius: 16,
    borderCurve: 'continuous',
    paddingVertical: 12,
    paddingHorizontal: 16,
    backgroundColor: ctx.colors2024['neutral-bg-2'],
    // flexDirection: 'row',
    gap: 6,
  },
  inputWrapper: {
    flex: 1,
  },
  input: {
    ...(Platform.OS === 'ios' && {
      fontFamily: 'SF Pro Rounded',
    }),
    fontSize: 28,
    lineHeight: 36,
    fontWeight: '700',
    paddingTop: 0,
    paddingLeft: 0,
    paddingBottom: 0,
    color: ctx.colors2024['neutral-title-1'],
  },
  divider: {
    width: 1,
    height: 28,
    backgroundColor: ctx.colors2024['neutral-line'],
  },

  // === Token pill (shared for From/To) ===
  tokenPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    padding: 4,
    paddingRight: 8,
    backgroundColor: ctx.colors2024['neutral-line'],
    borderRadius: 100,
    borderCurve: 'continuous',
  },
  tokenPillText: {
    fontFamily: 'SF Pro Rounded',
    fontSize: 16,
    lineHeight: 20,
    fontWeight: '700',
    color: ctx.colors2024['neutral-title-1'],
  },
  tokenPillArrow: {
    fontFamily: 'SF Pro Rounded',
    fontSize: 12,
    color: ctx.colors2024['neutral-secondary'],
    marginLeft: 2,
  },

  // === Dropdown ===
  dropdownAnchor: {
    position: 'relative',
    height: 0,
    zIndex: 99,
  },
  dropdown: {
    position: 'absolute',
    right: 0,
    top: -4,
    backgroundColor: ctx.colors2024['neutral-bg-1'],
    borderRadius: 12,
    borderCurve: 'continuous',
    paddingVertical: 4,
    minWidth: 200,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.15,
    shadowRadius: 12,
    elevation: 8,
    zIndex: 99,
  },
  dropdownItem: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  dropdownItemDisabled: {
    opacity: 0.5,
  },
  dropdownItemLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  dropdownItemText: {
    fontFamily: 'SF Pro Rounded',
    fontSize: 16,
    lineHeight: 20,
    fontWeight: '700',
    color: ctx.colors2024['neutral-body'],
  },
  dropdownItemBalance: {
    fontFamily: 'SF Pro Rounded',
    fontSize: 14,
    lineHeight: 18,
    fontWeight: '700',
    color: ctx.colors2024['neutral-body'],
  },

  // === Quick amounts ===
  quickAmountRow: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 8,
  },
  quickAmountBtn: {
    flex: 1,
    height: 40,
    borderRadius: 6,
    borderCurve: 'continuous',
    backgroundColor: ctx.colors2024['neutral-bg-5'],
    alignItems: 'center',
    justifyContent: 'center',
  },
  quickAmountText: {
    fontFamily: 'SF Pro Rounded',
    fontSize: 14,
    lineHeight: 18,
    fontWeight: '500',
    color: ctx.colors2024['neutral-body'],
  },

  // === Bottom info ===
  bottomInfo: {
    marginTop: 8,
    minHeight: 18,
    // marginLeft: 8,
    marginBottom: 12,
  },
  estReceiveContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    alignSelf: 'flex-start',
  },
  estText: {
    fontFamily: 'SF Pro Rounded',
    fontSize: 14,
    lineHeight: 18,
    fontWeight: '400',
    color: ctx.colors2024['neutral-secondary'],
  },
  errorText: {
    fontFamily: 'SF Pro Rounded',
    fontSize: 14,
    lineHeight: 18,
    fontWeight: '400',
    color: ctx.colors2024['red-default'],
  },
  feeRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    marginBottom: 12,
  },
  feeText: {
    fontFamily: 'SF Pro Rounded',
    fontSize: 14,
    lineHeight: 18,
    fontWeight: '400',
    color: ctx.colors2024['neutral-secondary'],
  },
}));
