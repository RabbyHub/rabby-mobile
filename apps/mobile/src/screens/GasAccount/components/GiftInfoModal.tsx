import React, { useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { TouchableOpacity } from 'react-native';
import { useThemeTurbo } from '@/hooks/theme';
import { createGetStylesTurbo } from '@/utils/styles';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AppBottomSheetModal } from '@/components/customized/BottomSheet';
import { BottomSheetView } from '@gorhom/bottom-sheet';
import { Text } from '@/components/Typography';
import {
  BOTTOM_BUTTON_SINGLE_HEIGHT,
  BOTTOM_BUTTON_TEXT_SIZE,
  getBottomButtonBottomOffset,
} from '@/constant/layout';

export const GiftInfoModal = ({
  visible,
  onClose,
  header,
  description,
  buttonText,
  snapPoints,
}: {
  visible: boolean;
  onClose: () => void;
  header?: React.ReactNode;
  description?: React.ReactNode;
  buttonText?: string;
  snapPoints?: number[] | string[];
}) => {
  const { styles } = useThemeTurbo({ getStyle: getStyles });
  const { t } = useTranslation();
  const { bottom } = useSafeAreaInsets();
  const modalRef = useRef<AppBottomSheetModal>(null);

  useEffect(() => {
    if (!visible) {
      modalRef.current?.close();
    } else {
      modalRef.current?.present();
    }
  }, [visible]);

  return (
    <AppBottomSheetModal
      ref={modalRef}
      snapPoints={snapPoints || ['30%']}
      enablePanDownToClose={true}
      onDismiss={onClose}
      enableDynamicSizing={false}>
      <BottomSheetView
        style={[
          styles.modalContent,
          { paddingBottom: getBottomButtonBottomOffset(bottom) },
        ]}>
        {header}
        {description}
        <TouchableOpacity
          style={styles.gotItButton}
          onPress={onClose}
          activeOpacity={0.8}>
          <Text style={styles.gotItButtonText}>
            {buttonText || t('component.gasAccount.giftInfo.gotIt')}
          </Text>
        </TouchableOpacity>
      </BottomSheetView>
    </AppBottomSheetModal>
  );
};

const getStyles = createGetStylesTurbo(({ colorsTurbo }) => ({
  modalContent: {
    backgroundColor: colorsTurbo['neutral-bg-1'],
    padding: 24,
    alignItems: 'center',
  },
  gotItButton: {
    backgroundColor: colorsTurbo['brand-default'],
    borderRadius: 12,
    borderCurve: 'continuous',
    height: BOTTOM_BUTTON_SINGLE_HEIGHT,
    alignItems: 'center',
    justifyContent: 'center',
    width: '100%',
    marginTop: 30,
  },
  gotItButtonText: {
    fontSize: BOTTOM_BUTTON_TEXT_SIZE,
    fontStyle: 'normal',
    fontWeight: '700',
    color: colorsTurbo['neutral-InvertHighlight'],
  },
}));
