import type { TransactionGroup } from '@/core/services/transactionHistory';
import type { Account } from '@/core/startupServices/preference';
import { useAccounts } from '@/hooks/account';
import { useSortAddressList } from '@/screens/Address/useSortAddressList';
import { findChain } from '@/utils/chain';
import { unionBy } from 'lodash';
import React, { useMemo } from 'react';
import { BalanceChange } from './components/BalanceChange';
import { ActionDetailSection } from './components/ActionDetailSection';
import { createGetStylesTurbo } from '@/utils/styles';
import { ScrollView } from 'react-native';
import { useThemeTurbo } from '@/hooks/theme';
import { ProjectItemInDetail } from '../ProjectItemInDetail';
import { useTranslation } from 'react-i18next';
import { getBottomButtonBottomOffset } from '@/constant/layout';

interface Props {
  data: TransactionGroup;
  isSingleAddress?: boolean;
  account?: Account;
}

export const UnknownAction: React.FC<Props> = ({
  data,
  isSingleAddress,
  account,
}) => {
  const { chain } = useMemo(() => {
    const chain =
      findChain({
        id: data.chainId,
      }) || undefined;
    return {
      chain,
    };
  }, [data.chainId]);

  const { accounts } = useAccounts({
    disableAutoFetch: true,
  });
  const list = useSortAddressList(accounts);
  const unionAccounts = useMemo(() => {
    return unionBy(list, account => account.address.toLowerCase());
  }, [list]);

  const { styles } = useThemeTurbo({ getStyle });
  const { t } = useTranslation();

  return (
    <>
      <ScrollView
        style={styles.scrollView}
        showsVerticalScrollIndicator={false}>
        <BalanceChange
          data={data.maxGasTx?.explain?.balance_change}
          version={data.maxGasTx?.explain?.pre_exec_version || 'v0'}
          isSingleAddress={isSingleAddress}
          account={account}
        />
        <ActionDetailSection data={data} chain={chain} accounts={unionAccounts}>
          <ProjectItemInDetail
            title={t('page.transactions.detail.InteractedContract')}
            address={data?.maxGasTx?.rawTx?.to}
            chain={chain}
          />
        </ActionDetailSection>
      </ScrollView>
    </>
  );
};

const getStyle = createGetStylesTurbo(
  ({ colorsTurbo, isLight, safeAreaInsets }) => ({
    scrollView: {
      paddingHorizontal: 16,
      paddingBottom: getBottomButtonBottomOffset(safeAreaInsets.bottom),
    },
  }),
);
