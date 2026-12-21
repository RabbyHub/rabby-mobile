import React, { useState } from 'react';
import { View, StyleSheet, TouchableOpacity } from 'react-native';
import { BottomSheetView } from '@gorhom/bottom-sheet';
import { AppBottomSheetModal } from '@/components/customized/BottomSheet';
import { SpenderPopup, SpenderPopupProps } from './ViewMorePopup/SpenderPopup';
import {
  ContractPopup,
  ContractPopupProps,
} from './ViewMorePopup/ContractPopup';
import {
  ReceiverPopup,
  ReceiverPopupProps,
} from './ViewMorePopup/ReceiverPopup';
import { NFTPopupProps, NFTPopup } from './ViewMorePopup/NFTPopup';
import {
  CollectionPopup,
  CollectionPopupProps,
} from './ViewMorePopup/CollectionPopup';
import {
  NFTSpenderPopup,
  NFTSpenderPopupProps,
} from './ViewMorePopup/NFTSpenderPopup';
import { useTranslation } from 'react-i18next';
import { getStyle } from './getStyle';
import { useTheme2024 } from '@/hooks/theme';
import { makeBottomSheetProps } from '@/components2024/GlobalBottomSheetModal/utils-help';
import useCommonStyle from '@/components/Approval/hooks/useCommonStyle';
import { Text } from '@/components/Typography';

type Props =
  | SpenderPopupProps
  | NFTSpenderPopupProps
  | ContractPopupProps
  | ReceiverPopupProps
  | NFTPopupProps
  | CollectionPopupProps;

const ViewMore = (
  props: Props & {
    children?: React.ReactNode;
    onBeforeOpen?: () => boolean;
  },
) => {
  const [popupVisible, setPopupVisible] = useState(false);
  const { t } = useTranslation();
  const modalRef = React.useRef<AppBottomSheetModal>(null);
  const { classicalColors: colors, colors2024 } = useTheme2024();
  const styles = React.useMemo(() => getStyle(colors), [colors]);
  const commonStyle = useCommonStyle();

  const handleClickViewMore = () => {
    if (props.onBeforeOpen?.() === false) {
      return;
    }
    setPopupVisible(true);
  };

  const height = React.useMemo(() => {
    switch (props.type) {
      case 'contract':
        return 350;
      case 'spender':
      case 'nftSpender':
        return 405;
      case 'receiver':
        return 380;
      case 'nft':
        return 250;
      case 'collection':
        return 200;
      default:
        return 420;
    }
  }, [props.type]);

  React.useEffect(() => {
    if (!popupVisible) {
      modalRef.current?.close();
    } else {
      modalRef.current?.present();
    }
  }, [popupVisible]);

  return (
    <>
      {props.children ? (
        <TouchableOpacity onPress={handleClickViewMore}>
          {props.children}
        </TouchableOpacity>
      ) : (
        <Text
          style={StyleSheet.flatten({
            ...commonStyle.secondaryText,
            textDecorationLine: 'underline',
          })}
          onPress={handleClickViewMore}>
          {t('page.approvals.component.ViewMore.text')}
        </Text>
      )}
      <AppBottomSheetModal
        ref={modalRef}
        onDismiss={() => setPopupVisible(false)}
        snapPoints={[height]}
        {...makeBottomSheetProps({
          colors: colors2024,
          linearGradientType: 'bg2',
        })}>
        <BottomSheetView style={styles.mainView}>
          <View style={styles.popupContainer}>
            {props.type === 'contract' && <ContractPopup data={props.data} />}
            {props.type === 'spender' && (
              <SpenderPopup data={props.data} title={props.title} />
            )}
            {props.type === 'nftSpender' && (
              <NFTSpenderPopup data={props.data} />
            )}
            {props.type === 'receiver' && <ReceiverPopup data={props.data} />}
            {props.type === 'nft' && <NFTPopup data={props.data} />}
            {props.type === 'collection' && (
              <CollectionPopup data={props.data} />
            )}
          </View>
        </BottomSheetView>
      </AppBottomSheetModal>
    </>
  );
};

export default ViewMore;
