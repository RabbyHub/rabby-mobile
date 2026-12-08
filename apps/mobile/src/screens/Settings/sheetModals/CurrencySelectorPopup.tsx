import { atom, useAtom } from 'jotai';
import React, {
  useCallback,
  useDeferredValue,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { Keyboard, useWindowDimensions, View } from 'react-native';

import { RcIconCheckmarkCC } from '@/assets/icons/common';

import { AppBottomSheetModal } from '@/components';
import AutoLockView from '@/components/AutoLockView';
import { AppBottomSheetTextInput } from '@/components/customized/BottomSheetTextInput';
import { makeBottomSheetProps } from '@/components/GlobalBottomSheetModal/utils-help';
import {
  NextSearchBar,
  NextSearchBarMethods,
} from '@/components2024/SearchBar';
import { useThemeTurbo } from '@/hooks/theme';
import { useCurrency } from '@/hooks/useCurrency';
import { createGetStylesTurbo } from '@/utils/styles';
import { BottomSheetScrollView } from '@gorhom/bottom-sheet';
import FastImage from 'react-native-fast-image';
import { TouchableOpacity } from 'react-native-gesture-handler';
import { useTranslation } from 'react-i18next';
import { sortBy, uniq } from 'lodash';
import { CurrencyItem } from '@rabby-wallet/rabby-api/dist/types';
import { Text } from '@/components/Typography';

const visibleAtom = atom(false);
export function useCurrentCurrencyVisible() {
  const [isShowCurrencyPopup, setIsShowCurrencyPopup] = useAtom(visibleAtom);
  const { currency } = useCurrency();

  return {
    currency,
    isShowCurrencyPopup,
    setIsShowCurrencyPopup,
  };
}

export function CurrencySelectorPopup({
  onCancel,
  onSelectCurrency,
}: RNViewProps & {
  onCancel?(): void;
  onSelectCurrency?(item: CurrencyItem): void;
}) {
  const modalRef = useRef<AppBottomSheetModal>(null);

  const { styles, colors, colorsTurbo, isLight } = useThemeTurbo({ getStyle });
  const { t } = useTranslation();

  const { currencyStore, currency, setCurrentCurrency } = useCurrency();
  const { isShowCurrencyPopup: visible, setIsShowCurrencyPopup } =
    useCurrentCurrencyVisible();

  const searchRef = useRef<NextSearchBarMethods>(null);
  const [isFocus, setIsFocus] = useState(false);
  const [searchText, setSearchText] = useState('');

  const resetSearch = useCallback(() => {
    searchRef.current?.blur();
    Keyboard.dismiss();
    setIsFocus(false);
    setSearchText('');
  }, []);

  const handleCancel = useCallback(() => {
    resetSearch();
    setIsShowCurrencyPopup(false);
    onCancel?.();
  }, [resetSearch, setIsShowCurrencyPopup, onCancel]);

  const inputNotActiveAndNoQuery = !searchText && !isFocus;

  const deferredSearchText = useDeferredValue(searchText);

  const sortedList = useMemo(() => {
    const topList = uniq([currency.code, 'BTC', 'ETH', 'USD', 'EUR']);

    return [
      ...topList.map(code => {
        return currencyStore.currencyList.find(item => {
          return item.code === code;
        });
      }),
      ...sortBy(
        currencyStore.currencyList.filter(item => !topList.includes(item.code)),
        item => {
          return item.code;
        },
      ),
    ].filter(Boolean) as CurrencyItem[];
  }, [currency.code, currencyStore.currencyList]);

  const list = useMemo(() => {
    if (!deferredSearchText.trim()) {
      return sortedList;
    }
    return sortedList.filter(item => {
      return (
        item.code.toLowerCase().includes(deferredSearchText.toLowerCase()) ||
        item.symbol.toLowerCase().includes(deferredSearchText.toLowerCase())
      );
    });
  }, [deferredSearchText, sortedList]);

  const { height } = useWindowDimensions();
  const maxHeight = useMemo(() => {
    return height - 200;
  }, [height]);

  useEffect(() => {
    if (visible) {
      modalRef.current?.present();
      setIsFocus(false);
      setSearchText('');
    } else {
      modalRef.current?.close();
    }
  }, [visible]);

  return (
    <AppBottomSheetModal
      ref={modalRef}
      index={0}
      snapPoints={[maxHeight]}
      {...makeBottomSheetProps({
        colors: colorsTurbo,
        linearGradientType: isLight ? 'bg0' : 'bg1',
      })}
      onDismiss={handleCancel}
      keyboardBehavior="extend"
      keyboardBlurBehavior="restore"
      enableBlurKeyboardOnGesture
      enableContentPanningGesture={true}>
      <AutoLockView as="View" style={[styles.container]}>
        <View>
          <Text style={styles.title}>{t('page.setting.currency')}</Text>
          <View style={styles.searchContainer}>
            <NextSearchBar
              ref={searchRef}
              inputComponent={AppBottomSheetTextInput}
              value={searchText}
              onChangeText={setSearchText}
              inputContainerStyle={{
                justifyContent: inputNotActiveAndNoQuery
                  ? 'center'
                  : 'flex-start',
              }}
              inputStyle={{ flex: inputNotActiveAndNoQuery ? 0 : 1 }}
              onBlur={() => {
                setIsFocus(false);
              }}
              onFocus={() => {
                setIsFocus(true);
              }}
              placeholder={t('page.setting.searchCurrency')}
              onCancel={resetSearch}
            />
            {inputNotActiveAndNoQuery ? (
              <TouchableOpacity
                accessibilityRole="button"
                accessibilityLabel={t('page.setting.searchCurrency')}
                activeOpacity={1}
                style={styles.searchTapMask}
                onPress={() => searchRef.current?.focus()}
              />
            ) : null}
          </View>
        </View>
        <BottomSheetScrollView
          style={styles.list}
          keyboardShouldPersistTaps="handled"
          onStartShouldSetResponder={() => {
            Keyboard.dismiss();
            return false;
          }}
          contentContainerStyle={styles.listContent}
          showsVerticalScrollIndicator={false}>
          {list.map((item, idx) => {
            const isSelected = currency.code === item.code;

            return (
              <TouchableOpacity
                key={item.code}
                onPress={() => {
                  if (!isSelected) {
                    setCurrentCurrency(item.code);
                    onSelectCurrency?.(item);
                  }
                  setIsShowCurrencyPopup(false);
                }}>
                <View style={styles.listItem}>
                  <FastImage
                    style={styles.icon}
                    source={{
                      uri: item.logo_url,
                    }}
                  />
                  <Text style={styles.label}>
                    {item.code} ({item.symbol})
                  </Text>
                  {isSelected ? (
                    <View style={styles.extra}>
                      <RcIconCheckmarkCC color={colors['green-default']} />
                    </View>
                  ) : null}
                </View>
              </TouchableOpacity>
            );
          })}
        </BottomSheetScrollView>
      </AutoLockView>
    </AppBottomSheetModal>
  );
}

const getStyle = createGetStylesTurbo(({ colorsTurbo, isLight }) => {
  return {
    container: {
      paddingHorizontal: 16,
      display: 'flex',
      flexDirection: 'column',
      height: '100%',
    },
    title: {
      fontFamily: 'SF Pro Rounded',
      fontSize: 20,
      lineHeight: 24,
      fontWeight: '800',
      color: colorsTurbo['neutral-title-1'],
      textAlign: 'center',
      marginBottom: 14,
    },
    searchContainer: {
      marginBottom: 14,
      position: 'relative',
    },
    searchTapMask: {
      position: 'absolute',
      top: 0,
      bottom: 0,
      left: 0,
      right: 0,
    },

    list: {
      width: '100%',
      paddingBottom: 56,
      flex: 1,
    },
    listContent: {
      display: 'flex',
      flexDirection: 'column',
      gap: 8,
      paddingBottom: 56,
    },
    listItem: {
      display: 'flex',
      flexDirection: 'row',
      alignItems: 'center',
      gap: 12,
      borderRadius: 16,
      borderCurve: 'continuous',
      backgroundColor: isLight
        ? colorsTurbo['neutral-bg-1']
        : colorsTurbo['neutral-bg-2'],
      paddingVertical: 20,
      paddingHorizontal: 24,

      width: '100%',
    },

    icon: {
      width: 32,
      height: 32,
      borderRadius: 10000,
      borderCurve: 'continuous',
    },

    label: {
      fontFamily: 'SF Pro Rounded',
      fontSize: 16,
      lineHeight: 20,
      fontWeight: '700',
      color: colorsTurbo['neutral-title-1'],
    },
    extra: {
      marginLeft: 'auto',
    },
  };
});
