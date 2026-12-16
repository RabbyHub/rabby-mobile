import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Keyboard,
  Pressable,
  StyleSheet,
  useWindowDimensions,
  View,
} from 'react-native';
import { useMemoizedFn } from 'ahooks';
import { useTranslation } from 'react-i18next';
import { useRoute } from '@react-navigation/native';
import { Portal } from '@gorhom/portal';
import Animated, {
  useAnimatedStyle,
  useDerivedValue,
  useSharedValue,
} from 'react-native-reanimated';
import BottomSheet, {
  BottomSheetBackdrop,
  BottomSheetFooter,
  type BottomSheetFooterProps,
  BottomSheetHandle,
  type BottomSheetHandleProps,
  BottomSheetScrollView,
  useBottomSheet,
  useBottomSheetInternal,
  type BottomSheetBackdropProps,
} from '@gorhom/bottom-sheet';
import IconCloseCC from '@/assets2024/icons/common/close-cc.svg';
import { Button } from '@/components2024/Button';
import {
  BOTTOM_BUTTON_SINGLE_HEIGHT,
  BOTTOM_BUTTON_TOP_OFFSET,
} from '@/constant/layout';
import { SignRiskWarning } from '@/components/SignRiskWarning';
import { Text } from '@/components/Typography';
import { useSystemColumnInset } from '@/components/SafeWindowFrame/backdrop';
import { useHandleBackPressClosable } from '@/hooks/useAppGesture';
import { useTheme2024 } from '@/hooks/theme';
import { createGetStyles2024 } from '@/utils/styles';
import { SlippageEditingContext } from './SlippageEditingContext';
import { QuoteConfirmHint } from './QuoteConfirmHint';
import { hasGasTip, type QuoteConfirmReason } from './quoteConfirmation';

export function useQuoteDetailSheet(
  active: boolean,
  setRiskChecked: (checked: boolean) => void,
) {
  const ref = useRef<BottomSheet>(null);
  const animatedIndex = useSharedValue(-1);
  const [visible, setVisible] = useState(false);
  const open = useCallback(() => {
    Keyboard.dismiss();
    setRiskChecked(false);
    setVisible(true);
    // Keep index fixed so quote renders can't write the open position back
    // while the native sheet is closing and remeasuring its content.
    ref.current?.snapToIndex(0);
  }, [setRiskChecked]);
  const onClose = useMemoizedFn(() => {
    // A resize between snapToIndex and the animation can make Gorhom report
    // -1 for an outdated snap point even though the sheet is still on screen.
    if (animatedIndex.get() > -1) {
      if (active && visible) {
        ref.current?.snapToIndex(0);
      } else {
        ref.current?.close();
      }
      return;
    }
    setVisible(false);
    setRiskChecked(false);
  });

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
  return { ref, animatedIndex, visible, open, onClose };
}

const HEADER_HEIGHT = 48;
const TITLE_AND_SPACING = HEADER_HEIGHT + 24 + 20;

function QuoteHandle(props: BottomSheetHandleProps) {
  const { close } = useBottomSheet();
  const { t } = useTranslation();
  const { colors2024, styles } = useTheme2024({ getStyle });
  return (
    <View style={styles.header}>
      <BottomSheetHandle
        {...props}
        style={styles.handle}
        indicatorStyle={styles.indicator}
      />
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t('global.closeButton')}
        hitSlop={8}
        onPress={() => close()}
        style={styles.closeButton}>
        <IconCloseCC
          width={20}
          height={20}
          color={colors2024['neutral-foot']}
        />
      </Pressable>
    </View>
  );
}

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

// Gorhom mounts footerComponent as a component type. Pass current content via
// context so changing the checkbox or quote does not remount DirectSignBtn.
const FooterContent = React.createContext<React.ReactNode>(null);

function QuoteFooter({ animatedFooterPosition }: BottomSheetFooterProps) {
  const content = React.useContext(FooterContent);
  const { animatedIndex, animatedSheetHeight } = useBottomSheetInternal();
  const position = useDerivedValue(() => {
    // Gorhom pins the footer to the screen. Restore the remaining travel of
    // this single-stop sheet, leaving the open and keyboard offsets intact.
    const hidden = Math.max(0, -animatedIndex.value);
    return (
      animatedFooterPosition.value +
      hidden * Math.max(0, animatedSheetHeight.value)
    );
  });
  return (
    <BottomSheetFooter animatedFooterPosition={position}>
      {content}
    </BottomSheetFooter>
  );
}

