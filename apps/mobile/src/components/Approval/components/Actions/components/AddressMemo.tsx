import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View, TouchableOpacity, TextStyle } from 'react-native';
import { BottomSheetInput } from '@/components/Input';

import { useTheme2024 } from '@/hooks/theme';
import { makeBottomSheetProps } from '@/components2024/GlobalBottomSheetModal/utils-help';
import IconEdit from '@/assets/icons/approval/editpen.svg';
import { BottomSheetView } from '@gorhom/bottom-sheet';
import {
  AppBottomSheetModal,
  AppBottomSheetModalTitle,
} from '@/components/customized/BottomSheet';
import { FooterButtonGroup } from '@/components/FooterButton/FooterButtonGroup';
import { useApprovalAlias } from '@/components/Approval/hooks/useApprovalAlias';
import { Text } from '@/components/Typography';
import type { AppColorsVariants } from '@/utils/styles';

const getStyles = (colors: AppColorsVariants) =>
  StyleSheet.create({
    mainView: {
      backgroundColor: colors['neutral-bg-1'],
      paddingBottom: 20,
    },
    inputView: {
      paddingHorizontal: 20,
      paddingTop: 4,
    },
    container: {
      width: '100%',
    },
    aliasRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'flex-end',
    },
    aliasText: {
      marginRight: 2,
      flexShrink: 1,
      minWidth: 0,
    },
    editIcon: {
      width: 13,
      height: 13,
      flexShrink: 0,
    },
    errorText: {
      marginTop: 10,
      color: colors['red-default'],
    },
  });

const AddressMemo = ({
  address,
  textStyle,
}: {
  address: string;
  textStyle?: TextStyle;
}) => {
  const alias = useApprovalAlias();
  const addressAlias = alias.accountMap[address.toLowerCase()]?.alias;
  const [visible, setVisible] = useState(false);
  const [inputText, setInputText] = useState(addressAlias || '');
  const [errorMessage, setErrorMessage] = useState('');
  const [canSubmit, setCanSubmit] = useState(false);
  const { t } = useTranslation();
  const { classicalColors: colors, colors2024 } = useTheme2024();
  const styles = React.useMemo(() => getStyles(colors), [colors]);
  const modalRef = React.useRef<AppBottomSheetModal>(null);

  const handleConfirm = () => {
    if (!inputText) {
      setErrorMessage('Please input address note');
    }
    alias.update(address, inputText);
    setVisible(false);
  };

  const handleEditMemo = () => {
    setVisible(true);
  };

  const handleTextChange = (text: string) => {
    setInputText(text);
  };

  useEffect(() => {
    alias.add(address);
  }, [address, alias]);

  useEffect(() => {
    setInputText(addressAlias || '');
  }, [addressAlias]);

  React.useEffect(() => {
    if (!visible) {
      modalRef.current?.close();
    } else {
      modalRef.current?.present();
    }
  }, [visible]);

  useEffect(() => {
    if (!inputText) {
      setCanSubmit(false);
    } else {
      setCanSubmit(true);
    }
  }, [inputText]);

  return (
    <View style={styles.container}>
      <TouchableOpacity onPress={handleEditMemo}>
        <View style={styles.aliasRow}>
          <Text style={[styles.aliasText, textStyle]}>
            {addressAlias || '-'}
          </Text>
          <IconEdit style={styles.editIcon} />
        </View>
      </TouchableOpacity>
      <AppBottomSheetModal
        ref={modalRef}
        onDismiss={() => setVisible(false)}
        keyboardBlurBehavior="restore"
        snapPoints={[300]}
        {...makeBottomSheetProps({
          colors: colors2024,
          linearGradientType: 'bg1',
        })}>
        <BottomSheetView style={styles.mainView}>
          <AppBottomSheetModalTitle
            style={{ paddingTop: 8 }}
            title={t('component.Contact.EditModal.title')}
          />
          <View style={styles.inputView}>
            <BottomSheetInput
              onChangeText={handleTextChange}
              maxLength={50}
              // autoFocus
              value={inputText}
              placeholder="Please input address note"
            />
            <Text style={styles.errorText}>{errorMessage}</Text>
          </View>
          <FooterButtonGroup
            onCancel={() => setVisible(false)}
            onConfirm={handleConfirm}
          />
        </BottomSheetView>
      </AppBottomSheetModal>
    </View>
  );
};

export default AddressMemo;
