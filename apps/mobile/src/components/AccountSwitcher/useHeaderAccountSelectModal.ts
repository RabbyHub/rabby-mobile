import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import {
  createGlobalBottomSheetModal2024,
  removeGlobalBottomSheetModal2024,
} from '@/components2024/GlobalBottomSheetModal';
import { globalSheetModalEvents } from '@/components2024/GlobalBottomSheetModal/event';
import {
  EVENT_NAMES,
  MODAL_NAMES,
  type MODAL_ID,
} from '@/components2024/GlobalBottomSheetModal/types';
import { perfEvents } from '@/core/utils/perf';
import { useAccounts } from '@/hooks/account';
import { switchSceneCurrentAccount } from '@/hooks/accountsSwitcher';
import type { Account } from '@/types/account';
import { isSameAccount } from '@/utils/isSameAccount';

import type { AccountSwitcherScene } from './hooks';

type HeaderAccountSelectModalName =
  | typeof MODAL_NAMES.RECEIVE_ADDRESS_LIST
  | typeof MODAL_NAMES.APPROVALS_ADDRESS_LIST;

type UseHeaderAccountSelectModalOptions = {
  account?: Account | null;
  modalName: HeaderAccountSelectModalName;
  scene: AccountSwitcherScene;
  isLight: boolean;
  onSelectAccount?: (account: Account) => void;
};

/**
 * 路由级顶栏（ReceiveHeader / ApprovalsHeader）共享的选址弹窗控制 Hook：
 * - 从账户列表解析最新别名（冷启动未水合时回退路由参数账户）；
 * - 统一管理弹窗开关态、卸载清理、防延迟 onDismiss 覆盖与选中后场景账户同步。
 */
export function useHeaderAccountSelectModal({
  account,
  modalName,
  scene,
  isLight,
  onSelectAccount,
}: UseHeaderAccountSelectModalOptions) {
  const { accounts } = useAccounts({ disableAutoFetch: true });
  const [isSelectorOpen, setIsSelectorOpen] = useState(false);
  const modalIdRef = useRef<MODAL_ID | null>(null);

  const resolvedAccount = useMemo(() => {
    if (!account) {
      return null;
    }
    return accounts.find(item => isSameAccount(item, account)) ?? account;
  }, [account, accounts]);

  // 监听全局清场与弹窗关闭事件（如自动锁屏/通知跳页），避免 ref 与箭头朝向残留
  useEffect(() => {
    const clearAllSub = perfEvents.subscribe(
      'GLOBAL_CLEAR_ALL_COVERED_COMPONENTS',
      () => {
        if (!modalIdRef.current) {
          return;
        }
        modalIdRef.current = null;
        setIsSelectorOpen(false);
      },
    );
    const handleModalDismiss = (dismissedId: MODAL_ID) => {
      if (!modalIdRef.current || modalIdRef.current !== dismissedId) {
        return;
      }
      modalIdRef.current = null;
      setIsSelectorOpen(false);
    };
    globalSheetModalEvents.on(EVENT_NAMES.DISMISS, handleModalDismiss);

    return () => {
      clearAllSub.remove();
      globalSheetModalEvents.off(EVENT_NAMES.DISMISS, handleModalDismiss);
      if (modalIdRef.current) {
        removeGlobalBottomSheetModal2024(modalIdRef.current);
        modalIdRef.current = null;
      }
    };
  }, []);

  const handlePressAccountPill = useCallback(() => {
    if (!resolvedAccount) {
      return;
    }

    if (modalIdRef.current) {
      const currentModalId = modalIdRef.current;
      modalIdRef.current = null;
      setIsSelectorOpen(false);
      removeGlobalBottomSheetModal2024(currentModalId);
      return;
    }

    setIsSelectorOpen(true);
    let createdModalId: MODAL_ID | null = null;
    const clearOpenState = () => {
      if (!createdModalId || modalIdRef.current !== createdModalId) {
        return;
      }
      modalIdRef.current = null;
      setIsSelectorOpen(false);
    };

    createdModalId = createGlobalBottomSheetModal2024({
      name: modalName,
      interaction: 'switch',
      selectedAccount: resolvedAccount,
      bottomSheetModalProps: {
        enableContentPanningGesture: true,
        enablePanDownToClose: true,
        rootViewType: 'View',
        linearGradientType: isLight ? 'bg0' : 'bg1',
        onDismiss: clearOpenState,
      },
      onSelectAccount: nextAccount => {
        const closingId = createdModalId;
        clearOpenState();
        if (closingId) {
          removeGlobalBottomSheetModal2024(closingId);
        }
        if (!nextAccount || isSameAccount(nextAccount, resolvedAccount)) {
          return;
        }
        switchSceneCurrentAccount(scene, nextAccount).catch(() => undefined);
        onSelectAccount?.(nextAccount);
      },
    });
    modalIdRef.current = createdModalId;
  }, [isLight, modalName, onSelectAccount, resolvedAccount, scene]);

  return {
    resolvedAccount,
    isSelectorOpen,
    handlePressAccountPill,
  };
}
