import React from 'react';
import { View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { LeftAlignedStackHeader } from '@/components/LeftAlignedStackHeader';
import { useTheme2024 } from '@/hooks/theme';
import { createGetStyles2024 } from '@/utils/styles';

import { AddressListScreenButton } from '../AddressListScreenButton';

/**
 * Wallets 独立页路由级 JS 顶栏：左侧返回 + 标题，右侧添加钱包入口。
 */
export const AddressListHeader = () => {
  const { t } = useTranslation();
  const { styles } = useTheme2024({ getStyle });

  return (
    <LeftAlignedStackHeader
      testID="wallets-header"
      rowTestID="wallets-header-row"
      backButtonTestID="wallets-header-back"
      glassBackButton
      title={t('component.multiAddressModal.title')}
      right={
        <View testID="wallets-header-right" style={styles.right}>
          <AddressListScreenButton type="address" glass />
        </View>
      }
    />
  );
};

const getStyle = createGetStyles2024(() => ({
  right: {
    flexShrink: 0,
    flexDirection: 'row',
    alignItems: 'center',
  },
}));
