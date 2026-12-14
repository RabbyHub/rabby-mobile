import RcIconSwapHistory from '@/assets2024/icons/common/IconHistoryCC.svg';
import { useThemeTurbo } from '@/hooks/theme';
import { createGetStylesTurbo } from '@/utils/styles';
import React from 'react';
import { TouchableOpacity, View } from 'react-native';
import { useClearSwapHistoryRedDot } from '../hooks/history';
import { SwapTxHistory } from './SwapTxHistory';

export const SwapHeader = ({
  isForMultipleAddress,
}: {
  isForMultipleAddress: boolean;
}) => {
  const { styles, colorsTurbo } = useThemeTurbo({ getStyle });
  const [recentShowTime, setRecentShowTime] = React.useState<number>(0);
  // The history sheet belongs to this header instance only. Keeping the open
  // state local prevents a "Swap Again" push (which leaves the previous route
  // mounted) from opening the history sheet of every mounted SwapHeader.
  const [historyVisible, setHistoryVisible] = React.useState(false);
  const clearSwapHistoryRedDot = useClearSwapHistoryRedDot();

  const openSwapHistory = React.useCallback(async () => {
    setHistoryVisible(true);
    const resolvedCurrentTs = await clearSwapHistoryRedDot();
    if (resolvedCurrentTs) {
      setRecentShowTime(resolvedCurrentTs);
    }
  }, [clearSwapHistoryRedDot]);

  const closeSwapHistory = React.useCallback(() => {
    setHistoryVisible(false);
  }, []);

  return (
    <View style={styles.container}>
      <TouchableOpacity onPress={openSwapHistory} style={styles.iconContainer}>
        <RcIconSwapHistory
          style={styles.icon}
          color={colorsTurbo['neutral-body']}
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

const getStyle = createGetStylesTurbo(() => ({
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
