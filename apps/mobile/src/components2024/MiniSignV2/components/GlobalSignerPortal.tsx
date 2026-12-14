import React, { useCallback, useEffect, useRef, useState } from 'react';

import { View } from 'react-native';
import { getDimensionsSnapshot } from '@/core/dimensions';
import { createGetStylesTurbo } from '@/utils/styles';
import { useThemeTurbo } from '@/hooks/theme';
import { MiniWaiting } from '@/components/Approval/components/MiniSignTx/MiniWaiting';
import { useSignatureStore } from '@/components2024/MiniSignV2/state/useSignatureStore';
import {
  SignatureInstanceProvider,
  useSignatureInstance,
} from '@/components2024/MiniSignV2/state/SignatureInstanceContext';
import { useRegistryInstances } from '@/components2024/MiniSignV2/state/SignatureManagerRegistry';
import MiniSignTxV2 from '@/components/Approval/components/MiniSignTx/MiniSignTxV2';
import { AppBottomSheetModal } from '@/components/customized/BottomSheet';
import { BottomSheetModal, BottomSheetView } from '@gorhom/bottom-sheet';
import AutoLockView from '@/components/AutoLockView';
import { MODAL_GATE_IDS } from '@/utils/modalGate';
import { TrackedModal } from '@/components/Modal/TrackedModal';
import { BlockedAddressDialog } from '@/components/Dialogs/BlockedAddressDialog';
import {
  hideBlockedAddressDialog,
  useBlockedAddressDialogVisible,
} from '@/components2024/MiniSignV2/state/blockedAddressDialog';
import {
  DIRECT_OVERLAY_MAX_MS,
  getDirectOverlayPhase,
  type DirectOverlayPhase,
} from '@/components2024/MiniSignV2/state/directOverlay';

/** Whether to show the direct overlay: only while its phase is within its time limit. */
function useDirectOverlayVisible(
  phase: DirectOverlayPhase | null,
  onExpire: () => void,
) {
  const [expired, setExpired] = useState(false);

  useEffect(() => {
    setExpired(false);
    if (!phase) {
      return;
    }
    const timer = setTimeout(() => {
      console.warn(
        `[MiniSign] direct overlay was still up after ${DIRECT_OVERLAY_MAX_MS[phase]}ms of ${phase}; hiding it`,
      );
      setExpired(true);
      // Leave direct mode as well: hiding only the overlay leaves the flow in
      // `mode: 'direct'` while signing may still be in flight.
      onExpire();
    }, DIRECT_OVERLAY_MAX_MS[phase]);
    return () => clearTimeout(timer);
  }, [onExpire, phase]);

  return !!phase && !expired;
}

/**
 * Renders the signing UI for a single SignatureManager instance.
 * Must be wrapped in <SignatureInstanceProvider>.
 */
