import {
  BottomSheetBackdropProps,
  BottomSheetModal,
  BottomSheetModalProps,
} from '@gorhom/bottom-sheet';
import { useTheme2024 } from '@/hooks/theme';
import React, { useCallback, useEffect, useMemo } from 'react';
import type { Ref } from 'react';
import { StyleSheet, TextStyle } from 'react-native';

import { useSafeAndroidBottomSizes, useSafeSizes } from '@/hooks/useAppLayout';
import { BottomSheetDefaultBackdropProps } from '@gorhom/bottom-sheet/lib/typescript/components/bottomSheetBackdrop/types';
import * as apisAutoLock from '@/core/apis/autoLock';
import * as apisLock from '@/core/apis/lock';
import AutoLockView from '../AutoLockView';
import { RefreshAutoLockBottomSheetBackdrop } from '../patches/refreshAutoLockUI';
import {
  createGetStyles2024,
  makeDebugBorder,
  AppColorsVariants,
} from '@/utils/styles';
import { IS_IOS } from '@/core/native/utils';
import AppBottomSheetBackdrop from '../patches/BottomSheetBackdrop';
import { perfEvents } from '@/core/utils/perf';
import { cleanSpecialSoloWeightFont } from '@/core/utils/fonts';
import { Text } from '@/components/Typography';
import { useSystemColumnInset } from '@/components/SafeWindowFrame/backdrop';
import { useBizMockModalRegistration } from '@/devtools/bizMock/useBizMockModalRegistration';
import {
  PresentationEntryFreeze,
  usePresentationEntryGate,
} from '@/utils/presentationEntryGate';
import type { BizMockModalKind } from '@/devtools/bizMock/modalRegistry';

export const getBottomSheetHandleStyles = (colors: AppColorsVariants) => {
  return StyleSheet.create({
    handleStyles: {
      height: 20,
      backgroundColor: colors['neutral-bg-1'],
      borderTopLeftRadius: 20,
      borderTopRightRadius: 20,
      borderCurve: 'continuous',
    },
    handleIndicatorStyle: {
      backgroundColor: colors['neutral-line'],
      height: 5,
      width: 44,
    },
    title: {
      fontSize: 20,
      lineHeight: 23,
      fontWeight: '500',
      color: colors['neutral-title-1'],
      marginBottom: 16,
      paddingTop: 24,
      textAlign: 'center',
    },
  });
};

export const AppBottomSheetModalTitle: React.FC<{
  title: string;
  style?: TextStyle;
}> = ({ title, style }) => {
  const { classicalColors: colors } = useTheme2024();
  const styles = React.useMemo(
    () => getBottomSheetHandleStyles(colors),
    [colors],
  );
  const titleStyle = useMemo(
    () => cleanSpecialSoloWeightFont(StyleSheet.flatten([styles.title, style])),
    [styles.title, style],
  );

  return <Text style={titleStyle}>{title}</Text>;
};

type onChangeArgsType = Parameters<BottomSheetModalProps['onChange'] & object>;
export function useAutoLockBottomSheetModalOnChange(
  onChange: BottomSheetModalProps['onChange'],
) {
  const preOnChangeArgsRef = React.useRef<onChangeArgsType | null>(null);
  const handleChange = useCallback<BottomSheetModalProps['onChange'] & object>(
    (idx, pos, type) => {
      onChange?.(idx, pos, type);

      try {
        const prevVal = preOnChangeArgsRef.current;
        const curVal = [idx, pos, type] as onChangeArgsType;
        preOnChangeArgsRef.current = curVal;

        if (
          !prevVal ||
          prevVal[0] !== curVal[0] ||
          prevVal[1] !== curVal[1] ||
          prevVal[2] !== curVal[2]
        ) {
          apisAutoLock.uiRefreshTimeout();
        }
      } catch (err) {
        console.error(err);
      }
    },
    [onChange],
  );

  return { handleChange };
}

