import RcHeaderBack from '@/assets2024/icons/perps/PerpsHeaderBack.svg';
import AutoLockView from '@/components/AutoLockView';
import { AppBottomSheetModal } from '@/components/customized/BottomSheet';
import { Text, type TextInput } from '@/components/Typography';
import { makeBottomSheetProps } from '@/components2024/GlobalBottomSheetModal/utils-help';
import {
  BOTTOM_BUTTON_SINGLE_HEIGHT,
  BOTTOM_BUTTON_TOP_OFFSET,
  getBottomButtonBottomOffset,
} from '@/constant/layout';
import { useTheme2024 } from '@/hooks/theme';
import { MODAL_GATE_IDS, useRegisterBlockingModal } from '@/utils/modalGate';
import { createGetStyles2024 } from '@/utils/styles';
import { BottomSheetScrollView } from '@gorhom/bottom-sheet';
import { useMemoizedFn } from 'ahooks';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import type { RefObject } from 'react';
import {
  BackHandler,
  TouchableOpacity,
  useWindowDimensions,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

// Figma 91075:344398 from the sheet top (incl. the 36 handle) to the footer.
const CONTENT_HEIGHT = 432;
// Same gap below the status bar as the Perps Pro sheets.
const TOP_GAP = 16;

/** One editor sheet for both the position card and the open-position popup. */
export const PerpsTpSlEditorSheet: React.FC<{
  visible: boolean;
  /** A signature may be in progress: keep the sheet and its draft in place. */
  submitting: boolean;
  title: string;
  subtitle: React.ReactNode;
  inputRef: RefObject<TextInput | null>;
  footer: React.ReactNode;
  children: React.ReactNode;
  onClose: () => void;
  /** The sheet is fully gone, whichever way it was closed. */
  onDismiss: () => void;
}> = ({
  visible,
  submitting,
  title,
  subtitle,
  inputRef,
  footer,
  children,
  onClose,
  onDismiss,
}) => {
  const modalRef = useRef<AppBottomSheetModal>(null);
  const focusedRef = useRef(false);
  const [presented, setPresented] = useState(false);
  const { styles, colors2024 } = useTheme2024({ getStyle });
  const { height: windowHeight } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const sheetProps = useMemo(
    () =>
      makeBottomSheetProps({ colors: colors2024, linearGradientType: 'bg1' }),
    [colors2024],
  );
  const snapPoints = useMemo(
    () => [
      Math.min(
        windowHeight - insets.top - TOP_GAP,
        CONTENT_HEIGHT +
          BOTTOM_BUTTON_TOP_OFFSET +
          BOTTOM_BUTTON_SINGLE_HEIGHT +
          getBottomButtonBottomOffset(insets.bottom),
      ),
    ],
    [insets.bottom, insets.top, windowHeight],
  );

  useRegisterBlockingModal(MODAL_GATE_IDS.perpsEditTpSlPrice, presented);

  useEffect(() => {
    if (visible) {
      focusedRef.current = false;
      setPresented(true);
      modalRef.current?.present();
    } else {
      // dismiss() (not close()) so a sibling sheet can't re-show this one.
      modalRef.current?.dismiss();
    }
  }, [visible]);

  const handleBack = useMemoizedFn(() => {
    if (!submitting) {
      onClose();
    }
    return true;
  });
  useEffect(() => {
    if (!presented) {
      return;
    }
    // Registered once per presentation, so a later password sheet owns Back.
    const subscription = BackHandler.addEventListener(
      'hardwareBackPress',
      handleBack,
    );
    return () => subscription.remove();
  }, [handleBack, presented]);

  return (
    <AppBottomSheetModal
      ref={modalRef}
      {...sheetProps}
      backdropProps={{ pressBehavior: submitting ? 'none' : 'close' }}
      enablePanDownToClose={!submitting}
      keyboardBehavior="interactive"
      keyboardBlurBehavior="restore"
      snapPoints={snapPoints}
      topInset={insets.top}
      onAnimate={(_from, to) => {
        if (to === -1) {
          inputRef.current?.blur();
        }
      }}
      onChange={index => {
        // Also reported for keyboard moves; open the keyboard only once.
        if (index >= 0 && !focusedRef.current) {
          focusedRef.current = true;
          if (!submitting) {
            inputRef.current?.focus();
          }
        }
      }}
      onDismiss={() => {
        setPresented(false);
        onDismiss();
      }}>
      <AutoLockView style={styles.container}>
        <View style={styles.header}>
          <View style={styles.titleRow}>
            <TouchableOpacity
              accessibilityRole="button"
              hitSlop={12}
              onPress={onClose}
              style={styles.back}
              testID="perps-tpsl-editor-back">
              <RcHeaderBack
                color={colors2024['neutral-title-1']}
                height={24}
                style={styles.backIcon}
                width={24}
              />
            </TouchableOpacity>
            <Text numberOfLines={1} style={styles.title}>
              {title}
            </Text>
          </View>
          {subtitle}
        </View>
        <BottomSheetScrollView
          contentContainerStyle={styles.body}
          keyboardShouldPersistTaps="handled">
          {children}
        </BottomSheetScrollView>
        <View style={styles.footer}>{footer}</View>
      </AutoLockView>
    </AppBottomSheetModal>
  );
};

const getStyle = createGetStyles2024(({ colors2024, safeAreaInsets }) => ({
  container: { height: '100%' },
  header: {
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 20,
    paddingTop: 12,
    paddingBottom: 24,
  },
  titleRow: {
    width: '100%',
    height: 24,
    justifyContent: 'center',
  },
  back: { position: 'absolute', left: 0, top: 0, zIndex: 1 },
  // The shared vector points right; the page header mirrors it the same way.
  backIcon: { transform: [{ rotate: '180deg' }] },
  title: {
    fontFamily: 'SF Pro Rounded',
    fontSize: 20,
    lineHeight: 24,
    fontWeight: '800',
    color: colors2024['neutral-title-1'],
    paddingHorizontal: 32,
    textAlign: 'center',
  },
  body: { paddingHorizontal: 20 },
  footer: {
    backgroundColor: colors2024['neutral-bg-1'],
    paddingHorizontal: 24.5,
    paddingTop: BOTTOM_BUTTON_TOP_OFFSET,
    paddingBottom: getBottomButtonBottomOffset(safeAreaInsets.bottom),
  },
}));
