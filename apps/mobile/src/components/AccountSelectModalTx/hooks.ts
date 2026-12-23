import React, { useEffect } from 'react';
import type { Hex } from '@metamask/utils';
import { isValidHexAddress } from '@metamask/utils';
import { useTranslation } from 'react-i18next';
import { useWhitelist } from '@/hooks/whitelist';
import { Alert } from 'react-native';
import { getContactAliasSnapshot } from '@/core/serviceApi/contact';
import { devLog } from '@/utils/logger';
import { throttle } from 'lodash';
import type { HistoryLocalDetailParams } from '@/screens/TransactionRecord/components/TransactionItem2025';
import type { Account } from '@/core/startupServices/preference';
import EventEmitter from 'events';

function getNoop() {
  return () => {
    devLog('[debug] nothing to do, but this noop should not be called');
  };
}
export type SelectAccountSheetModalScreen =
  | 'default'
  | 'enter-addr'
  | 'add-new-whitelist-addr'
  | 'select-from-history'
  | 'view-sent-tx'
  | 'scan-qr-code';
export type SelectAccountSheetModalValues = {
  __isUnderContext__: boolean;
  modalScreen: SelectAccountSheetModalScreen;
  viewingHistoryTxData: HistoryLocalDetailParams | null;
  nextScanFor: null | 'enter-addr' | 'add-new-whitelist-addr';

  fnNavTo: (
    screen: SelectAccountSheetModalScreen,
    extra?: {
      inputValue?: string;
      nextScanFor?: 'enter-addr' | 'add-new-whitelist-addr';
      viewingHistoryTxData?: HistoryLocalDetailParams;
    },
  ) => void;
  fnCloseModal: () => void;
  /** @deprecated */
  cbOnScanStageChanged: (stage: 'start' | 'end') => void;
  cbOnSelectedAccount: (account: Account | null) => void;

  computed: {
    canNavBack: boolean;
    needShowHistory: boolean;
  };
};
const AccountSelectModalContext =
  React.createContext<SelectAccountSheetModalValues>({
    __isUnderContext__: false,
    modalScreen: 'default',
    viewingHistoryTxData: null,
    nextScanFor: null,

    fnNavTo: getNoop(),
    fnCloseModal: getNoop(),
    cbOnScanStageChanged: getNoop(),
    cbOnSelectedAccount: getNoop(),

    computed: {
      canNavBack: false,
      needShowHistory: false,
    },
  });

export const AccountSelectModalProvider = AccountSelectModalContext.Provider;

function useDevWarningMustBeInContext() {
  try {
    return React.useContext(AccountSelectModalContext);
  } catch (e) {
    const errMsg =
      '[AccountSelectModalTx] Warning: useDevWarningMustBeInContext must be used within AccountSelectModalProvider';
    if (__DEV__) {
      throw new Error(errMsg);
    }
  }
}

export function useIsUnderAccountSelectModalContext() {
  try {
    return React.useContext(AccountSelectModalContext).__isUnderContext__;
  } catch (e) {
    return false;
  }
}

export function useAccountSelectModalCtx() {
  useDevWarningMustBeInContext();
  const values = React.useContext(AccountSelectModalContext);

  return {
    isUnderContext: values.__isUnderContext__,
    currentScreen: values.modalScreen,
    viewingHistoryTxData: values.viewingHistoryTxData,
    nextScanFor: values.nextScanFor,
    fnNavTo: values.fnNavTo,
    fnCloseModal: values.fnCloseModal,
    cbOnScanStageChanged: values.cbOnScanStageChanged,
    cbOnSelectedAccount: values.cbOnSelectedAccount,
    canNavBack: values.computed.canNavBack,
    needShowHistory: values.computed.needShowHistory,
  };
}

export const useAlertAddress = (address: string, onConfirm: () => void) => {
  const { t } = useTranslation();
  const { isAddrOnWhitelist } = useWhitelist({
    disableAutoFetch: false,
  });
  useEffect(() => {
    if (address && isValidHexAddress(address as Hex)) {
      if (isAddrOnWhitelist(address)) {
        const aliasName = getContactAliasSnapshot(address)?.alias || '';
        Alert.alert(
          t('page.whitelist.alreadyInYour'),
          `${address}` + (aliasName ? ` (${aliasName})` : ''),
          [{ text: t('global.ok'), onPress: onConfirm }],
        );
      }
    }
  }, [address, isAddrOnWhitelist, onConfirm, t]);
};

/** @deprecated */
export const modalScannerEvents = new EventEmitter();
export const enum ModalScannerEventType {
  scanned = 'scanned',
}
