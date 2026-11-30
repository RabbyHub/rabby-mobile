import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useSystemColumnInset } from '@/components/SafeWindowFrame/backdrop';
import { RootNames } from '@/constant/layout';
import { useRabbyAppNavigation } from '@/hooks/navigation';

const REQUIRED_TAPS = 10;
const TAP_TIMEOUT_MS = 1_500;

export function WalletRescueHotspot({ disabled }: { disabled?: boolean }) {
  const navigation = useRabbyAppNavigation();
  const { top, right, bottom, left } = useSafeAreaInsets();
  const columnInset = useSystemColumnInset();
  const sequence = React.useRef({ count: 0, lastTapAt: 0 });

  const reset = React.useCallback(() => {
    sequence.current.count = 0;
    sequence.current.lastTapAt = 0;
  }, []);

  useFocusEffect(React.useCallback(() => reset, [reset]));

  return (
    <View
      pointerEvents="box-none"
      style={[
        styles.contentArea,
        {
          top,
          right: Math.max(right, columnInset.right),
          bottom,
          left: Math.max(left, columnInset.left),
        },
      ]}>
      <Pressable
        testID="wallet-rescue-hotspot"
        accessible={false}
        importantForAccessibility="no-hide-descendants"
        disabled={disabled}
        style={styles.hotspot}
        onPress={event => {
          event.stopPropagation();
          const now = Date.now();
          if (now - sequence.current.lastTapAt > TAP_TIMEOUT_MS) reset();
          sequence.current.lastTapAt = now;
          sequence.current.count += 1;
          if (sequence.current.count === REQUIRED_TAPS) {
            reset();
            navigation.navigate(RootNames.WalletRescue);
          }
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  contentArea: {
    position: 'absolute',
    zIndex: 2,
  },
  hotspot: {
    position: 'absolute',
    top: 0,
    left: 0,
    width: '25%',
    height: '25%',
  },
});
