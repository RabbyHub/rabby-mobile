import type { TokenItem } from '@rabby-wallet/rabby-api/dist/types';
import type { QuoteProvider } from '../hooks';
import { useTranslation } from 'react-i18next';
import React, { useCallback, useMemo, useRef } from 'react';
import { tokenAmountBn } from '../utils';
import {
  formatTokenAmount,
  formatTokenAmountInput,
  formatUsdValue,
} from '@/utils/number';
import BigNumber from 'bignumber.js';
import { GestureSlider as Slider } from '@/components/GestureSlider';

import type { TokenSelectInst } from './TokenSelect';
import TokenSelect from './TokenSelect';
import SwapToTokenSelect from './SwapToTokenSelect';
import LinearGradient from 'react-native-linear-gradient';
import { useTheme2024 } from '@/hooks/theme';
import { createGetStyles2024 } from '@/utils/styles';
import { Pressable, StyleSheet, View } from 'react-native';

import RcIconWalletCC from '@/assets2024/icons/swap/wallet-cc.svg';
import { SliderBubblePortal } from './Slider';
import type { Account } from '@/core/startupServices/preference';
import { CustomSkeleton } from '@/components2024/CustomSkeleton';
import {
  useAmountSliderPreview,
  type AmountSlider,
} from '@/screens/SwapBridge/hooks/useAmountSliderPreview';
import {
  KeyboardAccessoryHost,
  useKeyboardAccessoryInput,
} from '@/components/KeyboardAccessory';
import usePrevious from 'react-use/lib/usePrevious';
import { Text, type TextInput } from '@/components/Typography';
import {
  AutoShrinkAmountText,
  AutoShrinkAmountTextInput,
} from '@/components/AutoShrinkAmountTextInput';

/** iOS accessory id prefix; `useKeyboardAccessoryInput` adds the per-input suffix. */
export const SWAP_AMOUNT_ACCESSORY_ID = 'swap-amount-accessory';

