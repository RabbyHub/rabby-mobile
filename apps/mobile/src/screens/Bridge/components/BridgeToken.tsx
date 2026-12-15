import React, { useCallback, useEffect, useMemo, useRef } from 'react';
import { View, StyleSheet } from 'react-native';
import { useTranslation } from 'react-i18next';
import type { TokenItem } from '@rabby-wallet/rabby-api/dist/types';
import BigNumber from 'bignumber.js';
import { tokenAmountBn } from '@/screens/Swap/utils';
import { ChainInfo } from './ChainInfo';
import BridgeToTokenSelect from './BridgeToTokenSelect';
import { findChainByEnum } from '@/utils/chain';
import type { CHAINS_ENUM } from '@/types/chain';
import {
  formatTokenAmount,
  formatTokenAmountInput,
  formatUsdValue,
} from '@/utils/number';
import TokenSelect from '@/screens/Swap/components/TokenSelect';
import { createGetStyles2024 } from '@/utils/styles';
import { useTheme2024 } from '@/hooks/theme';
import { GestureSlider as Slider } from '@/components/GestureSlider';
import {
  useAmountSliderPreview,
  type AmountSlider,
} from '@/screens/SwapBridge/hooks/useAmountSliderPreview';
import LinearGradient from 'react-native-linear-gradient';
import RcIconWalletCC from '@/assets2024/icons/swap/wallet-cc.svg';
import type { Account } from '@/core/startupServices/preference';
import type { TokenItemMaybeWithOwner } from '@/databases/hooks/token';
import { CustomSkeleton } from '@/components2024/CustomSkeleton';
import {
  KeyboardAccessoryHost,
  useKeyboardAccessoryInput,
} from '@/components/KeyboardAccessory';
import useAutoFocusInput from '@/hooks/useAutoFocusInput';
import { SliderBubblePortal } from '@/screens/Swap/components/Slider';
import { Text } from '@/components/Typography';
import {
  AutoShrinkAmountText,
  AutoShrinkAmountTextInput,
} from '@/components/AutoShrinkAmountTextInput';

/** iOS accessory id prefix; `useKeyboardAccessoryInput` adds the per-input suffix. */
export const BRIDGE_AMOUNT_ACCESSORY_ID = 'bridge-amount-accessory';

