import React, { useCallback, useEffect } from 'react';

import { RcNextSearchCC } from '@/assets/icons/common';
import { useSafeSetNavigationOptions } from '@/components/AppStatusBar';
import { CustomTouchableOpacity } from '@/components/CustomTouchableOpacity';
import NormalScreenContainer2024 from '@/components2024/ScreenContainer/NormalScreenContainer';
import { RootNames } from '@/constant/layout';
import { useTheme2024 } from '@/hooks/theme';
import { createGetStyles2024 } from '@/utils/styles';
import { WatchlistContent } from './WatchlistContent';

export default function WatchlistScreen() {
  const { styles, colors2024 } = useTheme2024({ getStyle });
  const { navigation, setNavigationOptions } = useSafeSetNavigationOptions();

  const renderHeaderRight = useCallback(
    () => (
      <CustomTouchableOpacity
        as="RNGHTouchableOpacity"
        hitSlop={10}
        style={styles.headerRight}
        onPress={() => {
          navigation.navigateDeprecated(RootNames.StackHomeNonTab, {
            screen: RootNames.Search,
            params: {},
          });
        }}>
        <RcNextSearchCC
          width={20}
          height={20}
          color={colors2024['neutral-title-1']}
        />
      </CustomTouchableOpacity>
    ),
    [colors2024, navigation, styles.headerRight],
  );

  useEffect(() => {
    setNavigationOptions({
      headerRight: renderHeaderRight,
    });
  }, [renderHeaderRight, setNavigationOptions]);

  return (
    <NormalScreenContainer2024 type="bg1">
      <WatchlistContent />
    </NormalScreenContainer2024>
  );
}

const getStyle = createGetStyles2024(() => ({
  headerRight: {
    paddingRight: 4,
    paddingVertical: 4,
  },
}));
