import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  View,
  TouchableOpacity,
  TouchableOpacityProps,
  Animated,
  StyleSheet,
} from 'react-native';
import BigNumber from 'bignumber.js';
import { Trans, useTranslation } from 'react-i18next';
import { useTheme2024 } from '@/hooks/theme';
import { createGetStyles2024 } from '@/utils/styles';
import { Input } from '@rneui/base';
import RcIconBluePolygon from '@/assets2024/icons/bridge/IconBluePolygon.svg';
import { formatSpeicalAmount } from '@rabby-wallet/biz-utils/dist/isomorphic/biz-number';
import { CustomSkeleton } from '@/components2024/CustomSkeleton';
import { WarningText } from './WarningText';
import { Text } from '@/components/Typography';

const BRIDGE_SLIPPAGE = ['0.5', '1'];

const SWAP_SLIPPAGE = ['1', '5'];

const BRIDGE_MAX_SLIPPAGE = 10;

const SWAP_MAX_SLIPPAGE = 50;

interface SlippageProps {
  value: string;
  displaySlippage: string;
  onChange: (n: string) => void;
  recommendValue?: number;
  autoSlippage: boolean;
  isCustomSlippage: boolean;
  setAutoSlippage: (boolean: boolean) => void;
  setIsCustomSlippage: (boolean: boolean) => void;
  type: 'swap' | 'bridge';
  isWrapToken?: boolean;
  autoSuggestSlippage?: string;
  loading?: boolean;
  onOptionsOpenChange?: (open: boolean) => void;
  /** swap only, overrides the default low slippage threshold (%) */
  lowSlippageThreshold?: number;
}

const SlippageItem = (props: TouchableOpacityProps & { active?: boolean }) => {
  const { styles } = useTheme2024({ getStyle });

  return (
    <TouchableOpacity
      activeOpacity={1}
      {...props}
      style={[styles.item, props.active && styles.itemActive, props.style]}
    />
  );
};

