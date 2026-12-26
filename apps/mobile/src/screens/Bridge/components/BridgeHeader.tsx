import React, { useCallback, useState, useEffect } from 'react';
import {
  useClearBridgeHistoryRedDot,
  useSetSettingVisible,
  useSettingVisible,
} from '../hooks';
import { BridgeTxHistory } from './BridgeHistory';
import { RabbyFeePopup } from '@/components/RabbyFeePopup';
import { CompareFee } from '@/components/RabbyFeePopup/CompareFee';
import { Keyboard, TouchableOpacity, View } from 'react-native';
import Animated, {
  cancelAnimation,
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';
import { useRoute } from '@react-navigation/native';
import RcIconSwapHistory from '@/assets2024/icons/common/IconHistoryCC.svg';
import RcIconHistoryPendingBlue from '@/assets2024/icons/bridge/IconHistoryPendingBlue.svg';
import RcIconHistoryPendingYellow from '@/assets2024/icons/bridge/IconHistoryPendingYellow.svg';
import { useTheme2024 } from '@/hooks/theme';
import { createGetStyles2024 } from '@/utils/styles';
import { useSceneAccountInfo } from '@/hooks/accountsSwitcher';
import { useBridgeHistoryPendingStore } from '../hooks/historyPending';
import type { BridgeHistoryPendingStatus } from '../utils/status';
import { useLazyMounted } from '@/screens/SwapBridge/hooks/useLazyMounted';

const getStyle = createGetStyles2024(() => ({
  container: {
    flexDirection: 'row',
    gap: 20,
    alignItems: 'center',
  },
  icon: {
    width: 24,
    height: 24,
  },
  pendingIcon: {
    width: 24,
    height: 24,
    // Figma 图形的圆心偏离 24×24 画布中心。
    transformOrigin: [12.8568, 12.8555, 0],
  },
  iconContainer: {
    position: 'relative',
    padding: 4,
    width: 32,
    height: 32,
    alignItems: 'center',
    justifyContent: 'center',
  },
}));
// Switching tabs remounts the history action. Only allocate a worklet and
// shared value when there is an actual pending transfer to animate.
function PendingHistoryIcon({
  pending,
  styles,
}: {
  pending: NonNullable<BridgeHistoryPendingStatus>;
  styles: ReturnType<typeof getStyle.getStyles>;
}) {
  const rotation = useSharedValue(0);
  const rotationStyle = useAnimatedStyle(() => ({
    transform: [{ rotate: `${rotation.value}deg` }],
  }));
  useEffect(() => {
    rotation.value = 0;
    rotation.value = withRepeat(
      withTiming(360, {
        duration: 1500,
        easing: Easing.linear,
      }),
      -1,
      false,
    );
    return () => cancelAnimation(rotation);
  }, [rotation]);
  return (
    <Animated.View style={[styles.pendingIcon, rotationStyle]}>
      {pending === 'processing' ? (
        <RcIconHistoryPendingBlue style={styles.icon} />
      ) : (
        <RcIconHistoryPendingYellow style={styles.icon} />
      )}
    </Animated.View>
  );
}

export const BridgeHeader = ({
  isForMultipleAddress = false,
}: {
  isForMultipleAddress?: boolean;
}) => {
  const { styles, colors2024 } = useTheme2024({ getStyle });
  const clearBridgeHistoryRedDot = useClearBridgeHistoryRedDot();
  const route = useRoute();
  const { finalSceneCurrentAccount: account } = useSceneAccountInfo({
    forScene: 'MakeTransactionAbout',
  });
  const sceneKey = `${route.key}:${account?.address.toLowerCase() || ''}`;
  const pending = useBridgeHistoryPendingStore(
    state => state.pendingByScene[sceneKey] ?? null,
  );
  const {
    visible: feePopupVisible,
    compareVisible,
    feeTier,
  } = useSettingVisible();
  const setFeePopupVisible = useSetSettingVisible();
  const [historyVisible, setHistoryVisible] = useState(false);
  const hasOpenedHistory = useLazyMounted(historyVisible);
  const hasOpenedFeePopup = useLazyMounted(feePopupVisible);
  const hasOpenedCompareFee = useLazyMounted(compareVisible);

  const closeHistory = useCallback(() => {
    setHistoryVisible(false);
  }, []);

  const openHistory = useCallback(async () => {
    Keyboard.dismiss();
    setHistoryVisible(true);
    await clearBridgeHistoryRedDot();
  }, [clearBridgeHistoryRedDot]);

  const closeFeePopup = useCallback(() => {
    setFeePopupVisible(prev =>
      prev.visible ? { visible: false, compareVisible: false } : prev,
    );
  }, [setFeePopupVisible]);

  const closeCompareFee = useCallback(() => {
    setFeePopupVisible(prev =>
      prev.compareVisible ? { visible: false, compareVisible: false } : prev,
    );
  }, [setFeePopupVisible]);

  return (
    <>
      <View style={styles.container}>
        <TouchableOpacity onPress={openHistory} style={styles.iconContainer}>
          {pending ? (
            <PendingHistoryIcon pending={pending} styles={styles} />
          ) : (
            <RcIconSwapHistory color={colors2024['neutral-body']} />
          )}
        </TouchableOpacity>
      </View>

      {hasOpenedHistory ? (
        <BridgeTxHistory
          isForMultipleAddress={isForMultipleAddress}
          visible={historyVisible}
          onClose={closeHistory}
        />
      ) : null}
      {hasOpenedFeePopup ? (
        <RabbyFeePopup
          type="bridge"
          visible={feePopupVisible}
          feeTier={feeTier}
          onClose={closeFeePopup}
        />
      ) : null}
      {hasOpenedCompareFee ? (
        <CompareFee
          type="bridge"
          visible={compareVisible}
          onClose={closeCompareFee}
        />
      ) : null}
    </>
  );
};