const BridgeTokenInner = ({
  type = 'from',
  token,
  account,
  chain,
  onChangeToken,
  onChangeChain,
  value: committedAmount,
  onInputChange,
  valueLoading,
  fromChainId,
  fromTokenId,
  noQuote,
  impact,
  priceWarning,
  inSufficient: committedInsufficient,
  skeletonLoading,
  disabled,
  sceneActive = true,
  clearOnDisabled,
  slider,
}: {
  account: Account | null;
  chain?: CHAINS_ENUM;
  excludeChains?: CHAINS_ENUM[];
  onChangeToken: (token: TokenItem | TokenItemMaybeWithOwner) => void;
  onChangeChain: (chain: CHAINS_ENUM) => void;
  value?: string | number;
  impact?: string;
  priceWarning?: boolean;
  onInputChange?: (v: string) => void;
  valueLoading?: boolean;
  fromChainId?: string;
  fromTokenId?: string;
  noQuote?: boolean;
  inSufficient?: boolean;
  skeletonLoading?: boolean;
  disabled?: boolean;
  sceneActive?: boolean;
  clearOnDisabled?: boolean;
} & (
  | {
      type?: 'from';
      slider: AmountSlider;
      token?: TokenItemMaybeWithOwner;
    }
  | {
      type: 'to';
      slider?: never;
      token?: TokenItem;
    }
)) => {
  const { t } = useTranslation();

  const { colors2024, styles } = useTheme2024({ getStyle });

  const isFromToken = type === 'from';
  const isToToken = type === 'to';

  const name = isFromToken ? t('page.bridge.From') : t('page.bridge.To');
  const chainObj = findChainByEnum(chain);
  const { inputCallbackRef, inputRef: bridgeInputRef } =
    useAutoFocusInput(true);
  const { inputAccessoryViewID: amountAccessoryID, blurInput } =
    useKeyboardAccessoryInput({
      baseID: BRIDGE_AMOUNT_ACCESSORY_ID,
      inputRef: bridgeInputRef,
    });

  const showNoQuote = useMemo(
    () => isToToken && !!noQuote,
    [noQuote, isToToken],
  );

  const preview = useAmountSliderPreview(slider, sceneActive, !!token?.amount);
  const value = preview.amount ?? committedAmount;
  const inSufficient = !preview.visible && committedInsufficient;
  const useValue = useMemo(() => {
    if (token && value) {
      return formatUsdValue(
        new BigNumber(value).multipliedBy(token.price || 0).toString(),
      );
    }
    return '$0.00';
  }, [token, value]);

  const inputChange = React.useCallback(
    (text: string) => {
      onInputChange?.(formatTokenAmountInput(text, token?.decimals));
    },
    [onInputChange, token?.decimals],
  );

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

  const sliderTrackRef = useRef<View>(null);
  useEffect(() => {
    if (isFromToken && disabled && clearOnDisabled) {
      onInputChange?.('');
    }
  }, [isFromToken, disabled, clearOnDisabled, onInputChange]);

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <Text style={styles.headerText}>{name}</Text>
        <ChainInfo
          type={isToToken ? 'to' : 'from'}
          hideTestnetTab={true}
          style={styles.chainSelector}
          chainEnum={chain}
          onChange={onChangeChain}
          account={account!}
          // excludeChains={excludeChains}
          // supportChains={supportedChains}
        />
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

      <View style={styles.body}>
        <View style={styles.inputContainer}>
          {valueLoading && skeletonLoading ? (
            <CustomSkeleton
              animation="wave"
              LinearGradientComponent={Linear}
              style={styles.skeleton}
            />
          ) : isToToken ? (
            <AutoShrinkAmountText
              numberOfLines={1}
              style={StyleSheet.flatten([
                styles.input,
                styles.inputLeft,
                (showNoQuote || !value) && styles.showNoQuoteText,
                valueLoading && styles.loadingOpacity,
              ])}>
              {showNoQuote ? '—' : value?.toString() || 0}
            </AutoShrinkAmountText>
          ) : (
            <View style={[styles.inputBox]}>
              <AutoShrinkAmountTextInput
                inputAccessoryViewID={amountAccessoryID}
                contextMenuHidden={disabled}
                editable={!disabled}
                numberOfLines={1}
                multiline={false}
                textAlign="left"
                keyboardType="numeric"
                inputMode="decimal"
                placeholderTextColor={colors2024['neutral-info']}
                style={[
                  styles.input,
                  styles.inputLeft,
                  inSufficient && styles.insufficientInput,
                ]}
                placeholder={'0'}
                scrollEnabled={false}
                value={value?.toString()}
                onChangeText={inputChange}
                ref={inputCallbackRef}
              />
              <KeyboardAccessoryHost
                nativeID={amountAccessoryID}
                onDone={blurInput}
              />
            </View>
          )}
          <View style={styles.vecticalLine} />
          <View style={styles.tokenSelectBox}>
            {isToToken ? (
              <BridgeToTokenSelect
                fromChainId={fromChainId!}
                fromTokenId={fromTokenId!}
                token={token}
                address={account?.address}
                onTokenChange={onChangeToken}
                chainId={chainObj?.serverId!}
                placeholder={t('page.swap.search-by-name-address')}
              />
            ) : (
              <TokenSelect
                deferModalMount
                // fromChainId={fromChainId!}
                // fromTokenId={fromTokenId!}
                accountInScreen={account}
                token={token}
                onTokenChange={onChangeToken}
                chainId={chainObj?.serverId!}
                type={'bridgeFrom'}
                placeholder={t('page.swap.search-by-name-address')}
                // supportChains={supportedChains}
              />
            )}
          </View>
        </View>
        {
          <View style={[styles.footer, valueLoading && styles.loadingOpacity]}>
            <View style={styles.balanceContainer}>
              {!showNoQuote && !(valueLoading && skeletonLoading) && (
                <Text
                  style={styles.value}
                  numberOfLines={1}
                  adjustsFontSizeToFit>
                  {useValue}
                  {!!impact && (
                    <Text style={priceWarning ? styles.impact : styles.value}>
                      {' '}
                      ({impact})
                    </Text>
                  )}
                </Text>
              )}
            </View>
            <View style={styles.balanceContainer}>
              {
                <View style={styles.balanceWrapper}>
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
                    style={[
                      styles.balanceText,
                      inSufficient && styles.insufficientInput,
                    ]}>
                    {token
                      ? formatTokenAmount(tokenAmountBn(token).toString(10)) ||
                        '0'
                      : 0}
                  </Text>
                </View>
              }
            </View>
          </View>
        }
      </View>
    </View>
  );
};

