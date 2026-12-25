import React, { cloneElement } from 'react';
import { useApproval } from '@/hooks/useApproval';
import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AppBottomSheetModal } from '@/components/customized/BottomSheet';
import {
  APPROVAL_MODAL_NAMES,
  CreateParams,
  EVENT_NAMES,
  GlobalSheetModalListeners,
  MODAL_ID,
  MODAL_NAMES,
  RemoveParams,
} from './types';
import { MODAL_CONFIGS, ModalComponents } from './utils';
import { useHandleBackPressClosable } from '@/hooks/useAppGesture';
import { BottomSheetScrollView, BottomSheetView } from '@gorhom/bottom-sheet';
import { useRefreshAutoLockPanResponder } from '@/components/AutoLockView';
import { globalSheetModalEvents } from './event';
import {
  APPROVAL_SNAP_POINTS,
  APPROVAL_TOP_INSETS,
  resolveApprovalComponent,
} from '@/components/Approval/components/map';
import { bottomSheetModalSecurityApis } from './security';
import { useTheme2024 } from '@/hooks/theme';
import { useSafeSizes } from '@/hooks/useAppLayout';
import { makeBottomSheetProps } from './utils-help';
import { storeApiScreenshotReport } from '@/components/Screenshot/hooks';
import { runStartupTask } from '@/core/utils/startupScheduler';
import { STARTUP_TASKS } from '@/core/utils/startupTaskManifest';
import { perfEvents } from '@/core/utils/perf';
import { isNonPublicProductionEnv } from '@/constant';

type ModalData = {
  snapPoints: (string | number)[] | undefined;
  params: CreateParams;
  id: MODAL_ID;
  ref: React.RefObject<AppBottomSheetModal | null>;
};

let globalRemoveAllModals: ((params?: RemoveParams) => void) | null = null;

const MAX_PRESENT_RETRIES = 20;