export const BridgeSlippage = (props: SlippageProps) => {
  const { t } = useTranslation();

  const { styles, colors2024 } = useTheme2024({ getStyle });

  const {
    value,
    displaySlippage,
    onChange,
    recommendValue,
    autoSlippage,
    setAutoSlippage,
    isCustomSlippage,
    setIsCustomSlippage,
    type,
    isWrapToken,
    autoSuggestSlippage,
    loading,
    onOptionsOpenChange,
    lowSlippageThreshold,
  } = props;
  const [slippageOpen, setSlippageOpen] = useState(false);
  const [customInputValue, setCustomInputValue] = useState(value);
  const customInputFocusedRef = useRef(false);
  const slippageOpenRef = useRef(false);
  const skipNextBlurCommitRef = useRef(false);

  const parentOpenRef = useRef(false);

  const [minimumSlippage, maximumSlippage, autoOpenMinimumSlippage] =
    useMemo(() => {
      if (type === 'swap') {
        return [lowSlippageThreshold ?? 0.1, 10, 0.1];
      }
      return [0.2, 3, 0.2];
    }, [lowSlippageThreshold, type]);

  const SLIPPAGE = useMemo(() => {
    if (type === 'swap') {
      return SWAP_SLIPPAGE;
    }
    return BRIDGE_SLIPPAGE;
  }, [type]);

  const MAX_SLIPPAGE = useMemo(() => {
    if (type === 'swap') {
      return SWAP_MAX_SLIPPAGE;
    }
    return BRIDGE_MAX_SLIPPAGE;
  }, [type]);
  const [isLow, isHigh] = useMemo(() => {
    return [
      value?.trim() !== '' && Number(value || 0) < minimumSlippage,
      value?.trim() !== '' && Number(value || 0) > maximumSlippage,
    ];
  }, [maximumSlippage, minimumSlippage, value]);

  useEffect(() => {
    if (
      !autoSlippage &&
      !isCustomSlippage &&
      SLIPPAGE.findIndex(item => item === value) === -1
    ) {
      setIsCustomSlippage(true);
    }
  }, [SLIPPAGE, autoSlippage, isCustomSlippage, setIsCustomSlippage, value]);

  const notifyOptionsOpenChange = useCallback(
    (open: boolean) => {
      if (parentOpenRef.current === open) {
        return;
      }
      parentOpenRef.current = open;
      onOptionsOpenChange?.(open);
    },
    [onOptionsOpenChange],
  );

  const setSlippageOptionsOpen = useCallback(
    (open: boolean, { notifyParent = true } = {}) => {
      if (slippageOpenRef.current !== open) {
        slippageOpenRef.current = open;
        if (!open) {
          customInputFocusedRef.current = false;
        }
        setSlippageOpen(open);
      }
      if (!open || notifyParent) {
        notifyOptionsOpenChange(open);
      }
    },
    [notifyOptionsOpenChange],
  );

  const setCustomInputFocused = useCallback((focused: boolean) => {
    customInputFocusedRef.current = focused;
  }, []);

  const setRecommendValue = useCallback(() => {
    const nextValue = new BigNumber(recommendValue || 0).times(100).toString();
    setCustomInputValue(nextValue);
    setCustomInputFocused(false);
    onChange(nextValue);
    setAutoSlippage(false);
    setIsCustomSlippage(false);
    setSlippageOptionsOpen(false);
  }, [
    onChange,
    recommendValue,
    setCustomInputValue,
    setAutoSlippage,
    setIsCustomSlippage,
    setCustomInputFocused,
    setSlippageOptionsOpen,
  ]);

  const tips = useMemo(() => {
    if (isLow) {
      return t(
        'page.swap.low-slippage-may-cause-failed-transactions-due-to-high-volatility',
      );
    }
    if (isHigh) {
      return t(
        'page.swap.transaction-might-be-frontrun-because-of-high-slippage-tolerance',
      );
    }
    if (recommendValue) {
      return (
        <Text>
          <Trans
            i18nKey="page.swap.recommend-slippage"
            value={{
              slippage: new BigNumber(recommendValue || 0)
                .times(100)
                .toString(),
            }}
            t={t}>
            To prevent front-running, we recommend a slippage of{' '}
            <Text onPress={setRecommendValue}>
              {{
                //@ts-expect-error  No overload matches this call.
                slippage: new BigNumber(recommendValue || 0)
                  .times(100)
                  .toString(),
              }}
            </Text>
            %
          </Trans>
        </Text>
      );
    }

    return null;
  }, [isHigh, isLow, recommendValue, setRecommendValue, t]);

  const onInputChange = useCallback(
    (input: string) => {
      const text = formatSpeicalAmount(input);
      const v = formatSpeicalAmount(text);
      if (/^\d*(\.\d*)?$/.test(v)) {
        setIsCustomSlippage(true);
        setCustomInputValue(
          Number(text) > MAX_SLIPPAGE ? `${MAX_SLIPPAGE}` : text,
        );
      }
    },
    [MAX_SLIPPAGE, setCustomInputValue, setIsCustomSlippage],
  );

  // The parent pauses quote auto-refresh while the options are open. Opening
  // them only to show the wider volatile-pair tip must not pause it; editing
  // the custom input still does.
  const isVolatileOnlyLow =
    isLow && !isHigh && Number(value || 0) >= autoOpenMinimumSlippage;

  useEffect(() => {
    if (tips) {
      setSlippageOptionsOpen(true, { notifyParent: !isVolatileOnlyLow });
    }
  }, [isVolatileOnlyLow, setSlippageOptionsOpen, tips]);

  useEffect(() => {
    return () => {
      if (parentOpenRef.current) {
        onOptionsOpenChange?.(false);
      }
    };
  }, [onOptionsOpenChange]);

  useEffect(() => {
    if (!customInputFocusedRef.current) {
      setCustomInputValue(value);
    }
  }, [value]);

  const commitCustomInput = useCallback(() => {
    if (skipNextBlurCommitRef.current) {
      skipNextBlurCommitRef.current = false;
      return;
    }
    if (customInputValue === value) {
      return;
    }

    setAutoSlippage(false);
    setIsCustomSlippage(true);
    onChange(customInputValue);
  }, [customInputValue, onChange, setAutoSlippage, setIsCustomSlippage, value]);

  if (type === 'swap' && isWrapToken) {
    return (
      <View style={styles.container}>
        <Text style={styles.text}>{t('page.swap.slippage-tolerance')}</Text>
        <View style={styles.valueContainer}>
          <Text style={styles.wrapSlippage}>
            {t('page.swap.no-slippage-for-wrap')}
          </Text>
        </View>
      </View>
    );
  }

  return (
    <View>
      <TouchableOpacity
        style={styles.container}
        onPress={() => setSlippageOptionsOpen(!slippageOpenRef.current)}>
        <Text style={styles.text}>{t('page.swap.slippage-tolerance')}</Text>
        <View style={styles.valueContainer}>
          {type === 'swap' && autoSlippage && loading ? (
            <CustomSkeleton style={styles.autoSlippageSkeleton} />
          ) : (
            <>
              <Text style={[styles.value, !!tips && styles.warning]}>
                {type === 'swap' && autoSlippage
                  ? autoSuggestSlippage || displaySlippage
                  : displaySlippage}
                %
              </Text>
              <Animated.View
                style={{
                  transform: [{ rotate: slippageOpen ? '180deg' : '0deg' }],
                }}>
                <RcIconBluePolygon
                  color={
                    tips
                      ? colors2024['orange-default']
                      : colors2024['brand-default']
                  }
                />
              </Animated.View>
            </>
          )}
        </View>
      </TouchableOpacity>
      {slippageOpen && (
        <View style={styles.selectContainer}>
          <View style={styles.listContainer}>
            <SlippageItem
              active={autoSlippage}
              onPressIn={() => {
                if (customInputFocusedRef.current) {
                  skipNextBlurCommitRef.current = true;
                }
              }}
              onPress={() => {
                if (autoSlippage) {
                  setSlippageOptionsOpen(false);
                  return;
                }
                setCustomInputValue(value);
                setCustomInputFocused(false);
                onChange(value);
                setAutoSlippage(true);
                setIsCustomSlippage(false);
                setSlippageOptionsOpen(false);
              }}>
              <Text style={[styles.input, autoSlippage && styles.activeText]}>
                {t('page.swap.Auto')}
              </Text>
            </SlippageItem>

            {SLIPPAGE.map(e => (
              <SlippageItem
                key={e}
                active={!autoSlippage && !isCustomSlippage && e === value}
                onPressIn={() => {
                  if (customInputFocusedRef.current) {
                    skipNextBlurCommitRef.current = true;
                  }
                }}
                onPress={() => {
                  setCustomInputValue(e);
                  setCustomInputFocused(false);
                  setIsCustomSlippage(false);
                  setAutoSlippage(false);
                  onChange(e);
                  setSlippageOptionsOpen(false);
                }}>
                <Text
                  style={[
                    styles.input,
                    !autoSlippage &&
                      !isCustomSlippage &&
                      e === value &&
                      styles.activeText,
                  ]}>
                  {e}%
                </Text>
              </SlippageItem>
            ))}

            <SlippageItem
              style={[
                styles.inputItem,
                isCustomSlippage && { borderColor: colors2024['blue-default'] },
              ]}
              active={isCustomSlippage && !autoSlippage}>
              <Input
                errorStyle={styles.errorStyle}
                inputContainerStyle={styles.inputContainerStyle}
                inputStyle={styles.input}
                value={customInputValue}
                onPressIn={() => {
                  skipNextBlurCommitRef.current = false;
                  if (!customInputFocusedRef.current) {
                    setCustomInputValue(value);
                  }
                  setIsCustomSlippage(true);
                }}
                onFocus={() => {
                  if (!customInputFocusedRef.current) {
                    setCustomInputValue(value);
                  }
                  notifyOptionsOpenChange(true);
                  setCustomInputFocused(true);
                  setIsCustomSlippage(true);
                }}
                onChangeText={onInputChange}
                onBlur={() => {
                  const shouldSkipCommit = skipNextBlurCommitRef.current;
                  setCustomInputFocused(false);
                  commitCustomInput();
                  if (!shouldSkipCommit) {
                    setSlippageOptionsOpen(false);
                  }
                }}
                onSubmitEditing={() => {
                  setCustomInputFocused(false);
                  commitCustomInput();
                  setSlippageOptionsOpen(false);
                }}
                placeholder="0.1"
                keyboardType="numeric"
                rightIcon={<Text style={styles.input}>%</Text>}
              />
            </SlippageItem>
          </View>
        </View>
      )}
      {!!tips && slippageOpen && <WarningText>{tips}</WarningText>}
    </View>
  );
};