export const AppBottomSheetModal = ({
  onChange,
  onDismiss,
  onAnimate,
  ref,
  bizMockId,
  bizMockName,
  bizMockKind = 'standalone',
  testID,
  children,
  ...props
}: React.ComponentProps<typeof BottomSheetModal> & {
  backdropProps?: Partial<BottomSheetDefaultBackdropProps>;
} & { ref?: Ref<BottomSheetModal> } & {
  bizMockId?: string;
  bizMockName?: string;
  bizMockKind?: BizMockModalKind;
  testID?: string;
}) => {
  const { classicalColors: colors } = useTheme2024();
  const columnInset = useSystemColumnInset();
  const styles = useMemo(() => getBottomSheetHandleStyles(colors), [colors]);
  const backgroundStyle = useMemo(
    () => [
      {
        backgroundColor: colors['neutral-bg-1'],
      },
      props.backgroundStyle,
    ],
    [colors, props.backgroundStyle],
  );
  const renderBackdrop = useCallback<
    React.ComponentProps<typeof BottomSheetModal>['backdropComponent'] &
      Function
  >(
    _props => (
      <AppBottomSheetBackdrop
        {..._props}
        {...props.backdropProps}
        disappearsOnIndex={-1}
        appearsOnIndex={0}
      />
    ),
    [props.backdropProps],
  );

  const { handleChange } = useAutoLockBottomSheetModalOnChange(onChange);
  const bizMockModal = useBizMockModalRegistration({
    kind: bizMockKind,
    id: bizMockId,
    name: bizMockName,
    testID,
  });
  const {
    setInstance: setBizMockModalInstance,
    setActive: setBizMockModalActive,
    markDismissed: markBizMockModalDismissed,
  } = bizMockModal;

  const childrenIsContentComponent = typeof children === 'function';
  const presentationGate = usePresentationEntryGate({
    // Retained sheets can be reused after their host remounts (for example
    // after a lock-screen reclaim). Do not freeze them, or the reused sheet can
    // start with its content suspended and strand its close clamp.
    // Dynamic sizing also measures the sheet from its children, so an empty
    // frozen body would collapse the sheet; leave those sheets untouched. A
    // sheet mounted without the opening animation never reports an index
    // change.
    enabled:
      props.enableDismissOnClose !== false &&
      props.enableDynamicSizing !== true &&
      props.animateOnMount !== false &&
      !childrenIsContentComponent,
    name: bizMockName || bizMockId,
  });
  const {
    markStarted: markPresentationStarted,
    markOpened: markPresentationOpened,
    markClosed: markPresentationClosed,
  } = presentationGate;
  const mergedRef = useCallback(
    (instance: BottomSheetModal | null) => {
      setBizMockModalInstance(instance);
      if (typeof ref === 'function') {
        ref(instance);
      } else if (ref) {
        ref.current = instance;
      }
    },
    [ref, setBizMockModalInstance],
  );
  const handleChangeWithBizMock = useCallback<
    NonNullable<BottomSheetModalProps['onChange']>
  >(
    (index, position, type) => {
      setBizMockModalActive(index >= 0);
      handleChange(index, position, type);
      if (index >= 0) {
        markPresentationOpened();
      } else {
        markPresentationClosed();
      }
    },
    [
      handleChange,
      markPresentationClosed,
      markPresentationOpened,
      setBizMockModalActive,
    ],
  );
  const handleAnimateWithGate = useCallback<
    NonNullable<BottomSheetModalProps['onAnimate']>
  >(
    (fromIndex, toIndex, fromPosition, toPosition) => {
      // Release the body when the sheet starts opening, not after the opening
      // animation completes. The gate must not create its own blank window.
      if (fromIndex < 0 && toIndex >= 0) {
        markPresentationStarted();
      }
      onAnimate?.(fromIndex, toIndex, fromPosition, toPosition);
    },
    [markPresentationStarted, onAnimate],
  );
  const handleDismissWithBizMock = useCallback(() => {
    markBizMockModalDismissed();
    // `onDismiss` fires when the modal actually unmounts; re-arm the gate even
    // for retained sheets so the next fresh mount is gated again.
    markPresentationClosed({ force: true });
    onDismiss?.();
  }, [markBizMockModalDismissed, markPresentationClosed, onDismiss]);

  useEffect(() => {
    const sub = perfEvents.subscribe(
      'GLOBAL_CLEAR_ALL_COVERED_COMPONENTS',
      () => {
        if (ref && 'current' in ref) {
          ref.current?.dismiss();
        }
      },
    );

    return () => {
      sub.remove();
    };
  }, [ref]);

  return (
    <BottomSheetModal
      backdropComponent={renderBackdrop}
      stackBehavior="push"
      enableDynamicSizing={false}
      {...props}
      style={[
        props.style,
        (columnInset.left > 0 || columnInset.right > 0) && {
          marginLeft: columnInset.left,
          marginRight: columnInset.right,
        },
      ]}
      onChange={handleChangeWithBizMock}
      onAnimate={handleAnimateWithGate}
      onDismiss={handleDismissWithBizMock}
      backgroundStyle={backgroundStyle}
      ref={mergedRef}
      handleStyle={StyleSheet.flatten([styles.handleStyles, props.handleStyle])}
      handleIndicatorStyle={[
        StyleSheet.flatten([
          styles.handleIndicatorStyle,
          props.handleIndicatorStyle,
        ]),
      ]}>
      {childrenIsContentComponent ? (
        children
      ) : (
        <PresentationEntryFreeze
          gate={presentationGate}
          surface="bottom-sheet"
          name={bizMockName || bizMockId}>
          {children}
        </PresentationEntryFreeze>
      )}
    </BottomSheetModal>
  );
};

