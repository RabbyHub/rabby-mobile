import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Keyboard, Pressable, useWindowDimensions, View } from 'react-native';
import { useMemoizedFn } from 'ahooks';
import { useTranslation } from 'react-i18next';
import { AppBottomSheetModal } from '@/components/customized/BottomSheet';
import {
  SignatureInstanceProvider,
  useSignatureInstance,
} from '@/components2024/MiniSignV2/state/SignatureInstanceContext';
import {
  runOnJS,
  useAnimatedReaction,
  useDerivedValue,
  useSharedValue,
} from 'react-native-reanimated';
import {
  ANIMATION_STATUS,
  SHEET_STATE,
  BottomSheetFooterContainer,
  BottomSheetFooter,
  type BottomSheetFooterProps,
  BottomSheetHandle,
  type BottomSheetHandleProps,
  BottomSheetScrollView,
  useBottomSheet,
  useBottomSheetInternal,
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

// The modal portal can detach its action after the page has already reclaimed
// the ref. React 19 runs this cleanup for the handle that actually detached.
export function useQuoteActionRef<T>(ref: React.RefObject<T | null>) {
  return useCallback(
    (handle: T | null) => {
      if (!handle) {
        return;
      }
      ref.current = handle;
      return () => {
        if (ref.current === handle) {
          ref.current = null;
        }
      };
    },
    [ref],
  );
}

export function useQuoteDetailSheet(
  active: boolean,
  setRiskChecked: (checked: boolean) => void,
) {
  const ref = useRef<AppBottomSheetModal>(null);
  const animatedIndex = useSharedValue(-1);
  const [visible, setVisible] = useState(false);
  const presented = useRef(false);
  const present = useCallback(() => {
    if (!presented.current && ref.current) {
      presented.current = true;
      ref.current.present();
    }
  }, []);

  // Gas selection must run before the user opens the sheet, even if they
  // confirm directly from the page. Retain it at index -1 between visits.
  useEffect(() => {
    if (active) {
      present();
    }
  }, [active, present]);

  useEffect(() => {
    const modal = ref.current;
    return () => {
      if (presented.current) {
        modal?.destroy();
      }
    };
  }, []);

  const open = useCallback(() => {
    Keyboard.dismiss();
    setRiskChecked(false);
    setVisible(true);
    present();
    ref.current?.snapToIndex(0);
  }, [present, setRiskChecked]);
  const onChange = useMemoizedFn((index: number) => {
    if (index !== -1) {
      return;
    }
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
  const onDismiss = useMemoizedFn(() => {
    presented.current = false;
    if (ref.current) {
      setVisible(false);
      setRiskChecked(false);
      if (active) {
        present();
      }
    }
  });
  return { ref, animatedIndex, visible, open, onChange, onDismiss };
}

// Gorhom initializes a retained sheet at SCREEN_HEIGHT. On an unfolded Duo
// that's the cover display height, so index -1 can still leave the sheet
// visible. Follow the measured closed position only while the sheet is hidden.
function QuoteClosedPosition() {
  const { animatedDetentsState, animatedPosition, animatedAnimationState } =
    useBottomSheetInternal();
  useAnimatedReaction(
    () => animatedDetentsState.value.closedDetentPosition,
    (closed, previous) => {
      if (
        closed !== undefined &&
        closed > 0 &&
        closed !== previous &&
        animatedAnimationState.value.status !== ANIMATION_STATUS.RUNNING &&
        animatedPosition.value !== closed
      ) {
        animatedPosition.value = closed;
      }
    },
  );
  return null;
}

// A close that interrupts the opening animation ends at the original index
// (-1). Gorhom skips onChange in that case. Wait for the actual stop, never
// hand the action back to the page while a drag or resize is in progress.
function QuoteCloseObserver({
  onChange,
}: {
  onChange: (index: number) => void;
}) {
  const { animatedAnimationState, animatedSheetState } =
    useBottomSheetInternal();
  useAnimatedReaction(
    () => animatedAnimationState.value,
    (state, previous) => {
      if (
        previous?.nextIndex === -1 &&
        state.status === ANIMATION_STATUS.STOPPED &&
        animatedSheetState.value === SHEET_STATE.CLOSED
      ) {
        runOnJS(onChange)(-1);
      }
    },
    [onChange],
  );
  return null;
}

const HEADER_HEIGHT = 48;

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
  showRisk: boolean;
  checked: boolean;
  onToggle: () => void;
}>) {
  const { styles } = useTheme2024({ getStyle });
  const { t } = useTranslation();
  const [editingSlippage, setEditingSlippage] = useState(false);
  const { height } = useWindowDimensions();
  const inset = useSystemColumnInset();
  const instance = useSignatureInstance();
  // A global dismiss can destroy a retained modal. An open that also has to
  // mount it cannot snap until its content has been measured.
  const laidOut = useRef(false);
  const onLayout = useMemoizedFn(() => {
    if (!laidOut.current && sheet.visible) {
      sheet.ref.current?.snapToIndex(0);
    }
    laidOut.current = true;
  });
  // The gas row already explains these blocks.
  const sheetHint = !hasGasTip(confirmReason) && confirmReason;
  const sheetFooter = (
    <View style={styles.sheetFooter}>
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
      <AppBottomSheetModal
        ref={sheet.ref}
        animatedIndex={sheet.animatedIndex}
        accessible={false}
        index={-1}
        animateOnMount={false}
        enableDismissOnClose={false}
        enableDynamicSizing
        maxDynamicContentSize={Math.max(1, height - 120)}
        enablePanDownToClose
        onChange={sheet.onChange}
        onDismiss={() => {
          laidOut.current = false;
          sheet.onDismiss();
        }}
        backgroundStyle={styles.background}
        handleComponent={QuoteHandle}
        keyboardBlurBehavior="restore">
        {/* The global modal host is outside the page's signing provider. */}
        <SignatureInstanceProvider instance={instance}>
          {sheet.visible ? (
            <QuoteCloseObserver onChange={sheet.onChange} />
          ) : (
            <QuoteClosedPosition />
          )}
          <BottomSheetScrollView
            onLayout={onLayout}
            enableFooterMarginAdjustment
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={styles.content}>
            <Text accessibilityRole="header" style={styles.title}>
              {title}
            </Text>
            <SlippageEditingContext.Provider value={setEditingSlippage}>
              {children}
            </SlippageEditingContext.Provider>
          </BottomSheetScrollView>
          <FooterContent.Provider value={sheetFooter}>
            <BottomSheetFooterContainer footerComponent={QuoteFooter} />
          </FooterContent.Provider>
        </SignatureInstanceProvider>
      </AppBottomSheetModal>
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
