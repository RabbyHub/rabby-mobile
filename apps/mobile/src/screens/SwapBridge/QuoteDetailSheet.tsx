import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Keyboard,
  Pressable,
  StyleSheet,
  useWindowDimensions,
  View,
} from 'react-native';
import { useRoute } from '@react-navigation/native';
import { Portal } from '@gorhom/portal';
import Animated, { useAnimatedStyle } from 'react-native-reanimated';
import BottomSheet, {
  BottomSheetBackdrop,
  BottomSheetScrollView,
  useBottomSheet,
  type BottomSheetBackdropProps,
} from '@gorhom/bottom-sheet';
import { SignRiskWarning } from '@/components/SignRiskWarning';
import { Text } from '@/components/Typography';
import { useSystemColumnInset } from '@/components/SafeWindowFrame/backdrop';
import { useHandleBackPressClosable } from '@/hooks/useAppGesture';
import { useTheme2024 } from '@/hooks/theme';
import { createGetStyles2024 } from '@/utils/styles';

export function useQuoteDetailSheet(
  active: boolean,
  setRiskChecked: (checked: boolean) => void,
) {
  const ref = useRef<BottomSheet>(null);
  const [visible, setVisible] = useState(false);
  const open = useCallback(() => {
    Keyboard.dismiss();
    setRiskChecked(false);
    setVisible(true);
  }, [setRiskChecked]);
  const onClose = useCallback(() => {
    setVisible(false);
    setRiskChecked(false);
  }, [setRiskChecked]);

  useEffect(() => {
    if (!active && visible) {
      ref.current?.close();
    }
  }, [active, visible]);
  useHandleBackPressClosable(
    useCallback(() => {
      ref.current?.close();
      return false;
    }, []),
    { autoEffectEnabled: active && visible },
  );
  return { ref, visible, open, onClose };
}

const TITLE_AND_SPACING = 48 + 24 + 20;

function Backdrop({ animatedIndex, ...props }: BottomSheetBackdropProps) {
  const { isLight } = useTheme2024();
  const { close } = useBottomSheet();
  const { key } = useRoute();
  const opacity = isLight ? 0.4 : 0.55;
  // Native-stack renders the header outside the scene. Follow the sheet's
  // own animated index and only intercept the header for this route.
  const headerStyle = useAnimatedStyle(() => ({
    opacity: Math.min(1, Math.max(0, animatedIndex.value + 1)) * opacity,
  }));
  return (
    <>
      <BottomSheetBackdrop
        {...props}
        animatedIndex={animatedIndex}
        opacity={opacity}
        appearsOnIndex={0}
        disappearsOnIndex={-1}
        pressBehavior="close"
      />
      <Portal hostName={key}>
        <Pressable
          accessible={false}
          style={StyleSheet.absoluteFill}
          onPress={() => close()}>
          <Animated.View
            style={[
              StyleSheet.absoluteFill,
              stylesHeader.backdrop,
              headerStyle,
            ]}
          />
        </Pressable>
      </Portal>
    </>
  );
}

const stylesHeader = StyleSheet.create({
  backdrop: { backgroundColor: 'black' },
});

// Keep gas selection under the screen's SignatureInstanceProvider and keep
// the same authentication button mounted while the detail rows are open.
export function QuoteDetailSheet({
  sheet,
  title,
  footerHeight,
  compactSummary,
  children,
  showRisk,
  checked,
  onToggle,
}: React.PropsWithChildren<{
  sheet: ReturnType<typeof useQuoteDetailSheet>;
  title: string;
  footerHeight: number;
  compactSummary?: { formBottom: number; content: React.ReactNode };
  showRisk: boolean;
  checked: boolean;
  onToggle: () => void;
}>) {
  const { styles } = useTheme2024({ getStyle });
  const { height } = useWindowDimensions();
  const inset = useSystemColumnInset();
  const [panelHeight, setPanelHeight] = useState(0);
  const [rowsHeight, setRowsHeight] = useState(0);
  // Measure the rows without the summary, so inserting it cannot change the decision.
  const showSummary =
    compactSummary &&
    sheet.visible &&
    panelHeight > 0 &&
    rowsHeight > 0 &&
    panelHeight - TITLE_AND_SPACING - rowsHeight < compactSummary.formBottom;
  return (
    <View
      pointerEvents={sheet.visible ? 'box-none' : 'none'}
      accessibilityElementsHidden={!sheet.visible}
      importantForAccessibility={sheet.visible ? 'yes' : 'no-hide-descendants'}
      style={[styles.overlay, { bottom: footerHeight }]}>
      <View
        style={styles.panel}
        pointerEvents="box-none"
        onLayout={
          compactSummary
            ? e => setPanelHeight(e.nativeEvent.layout.height)
            : undefined
        }>
        <BottomSheet
          ref={sheet.ref}
          index={sheet.visible ? 0 : -1}
          animateOnMount={false}
          enableDynamicSizing
          maxDynamicContentSize={Math.max(1, height - footerHeight - 120)}
          enablePanDownToClose
          onClose={sheet.onClose}
          backdropComponent={sheet.visible ? Backdrop : undefined}
          style={{ marginLeft: inset.left, marginRight: inset.right }}
          backgroundStyle={styles.background}
          handleStyle={styles.handle}
          handleIndicatorStyle={styles.indicator}
          keyboardBlurBehavior="restore">
          <BottomSheetScrollView
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={styles.content}>
            <Text
              accessibilityRole="header"
              style={[styles.title, showSummary && styles.compactTitle]}>
              {title}
            </Text>
            {showSummary && compactSummary.content}
            <View
              onLayout={
                compactSummary
                  ? e => setRowsHeight(e.nativeEvent.layout.height)
                  : undefined
              }>
              {children}
            </View>
          </BottomSheetScrollView>
        </BottomSheet>
      </View>
      {sheet.visible && showRisk && (
        <SignRiskWarning
          checked={checked}
          onToggle={onToggle}
          style={[
            styles.review,
            { paddingLeft: 20 + inset.left, paddingRight: 20 + inset.right },
          ]}
          textStyle={styles.reviewLabel}
        />
      )}
    </View>
  );
}

const getStyle = createGetStyles2024(({ colors2024 }) => ({
  panel: { flex: 1, overflow: 'hidden' },
  review: {
    minHeight: 44,
    marginBottom: 0,
    gap: 8,
    backgroundColor: colors2024['neutral-bg-1'],
  },
  reviewLabel: {
    flexShrink: 1,
    color: colors2024['neutral-body'],
    fontSize: 14,
    lineHeight: 18,
  },
  overlay: { ...StyleSheet.absoluteFillObject, overflow: 'hidden' },
  background: {
    backgroundColor: colors2024['neutral-bg-1'],
    borderTopLeftRadius: 32,
    borderTopRightRadius: 32,
    borderCurve: 'continuous',
  },
  handle: { paddingTop: 8, paddingBottom: 12 },
  indicator: {
    width: 48,
    height: 4,
    borderRadius: 2,
    backgroundColor: colors2024['neutral-secondary'],
  },
  content: { paddingTop: 24, paddingHorizontal: 20 },
  compactTitle: { marginBottom: 12 },
  title: {
    fontFamily: 'SF Pro Rounded',
    fontWeight: '800',
    fontSize: 20,
    lineHeight: 24,
    textAlign: 'center',
    color: colors2024['neutral-title-1'],
    marginBottom: 20,
  },
}));