export type AppBottomSheetModal = BottomSheetModal;

export const OpenedDappBottomSheetModal = ({
  ref,
  onChange,
  onDismiss,
  bizMockId,
  bizMockName,
  bizMockKind = 'standalone',
  testID,
  ...props
}: Omit<BottomSheetModalProps, 'handleComponent'> & {
  ref?: Ref<BottomSheetModal>;
  bizMockId?: string;
  bizMockName?: string;
  bizMockKind?: BizMockModalKind;
  testID?: string;
}) => {
  const bizMockModal = useBizMockModalRegistration({
    kind: bizMockKind,
    id: bizMockId,
    name: bizMockName,
    testID,
  });
  const {
    setInstance: setBizMockModalInstance,
    setActive: setBizMockModalActive,
    markDismissed: markBizMockModalDismissed,
  } = bizMockModal;
  const mergedRef = useCallback(
    (instance: BottomSheetModal | null) => {
      setBizMockModalInstance(instance);
      if (typeof ref === 'function') {
        ref(instance);
      } else if (ref) {
        ref.current = instance;
      }
    },
    [ref, setBizMockModalInstance],
  );

  return (
    <BottomSheetModal
      {...props}
      enableContentPanningGesture={false}
      enableHandlePanningGesture={false}
      // special, allow inner BottomSheetModal's backdrop can override this
      handleComponent={null}
      onChange={(index, position, type) => {
        setBizMockModalActive(index >= 0);
        onChange?.(index, position, type);
      }}
      onDismiss={() => {
        markBizMockModalDismissed();
        onDismiss?.();
      }}
      ref={mergedRef}
    />
  );
};

export type OpenedDappBottomSheetModal = BottomSheetModal;

const renderOpenedDappNavCardBackdrop = (props: BottomSheetBackdropProps) => {
  return (
    <RefreshAutoLockBottomSheetBackdrop
      {...props}
      // // leave here for debug
      // style={[
      //   props.style,
      //   {
      //     borderWidth: 1,
      //     borderColor: 'red',
      //   }
      // ]}
      disappearsOnIndex={-1}
      appearsOnIndex={0}
    />
  );
};

const SYS_BOTTOM_OFFSET = IS_IOS ? 12 : 8;
export const DappNavCardBottomSheetModal = ({
  children,
  bottomNavH,
  keepAliveOnAppLocked = false,
  ref,
  ...props
}: Omit<React.ComponentProps<typeof AppBottomSheetModal>, 'snapPoints'> & {
  bottomNavH: number;
  children?: React.ReactNode;
  /**
   * @default false
   */
  keepAliveOnAppLocked?: boolean;
  ref?: Ref<AppBottomSheetModal>;
}) => {
  const { safeTop } = useSafeSizes();
  const { styles } = useTheme2024({
    getStyle: getDappNavCardBottomSheetStyles,
  });

  const topSnapPoint = bottomNavH + safeTop;
  const { safeSizes } = useSafeAndroidBottomSizes({
    topSnapPoint: topSnapPoint + SYS_BOTTOM_OFFSET,
    sheetViewPb: SYS_BOTTOM_OFFSET,
  });

  React.useEffect(() => {
    if (keepAliveOnAppLocked) return;

    const dispose = apisLock.subscribeAppLock(() => {
      if (keepAliveOnAppLocked) return;
      if (ref && 'current' in ref) {
        ref.current?.dismiss();
      }
    });

    return dispose;
  }, [ref, keepAliveOnAppLocked]);

  return (
    <AppBottomSheetModal
      {...props}
      index={0}
      backdropComponent={renderOpenedDappNavCardBackdrop}
      enableHandlePanningGesture={true}
      enableContentPanningGesture={true}
      name="webviewNavRef"
      // handleHeight={28}
      snapPoints={[safeSizes.topSnapPoint]}
      backgroundStyle={styles.sheetModal}
      ref={ref}>
      <AutoLockView
        as="BottomSheetView"
        style={[
          styles.sheetView,
          {
            paddingBottom: safeSizes.sheetViewPb,
          },
        ]}>
        {children || null}
      </AutoLockView>
    </AppBottomSheetModal>
  );
};

const getDappNavCardBottomSheetStyles = createGetStyles2024(
  ({ colors2024, classicalColors: colors }) => {
    return {
      sheetModal: { backgroundColor: colors['neutral-bg-1'] },
      sheetView: {
        height: '100%',
        width: '100%',
        // paddingHorizontal: 20,
        alignItems: 'center',
        justifyContent: 'center',
        // ...makeDebugBorder(),
      },
    };
  },
);

export type DappNavCardBottomSheetModal = BottomSheetModal;