export const GlobalBottomSheetModal2024 = () => {
  const modalRefs = React.useRef<Record<string, ModalData['ref']>>({});
  const waitForDismissIdsRef = React.useRef(new Set<MODAL_ID>());
  const pendingCreateTokensRef = React.useRef(new Map<MODAL_ID, symbol>());
  const pendingPresentIdsRef = React.useRef(new Set<MODAL_ID>());
  const requestedPresentIdsRef = React.useRef(new Set<MODAL_ID>());
  const presentedIdsRef = React.useRef(new Set<MODAL_ID>());
  const presentRetryTimersRef = React.useRef(
    new Map<MODAL_ID, ReturnType<typeof setTimeout>>(),
  );
  const presentRetryAttemptsRef = React.useRef(new Map<MODAL_ID, number>());
  const hostMountedRef = React.useRef(true);
  const [modals, setModals] = React.useState<ModalData[]>([]);

  const clearPresentRetry = React.useCallback((key: MODAL_ID) => {
    const timer = presentRetryTimersRef.current.get(key);
    if (timer) {
      clearTimeout(timer);
      presentRetryTimersRef.current.delete(key);
    }
  }, []);

  const removeAllModals = React.useCallback((params?: RemoveParams) => {
    pendingCreateTokensRef.current.clear();
    pendingPresentIdsRef.current.clear();
    requestedPresentIdsRef.current.clear();
    presentedIdsRef.current.clear();
    presentRetryTimersRef.current.forEach(timer => clearTimeout(timer));
    presentRetryTimersRef.current.clear();
    presentRetryAttemptsRef.current.clear();
    // Notify forced-removal listeners (e.g. AuthenticationModal2024) before
    // closing, so queued results are invalidated synchronously on clear-all.
    Object.keys(modalRefs.current).forEach(id => {
      globalSheetModalEvents.emit(EVENT_NAMES.REMOVE, id as MODAL_ID, {
        ...params,
        waitForDismiss: false,
      });
    });
    // Close all current modals
    Object.values(modalRefs.current).forEach(modalRef => {
      modalRef.current?.close(
        Object.keys(params || {}).length ? { ...params } : undefined,
      );
    });

    // Clear all modal refs
    modalRefs.current = {};

    // Clear all modals from state
    setModals([]);
  }, []);

  React.useEffect(() => {
    const pendingCreates = pendingCreateTokensRef.current;
    globalRemoveAllModals = removeAllModals;
    return () => {
      pendingCreates.clear();
      globalRemoveAllModals = null;
    };
  }, [removeAllModals]);

  const handlePresent = React.useCallback<
    GlobalSheetModalListeners[EVENT_NAMES.PRESENT]
  >(
    key => {
      if (
        presentedIdsRef.current.has(key) ||
        requestedPresentIdsRef.current.has(key)
      ) {
        return;
      }
      const modalRef = modalRefs.current[key];
      if (!modalRef) {
        return;
      }
      if (!modalRef.current) {
        pendingPresentIdsRef.current.add(key);
        // Fabric can attach the modal ref after the layout effect already ran.
        // Retry briefly instead of leaving the sheet pending forever.
        if (!presentRetryTimersRef.current.has(key)) {
          const attempts = presentRetryAttemptsRef.current.get(key) || 0;
          if (attempts >= MAX_PRESENT_RETRIES) {
            pendingPresentIdsRef.current.delete(key);
            presentRetryAttemptsRef.current.delete(key);
            return;
          }
          presentRetryAttemptsRef.current.set(key, attempts + 1);
          const timer = setTimeout(() => {
            presentRetryTimersRef.current.delete(key);
            if (
              hostMountedRef.current &&
              !presentedIdsRef.current.has(key) &&
              !requestedPresentIdsRef.current.has(key)
            ) {
              handlePresent(key);
            }
          }, 100);
          presentRetryTimersRef.current.set(key, timer);
        }
        return;
      }
      clearPresentRetry(key);
      presentRetryAttemptsRef.current.delete(key);
      pendingPresentIdsRef.current.delete(key);
      requestedPresentIdsRef.current.add(key);
      modalRef.current.present();
      globalSheetModalEvents.emit(EVENT_NAMES.PRESENTED, key);
    },
    [clearPresentRetry],
  );

  // Fabric may commit the ref after a zero-delay timer has already run.
  // Present from the committed tree; never report PRESENTED for a null ref.
  React.useLayoutEffect(() => {
    modalRefs.current = modals.reduce((acc, modal) => {
      acc[modal.id] = modal.ref;
      return acc;
    }, {} as Record<string, ModalData['ref']>);
    modals.forEach(modal => {
      if (pendingPresentIdsRef.current.has(modal.id)) {
        handlePresent(modal.id);
      }
    });
  }, [modals, handlePresent]);

  const [getApproval] = useApproval();

  const handleCreate = React.useCallback<
    GlobalSheetModalListeners[EVENT_NAMES.CREATE]
  >(
    async (id, params) => {
      // REMOVE, clear-all, or host unmount may happen while approval lookup
      // is pending. A stale request must not recreate a dismissed sheet or
      // mark its security state after its owner has gone away.
      const createToken = Symbol(id);
      pendingCreateTokensRef.current.set(id, createToken);
      let _approval: Awaited<ReturnType<typeof getApproval>>;
      const isApprovalModal = params.name === MODAL_NAMES.APPROVAL;
      try {
        _approval = await getApproval();
      } catch (error) {
        if (pendingCreateTokensRef.current.get(id) === createToken) {
          pendingCreateTokensRef.current.delete(id);
        }
        throw error;
      }
      if (pendingCreateTokensRef.current.get(id) !== createToken) {
        return;
      }
      pendingCreateTokensRef.current.delete(id);
      const rawApprovalComponent = _approval?.data?.approvalComponent as
        | APPROVAL_MODAL_NAMES
        | undefined;
      // Approval components without a registered implementation render the
      // Unknown fallback; use the fallback's layout (snap points / insets /
      // handle rules) instead of the stale component name.
      // Keep production on the historical component layout; only apply the
      // strict fallback mapping in debug/regression builds.
      const approvalComponent =
        isApprovalModal && isNonPublicProductionEnv && rawApprovalComponent
          ? resolveApprovalComponent(rawApprovalComponent)
          : rawApprovalComponent;

      const isWaitingComponent =
        approvalComponent &&
        params.name === MODAL_NAMES.APPROVAL &&
        [
          APPROVAL_MODAL_NAMES.LedgerHardwareWaiting,
          APPROVAL_MODAL_NAMES.KeystoneHardwareWaiting,
          APPROVAL_MODAL_NAMES.OneKeyHardwareWaiting,
          APPROVAL_MODAL_NAMES.TrezorHardwareWaiting,
          APPROVAL_MODAL_NAMES.PrivatekeyWaiting,
        ].includes(approvalComponent);

      const approvalTopInset =
        approvalComponent && params.name === MODAL_NAMES.APPROVAL
          ? APPROVAL_TOP_INSETS[approvalComponent]
          : undefined;

      // Set security state before a commit can present the sheet.
      if (params.preventScreenshotOnModalOpen) {
        bottomSheetModalSecurityApis.markAtSensitiveModal(id);
      }
      if (params.screenshotReportFreeBeforeModalClose) {
        storeApiScreenshotReport.markIsScreenshotReportFree(true);
      }
      pendingPresentIdsRef.current.add(id);
      // Allocate/register once per event, not in a replayable state updater.
      // Otherwise a concurrent replay can leave the registry pointing to a
      // discarded ref while the committed sheet owns another ref.
      const newModal: ModalData = {
        id,
        params: {
          ...params,
          approvalComponent,
          bottomSheetModalProps: {
            ...params.bottomSheetModalProps,
            ...(approvalTopInset !== undefined && {
              topInset: approvalTopInset,
            }),
            enableDynamicSizing: isWaitingComponent
              ? true
              : params?.bottomSheetModalProps?.enableDynamicSizing || false,
            ...(approvalComponent === APPROVAL_MODAL_NAMES.Unknown && {
              enableHandlePanningGesture: true,
              enableContentPanningGesture: true,
            }),
          },
        },
        snapPoints: isWaitingComponent
          ? undefined
          : approvalComponent && params.name === MODAL_NAMES.APPROVAL
          ? APPROVAL_SNAP_POINTS[approvalComponent] ??
            APPROVAL_SNAP_POINTS.Unknown
          : MODAL_CONFIGS[params.name].snapPoints?.length
          ? MODAL_CONFIGS[params.name].snapPoints
          : undefined,
        ref: React.createRef<AppBottomSheetModal>(),
      };
      modalRefs.current[id] = newModal.ref;
      setModals(prev => [...prev, newModal]);
    },
    [getApproval],
  );

  const finalizeRemove = React.useCallback(
    (key: MODAL_ID) => {
      clearPresentRetry(key);
      presentRetryAttemptsRef.current.delete(key);
      pendingCreateTokensRef.current.delete(key);
      pendingPresentIdsRef.current.delete(key);
      requestedPresentIdsRef.current.delete(key);
      presentedIdsRef.current.delete(key);
      delete modalRefs.current[key];

      setModals(prev => {
        return prev.filter(modal => modal.id !== key);
      });

      globalSheetModalEvents.emit(EVENT_NAMES.CLOSED, key);
      globalSheetModalEvents.emit(EVENT_NAMES.DISMISS, key);
    },
    [clearPresentRetry],
  );

  const handleRemove = React.useCallback<
    GlobalSheetModalListeners[EVENT_NAMES.REMOVE]
  >(
    (key, params) => {
      const { waitForDismiss, ...animationParams } = params || {};
      const currentModal = modalRefs.current[key]?.current;

      if (waitForDismiss && currentModal && presentedIdsRef.current.has(key)) {
        waitForDismissIdsRef.current.add(key);
        currentModal.dismiss(
          Object.keys(animationParams).length
            ? { ...animationParams }
            : undefined,
        );
        return;
      }

      if (currentModal) {
        // Empty object as props causes flash, undefined is preferred
        currentModal.close(
          Object.keys(animationParams).length
            ? { ...animationParams }
            : undefined,
        );
      }
      finalizeRemove(key);
    },
    [finalizeRemove],
  );

  const handleDismiss = React.useCallback<
    GlobalSheetModalListeners[EVENT_NAMES.DISMISS]
  >(
    key => {
      if (waitForDismissIdsRef.current.delete(key)) {
        bottomSheetModalSecurityApis.removeAtSensitiveModal(key);

        const params = modals.find(modal => modal.id === key)?.params;
        if (params?.screenshotReportFreeBeforeModalClose) {
          storeApiScreenshotReport.markIsScreenshotReportFree(false);
        }

        finalizeRemove(key);
        return;
      }

      globalSheetModalEvents.emit(EVENT_NAMES.DISMISS, key);
      bottomSheetModalSecurityApis.removeAtSensitiveModal(key);

      const params = modals.find(modal => modal.id === key)?.params;
      if (params?.screenshotReportFreeBeforeModalClose) {
        storeApiScreenshotReport.markIsScreenshotReportFree(false);
      }

      handleRemove(key);
    },
    [finalizeRemove, handleRemove, modals],
  );

  const handleSnapToIndex = React.useCallback<
    GlobalSheetModalListeners[EVENT_NAMES.SNAP_TO_INDEX]
  >((key, index) => {
    const currentModal = modalRefs.current[key];

    if (!currentModal) {
      return;
    }

    currentModal.current?.snapToIndex(index);
  }, []);

  React.useEffect(() => {
    globalSheetModalEvents.on(EVENT_NAMES.CREATE, handleCreate);
    globalSheetModalEvents.on(EVENT_NAMES.REMOVE, handleRemove);
    globalSheetModalEvents.on(EVENT_NAMES.PRESENT, handlePresent);
    globalSheetModalEvents.on(EVENT_NAMES.SNAP_TO_INDEX, handleSnapToIndex);

    return () => {
      globalSheetModalEvents.off(EVENT_NAMES.CREATE, handleCreate);
      globalSheetModalEvents.off(EVENT_NAMES.REMOVE, handleRemove);
      globalSheetModalEvents.off(EVENT_NAMES.PRESENT, handlePresent);
      globalSheetModalEvents.off(EVENT_NAMES.SNAP_TO_INDEX, handleSnapToIndex);
    };
  }, [handleCreate, handlePresent, handleRemove, handleSnapToIndex]);

  React.useEffect(() => {
    const waitForDismissIds = waitForDismissIdsRef.current;
    const presentRetryTimers = presentRetryTimersRef.current;
    const presentRetryAttempts = presentRetryAttemptsRef.current;
    const pendingPresentIds = pendingPresentIdsRef.current;
    const requestedPresentIds = requestedPresentIdsRef.current;
    const presentedIds = presentedIdsRef.current;
    hostMountedRef.current = true;
    return () => {
      hostMountedRef.current = false;
      // A destroyed host cannot promise a later native onDismiss. Cancel
      // queued results synchronously and settle waiters it still owns.
      for (const id of waitForDismissIds) {
        globalSheetModalEvents.emit(EVENT_NAMES.REMOVE, id);
        globalSheetModalEvents.emit(EVENT_NAMES.CLOSED, id);
      }
      waitForDismissIds.clear();
      // Drop any late-ref presentation retries and the refs they would keep
      // alive; a detached host must not reschedule every 100 ms forever.
      presentRetryTimers.forEach(timer => clearTimeout(timer));
      presentRetryTimers.clear();
      presentRetryAttempts.clear();
      pendingPresentIds.clear();
      requestedPresentIds.clear();
      presentedIds.clear();
      modalRefs.current = {};
    };
  }, []);

  const height = useSafeAreaInsets();

  const modalsToPreventBack = React.useMemo(() => {
    return modals.map(modal => !modal.params.allowAndroidHarewareBack);
  }, [modals]);

  useHandleBackPressClosable(
    React.useCallback(() => {
      if (modalsToPreventBack.length > 0) {
        const lastModal = modals[modals.length - 1];
        if (lastModal) {
          modalRefs.current[lastModal.id]?.current?.close();
        }
        return false;
      }
      return true;
    }, [modalsToPreventBack, modals]),
    { autoEffectEnabled: !!modalsToPreventBack.length },
  );

  const { panResponder } = useRefreshAutoLockPanResponder();
  const { colors2024, classicalColors } = useTheme2024();

  return (
    <View>
      {modals.map(modal => {
        const mConfig = MODAL_CONFIGS[modal.params.name];
        const ModalView = mConfig.Component as React.ComponentType<any>;
        const propsPreset =
          'globalModalPropsPreset' in mConfig
            ? mConfig.globalModalPropsPreset
            : {};
        const finalBottomSheetModalProps: typeof propsPreset & object = {
          ...propsPreset,
          ...modal.params.bottomSheetModalProps,
        };

        const rootViewType =
          finalBottomSheetModalProps?.rootViewType || 'BottomSheetView';
        const RootView =
          rootViewType === 'BottomSheetScrollView'
            ? BottomSheetScrollView
            : rootViewType === 'View'
            ? View
            : BottomSheetView;

        finalBottomSheetModalProps.rootViewStyle = StyleSheet.flatten([
          propsPreset?.rootViewStyle || {},
          finalBottomSheetModalProps?.enableDynamicSizing
            ? {}
            : {
                flex: 1,
              },
          finalBottomSheetModalProps?.rootViewStyle || {},
        ]);

        const modalViewProps = {
          ...modal.params,
          $createParams: modal.params,
        };

        let children = (
          <RootView
            // eslint-disable-next-line react-native/no-inline-styles
            // TODO: need check
            style={finalBottomSheetModalProps.rootViewStyle}
            {...panResponder.panHandlers}>
            <ModalView {...modalViewProps} />
          </RootView>
        );

        if (
          !finalBottomSheetModalProps.enableDynamicSizing &&
          RootView === BottomSheetView
        ) {
          children = (
            // eslint-disable-next-line react-native/no-inline-styles
            <View style={{ flex: 1 }}>
              {cloneElement(children, {
                style: [children.props.style, { bottom: 0 }],
              })}
            </View>
          );
        }

        return (
          <AppBottomSheetModal
            bizMockId={modal.id}
            bizMockKind="global-2024"
            bizMockName={modal.params.name}
            topInset={height.top}
            // bottomInset={androidOnlyBottomOffset}
            enableContentPanningGesture={false}
            enableDismissOnClose
            keyboardBlurBehavior="restore"
            snapPoints={modal.snapPoints}
            {...finalBottomSheetModalProps}
            onAnimate={(fromIndex, toIndex, fromPosition, toPosition) => {
              // The opening animation starts only after gorhom has committed
              // the sheet, so this is the confirmed-opening signal; removal
              // that arrives earlier ends the pending presentation instead of
              // calling dismiss() on an unmounted sheet.
              if (fromIndex < 0 && toIndex >= 0) {
                presentedIdsRef.current.add(modal.id);
              }
              // Free the singleton at the start of the close animation. The
              // native onDismiss only arrives after the sheet is visually
              // gone, so waiting for it lets a follow-up tap reuse this
              // closing instance and get dropped by handlePresent.
              if (toIndex === -1) {
                globalSheetModalEvents.emit(EVENT_NAMES.CLOSING, modal.id);
              }
              finalBottomSheetModalProps?.onAnimate?.(
                fromIndex,
                toIndex,
                fromPosition,
                toPosition,
              );
            }}
            onChange={(index, position, type) => {
              if (index >= 0) {
                presentedIdsRef.current.add(modal.id);
              }
              finalBottomSheetModalProps?.onChange?.(index, position, type);
            }}
            onDismiss={() => {
              handleDismiss(modal.id);
              finalBottomSheetModalProps?.onDismiss?.();
            }}
            key={modal.id}
            ref={modal.ref}
            name={modal.id}
            children={children}
            stackBehavior="push"
            {...makeBottomSheetProps({
              createParams: modal.params,
              colors: colors2024,
              classicalColors,
            })}
          />
        );
      })}
    </View>
  );
};

export const removeAllGlobalBottomSheetModals = (params?: RemoveParams) => {
  if (globalRemoveAllModals) {
    globalRemoveAllModals(params);
  }
};

runStartupTask(() => {
  perfEvents.subscribe('GLOBAL_CLEAR_ALL_COVERED_COMPONENTS', () => {
    removeAllGlobalBottomSheetModals();
  });
}, STARTUP_TASKS.globalBottomSheetClearListener);
