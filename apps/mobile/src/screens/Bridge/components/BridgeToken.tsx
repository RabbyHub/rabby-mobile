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
import { createGetStylesTurbo } from '@/utils/styles';
import { useThemeTurbo } from '@/hooks/theme';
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

  const { colorsTurbo, styles } = useThemeTurbo({ getStyle });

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
        colors={[colorsTurbo['neutral-line'], colorsTurbo['neutral-bg-2']]}
      />
    );
  }, [colorsTurbo]);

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
                minimumTrackTintColor={colorsTurbo['brand-default']}
                maximumTrackTintColor={colorsTurbo['neutral-line']}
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
              {showNoQuote ? t('page.bridge.no-quote') : value?.toString() || 0}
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
                placeholderTextColor={colorsTurbo['neutral-info']}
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
              {<Text style={styles.value}>{useValue}</Text>}
            </View>
            <View style={styles.balanceContainer}>
              {
                <View style={styles.balanceWrapper}>
                  <RcIconWalletCC
                    width={16}
                    height={16}
                    color={
                      inSufficient
                        ? colorsTurbo['red-default']
                        : colorsTurbo['neutral-foot']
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

const getStyle = createGetStylesTurbo(({ colorsTurbo }) => ({
  container: {
    backgroundColor: colorsTurbo['neutral-bg-2'],
    borderRadius: 16,
    // borderWidth: 0.5,
    // borderColor: '#D0D8E0',
    height: 148,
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
    color: colorsTurbo['red-default'],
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
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 0.5,
    borderColor: colorsTurbo['neutral-line'],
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
    borderColor: colorsTurbo['neutral-line'],
  },
  headerText: {
    color: colorsTurbo['neutral-body'],
    fontWeight: '500',
    fontSize: 16,
    fontFamily: 'SF Pro Rounded',
    lineHeight: 20,
  },
  body: {
    // padding: 16,
    paddingHorizontal: 16,
  },
  inputContainer: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    height: 56,
    alignItems: 'center',
    minWidth: 0,
  },
  showNoQuoteText: {
    color: colorsTurbo['neutral-info'],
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
    color: colorsTurbo['neutral-title-1'],
    fontSize: 28,
    fontFamily: 'SF Pro Rounded',
    fontWeight: '700',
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
    color: colorsTurbo['red-default'],
  },
  skeleton: {
    // marginTop: 16,
    backgroundColor: colorsTurbo['neutral-line'],
    height: 36,
    width: 138,
    borderRadius: 100,
  },
  footer: {
    // marginTop: 14,
    color: colorsTurbo['neutral-foot'],
    fontSize: 14,
    fontFamily: 'SF Pro Rounded',
    fontWeight: '400',
    lineHeight: 18,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  balanceContainer: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  value: {
    fontSize: 13,
    color: '#6A7587',
  },
  infoIcon: {
    marginLeft: 4,
  },
  balanceWrapper: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
  },
  balanceText: {
    fontSize: 13,
    color: '#6A7587',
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
    color: colorsTurbo['brand-default'],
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
    backgroundColor: colorsTurbo['neutral-bg-1'],
  },
  innerThumb: {
    width: 10,
    height: 10,
    borderRadius: 10,
    backgroundColor: colorsTurbo['brand-default'],
  },
}));

export default BridgeToken;
