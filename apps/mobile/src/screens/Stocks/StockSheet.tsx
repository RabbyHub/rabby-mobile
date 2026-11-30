import React, { useEffect } from 'react';
import { BackHandler } from 'react-native';
import { BottomSheetScrollView } from '@gorhom/bottom-sheet';
import { AppBottomSheetModal } from '@/components/customized/BottomSheet';
import { makeBottomSheetProps } from '@/components2024/GlobalBottomSheetModal/utils-help';
import { useWindowDimensions } from '@/core/dimensions';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { getBottomButtonBottomOffset } from '@/constant/layout';
import { useTheme2024 } from '@/hooks/theme';

export function StockSheet({
  modal,
  onDismiss,
  onReadyChange,
  children,
}: {
  modal: React.RefObject<AppBottomSheetModal | null>;
  onDismiss: () => void;
  onReadyChange?: (ready: boolean) => void;
  children: React.ReactNode;
}) {
  const { colors2024 } = useTheme2024(),
    insets = useSafeAreaInsets(),
    { height } = useWindowDimensions();
  useEffect(() => {
    modal.current?.present();
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      modal.current?.dismiss();
      return true;
    });
    return () => sub.remove();
  }, [modal]);
  return (
    <AppBottomSheetModal
      {...makeBottomSheetProps({
        colors: colors2024,
        linearGradientType: 'bg1',
      })}
      ref={modal}
      onDismiss={onDismiss}
      onChange={index => onReadyChange?.(index >= 0)}
      onAnimate={(_, to) => {
        if (to < 0) onReadyChange?.(false);
      }}
      enableDynamicSizing
      maxDynamicContentSize={height - insets.top - 12}
      enablePanDownToClose
      enableContentPanningGesture={false}
      backdropProps={{ opacity: 0.3 }}
      style={{
        borderTopLeftRadius: 20,
        borderTopRightRadius: 20,
        overflow: 'hidden',
      }}
      handleIndicatorStyle={{
        backgroundColor: colors2024['neutral-sheet-handle'],
        width: 50,
        height: 6,
        borderRadius: 3,
      }}>
      <BottomSheetScrollView
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{
          paddingTop: 12,
          paddingBottom: getBottomButtonBottomOffset(insets.bottom),
          gap: 16,
        }}>
        {children}
      </BottomSheetScrollView>
    </AppBottomSheetModal>
  );
}
