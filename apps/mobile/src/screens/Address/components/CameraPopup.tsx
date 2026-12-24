import { RcIconScannerDownArrowCC } from '@/assets/icons/address';
import { Text } from '@/components';
import { AppBottomSheetModal } from '@/components/customized/BottomSheet';
import {
  QRCodeScanner,
  QRCodeScannerProps,
} from '@/components/QRCodeScanner/QRCodeScanner';
import { useTheme2024 } from '@/hooks/theme';
import { createGetStyles2024 } from '@/utils/styles';
import { BottomSheetModal, BottomSheetView } from '@gorhom/bottom-sheet';
import { BottomSheetModalMethods } from '@gorhom/bottom-sheet/lib/typescript/types';
import React, { type Ref } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

export const CameraPopup = ({
  tip,
  ...props
}: QRCodeScannerProps & {
  tip?: string;
  ref?: Ref<BottomSheetModal>;
}) => {
  const {
    colors2024,
    classicalColors: colors,
    styles,
  } = useTheme2024({ getStyle: getStyle });
  const { t } = useTranslation();

  return (
    <AppBottomSheetModal ref={props.ref} snapPoints={[436]}>
      <BottomSheetView style={styles.container}>
        <View>
          <Text style={styles.title}>
            {tip || t('page.newAddress.addContacts.cameraTitle')}
          </Text>
        </View>
        <RcIconScannerDownArrowCC
          color={colors['neutral-line']}
          style={styles.icon}
        />
        <QRCodeScanner {...props} />
      </BottomSheetView>
    </AppBottomSheetModal>
  );
};

const getStyle = createGetStyles2024(
  ({ colors2024, classicalColors: colors }) => ({
    container: {
      justifyContent: 'center',
      alignItems: 'center',
    },
    title: {
      marginTop: 20,
      fontSize: 15,
      fontWeight: '500',
      color: colors2024['neutral-title-1'],
    },
    icon: {
      marginTop: 20,
      marginBottom: 16,
      width: 28,
      height: 28,
    },
  }),
);