const getStyle = createGetStyles2024(({ colors2024 }) => ({
  container: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    height: 20,
  },
  text: {
    fontSize: 14,
    fontWeight: '400',
    fontFamily: 'SF Pro Rounded',
    lineHeight: 18,
    color: colors2024['neutral-secondary'],
  },
  valueContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    height: 20,
  },
  autoSlippageSkeleton: {
    width: 131,
    height: 20,
    borderRadius: 100,
    borderCurve: 'continuous',
  },
  value: {
    fontSize: 16,
    fontWeight: '700',
    fontFamily: 'SF Pro Rounded',
    lineHeight: 18,
    color: colors2024['brand-default'],
  },
  warning: {
    color: colors2024['orange-default'],
  },
  selectContainer: {
    marginTop: 8,
  },
  input: {
    fontSize: 14,
    fontWeight: '500',
    fontFamily: 'SF Pro Rounded',
    color: colors2024['neutral-body'],
  },
  inputContainerStyle: {
    borderWidth: 0,
    borderBottomWidth: 0,
  },
  errorStyle: {
    margin: 0,
    padding: 0,
    maxHeight: 0,
    overflow: 'hidden',
  },
  item: {
    flexDirection: 'row',
    backgroundColor: colors2024['neutral-bg-2'],
    justifyContent: 'center',
    alignItems: 'center',
    height: 40,
    width: 68,
    borderRadius: 6,
    borderCurve: 'continuous',
  },
  itemActive: {
    backgroundColor: colors2024['brand-light-1'],
    borderColor: colors2024['brand-default'],
    borderWidth: StyleSheet.hairlineWidth,
  },
  listContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  inputItem: {
    flex: 1,
    borderColor: colors2024['neutral-line'],
    borderWidth: StyleSheet.hairlineWidth,
  },
  wrapSlippage: {
    color: colors2024['neutral-foot'],
    fontSize: 16,
    fontFamily: 'SF Pro Rounded',
    fontWeight: '500',
    lineHeight: 18,
  },
  activeText: {
    color: colors2024['brand-default'],
  },
}));
