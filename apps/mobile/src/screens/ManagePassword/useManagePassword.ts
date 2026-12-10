import { apisLock } from '@/core/apis';
import { PasswordStatus } from '@/core/apis/lock';
import { useLoadLockInfo } from '@/hooks/useLock';
import { useCallback, useEffect } from 'react';

export type ManagePasswordViewType =
  | 'unknown'
  | 'manage-password'
  | 'setup-password'
  | 'password-setup'
  | 'change-password'
  | 'cancel-password';

export function useWalletPasswordInfo(options?: { autoFetch?: boolean }) {
  const { isLoading, lockInfo, fetchLockInfo } = useLoadLockInfo();

  // /**
  //  * @deprecated not used now
  //  */
  // const setupPassword = useCallback(
  //   async (newPassword: string) => {
  //     const result = await apisLock.setupWalletPassword(newPassword);
  //     await fetchLockInfo();

  //     if (result.error) {
  //       throw new Error(result.error);
  //     }
  //   },
  //   [fetchLockInfo],
  // );

  const updatePassword = useCallback(
    async (oldPassword: string, newPassword: string) => {
      const result = await apisLock.updateWalletPassword(
        oldPassword,
        newPassword,
      );
      await fetchLockInfo();

      if (result.error) {
        throw new Error(result.error);
      }
    },
    [fetchLockInfo],
  );

  useEffect(() => {
    if (options?.autoFetch) {
      fetchLockInfo();
    }
  }, [options?.autoFetch, fetchLockInfo]);

  const hasSetupCustomPassword = lockInfo.pwdStatus === PasswordStatus.Custom;

  return {
    hasSetupCustomPassword,

    isLoading,
    lockInfo,
    fetchLockInfo,

    // setupPassword,
    updatePassword,
  };
}

export type SetupPasswordForm = {
  password: string;
  confirmPwd: string;
};
export type ChangePasswordForm = {
  currentPwd: string;
  newPwd: string;
  confirmPwd: string;
};
export type CancelPasswordForm = {
  currentPwd: string;
};

export type SubFormErrorStatics = {
  setupPwdForm: number;
  changePwdForm: number;
  cancelPwdForm: number;
};