type SwapTokenItemProps = (
  | { type: 'from'; slider: AmountSlider }
  | { type: 'to'; slider?: never }
) & {
  token?: TokenItem;
  value: string;
  account?: Account | null;
  chainId: string;
  onTokenChange: (token: TokenItem) => void;
  onValueChange?: (s: string) => void;
  label?: React.ReactNode;
  excludeTokens?: string[];
  inSufficient?: boolean;
  valueLoading?: boolean;
  currentQuote?: QuoteProvider;
  noQuote?: boolean;
  impact?: string;
  skeletonLoading?: boolean;
  disabled?: boolean;
  sceneActive?: boolean;
};
const SwapTokenItemInner = (props: SwapTokenItemProps) => {
  const {
    type,
    token,
    value: committedAmount,
    onTokenChange,
    onValueChange,
    account,
    chainId,
    slider,
    inSufficient: committedInsufficient,
    valueLoading,
    currentQuote,
    noQuote,
    impact,
    skeletonLoading,
    disabled,
    sceneActive = true,
  } = props;
  const { t } = useTranslation();

  const { colors2024, styles } = useTheme2024({ getStyle });

  const isFrom = type === 'from';

  const openTokenModalRef = useRef<TokenSelectInst>(null);
  const amountInputRef = useRef<TextInput>(null);
  const { inputAccessoryViewID: amountAccessoryID, blurInput } =
    useKeyboardAccessoryInput({
      baseID: SWAP_AMOUNT_ACCESSORY_ID,
      inputRef: amountInputRef,
    });
  const handleTokenModalOpen = useCallback(() => {
    if (!valueLoading && !currentQuote && !isFrom) {
      openTokenModalRef?.current?.openTokenModal?.({ account });
    }
  }, [currentQuote, isFrom, valueLoading, account]);

  const preview = useAmountSliderPreview(slider, sceneActive, !!token?.amount);
  const value = preview.amount ?? committedAmount;
  const inSufficient = !preview.visible && committedInsufficient;

  const balance = useMemo(
    () => (token ? formatTokenAmount(tokenAmountBn(token).toString(10)) : 0),
    [token],
  );
  const usdValue = useMemo(
    () =>
      formatUsdValue(
        new BigNumber(value || 0).times(token?.price || 0).toString(10),
      ),
    [token?.price, value],
  );

  const onTokenSelect = useCallback(
    (newToken: TokenItem) => {
      onTokenChange(newToken);
      if (isFrom && newToken.id !== token?.id) {
        onValueChange?.('');
      }
    },
    [isFrom, onTokenChange, onValueChange, token?.id],
  );

  const onInputChange: (text: string) => void = useCallback(
    e => {
      onValueChange?.(formatTokenAmountInput(e, token?.decimals));
    },
    [onValueChange, token?.decimals],
  );

  const sliderTrackRef = useRef<View>(null);
  const Linear = useCallback(() => {
    return (
      <LinearGradient
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 0 }}
        // eslint-disable-next-line react-native/no-inline-styles
        style={{ height: '100%' }}
        colors={[colors2024['neutral-line'], colors2024['neutral-bg-2']]}
      />
    );
  }, [colors2024]);

  return (
    <Pressable style={styles.container} onPress={handleTokenModalOpen}>
      <View style={styles.top}>
        <Text style={styles.subTitle}>
          {isFrom ? t('page.swap.from') : t('page.swap.to')}
        </Text>
        {/*
          Keep the slider on screen for the whole pager transition; only the
          native gesture detaches while the scene is inactive (Fabric recycling).
        */}
        {slider && (
          <View style={styles.sliderContainer}>
            <View
              ref={sliderTrackRef}
              collapsable={false}
              style={styles.slider}>
              <Slider
                key={slider.key}
                allowTouchTrack={!disabled && !slider.disabled}
                disabled={disabled || slider.disabled}
                {...preview.gestureProps}
                style={styles.sliderInner}
                minimumValue={0}
                maximumValue={100}
                minimumTrackTintColor={colors2024['brand-default']}
                maximumTrackTintColor={colors2024['neutral-line']}
                step={1}
                thumbStyle={styles.thumbStyle}
                thumbProps={{
                  children: (
                    <View>
                      <View style={styles.outerThumb}>
                        <View style={styles.innerThumb} />
                      </View>
                    </View>
                  ),
                }}
              />
            </View>
            <SliderBubblePortal
              ref={preview.bubbleRef}
              trackRef={sliderTrackRef}
              slide={preview.percent}
              visible={preview.visible}
            />
            <Text style={styles.sliderValue}>{preview.percent}%</Text>
          </View>
        )}
      </View>

      <View style={styles.inputContainer}>
        <View style={styles.tokenSelectBox}>
          {isFrom ? (
            <TokenSelect
              ref={openTokenModalRef}
              deferModalMount
              token={token}
              onTokenChange={onTokenSelect}
              accountInScreen={account}
              chainId={chainId}
              type={'swapFrom'}
              placeholder={t('page.swap.search-by-name-address')}
            />
          ) : (
            <SwapToTokenSelect
              ref={openTokenModalRef}
              token={token}
              onTokenChange={onTokenSelect}
              accountInScreen={account}
              chainId={chainId}
              searchPlaceholder={t(
                'component.TokenSelector.searchPlaceHolder1',
              )}
            />
          )}

          <View style={styles.vecticalLine} />
        </View>

        {valueLoading && skeletonLoading ? (
          <CustomSkeleton
            animation="wave"
            LinearGradientComponent={Linear}
            style={styles.skeleton}
          />
        ) : isFrom ? (
          <>
            <AutoShrinkAmountTextInput
              ref={amountInputRef}
              inputAccessoryViewID={amountAccessoryID}
              editable={!disabled}
              contextMenuHidden={disabled}
              numberOfLines={1}
              multiline={false}
              spellCheck={false}
              textAlign="right"
              keyboardType="numeric"
              inputMode="decimal"
              placeholder="0"
              value={value}
              scrollEnabled={false}
              placeholderTextColor={colors2024['neutral-info']}
              onChangeText={onInputChange}
              style={[
                styles.input,
                isFrom && inSufficient && styles.inSufficient,
              ]}
            />
            <KeyboardAccessoryHost
              nativeID={amountAccessoryID}
              onDone={blurInput}
            />
          </>
        ) : (
          <AutoShrinkAmountText
            numberOfLines={1}
            style={StyleSheet.flatten([
              styles.input,
              valueLoading && styles.loadingOpacity,
            ])}>
            {noQuote ? '—' : value || '0'}
          </AutoShrinkAmountText>
        )}
      </View>

      <View style={styles.bottom}>
        <View style={styles.balanceContainer}>
          <RcIconWalletCC
            width={16}
            height={16}
            color={
              inSufficient
                ? colors2024['red-default']
                : colors2024['neutral-foot']
            }
          />
          <Text
            numberOfLines={1}
            ellipsizeMode="tail"
            style={[styles.balance, inSufficient && styles.inSufficient]}>
            {balance}
          </Text>
        </View>
        <View style={styles.usdValueContainer}>
          {valueLoading && skeletonLoading ? (
            <CustomSkeleton
              animation="wave"
              LinearGradientComponent={Linear}
              style={styles.skeleton2}
            />
          ) : (
            <Text
              numberOfLines={1}
              adjustsFontSizeToFit
              style={StyleSheet.flatten([
                styles.usdValue,
                valueLoading && styles.loadingOpacity,
              ])}>
              {!noQuote && usdValue}
              {!!impact && <Text style={styles.impact}> ({impact})</Text>}
            </Text>
          )}
        </View>
      </View>
    </Pressable>
  );
};

