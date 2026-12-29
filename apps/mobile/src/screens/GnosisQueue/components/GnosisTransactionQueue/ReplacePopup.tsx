import { RcIconRightCC } from '@/assets/icons/common';
import { AppBottomSheetModal } from '@/components/customized/BottomSheet';
import { useTheme2024 } from '@/hooks/theme';
import { createGetStyles2024 } from '@/utils/styles';
import { BottomSheetView, TouchableOpacity } from '@gorhom/bottom-sheet';
import React, { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';
import { Text } from '@/components/Typography';

interface ReplacePopupProps {
  visible?: boolean;
  onClose?: () => void;
  onSelect?: (value: string) => void;
}
export const ReplacePopup = ({
  visible,
  onClose,
  onSelect,
}: ReplacePopupProps) => {
  const { t } = useTranslation();
  const { styles, colors2024 } = useTheme2024({ getStyle: getStyles });
  const modalRef = React.useRef<AppBottomSheetModal>(null);
  const options = useMemo(
    () => [
      {
        label: t('page.safeQueue.ReplacePopup.options.send'),
        value: 'send',
      },
      {
        label: t('page.safeQueue.ReplacePopup.options.reject'),
        value: 'reject',
      },
    ],
    [t],
  );

  React.useEffect(() => {
    if (!visible) {
      modalRef.current?.close();
    } else {
      modalRef.current?.present();
    }
  }, [visible]);
  return (
    <AppBottomSheetModal
      ref={modalRef}
      onDismiss={() => onClose?.()}
      snapPoints={[280]}>
      <BottomSheetView>
        <View style={styles.popupContainer}>
          <Text style={styles.title}>
            {t('page.safeQueue.ReplacePopup.title')}
          </Text>
          <View>
            <Text style={styles.desc}>
              {t('page.safeQueue.ReplacePopup.desc')}
            </Text>
            <View style={styles.optionList}>
              {options.map(item => (
                <TouchableOpacity
                  key={item.value}
                  style={styles.optionListItem}
                  activeOpacity={0.6}
                  onPress={() => {
                    onSelect?.(item.value);
                  }}>
                  <Text style={styles.optionListItemContent}>{item.label}</Text>
                  <View style={styles.optionListItemRight}>
                    <RcIconRightCC color={colors2024['neutral-foot']} />
                  </View>
                </TouchableOpacity>
              ))}
            </View>
          </View>
        </View>
      </BottomSheetView>
    </AppBottomSheetModal>
  );
};

const getStyles = createGetStyles2024(
  ({ colors2024, classicalColors: colors }) => ({
    popupContainer: {
      paddingHorizontal: 20,
      paddingVertical: 10,
    },
    title: {
      color: colors2024['neutral-title-1'],
      fontSize: 17,
      fontWeight: '500',
      marginBottom: 10,
      lineHeight: 20,
    },
    desc: {
      color: colors2024['neutral-body'],
      fontSize: 14,
      fontWeight: '400',
      marginBottom: 20,
      lineHeight: 17,
    },
    optionList: {
      flexDirection: 'column',
      gap: 12,
    },
    optionListItem: {
      flexDirection: 'row',
      alignItems: 'center',
      borderRadius: 6,
      borderCurve: 'continuous',
      backgroundColor: colors['neutral-card-2'],
      borderWidth: 1,
      borderColor: 'transparent',
      padding: 15,
    },
    optionListItemNotLastChild: {
      marginBottom: 12,
    },
    optionListItemHover: {
      borderColor: colors['blue-default'],
      backgroundColor: colors['blue-light-1'],
    },
    optionListItemContent: {
      color: colors2024['neutral-title-1'],
      fontSize: 15,
      fontWeight: '500',
      lineHeight: 18,
    },
    optionListItemRight: {
      marginLeft: 'auto',
    },
  }),
);
