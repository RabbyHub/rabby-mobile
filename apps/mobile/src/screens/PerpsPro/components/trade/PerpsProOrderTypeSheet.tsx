import { AppBottomSheetModal } from '@/components';
import { Text } from '@/components/Typography';
import { makeBottomSheetProps } from '@/components/GlobalBottomSheetModal/utils-help';
import { useThemeTurbo } from '@/hooks/theme';
import { createGetStylesTurbo } from '@/utils/styles';
import { BottomSheetView } from '@gorhom/bottom-sheet';
import React, { useEffect, useRef } from 'react';
import { Pressable, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import type { PerpsProTradeOrderType } from '../../model/trade';
import { getPerpsProDialogStyles } from '../common/perpsProDialogVisual';
import { PerpsProDialogOptionCheck } from '../common/PerpsProDialogOptionCheck';
import { PerpsProDialogBackdrop } from '../common/PerpsProDialogBackdrop';
import { usePerpsProSheetNavigationRegistration } from '../common/perpsProSheetNavigationRegistry';
import { PerpsProOrderTypeIcon } from './PerpsProOrderTypeIcon';

export const PerpsProOrderTypeSheet: React.FC<{
  onClose: () => void;
  onSelect: (value: PerpsProTradeOrderType) => void;
  selected: PerpsProTradeOrderType;
  visible: boolean;
}> = React.memo(({ onClose, onSelect, selected, visible }) => {
  const modalRef = useRef<AppBottomSheetModal>(null);
  const { colorsTurbo, styles } = useThemeTurbo({ getStyle });
  usePerpsProSheetNavigationRegistration({
    active: visible,
    dismiss: onClose,
  });
  const { t } = useTranslation();

  useEffect(() => {
    if (visible) {
      modalRef.current?.present();
    } else {
      modalRef.current?.close();
    }
  }, [visible]);

  const options: Array<{
    description: string;
    label: string;
    value: PerpsProTradeOrderType;
  }> = [
    {
      description: t('page.perps.pro.trade.limitDescription'),
      label: t('page.perps.pro.trade.limit'),
      value: 'limit',
    },
    {
      description: t('page.perps.pro.trade.marketDescription'),
      label: t('page.perps.pro.trade.market'),
      value: 'market',
    },
    {
      description: t('page.perps.pro.trade.conditionalDescription'),
      label: t('page.perps.pro.trade.conditional'),
      value: 'conditional',
    },
    {
      description: t('page.perps.pro.twap.description'),
      label: 'TWAP',
      value: 'twap',
    },
    {
      description: t('page.perps.pro.trade.scaleDescription'),
      label: t('page.perps.pro.trade.scale'),
      value: 'scale',
    },
  ];

  return (
    <AppBottomSheetModal
      onDismiss={onClose}
      ref={modalRef}
      {...makeBottomSheetProps({
        colors: colorsTurbo,
        linearGradientType: 'bg0',
      })}
      enableDynamicSizing
      backdropComponent={PerpsProDialogBackdrop}
      backgroundStyle={styles.background}
      handleIndicatorStyle={styles.handleIndicator}
      handleStyle={styles.handle}
      style={styles.modal}>
      <BottomSheetView style={styles.sheet}>
        <View style={styles.content}>
          <Text style={styles.title}>
            {t('page.perps.pro.trade.orderType')}
          </Text>
          <View style={styles.options}>
            {options.map(option => {
              const active = option.value === selected;
              return (
                <Pressable
                  accessibilityRole="radio"
                  accessibilityState={{ checked: active }}
                  key={option.value}
                  onPress={() => {
                    onSelect(option.value);
                    onClose();
                  }}
                  style={[
                    styles.option,
                    active ? styles.optionActive : styles.optionInactive,
                  ]}
                  testID={`perps-pro-order-type-${option.value}`}>
                  <View style={styles.copy}>
                    <View style={styles.optionHeading}>
                      <PerpsProOrderTypeIcon
                        backgroundColor={styles.option.backgroundColor}
                        footColor={colorsTurbo['neutral-foot']}
                        titleColor={colorsTurbo['neutral-title-1']}
                        type={option.value}
                      />
                      <Text style={styles.label}>{option.label}</Text>
                    </View>
                    <Text style={styles.description}>{option.description}</Text>
                  </View>
                  <PerpsProDialogOptionCheck
                    active={active}
                    titleLineHeight={24}
                  />
                </Pressable>
              );
            })}
          </View>
        </View>
      </BottomSheetView>
    </AppBottomSheetModal>
  );
});

PerpsProOrderTypeSheet.displayName = 'PerpsProOrderTypeSheet';

const getStyle = createGetStylesTurbo(
  ({ colorsTurbo, isLight, safeAreaInsets }) => ({
    ...getPerpsProDialogStyles(colorsTurbo, safeAreaInsets.bottom, isLight),
    optionHeading: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  }),
);
