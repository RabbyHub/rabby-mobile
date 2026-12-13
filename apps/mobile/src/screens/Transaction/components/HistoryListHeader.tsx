import React from 'react';
import { View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { SceneAccountHeaderPill } from '@/components/AccountSwitcher/SceneAccountHeaderPill';
import { AssetAvatar } from '@/components/AssetAvatar';
import { LeftAlignedStackHeader } from '@/components/LeftAlignedStackHeader';
import { makeTxPageBackgroundColors } from '@/constant/layout';
import { useTheme2024 } from '@/hooks/theme';
import type { AbstractPortfolioToken } from '@/screens/Home/types';
import { createGetStyles2024 } from '@/utils/styles';

import { HistoryFilterMenu } from './HistoryFilterMenu';

type HistoryListHeaderProps = {
  isForMultipleAddress: boolean;
  isInTokenDetail?: boolean;
  tokenItem?: AbstractPortfolioToken;
  headerIsSupportAccount?: boolean;
  isShowAll?: boolean;
  onChangeShowAll: (value: boolean) => void;
};

/**
 * 交易历史列表页（MultiAddressHistory / History）统一 JS 顶部栏。
 *
 * 直接挂在路由 `options.header` 避免转场后切换头部类型；
 * 左侧返回键 + 左对齐标题（支持 Token 详情带图标），右侧防诈骗过滤开关 + 新版地址胶囊。
 */
export const HistoryListHeader = ({
  isForMultipleAddress,
  isInTokenDetail,
  tokenItem,
  headerIsSupportAccount,
  isShowAll = false,
  onChangeShowAll,
}: HistoryListHeaderProps) => {
  const { t } = useTranslation();
  const { styles, colors2024, isLight } = useTheme2024({ getStyle });

  const titleLabel = t('page.home.services.history', {
    defaultValue: 'Transactions',
  });
  const hasTokenTitle = Boolean(isInTokenDetail && tokenItem);

  return (
    <LeftAlignedStackHeader
      testID="history-list-header"
      rowTestID="history-list-header-row"
      backgroundColor={makeTxPageBackgroundColors({ isLight, colors2024 })}
      titlePrefix={
        hasTokenTitle && tokenItem ? (
          <AssetAvatar
            logo={tokenItem.logo_url}
            size={24}
            chain={tokenItem.chain}
            chainSize={10}
          />
        ) : null
      }
      title={
        hasTokenTitle && tokenItem
          ? `${tokenItem.symbol} ${titleLabel}`
          : titleLabel
      }
      right={
        <View style={styles.right}>
          {headerIsSupportAccount ? (
            <HistoryFilterMenu
              isShowAll={isShowAll}
              setIsShowAll={next =>
                onChangeShowAll(
                  typeof next === 'function' ? next(isShowAll) : next,
                )
              }
            />
          ) : null}
          <SceneAccountHeaderPill
            forScene={isForMultipleAddress ? 'MultiHistory' : 'History'}
            variant={isForMultipleAddress ? 'compact' : 'static'}
            maxWidth={isForMultipleAddress ? undefined : 110}
            testID="history-list-header-account"
          />
        </View>
      }
    />
  );
};

const getStyle = createGetStyles2024(() => ({
  right: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    flexShrink: 0,
  },
}));