export function QuoteDetailSheet({
  sheet,
  title,
  renderFooter,
  footerHeight,
  confirmReason,
  compactSummary,
  children,
  showRisk,
  checked,
  onToggle,
}: React.PropsWithChildren<{
  sheet: ReturnType<typeof useQuoteDetailSheet>;
  title: string;
  renderFooter: (placement: {
    inSheet: boolean;
    active: boolean;
  }) => React.ReactElement;
  footerHeight: number;
  confirmReason?: QuoteConfirmReason;
  compactSummary?: { formBottom: number; content: React.ReactNode };
  showRisk: boolean;
  checked: boolean;
  onToggle: () => void;
}>) {
  const { styles } = useTheme2024({ getStyle });
  const { t } = useTranslation();
  const [editingSlippage, setEditingSlippage] = useState(false);
  const { height } = useWindowDimensions();
  const inset = useSystemColumnInset();
  const [panelHeight, setPanelHeight] = useState(0);
  const [rowsHeight, setRowsHeight] = useState(0);
  const [sheetFooterHeight, setSheetFooterHeight] = useState(footerHeight);
  // Measure the rows without the summary, so inserting it cannot change the decision.
  const showSummary =
    compactSummary &&
    sheet.visible &&
    panelHeight > 0 &&
    rowsHeight > 0 &&
    panelHeight - sheetFooterHeight - TITLE_AND_SPACING - rowsHeight <
      compactSummary.formBottom;
  // The gas row already explains these blocks.
  const sheetHint = !hasGasTip(confirmReason) && confirmReason;
  const sheetFooter = (
    <View
      style={styles.sheetFooter}
      onLayout={
        compactSummary
          ? e => setSheetFooterHeight(e.nativeEvent.layout.height)
          : undefined
      }>
      {sheetHint && <QuoteConfirmHint reason={sheetHint} />}
      {showRisk && (
        <SignRiskWarning
          checked={checked}
          onToggle={onToggle}
          style={styles.review}
          textStyle={styles.reviewLabel}
        />
      )}
      {/* Keep the closed sheet measured without mounting a second sign button. */}
      {sheet.visible && editingSlippage ? (
        <View style={[styles.editAction, { height: footerHeight }]}>
          <Button
            height={BOTTOM_BUTTON_SINGLE_HEIGHT}
            type="primary"
            title={t('global.Done')}
            onPress={Keyboard.dismiss}
          />
        </View>
      ) : sheet.visible ? (
        renderFooter({ inSheet: true, active: true })
      ) : (
        <View style={{ height: footerHeight }} />
      )}
    </View>
  );
  return (
    <>
      <View
        pointerEvents={sheet.visible ? 'none' : 'auto'}
        accessibilityElementsHidden={sheet.visible}
        importantForAccessibility={
          sheet.visible ? 'no-hide-descendants' : 'auto'
        }
        style={[styles.pageFooter, { left: inset.left, right: inset.right }]}>
        {renderFooter({ inSheet: false, active: !sheet.visible })}
      </View>
      <View
        pointerEvents={sheet.visible ? 'box-none' : 'none'}
        accessibilityElementsHidden={!sheet.visible}
        importantForAccessibility={
          sheet.visible ? 'yes' : 'no-hide-descendants'
        }
        style={styles.overlay}
        onLayout={
          compactSummary
            ? e => setPanelHeight(e.nativeEvent.layout.height)
            : undefined
        }>
        <FooterContent.Provider value={sheetFooter}>
          <BottomSheet
            ref={sheet.ref}
            animatedIndex={sheet.animatedIndex}
            accessible={false}
            footerComponent={QuoteFooter}
            index={-1}
            animateOnMount={false}
            enableDynamicSizing
            maxDynamicContentSize={Math.max(1, height - 120)}
            enablePanDownToClose
            onClose={sheet.onClose}
            backdropComponent={sheet.visible ? Backdrop : undefined}
            style={{ marginLeft: inset.left, marginRight: inset.right }}
            backgroundStyle={styles.background}
            handleComponent={QuoteHandle}
            keyboardBlurBehavior="restore">
            <BottomSheetScrollView
              enableFooterMarginAdjustment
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
                <SlippageEditingContext.Provider value={setEditingSlippage}>
                  {children}
                </SlippageEditingContext.Provider>
              </View>
            </BottomSheetScrollView>
          </BottomSheet>
        </FooterContent.Provider>
      </View>
    </>
  );
}

const getStyle = createGetStyles2024(({ colors2024 }) => ({
  pageFooter: { position: 'absolute', bottom: 0 },
  sheetFooter: { backgroundColor: colors2024['neutral-bg-1'] },
  editAction: { paddingHorizontal: 20, paddingTop: BOTTOM_BUTTON_TOP_OFFSET },
  review: {
    minHeight: 44,
    marginBottom: 0,
    gap: 8,
    paddingHorizontal: 20,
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
  header: { height: HEADER_HEIGHT },
  handle: { paddingTop: 8, paddingBottom: 12 },
  closeButton: { position: 'absolute', top: 20, right: 20 },
  indicator: {
    width: 48,
    height: 4,
    borderRadius: 2,
    backgroundColor: colors2024['neutral-secondary'],
  },
  content: { paddingHorizontal: 20 },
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
