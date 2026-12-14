import CloseEdit from '@/assets2024/icons/perps/PerpsSimpleAccount/limit-edit.svg';
import { SIMPLE_ACCOUNT_COLORS } from './account/visual';
import React, { useEffect, useMemo, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import {
  Alert,
  Platform,
  StyleSheet,
  TouchableOpacity,
  View,
} from 'react-native';

import { AppBottomSheetModal } from '@/components/customized/BottomSheet';
import AutoLockView from '@/components/AutoLockView';
import { Button } from '@/components2024/Button';
import { makeBottomSheetProps } from '@/components/GlobalBottomSheetModal/utils-help';
import { useThemeTurbo } from '@/hooks/theme';
import { splitNumberByStep } from '@/utils/number';
import {
  computeLimitPriceDeviation,
  formatPerpsCoin,
  formatTpOrSlPrice,
} from '@/utils/perps';
import { PERPS_LIMIT_PRICE_CONFIRM_PCT } from '@/constant/perps';
import { createGetStylesTurbo } from '@/utils/styles';
import { BottomSheetTextInput, BottomSheetView } from '@gorhom/bottom-sheet';
import { useMemoizedFn, useRequest } from 'ahooks';
import IconPerpEdit from '@/assets2024/icons/perps/IconPerpEdit.svg';
import { useSlTpUsdInput } from '@/hooks/useUsdInput';
import { Text } from '@/components/Typography';
import {
  BOTTOM_BUTTON_SINGLE_HEIGHT,
  BOTTOM_BUTTON_TITLE_STYLE,
  BOTTOM_BUTTON_TOP_OFFSET,
  getBottomButtonBottomOffset,
} from '@/constant/layout';

interface Props {
  variant?: 'close';
  coin: string;
  quoteAsset: string;
  markPrice: number;
  szDecimals: number;
  direction: 'Long' | 'Short';
  initLimitPrice: string;
  handleSetLimitPx: (price: string) => Promise<void> | void;
}

const QUICK_OPTIONS: { label: string; pct: number | 'mid' }[] = [
  { label: '-1%', pct: -0.01 },
  { label: '-0.3%', pct: -0.003 },
  { label: 'Mid', pct: 'mid' },
  { label: '+0.3%', pct: 0.003 },
  { label: '+1%', pct: 0.01 },
];

export const PerpEditLimitPriceTag: React.FC<Props> = ({
  coin,
  variant,
  quoteAsset,
  markPrice,
  szDecimals,
  direction,
  initLimitPrice,
  handleSetLimitPx,
}) => {
  const modalRef = useRef<AppBottomSheetModal>(null);
  const [modalVisible, setModalVisible] = React.useState(false);
  // Guards against phantom taps re-opening the modal during the close animation.
  const isPresentingRef = useRef(false);
  const { t } = useTranslation();
  const { styles, colorsTurbo } = useThemeTurbo({ getStyle });
  const {
    value: limitPrice,
    onChangeText: setLimitPrice,
    displayedValue,
  } = useSlTpUsdInput({ szDecimals });

  const deviation = useMemo(
    () => computeLimitPriceDeviation(limitPrice, markPrice),
    [limitPrice, markPrice],
  );

  const hasValue = Number(limitPrice) > 0;

  const isValid = hasValue;

  const handleQuickPress = useMemoizedFn(
    (opt: (typeof QUICK_OPTIONS)[number]) => {
      const targetPx =
        opt.pct === 'mid' ? markPrice : markPrice * (1 + opt.pct);
      const next = formatTpOrSlPrice(targetPx, szDecimals);
      setLimitPrice(next);
    },
  );

  const handleInputChange = useMemoizedFn((v: string) => {
    setLimitPrice(v);
  });

  useEffect(() => {
    if (modalVisible) {
      if (isPresentingRef.current) {
        return;
      }
      isPresentingRef.current = true;
      modalRef.current?.present();
      if (initLimitPrice) {
        setLimitPrice(initLimitPrice);
      } else {
        handleQuickPress({ label: 'Mid', pct: 'mid' });
      }
    } else {
      // dismiss() (not close()) so a sibling popup's present() can't reorder
      // the gorhom stack and re-show this modal.
      modalRef.current?.dismiss();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [modalVisible]);

  const { runAsync: handleSet, loading } = useRequest(
    async () => {
      await handleSetLimitPx(limitPrice);
    },
    {
      manual: true,
      onSuccess: () => setModalVisible(false),
    },
  );

  const handleConfirmPress = useMemoizedFn(() => {
    if (loading || !hasValue) {
      return;
    }
    if (deviation >= PERPS_LIMIT_PRICE_CONFIRM_PCT) {
      Alert.alert(
        t('page.perpsDetail.PerpEditLimitPriceTag.confirmTitle'),
        t('page.perpsDetail.PerpEditLimitPriceTag.confirmMessage'),
        [
          {
            text: t('page.perpsDetail.PerpEditLimitPriceTag.confirmCancel'),
            style: 'cancel',
          },
          {
            text: t('page.perpsDetail.PerpEditLimitPriceTag.confirmContinue'),
            style: 'default',
            onPress: () => handleSet(),
          },
        ],
      );
      return;
    }
    handleSet();
  });

  const title =
    direction === 'Long'
      ? t('page.perpsDetail.PerpEditLimitPriceTag.setLimitBuyPrice')
      : t('page.perpsDetail.PerpEditLimitPriceTag.setLimitSellPrice');

  return (
    <>
      <TouchableOpacity
        style={[styles.tagContainer, variant === 'close' && styles.closeTag]}
        onPress={() => {
          if (isPresentingRef.current) {
            return;
          }
          setModalVisible(true);
        }}>
        <Text style={[styles.tagText, variant === 'close' && styles.closeText]}>
          {initLimitPrice ? `@ $${splitNumberByStep(initLimitPrice)}` : '-'}
        </Text>
        {variant === 'close' ? (
          <CloseEdit />
        ) : (
          <IconPerpEdit width={16} height={16} color={'#50D2C1'} />
        )}
      </TouchableOpacity>

      <AppBottomSheetModal
        ref={modalRef}
        enableDynamicSizing
        {...makeBottomSheetProps({
          colors: colorsTurbo,
          linearGradientType: 'bg1',
        })}
        keyboardBehavior="interactive"
        keyboardBlurBehavior="restore"
        onDismiss={() => {
          // Cleared here (not in the useEffect false branch) so the guard
          // outlives the close animation.
          isPresentingRef.current = false;
          setModalVisible(false);
          setLimitPrice('');
        }}>
        <BottomSheetView>
          <AutoLockView style={styles.container}>
            <View style={styles.header}>
              <Text style={styles.title}>{title}</Text>
              <Text style={styles.subTitle}>
                {formatPerpsCoin(coin)}/{quoteAsset}{' '}
                <Text style={styles.subTitlePrice}>
                  ${splitNumberByStep(markPrice)}
                </Text>
              </Text>
            </View>

            <View style={styles.body}>
              <View style={styles.priceInputWrap}>
                <BottomSheetTextInput
                  keyboardType="numeric"
                  style={styles.priceInput}
                  placeholder="$0"
                  placeholderTextColor={colorsTurbo['neutral-info']}
                  value={displayedValue}
                  onChangeText={v => handleInputChange(v.replace(/^\$/, ''))}
                />
                <View style={styles.errorRow} />
              </View>

              <View style={styles.quickRow}>
                {QUICK_OPTIONS.map(opt => (
                  <TouchableOpacity
                    key={opt.label}
                    style={StyleSheet.flatten([styles.quickChip])}
                    onPress={() => handleQuickPress(opt)}>
                    <Text style={StyleSheet.flatten([styles.quickChipText])}>
                      {opt.label}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>
            </View>

            <View style={styles.footer}>
              <Button
                type="hyperliquid"
                loading={loading}
                title={t('page.perpsDetail.PerpEditLimitPriceTag.setBtn')}
                disabled={!isValid}
                onPress={handleConfirmPress}
                height={BOTTOM_BUTTON_SINGLE_HEIGHT}
                titleStyle={BOTTOM_BUTTON_TITLE_STYLE}
                containerStyle={styles.btnContainer}
              />
            </View>
          </AutoLockView>
        </BottomSheetView>
      </AppBottomSheetModal>
    </>
  );
};

const getStyle = createGetStylesTurbo(({ colorsTurbo, safeAreaInsets }) => ({
  closeTag: {
    minHeight: 20,
    paddingVertical: 1,
    paddingLeft: 12,
    paddingRight: 6,
    backgroundColor: SIMPLE_ACCOUNT_COLORS.limitBackground,
  },
  closeText: {
    fontFamily: 'SF Pro Rounded',
    fontWeight: '700',
    fontSize: 14,
    lineHeight: 18,
    color: SIMPLE_ACCOUNT_COLORS.limit,
  },
  tagContainer: {
    borderRadius: 100,
    borderCurve: 'continuous',
    backgroundColor: 'rgba(80, 210, 193, 0.12)',
    paddingVertical: 4,
    paddingLeft: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingRight: 6,
  },
  tagText: {
    fontSize: 14,
    lineHeight: 18,
    fontWeight: '700',
    color: '#50D2C1',
    fontFamily: 'SF Pro Rounded',
  },
  container: {
    paddingHorizontal: 20,
    paddingTop: 12,
  },
  header: {
    marginBottom: 16,
    alignItems: 'center',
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
  subTitle: {
    fontFamily: 'SF Pro Rounded',
    fontSize: 14,
    lineHeight: 18,
    fontWeight: '500',
    color: colorsTurbo['neutral-secondary'],
    textAlign: 'center',
  },
  subTitlePrice: {
    color: colorsTurbo['neutral-title-1'],
    fontWeight: '700',
  },
  body: {
    width: '100%',
    alignItems: 'center',
    marginBottom: 20,
  },
  priceInputWrap: {
    width: '100%',
    backgroundColor: colorsTurbo['neutral-bg-2'],
    borderRadius: 16,
    borderCurve: 'continuous',
    paddingTop: 20,
    paddingBottom: 12,
    paddingHorizontal: 16,
    marginBottom: 12,
  },
  priceInput: {
    ...(Platform.OS === 'ios' && { fontFamily: 'SF Pro Rounded' }),
    fontSize: 36,
    lineHeight: 42,
    fontWeight: '800',
    width: '100%',
    color: colorsTurbo['neutral-title-1'],
    textAlign: 'center',
    paddingVertical: 0,
  },
  errorRow: { minHeight: 16 },
  quickRow: {
    flexDirection: 'row',
    gap: 8,
    width: '100%',
    justifyContent: 'space-between',
  },
  quickChip: {
    flex: 1,
    height: 40,
    borderRadius: 6,
    borderCurve: 'continuous',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colorsTurbo['neutral-bg-5'],
  },
  quickChipText: {
    fontFamily: 'SF Pro Rounded',
    fontSize: 14,
    lineHeight: 18,
    fontWeight: '500',
    color: colorsTurbo['neutral-body'],
  },
  footer: {
    width: '100%',
    paddingTop: BOTTOM_BUTTON_TOP_OFFSET,
    paddingBottom: getBottomButtonBottomOffset(safeAreaInsets.bottom),
  },
  btnContainer: { height: BOTTOM_BUTTON_SINGLE_HEIGHT },
}));
