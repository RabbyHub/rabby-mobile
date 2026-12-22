import { RootNames } from '@/constant/layout';
import { apiApprovals } from '@/core/apis';
import { naviPush } from '@/utils/navigation';
import React from 'react';
import type {
  ApprovalSpenderItemToBeRevoked,
  AssetApprovalSpender,
} from '../Approvals/useApprovalsPage';
import { useApprovalsPage } from '../Approvals/useApprovalsPage';
// 后端 /v1/user/approval_status 已置空返回 []，暂停触发
// import { invalidateApprovalAlertCache } from '../Home/hooks/approvals';
import { useRevokeOne } from './useRevokeOne';
import { findIndexRevokeList } from './utils';
import type { Account } from '@/core/startupServices/preference';
import { isAccountSupportMiniApproval } from '@/utils/account';

export const useBatchRevoke = ({
  account: currentAccount,
}: {
  account: Account;
}) => {
  const handleRevokeOne = useRevokeOne();
  const { loadApprovals } = useApprovalsPage();

  const handleRevoke = React.useCallback(
    (
      revokeList: ApprovalSpenderItemToBeRevoked[],
      dataSource: AssetApprovalSpender[],
      account: Account,
    ) => {
      const filteredDataSource = dataSource.filter(record => {
        return (
          findIndexRevokeList(revokeList, {
            item: record.$assetContract!,
            spenderHost: record.$assetToken!,
            assetApprovalSpender: record,
          }) > -1
        );
      });
      naviPush(RootNames.StackTransaction, {
        screen: RootNames.BatchRevoke,
        params: {
          revokeList: revokeList,
          dataSource: filteredDataSource,
          account,
        },
      });
    },
    [],
  );

  const batchRevoke = React.useCallback(
    async (
      revokeList: ApprovalSpenderItemToBeRevoked[],
      dataSource: AssetApprovalSpender[],
    ) => {
      if (revokeList.length === 0) {
        return;
      }

      // not support batch revoke
      if (
        currentAccount &&
        !isAccountSupportMiniApproval(currentAccount?.type)
      ) {
        await apiApprovals.revoke({
          list: revokeList,
          account: currentAccount,
        });
        // invalidateApprovalAlertCache(currentAccount);
        loadApprovals();
        return;
      }

      // only one item
      if (revokeList.length === 1) {
        await handleRevokeOne(revokeList[0], currentAccount);
        // invalidateApprovalAlertCache(currentAccount);
        loadApprovals();
        return;
      }

      // batch revoke
      return handleRevoke(revokeList, dataSource, currentAccount);
    },
    [currentAccount, handleRevoke, handleRevokeOne, loadApprovals],
  );

  return batchRevoke;
};
