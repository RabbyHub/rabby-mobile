import RcIconSwapHistory from '@/assets2024/icons/common/IconHistoryCC.svg';
import { useTheme2024 } from '@/hooks/theme';
import { createGetStyles2024 } from '@/utils/styles';
import React from 'react';
import { TouchableOpacity, View } from 'react-native';
import { useClearSwapHistoryRedDot } from '../hooks/history';
import { SwapTxHistory } from './SwapTxHistory';

export const SwapHeader = ({
  isForMultipleAddress,
  clearSwapHistoryRedDot,
}: {
  isForMultipleAddress: boolean;
  clearSwapHistoryRedDot?: () => number | Promise<number>;
}) => {
  const { styles, colors2024 } = useTheme2024({ getStyle });
  const [recentShowTime, setRecentShowTime] = React.useState<number>(0);
  // The history sheet belongs to this header instance only. Keeping the open
  // state local prevents a "Swap Again" push (which leaves the previous route
  // mounted) from opening the history sheet of every mounted SwapHeader.
  const [historyVisible, setHistoryVisible] = React.useState(false);
  const clearSwapHistoryRedDotFromScene = useClearSwapHistoryRedDot();

  const openSwapHistory = React.useCallback(async () => {
    setHistoryVisible(true);
    const currentTs = (
      clearSwapHistoryRedDot || clearSwapHistoryRedDotFromScene
    )();
    const resolvedCurrentTs = await currentTs;
    if (resolvedCurrentTs) {
      setRecentShowTime(resolvedCurrentTs);
    }
  }, [clearSwapHistoryRedDot, clearSwapHistoryRedDotFromScene]);

  const closeSwapHistory = React.useCallback(() => {
    setHistoryVisible(false);
  }, []);

  return (
    <View style={styles.container}>
      <TouchableOpacity onPress={openSwapHistory} style={styles.iconContainer}>
        <RcIconSwapHistory
          style={styles.icon}
          color={colors2024['neutral-body']}
        />
      </TouchableOpacity>
      <SwapTxHistory
        visible={historyVisible}
        onDismiss={closeSwapHistory}
        isForMultipleAddress={isForMultipleAddress}
        recentShowTime={recentShowTime}
      />
    </View>
  );
};

const getStyle = createGetStyles2024(() => ({
  container: {
    flexDirection: 'row',
    gap: 20,
    alignItems: 'center',
  },
  iconContainer: {
    position: 'relative',
    padding: 4,
  },
  icon: {
    width: 22,
    height: 22,
  },
}));
