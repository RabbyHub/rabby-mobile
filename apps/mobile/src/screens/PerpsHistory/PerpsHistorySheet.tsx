import React, { useEffect, useMemo, useRef } from 'react';
import { View } from 'react-native';
import { useIsFocused } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { useMemoizedFn } from 'ahooks';
import { useShallow } from 'zustand/react/shallow';

import { AppBottomSheetModal } from '@/components/customized/BottomSheet';
import { BottomSheetHandlableView } from '@/components/customized/BottomSheetHandle';
import { Text } from '@/components/Typography';
import { makeBottomSheetProps } from '@/components/GlobalBottomSheetModal/utils-help';
import { useWindowDimensions } from '@/core/dimensions';
import { IS_IOS } from '@/core/native/utils';
import { useRabbyAppNavigation } from '@/hooks/navigation';
import { perpsStore } from '@/hooks/perps/usePerpsStore';
import { useThemeTurbo } from '@/hooks/theme';
import { useHandleBackPressClosable } from '@/hooks/useAppGesture';
import { createGetStylesTurbo } from '@/utils/styles';
import {
  PerpsHistoryList,
  type PerpsHistoryListRef,
} from '../Perps/components/PerpsHistorySection/PerpsHistoryList';

// Match the Pro history sheet without importing its controller or screen.
export const getPerpsHistorySheetHeight = (height: number, topInset: number) =>
  Math.min(748, Math.max(1, height - topInset - 16));

/** Mount only for an open history session so closed sheets retain no data work. */
export const PerpsHistorySheet = React.memo(
  ({ coin, onClose }: { coin?: string; onClose: () => void }) => {
    const modalRef = useRef<AppBottomSheetModal>(null);
    const listRef = useRef<PerpsHistoryListRef>(null);
    const closingRef = useRef(false);
    const navigation = useRabbyAppNavigation();
    const isFocused = useIsFocused();
    const { height } = useWindowDimensions();
    const { top } = useSafeAreaInsets();
    const { styles, colorsTurbo, isLight } = useThemeTurbo({ getStyle });
    const { t } = useTranslation();
    const close = useMemoizedFn(onClose);
    const { userFills, localLoadingHistory, userAccountHistory } = perpsStore(
      useShallow(state => ({
        userFills: state.userFills,
        localLoadingHistory: coin ? undefined : state.localLoadingHistory,
        userAccountHistory: coin ? undefined : state.userAccountHistory,
      })),
    );
    const historyList = useMemo(
      () =>
        (coin
          ? userFills.filter(fill => fill.coin === coin)
          : [
              ...(localLoadingHistory || []),
              ...(userAccountHistory || []),
              ...userFills,
            ]
        ).sort((a, b) => b.time - a.time),
      [coin, localLoadingHistory, userAccountHistory, userFills],
    );
    const snapPoints = useMemo(
      () => [getPerpsHistorySheetHeight(height, top)],
      [height, top],
    );

    const requestBack = useMemoizedFn(() => {
      if (!isFocused) {
        return true;
      }
      if (!closingRef.current && !listRef.current?.dismissOverlay()) {
        closingRef.current = true;
        modalRef.current?.dismiss();
      }
      return false;
    });
    useHandleBackPressClosable(requestBack, { autoEffectEnabled: isFocused });

    useEffect(() => {
      const modal = modalRef.current;
      modal?.present();
      return () => modal?.dismiss();
    }, []);

    useEffect(() => {
      if (!isFocused) {
        close();
        return;
      }
      // Keep a back action inside the sheet stack until history is dismissed.
      const unsubscribe = navigation.addListener('beforeRemove', event => {
        event.preventDefault();
        requestBack();
      });
      if (IS_IOS) {
        navigation.setOptions({ gestureEnabled: false });
      }
      return () => {
        unsubscribe();
        if (IS_IOS) {
          navigation.setOptions({ gestureEnabled: true });
        }
      };
    }, [close, isFocused, navigation, requestBack]);

    return (
      <AppBottomSheetModal
        {...makeBottomSheetProps({
          colors: colorsTurbo,
          linearGradientType: isLight ? 'bg0' : 'bg1',
        })}
        ref={modalRef}
        backdropProps={{ pressBehavior: 'close' }}
        enableContentPanningGesture={false}
        enableDynamicSizing={false}
        enablePanDownToClose
        handleIndicatorStyle={styles.handleIndicator}
        onDismiss={close}
        snapPoints={snapPoints}>
        <View style={styles.content} testID="perps-history-sheet">
          <BottomSheetHandlableView
            accessible={false}
            style={styles.titleDragRegion}>
            <Text style={styles.title}>{t('page.perpsHistory.title')}</Text>
          </BottomSheetHandlableView>
          <PerpsHistoryList
            ref={listRef}
            historyList={historyList}
            scrollHost="bottomSheet"
            style={styles.list}
          />
        </View>
      </AppBottomSheetModal>
    );
  },
);

PerpsHistorySheet.displayName = 'PerpsHistorySheet';

const getStyle = createGetStylesTurbo(({ colorsTurbo, isLight }) => ({
  content: {
    backgroundColor: isLight
      ? colorsTurbo['neutral-bg-0']
      : colorsTurbo['neutral-bg-1'],
    flex: 1,
  },
  handleIndicator: {
    backgroundColor: colorsTurbo['neutral-sheet-handle'],
    borderRadius: 3,
    height: 6,
    width: 50,
  },
  titleDragRegion: {
    height: 48,
    paddingVertical: 12,
    paddingHorizontal: 16,
  },
  title: {
    color: colorsTurbo['neutral-title-1'],
    fontFamily: 'SF Pro Rounded',
    fontWeight: '800',
    fontSize: 20,
    lineHeight: 24,
    textAlign: 'center',
  },
  list: {
    flex: 1,
    marginHorizontal: 16,
  },
}));
