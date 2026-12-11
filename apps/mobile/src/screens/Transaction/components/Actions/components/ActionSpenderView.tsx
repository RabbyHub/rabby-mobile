/* eslint-disable react-native/no-inline-styles */
import { RcIconRightCC } from '@/assets/icons/common';
import RcIconJumpCC from '@/assets2024/icons/history/IconJumpCC.svg';
import ViewMore from '@/components/Approval/components/Actions/components/ViewMore';
import { AssetAvatar } from '@/components/AssetAvatar';
import { Text } from '@/components/Typography';
import { toast } from '@/components2024/Toast';
import { useThemeTurbo } from '@/hooks/theme';
import { findChain } from '@/utils/chain';
import { createGetStylesTurbo } from '@/utils/styles';
import { openTxExternalUrl } from '@/utils/transaction';
import { useMemoizedFn } from 'ahooks';
import React from 'react';
import { useTranslation } from 'react-i18next';
import { TouchableOpacity, View } from 'react-native';
import { DetailAddressText } from '../../DetailAddressText';

type Chain = NonNullable<ReturnType<typeof findChain>>;

type Props = {
  requireData?: any;
  spender: string;
  chain?: Chain;
  type?: 'spender' | 'nftSpender';
};

export const ActionSpenderView = ({
  requireData,
  spender,
  chain,
  type = 'spender',
}: Props) => {
  const { t } = useTranslation();
  const { styles, colorsTurbo } = useThemeTurbo({ getStyle });
  const handleOpenSpender = useMemoizedFn(() => {
    if (chain?.scanLink) {
      openTxExternalUrl({ chain, address: spender });
    } else {
      toast.error('Unknown chain');
    }
  });

  return (
    <View style={{ alignItems: 'flex-end', minWidth: 0, flexShrink: 1 }}>
      <ViewMore
        type={type}
        data={{
          ...requireData,
          spender,
          chain,
        }}>
        <View style={{ alignItems: 'flex-end' }}>
          <View
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              gap: 4,
            }}>
            <AssetAvatar logo={requireData?.protocol?.logo_url} size={16} />
            <Text style={styles.itemContentText}>
              {requireData?.protocol?.name || t('global.Unknown')}
            </Text>
            <RcIconRightCC
              width={14}
              height={14}
              color={colorsTurbo['neutral-foot']}
            />
          </View>
          <DetailAddressText address={spender} />
        </View>
      </ViewMore>
      <TouchableOpacity
        disabled={!spender}
        onPress={handleOpenSpender}
        style={styles.explorerLink}>
        <RcIconJumpCC
          width={14}
          height={14}
          color={colorsTurbo['neutral-foot']}
        />
      </TouchableOpacity>
    </View>
  );
};

const getStyle = createGetStylesTurbo(({ colorsTurbo }) => ({
  explorerLink: {
    marginTop: 4,
    padding: 2,
  },
  itemContentText: {
    color: colorsTurbo['neutral-body'],
    fontFamily: 'SF Pro Rounded',
    fontSize: 14,
    lineHeight: 18,
    fontWeight: '700',
  },
}));