export const SwapTokenItem = React.memo(SwapTokenItemInner);

const getStyle = createGetStyles2024(({ colors2024 }) => ({
  container: {
    paddingHorizontal: 18,
    paddingVertical: 12,
    minHeight: 108,
  },
  impact: {
    color: colors2024['orange-default'],
    fontSize: 13,
    fontWeight: '700',
    fontFamily: 'SF Pro Rounded',
  },
  top: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  subTitle: {
    color: colors2024['neutral-secondary'],
    fontFamily: 'SF Pro Rounded',
    fontSize: 14,
    fontWeight: '500',
    lineHeight: 20,
  },
  sliderContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    position: 'relative',
    gap: 8,
  },
  slider: {
    width: 126,
    height: 4,
  },
  sliderInner: {
    width: '100%',
    height: 4,
  },
  sliderValue: {
    width: 40,
    textAlign: 'right',
    color: colors2024['brand-default'],
    fontSize: 13,
    fontWeight: '500',
    fontFamily: 'SF Pro',
  },
  input: {
    fontFamily: 'SF Pro Rounded',
    color: colors2024['neutral-title-1'],
    fontSize: 29,
    fontWeight: '800',
    paddingLeft: 0,
    borderWidth: 0,
    flex: 1,
    height: 36,
    lineHeight: 36,
    textAlign: 'right',
    textAlignVertical: 'center',
    includeFontPadding: false,
    padding: 0,
    overflow: 'hidden',
  },

  inSufficient: {
    color: colors2024['red-default'],
  },

  inputContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minWidth: 0,
    marginTop: 6,
    marginBottom: 6,
    height: 36,
  },
  tokenSelectBox: {
    flexDirection: 'row',
    alignItems: 'center',
    flexShrink: 0,
  },
  vecticalLine: {
    marginLeft: 12,
    marginRight: 12,
    borderWidth: 0,
    borderLeftWidth: 1,
    width: 0,
    height: 27,
    borderColor: colors2024['neutral-line'],
  },

  bottom: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  balanceContainer: {
    flexShrink: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 4,
  },
  balance: {
    flexShrink: 1,
    fontSize: 13,
    fontWeight: '400',
    maxWidth: 200,
    color: colors2024['neutral-foot'],
    fontFamily: 'SF Pro Rounded',
  },
  usdValueContainer: {
    flexShrink: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 4,
  },
  usdValue: {
    flexShrink: 1,
    fontSize: 13,
    color: colors2024['neutral-secondary'],
    fontWeight: '400',
    fontFamily: 'SF Pro Rounded',
  },
  skeleton: {
    overflow: 'hidden',
    backgroundColor: colors2024['neutral-line'],
    height: 36,
    width: 138,
    borderRadius: 100,
  },

  skeleton2: {
    backgroundColor: colors2024['neutral-line'],
    height: 18,
    width: 38,
    borderRadius: 100,
  },
  outerThumb: {
    width: 14,
    height: 14,
    borderRadius: 14,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: colors2024['neutral-bg-1'],
  },
  innerThumb: {
    width: 10,
    height: 10,
    borderRadius: 10,
    backgroundColor: colors2024['brand-default'],
  },

  insufficient: {
    color: colors2024['red-default'],
  },

  thumbStyle: {
    justifyContent: 'center',
    alignItems: 'center',
    width: 14,
    height: 14,
    backgroundColor: 'transparent',
  },
  loadingOpacity: {
    opacity: 0.5,
  },
}));
