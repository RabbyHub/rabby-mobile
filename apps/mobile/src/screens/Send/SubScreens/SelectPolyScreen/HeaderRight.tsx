import React, { useCallback, useEffect, useState } from 'react';
import { useThemeTurbo } from '@/hooks/theme';
import { createGetStylesTurbo } from '@/utils/styles';
import { View, StyleProp, ViewStyle, Keyboard } from 'react-native';
import { CustomTouchableOpacity } from '@/components/CustomTouchableOpacity';
import { IS_IOS } from '@/core/native/utils';
import RcIconSwapHistory from '@/assets2024/icons/common/IconHistoryCC.svg';
import { SendHistory } from './SendHistory';
import {
  useReadSendFailTxList,
  useReadSendPendingCount,
  useReadSendSuccessTxList,
} from '../../hooks/useSendPendingCount';
import { useFocusEffect } from '@react-navigation/native';

// The iOS 26 native header lays the bar items out itself; the legacy 6pt
// downward nudge is no longer needed and pushed the history icon below the
// title's optical centre.
const SEND_IOS_HEADER_ICON_OFFSET = 0;

interface IProps {
  isForMultipleAddress?: boolean;
  style?: StyleProp<ViewStyle>;
}
export const SendHeaderRight = ({
  style,
  isForMultipleAddress = true,
}: IProps) => {
  const { styles, colorsTurbo } = useThemeTurbo({ getStyle: getStyles });

  const [historyVisible, setHistoryVisible] = useState(false);
  const [isShowDot, setIsShowDot] = useState(false);
  const closeHistory = useCallback(() => {
    setHistoryVisible(false);
  }, []);

  const openHistory = useCallback(() => {
    Keyboard.dismiss();
    setHistoryVisible(true);
    setIsShowDot(false);
  }, []);

  const loadingNumber = useReadSendPendingCount();
  const successTxList = useReadSendSuccessTxList();
  const failTxList = useReadSendFailTxList();

  const updateIsShowDot = useCallback(() => {
    setIsShowDot(Boolean(successTxList.length || failTxList.length));
  }, [successTxList, failTxList]);

  useEffect(() => {
    updateIsShowDot();
  }, [updateIsShowDot]);

  return (
    <>
      <View style={[styles.container, styles.headerIconOffset, style]}>
        <CustomTouchableOpacity
          as="RNGHTouchableOpacity"
          onPress={openHistory}
          style={styles.iconContainer}>
          <RcIconSwapHistory color={colorsTurbo['neutral-body']} />
          {/* not very accurate */}
          {/* {Boolean(isShowDot) && <View style={styles.greenDot} />} */}
        </CustomTouchableOpacity>
      </View>

      <SendHistory
        isForMultipleAddress={isForMultipleAddress}
        visible={historyVisible}
        onClose={closeHistory}
      />
    </>
  );
};

const getStyles = createGetStylesTurbo(({ colorsTurbo }) => ({
  container: {
    flexDirection: 'row',
    gap: 20,
    alignItems: 'center',
  },
  headerIconOffset: {
    transform: [{ translateY: IS_IOS ? SEND_IOS_HEADER_ICON_OFFSET : 0 }],
  },
  iconContainer: {
    position: 'relative',
    padding: 4,
  },
  greenDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    borderCurve: 'continuous',
    backgroundColor: colorsTurbo['green-default'],
    position: 'absolute',
    top: 0,
    right: 0,
  },
  icon: {
    width: 24,
    height: 24,
  },
}));