const BridgeToken = React.memo(BridgeTokenInner);

const getStyle = createGetStyles2024(({ colors2024 }) => ({
  container: {
    backgroundColor: colors2024['neutral-bg-2'],
    borderRadius: 16,
    // borderWidth: 0.5,
    // borderColor: '#D0D8E0',
    minHeight: 138,
    // width: '100%',
  },
  inSufficient: {
    flexDirection: 'row',
    alignItems: 'center',
    // marginTop: 16,
    // marginHorizontal: 20,
  },
  inSufficientText: {
    fontSize: 12,
    fontFamily: 'SF Pro Rounded',
    color: colors2024['red-default'],
    fontWeight: '400',
  },
  tokenSelectBox: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    // justifyContent: 'center',
    paddingHorizontal: 18,
    paddingVertical: 6,
    borderBottomWidth: 0.5,
    borderColor: colors2024['neutral-line'],
  },
  headerRight: {},
  chainSelector: {
    height: 32,
    marginLeft: 8,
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
  headerText: {
    color: colors2024['neutral-body'],
    fontWeight: '500',
    fontSize: 16,
    fontFamily: 'SF Pro Rounded',
    lineHeight: 20,
  },
  body: {
    paddingHorizontal: 18,
    paddingBottom: 12,
  },
  inputContainer: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    height: 56,
    alignItems: 'center',
    minWidth: 0,
  },
  showNoQuoteText: {
    color: colors2024['neutral-info'],
  },
  inputBox: {
    flex: 1,
    height: 36,
  },
  input: {
    flex: 1,
    textAlign: 'right',
    paddingVertical: 0,
    paddingBottom: 0,
    textAlignVertical: 'center',
    justifyContent: 'center',
    color: colors2024['neutral-title-1'],
    fontSize: 29,
    fontFamily: 'SF Pro Rounded',
    fontWeight: '800',
    height: 36,
    lineHeight: 36,
    includeFontPadding: false,
    paddingLeft: 0,
    borderWidth: 0,
    overflow: 'hidden',
  },
  inputLeft: {
    textAlign: 'left',
  },
  insufficientInput: {
    color: colors2024['red-default'],
  },
  skeleton: {
    // marginTop: 16,
    backgroundColor: colors2024['neutral-line'],
    height: 36,
    width: 138,
    borderRadius: 100,
  },
  footer: {
    // marginTop: 14,
    color: colors2024['neutral-foot'],
    fontSize: 14,
    fontFamily: 'SF Pro Rounded',
    fontWeight: '400',
    lineHeight: 18,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  balanceContainer: {
    flexShrink: 1,
    flexDirection: 'row',
    alignItems: 'center',
  },
  impact: {
    color: colors2024['orange-default'],
    fontFamily: 'SF Pro Rounded',
    fontSize: 13,
    fontWeight: '700',
  },
  value: {
    flexShrink: 1,
    fontSize: 13,
    color: colors2024['neutral-foot'],
  },
  infoIcon: {
    marginLeft: 4,
  },
  balanceWrapper: {
    flexShrink: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
  },
  balanceText: {
    flexShrink: 1,
    fontSize: 13,
    color: colors2024['neutral-foot'],
    maxWidth: 220,
  },
  loadingOpacity: {
    opacity: 0.5,
  },
  sliderContainer: {
    flex: 1,
    marginLeft: 8,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    position: 'relative',
    gap: 0,
  },
  slider: {
    maxWidth: 126,
    flex: 1,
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
  thumbStyle: {
    justifyContent: 'center',
    alignItems: 'center',
    width: 14,
    height: 14,
    backgroundColor: 'transparent',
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
}));

export default BridgeToken;
