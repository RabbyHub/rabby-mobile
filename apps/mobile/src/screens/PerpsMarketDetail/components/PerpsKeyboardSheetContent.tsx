import AutoLockView from '@/components/AutoLockView';
import { IS_ANDROID, IS_IOS } from '@/core/native/utils';
import { PerpsProKeyboardSheetContext } from '@/screens/PerpsPro/components/common/PerpsProKeyboardSheetContext';
import { PerpsProSheetKeyboardAnimation } from '@/screens/PerpsPro/components/common/PerpsProSheetKeyboardAnimation';
import { usePerpsProSheetKeyboard } from '@/screens/PerpsPro/components/common/usePerpsProSheetKeyboard';
import {
  BottomSheetScrollView,
  type BottomSheetScrollViewMethods,
} from '@gorhom/bottom-sheet';
import React, { useCallback, useEffect, useRef } from 'react';
import type { RefObject } from 'react';
import {
  StyleSheet,
  type LayoutChangeEvent,
  type LayoutRectangle,
  type StyleProp,
  type ViewStyle,
} from 'react-native';

// Matches the keyboard animation plus the sheet's own resize.
const IOS_KEYBOARD_SETTLE_MS = 350;

/**
 * iOS: once the keyboard has shrunk the sheet, scroll just enough to show the
 * edited section. Android is handled by `usePerpsProSheetKeyboard`.
 */
export const useRevealSectionOnFocus = (
  scrollViewRef: RefObject<BottomSheetScrollViewMethods | null>,
) => {
  const viewportHeight = useRef(0);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const cancel = useCallback(() => {
    if (timer.current) {
      clearTimeout(timer.current);
      timer.current = null;
    }
  }, []);
  useEffect(() => cancel, [cancel]);
  const onViewportLayout = useCallback((event: LayoutChangeEvent) => {
    viewportHeight.current = event.nativeEvent.layout.height;
  }, []);
  const reveal = useCallback(
    (section: RefObject<LayoutRectangle | null>) => {
      if (!IS_IOS) {
        return;
      }
      cancel();
      timer.current = setTimeout(() => {
        const layout = section.current;
        if (layout && viewportHeight.current > 0) {
          scrollViewRef.current?.scrollTo({
            animated: true,
            y: Math.max(0, layout.y + layout.height - viewportHeight.current),
          });
        }
      }, IOS_KEYBOARD_SETTLE_MS);
    },
    [cancel, scrollViewRef],
  );
  return { onViewportLayout, reveal };
};

/** Scrollable body + fixed footer for a Simple sheet whose fields have Done. */
export const PerpsKeyboardSheetContent: React.FC<{
  visible: boolean;
  scrollViewRef: RefObject<BottomSheetScrollViewMethods | null>;
  contentContainerStyle?: StyleProp<ViewStyle>;
  onViewportLayout?: (event: LayoutChangeEvent) => void;
  footer: React.ReactNode;
  children: React.ReactNode;
}> = ({
  visible,
  scrollViewRef,
  contentContainerStyle,
  onViewportLayout,
  footer,
  children,
}) => {
  const keyboard = usePerpsProSheetKeyboard({ visible, scrollViewRef });
  const { ensureInputVisible } = keyboard;
  const handleLayout = useCallback(
    (event: LayoutChangeEvent) => {
      onViewportLayout?.(event);
      ensureInputVisible();
    },
    [ensureInputVisible, onViewportLayout],
  );
  return (
    <PerpsProKeyboardSheetContext.Provider value={keyboard.sheetId}>
      {IS_ANDROID && visible ? (
        <PerpsProSheetKeyboardAnimation
          onReadyChange={keyboard.onSheetReadyChange}
        />
      ) : null}
      {/* Android draws Done over the sheet; keep the footer above it. */}
      <AutoLockView
        style={[styles.container, { paddingBottom: keyboard.accessoryInset }]}>
        <BottomSheetScrollView
          ref={scrollViewRef}
          contentContainerStyle={contentContainerStyle}
          onContentSizeChange={ensureInputVisible}
          onLayout={handleLayout}
          onScrollBeginDrag={keyboard.cancelMeasurement}>
          {children}
        </BottomSheetScrollView>
        {footer}
      </AutoLockView>
    </PerpsProKeyboardSheetContext.Provider>
  );
};

const styles = StyleSheet.create({ container: { height: '100%' } });
