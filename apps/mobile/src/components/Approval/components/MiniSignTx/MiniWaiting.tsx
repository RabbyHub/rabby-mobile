import { AppBottomSheetModal } from '@/components';
import { useThemeTurbo } from '@/hooks/theme';
import { useSheetModal } from '@/hooks/useSheetModal';
import { createGetStylesTurbo } from '@/utils/styles';
import { BottomSheetView } from '@gorhom/bottom-sheet';
import { KEYRING_TYPE } from '@rabby-wallet/keyring-utils';
import React, { useEffect, useMemo, useRef } from 'react';
import { MiniLedgerHardwareWaiting } from './MiniLedgerHardwareWaiting';
import { MiniPrivatekeyWaiting } from './MiniPrivatekeyWaiting';
import type { BatchSignTxTaskType } from './useBatchSignTxTask';
import { MiniOneKeyHardwareWaiting } from './MiniOneKeyHardwareWaiting';
import { useMemoizedFn } from 'ahooks';
import type { Account } from '@/core/startupServices/preference';

export const MiniWaiting = ({
  visible,
  onRetry,
  onCancel,
  onDone,
  error: _error,
  account,
  ga,
}: {
  visible?: boolean;
  onRetry?: () => void;
  onCancel?: (e?: any) => void;
  onDone?: () => void;
  error?: BatchSignTxTaskType['error'];
  account: Account;
  ga?: Record<string, any>;
}) => {
  const error = useMemo(() => {
    if (ga?.category && _error?.status === 'FAILED') {
      return {
        ..._error,
        content: `Failed to ${ga?.category}`,
      } as BatchSignTxTaskType['error'];
    }
    return _error;
  }, [_error, ga?.category]);

  const { styles } = useThemeTurbo({
    getStyle,
  });

  const { sheetModalRef } = useSheetModal();
  const cancelHandledRef = useRef(false);

  useEffect(() => {
    if (visible) {
      cancelHandledRef.current = false;
      sheetModalRef.current?.present();
    } else {
      sheetModalRef.current?.dismiss();
    }
  }, [sheetModalRef, visible]);

  const currentAccount = account;

  const handleCancelOnce = useMemoizedFn((reason?: any) => {
    if (cancelHandledRef.current) {
      return;
    }
    cancelHandledRef.current = true;
    onCancel?.(reason);
  });

  const handleCancel = useMemoizedFn(() => {
    handleCancelOnce(error?.description);
  });

  const handleRetry = useMemoizedFn(() => {
    cancelHandledRef.current = true;
    onRetry?.();
  });

  return (
    <AppBottomSheetModal
      ref={sheetModalRef}
      enableDismissOnClose
      onDismiss={() => {
        if (visible) {
          handleCancelOnce();
        }
      }}
      handleStyle={styles.handleStyle}
      enableDynamicSizing
      handleIndicatorStyle={styles.handleIndicatorStyle}
      backgroundStyle={styles.sheetBg}>
      <BottomSheetView style={styles.warper}>
        {error ? (
          <>
            {currentAccount?.type === KEYRING_TYPE.LedgerKeyring ? (
              <MiniLedgerHardwareWaiting
                error={error}
                onCancel={handleCancel}
                onDone={onDone}
                onRetry={handleRetry}
              />
            ) : currentAccount?.type === KEYRING_TYPE.OneKeyKeyring ? (
              <MiniOneKeyHardwareWaiting
                error={error}
                onCancel={handleCancel}
                onDone={onDone}
                onRetry={handleRetry}
              />
            ) : (
              <MiniPrivatekeyWaiting
                error={error}
                onCancel={handleCancel}
                onDone={onDone}
                onRetry={handleRetry}
              />
            )}
          </>
        ) : null}
      </BottomSheetView>
    </AppBottomSheetModal>
  );
};

const getStyle = createGetStylesTurbo(({ colorsTurbo }) => ({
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
  warper: {
    paddingBottom: 52,
  },
}));
