import { AppBottomSheetModal } from '@/components/customized/BottomSheet';
import { makeBottomSheetProps } from '@/components2024/GlobalBottomSheetModal/utils-help';
import type { Account } from '@/core/startupServices/preference';
import { useAccounts } from '@/hooks/account';
import { useSwitchSceneCurrentAccount } from '@/hooks/accountsSwitcher';
import { useTheme2024 } from '@/hooks/theme';
import { createGetStyles2024 } from '@/utils/styles';
import { useMemoizedFn } from 'ahooks';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, useWindowDimensions, View } from 'react-native';
import LinearGradient from 'react-native-linear-gradient';
import { useGasAccountInfo, useGasAccountMethods } from '../hooks';
import { useGasAccountSign } from '../hooks/atom';
import { SelectGasAccountList } from './SelectGasAccountList';
import { toast } from '@/components2024/Toast';
import { filterMyAccounts } from '@/utils/account';
import { isSameAccount } from '@/utils/isSameAccount';
import { isSameAddress } from '@rabby-wallet/base-utils/dist/isomorphic/address';
import { Text } from '@/components/Typography';

const GasAccountLoginContent: React.FC<{
  onClose?(): void;
  onLogin?(): void;
}> = ({ onClose, onLogin }) => {
  const { styles, colors2024 } = useTheme2024({ getStyle });
  const { t } = useTranslation();
  const { login } = useGasAccountMethods();
  const { value: gasAccountInfo } = useGasAccountInfo();
  const { sig, account: sessionAccount } = useGasAccountSign();
  const { accounts } = useAccounts({
    disableAutoFetch: true,
  });
  const filterAccounts = useMemo(
    () => [...filterMyAccounts(accounts)],
    [accounts],
  );
  // The account being signed in to. It is marked right away, and the mark falls
  // back to the logged-in account once the attempt settles.
  const [pendingAccount, setPendingAccount] = useState<Account>();

  const { switchSceneCurrentAccount } = useSwitchSceneCurrentAccount();
  const currentLoginAccount = useMemo(() => {
    // The snapshot can still describe the previous account after a switch.
    const address = sessionAccount?.address || gasAccountInfo?.account?.id;
    if (!address) {
      return null;
    }

    return (
      filterAccounts.find(
        item =>
          isSameAddress(address, item.address) &&
          (!sessionAccount?.type || item.type === sessionAccount.type),
      ) ||
      filterAccounts.find(item => isSameAddress(address, item.address)) ||
      null
    );
  }, [
    filterAccounts,
    gasAccountInfo?.account?.id,
    sessionAccount?.address,
    sessionAccount?.type,
  ]);

  const confirmAddress = useMemoizedFn(async (account: Account) => {
    if (pendingAccount) {
      return;
    }
    // Already logged in with it, so there is nothing to sign.
    if (sig && isSameAccount(account, currentLoginAccount)) {
      onClose?.();
      return;
    }
    setPendingAccount(account);
    try {
      await switchSceneCurrentAccount('GasAccount', account);
      // Empty when the wallet unlock is cancelled: keep the list open.
      if (await login(account)) {
        await onLogin?.();
        toast.success(t('page.gasAccount.loginSuccess'));
      }
    } catch (error) {
      console.error(error);
      toast.error(t('page.gasAccount.loginFailed'));
    }

    setPendingAccount(undefined);
  });

  const listHeader = useMemo(
    () => (
      <>
        <Text style={styles.confirmTitle}>
          {t('component.gasAccount.loginConfirmModal.title')}
        </Text>
        <View style={styles.listHeader}>
          <Text style={styles.listLabel}>
            {t('page.gasAccount.gasAccountList.wallet')}
          </Text>
          <Text style={styles.listLabel}>
            {t('page.gasAccount.gasAccountList.gasAccountBalance')}
          </Text>
        </View>
      </>
    ),
    [styles, t],
  );

  return (
    <>
      <LinearGradient
        pointerEvents="none"
        colors={[colors2024['neutral-bg-1'], colors2024['neutral-bg-3']]}
        locations={[0.0745, 0.2242]}
        start={{ x: 0, y: 0 }}
        end={{ x: 0, y: 1 }}
        style={StyleSheet.absoluteFill}
      />
      <SelectGasAccountList
        value={pendingAccount || currentLoginAccount || undefined}
        listHeader={listHeader}
        onChange={confirmAddress}
      />
    </>
  );
};

export const GasAccountLoginPopup: React.FC<{
  visible?: boolean;
  onClose?(): void;
  onLogin?(): void;
}> = ({ visible, onClose, onLogin }) => {
  const { styles, colors2024 } = useTheme2024({ getStyle });
  const modalRef = useRef<AppBottomSheetModal>(null);

  useEffect(() => {
    if (!visible) {
      modalRef.current?.close();
    } else {
      modalRef.current?.present();
    }
  }, [visible]);

  const { height } = useWindowDimensions();
  const maxHeight = height - 200;

  return (
    <AppBottomSheetModal
      onDismiss={onClose}
      ref={modalRef}
      {...makeBottomSheetProps({
        linearGradientType: 'bg1',
        colors: colors2024,
      })}
      enableDynamicSizing
      maxDynamicContentSize={maxHeight}
      handleStyle={styles.handleStyle}>
      <GasAccountLoginContent onClose={onClose} onLogin={onLogin} />
    </AppBottomSheetModal>
  );
};

const getStyle = createGetStyles2024(({ colors2024, colors }) => ({
  handleStyle: {
    backgroundColor: 'transparent',
    paddingTop: 10,
    height: 36,
  },
  confirmTitle: {
    fontSize: 20,
    fontFamily: 'SF Pro Rounded',
    fontWeight: '800',
    color: colors['neutral-title1'],
    textAlign: 'center',
    marginBottom: 20,
  },
  listHeader: {
    width: '100%',
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 6,
    marginBottom: 12,
  },
  listLabel: {
    color: colors2024['neutral-secondary'],
    fontFamily: 'SF Pro Rounded',
    fontSize: 17,
    fontWeight: '400',
    lineHeight: 22,
  },
}));