const SignerPortalItem: React.FC = () => {
  const instance = useSignatureInstance();
  const state = useSignatureStore();
  const { config, ctx, status, error } = state;
  const { styles, colorsTurbo } = useThemeTurbo({
    getStyle: getSheetStyles,
  });
  const handleRetry = useCallback(() => {
    instance.retry().catch(() => undefined);
  }, [instance]);

  const handleCancel = useCallback(() => {
    instance.close();
  }, [instance]);

  const sheetModalRef = useRef<BottomSheetModal>(null);

  const pressBackdropRef = useRef(false);
  const indexRef = useRef(-1);
  const dismissedByCodeRef = useRef(false);

  const onChange = useCallback(
    (index: number) => {
      if (index === -1 && indexRef.current > -1) {
        if (!dismissedByCodeRef.current) {
          handleCancel?.();
          pressBackdropRef.current = false;
        }
        dismissedByCodeRef.current = false;
      }

      indexRef.current = index;
    },
    [handleCancel],
  );

  const visible = (ctx?.txs?.length || 0) > 0;

  const showUI = React.useMemo(() => {
    if (ctx?.mode === 'ui' && visible) {
      return ['ui-open', 'signing'].includes(status);
    }

    return false;
  }, [ctx?.mode, status, visible]);

  useEffect(() => {
    if (showUI) {
      sheetModalRef.current?.present();
    }
  }, [sheetModalRef, showUI]);

  const [showCheckSecurity, setShowCheckSecurity] = useState(false);

  const onToggleCheckSecurity = useCallback(() => {
    setShowCheckSecurity(e => !e);
  }, []);

  useEffect(() => {
    if (!config?.account || state.status === 'idle' || !ctx?.txs.length) {
      setShowCheckSecurity(false);
    }
  }, [config?.account, state.status, ctx?.txs.length]);

  const handleDirectOverlayExpired = useCallback(() => {
    instance.endDirectOverlay();
  }, [instance]);
  const showDirectTransparentOverlay = useDirectOverlayVisible(
    getDirectOverlayPhase(state),
    handleDirectOverlayExpired,
  );

  if (!config?.account || state.status === 'idle' || !ctx?.txs.length) {
    return null;
  }

  return (
    <>
      {config?.synGasHeaderInfo ? (
        <MiniSignTxV2
          showCheckSecurity={showCheckSecurity}
          onToggleCheckSecurity={onToggleCheckSecurity}
          synGasHeaderInfo
          instanceOverride={instance}
          stateOverride={state}
        />
      ) : null}
      <AppBottomSheetModal
        enableDynamicSizing
        enableDismissOnClose
        ref={sheetModalRef}
        style={styles.sheet}
        handleStyle={[
          styles.handleStyle,
          showCheckSecurity && {
            backgroundColor: colorsTurbo['neutral-bg-0'],
          },
        ]}
        handleIndicatorStyle={styles.handleIndicatorStyle}
        maxDynamicContentSize={getDimensionsSnapshot('screen').height * 0.9}
        backgroundStyle={styles.sheetBg}
        backdropProps={{
          onPress() {
            pressBackdropRef.current = true;
          },
        }}
        onChange={onChange}>
        <SignatureInstanceProvider instance={instance}>
          <BottomSheetView>
            <AutoLockView
              style={{
                minHeight: 164,
              }}>
              <MiniSignTxV2
                showCheckSecurity={showCheckSecurity}
                onToggleCheckSecurity={onToggleCheckSecurity}
                instanceOverride={instance}
                stateOverride={state}
              />
            </AutoLockView>
          </BottomSheetView>
        </SignatureInstanceProvider>
      </AppBottomSheetModal>

      <MiniWaiting
        visible={!!error && !!ctx?.signInfo?.status}
        error={error}
        onCancel={handleCancel}
        onRetry={handleRetry}
        account={config?.account}
        ga={config?.ga}
      />
      {showDirectTransparentOverlay ? (
        <TrackedModal
          modalId={MODAL_GATE_IDS.miniSignDirectOverlay}
          visible={true}
          transparent
          animationType="fade"
          statusBarTranslucent>
          <View style={styles.transparentOverlay} />
        </TrackedModal>
      ) : null}
    </>
  );
};

/**
 * Top-level portal that renders a SignerPortalItem for each active instance.
 */
export const GlobalSignerPortal: React.FC = () => {
  const instances = useRegistryInstances();
  const isBlockedDialogVisible = useBlockedAddressDialogVisible();

  return (
    <>
      {instances.map(inst => (
        <SignatureInstanceProvider key={inst.instanceId} instance={inst}>
          <SignerPortalItem />
        </SignatureInstanceProvider>
      ))}
      <BlockedAddressDialog
        visible={isBlockedDialogVisible}
        onConfirm={hideBlockedAddressDialog}
      />
    </>
  );
};

const getSheetStyles = createGetStylesTurbo(({ colorsTurbo }) => ({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.6)',
    width: '100%',
    height: '100%',
    justifyContent: 'center',
    alignItems: 'center',
  },
  transparentOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0)',
    width: '100%',
    height: '100%',
    justifyContent: 'center',
    alignItems: 'center',
  },
  loadingContainer: {
    width: 58,
    height: 58,
    borderRadius: 8,
    borderCurve: 'continuous',
    backgroundColor: 'rgba(30, 30, 30, 0.75)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  hiddenPortal: {
    width: 0,
    height: 0,
    position: 'absolute',
    left: -9999,
    top: -9999,
    zIndex: -9999,
  },
  sheetBg: {
    backgroundColor: colorsTurbo['neutral-bg-1'],
  },
  handleStyle: {
    paddingTop: 10,
    backgroundColor: colorsTurbo['neutral-bg-1'],
    height: 36,
  },
  handleIndicatorStyle: {
    backgroundColor: colorsTurbo['neutral-line'],
    height: 6,
    width: 50,
  },
  sheet: {
    backgroundColor: colorsTurbo['neutral-bg-1'],
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    borderCurve: 'continuous',
  },

  simulateChangeContainer: {
    backgroundColor: colorsTurbo['neutral-bg-2'],
    marginBottom: 16,
    gap: 16,
  },
  balanceChangeContainer: {
    backgroundColor: colorsTurbo['neutral-bg-2'],
    marginTop: 0,
    marginBottom: 16,
    paddingVertical: 16,
    paddingTop: 12,
    paddingBottom: 0,
    borderRadius: 8,
    borderCurve: 'continuous',
  },
}));
