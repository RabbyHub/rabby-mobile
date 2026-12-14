/* eslint-disable react-native/no-inline-styles */
import { useThemeTurbo } from '@/hooks/theme';
import { findChain } from '@/utils/chain';
import { createGetStylesTurbo } from '@/utils/styles';
import { makeHistoryDetailColors } from '../detailColors';
import type { TokenItem } from '@rabby-wallet/rabby-api/dist/types';
import React, { useMemo } from 'react';
import { ScrollView, TouchableOpacity, View } from 'react-native';

import type { TransactionGroup } from '@/core/services/transactionHistory';

import { useAccounts } from '@/hooks/account';
import { useSortAddressList } from '@/screens/Address/useSortAddressList';
import type { RevokeNFTRequireData } from '@rabby-wallet/rabby-action';
import { unionBy } from 'lodash';
import { useTranslation } from 'react-i18next';
import { HistoryItemIcon } from '../HistoryItemIcon';
import { HistoryItemCateType } from '../type';
import type { Account } from '@/core/startupServices/preference';
import { Text } from '@/components/Typography';
import { ActionDetailSection } from './components/ActionDetailSection';
import { ActionSpenderView } from './components/ActionSpenderView';
import { ProjectItemInDetail } from '../ProjectItemInDetail';
import { getBottomButtonBottomOffset } from '@/constant/layout';

interface Props {
  data: TransactionGroup;
  isSingleAddress?: boolean;
  account?: Account;
}

export const RevokeNFTCollection: React.FC<Props> = ({ data }) => {
  const { styles, colorsTurbo } = useThemeTurbo({ getStyle });

  const { t } = useTranslation();
  const { actionData, requireData, chain } = useMemo(() => {
    const maxGasTx = data.maxGasTx;
    const actionData = maxGasTx.action!.actionData.revokeNFTCollection!;
    const requireData = maxGasTx.action?.requiredData as RevokeNFTRequireData;

    const chain =
      findChain({
        id: data.chainId,
      }) || undefined;
    return {
      maxGasTx,
      actionData,
      requireData,
      chain,
    };
  }, [data]);

  const { accounts } = useAccounts({
    disableAutoFetch: true,
  });
  const list = useSortAddressList(accounts);
  const unionAccounts = useMemo(() => {
    return unionBy(list, account => account.address.toLowerCase());
  }, [list]);

  // const handleGotoDetail = useMemoizedFn(() => {
  //   naviPush(RootNames.NftDetail, {
  //     token: actionData.nft,
  //     isSingleAddress,
  //   });
  // });

  if (!chain) {
    return null;
  }

  return (
    <>
      <ScrollView
        style={styles.scrollView}
        showsVerticalScrollIndicator={false}>
        <View style={styles.card}>
          <View style={[styles.singleBox]}>
            <View
              style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              {/* todo  */}
              <HistoryItemIcon
                isInDetail={true}
                type={HistoryItemCateType.Revoke}
                token={
                  {
                    ...actionData.collection,
                    content: (actionData.collection as any)?.logo_url,
                    chain: chain.serverId,
                  } as unknown as TokenItem
                }
                isNft={true}
              />
              <View style={[styles.colomnBox]}>
                <>
                  <Text
                    style={[styles.tokenAmountText, styles.isSendTextColor]}
                    numberOfLines={1}
                    ellipsizeMode="tail">
                    1 NFT Collection
                  </Text>
                </>
              </View>
            </View>
            {/* <View style={{ flexDirection: 'row', alignItems: 'center' }}>
            <RcIconSingleArrow
              width={32}
              height={32}
              color={colorsTurbo['neutral-bg-2']}
            />
          </View> */}
          </View>
          <View style={styles.extraItem}>
            <Text style={styles.itemTitleText}>
              {t('page.transactions.detail.RevokeFrom')}
            </Text>
            <ActionSpenderView
              requireData={requireData}
              spender={actionData.spender}
              chain={chain}
              type="nftSpender"
            />
          </View>
        </View>
        <ActionDetailSection data={data} chain={chain} accounts={unionAccounts}>
          {/* <ActionDetailItem label={t('page.transactions.detail.name')}>
            <ActionDetailText numberOfLines={1} ellipsizeMode="tail">
              {actionData?.collection?.name || '-'}
            </ActionDetailText>
          </ActionDetailItem> */}
          <ProjectItemInDetail
            title={t('page.transactions.detail.InteractedContract')}
            name={actionData.collection.name}
            logo={(actionData.collection as any).logo_url}
            address={actionData.collection.id}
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
    colomnBox: {
      flexDirection: 'column',
    },
    isSendTextColor: {
      color: colorsTurbo['neutral-title-1'],
    },
    card: {
      width: '100%',
      backgroundColor: makeHistoryDetailColors({ isLight, colorsTurbo }).card,
      borderRadius: 16,
      borderCurve: 'continuous',
    },
    singleBox: {
      justifyContent: 'space-between',
      alignContent: 'center',
      flexDirection: 'row',
      padding: 16,
    },
    tokenAmountText: {
      color: colorsTurbo['green-default'],
      fontFamily: 'SF Pro Rounded',
      fontSize: 20,
      lineHeight: 24,
      fontWeight: '700',
    },
    usdValue: {
      color: colorsTurbo['neutral-secondary'],
      fontFamily: 'SF Pro Rounded',
      fontSize: 14,
      lineHeight: 18,
      fontWeight: '500',
      marginTop: 2,
    },

    extraItem: {
      flexDirection: 'row',
      padding: 12,
      backgroundColor: makeHistoryDetailColors({ isLight, colorsTurbo })
        .cardInner,
      borderRadius: 12,
      borderCurve: 'continuous',
      justifyContent: 'space-between',
      alignItems: 'flex-start',
      marginHorizontal: 12,
      marginBottom: 12,
    },
    itemTitleText: {
      color: colorsTurbo['neutral-secondary'],
      fontFamily: 'SF Pro Rounded',
      fontSize: 14,
      lineHeight: 18,
      fontWeight: '500',
      maxWidth: '45%',
    },
  }),
);
