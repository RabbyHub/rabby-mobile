import React from 'react';
import { Platform, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { SceneAccountHeaderPill } from '@/components/AccountSwitcher/SceneAccountHeaderPill';
import { AssetAvatar } from '@/components/AssetAvatar';
import { HeaderBackButton } from '@/components/NavigationHeaderBack';
import { useSystemColumnInset } from '@/components/SafeWindowFrame/backdrop';
import { Text } from '@/components/Typography';
import { makeTxPageBackgroundColors, ScreenLayouts } from '@/constant/layout';
import { useTheme2024 } from '@/hooks/theme';
import { useCustomHeaderTop } from '@/hooks/useAppLayout';
import type { AbstractPortfolioToken } from '@/screens/Home/types';
import { createGetStyles2024 } from '@/utils/styles';

import { HistoryFilterMenu } from './HistoryFilterMenu';

const HEADER_HORIZONTAL_INSET = 16;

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
  const headerTop = useCustomHeaderTop();
  const columnInset = useSystemColumnInset();

  const titleLabel = t('page.home.services.history', {
    defaultValue: 'Transactions',
  });

  return (
    <View
      testID="history-list-header"
      style={[
        styles.outer,
        {
          paddingTop: headerTop,
          backgroundColor: makeTxPageBackgroundColors({ isLight, colors2024 }),
        },
      ]}>
      <View
        testID="history-list-header-row"
        style={[
          styles.row,
          {
            paddingLeft: HEADER_HORIZONTAL_INSET + columnInset.left,
            paddingRight: HEADER_HORIZONTAL_INSET + columnInset.right,
          },
        ]}>
        <View style={styles.left}>
          <HeaderBackButton tintColor={colors2024['neutral-title-1']} />
          {isInTokenDetail && tokenItem ? (
            <View style={styles.tokenTitleRow}>
              <AssetAvatar
                logo={tokenItem.logo_url}
                size={24}
                chain={tokenItem.chain}
                chainSize={10}
              />
              <Text numberOfLines={1} style={styles.title}>
                {`${tokenItem.symbol} ${titleLabel}`}
              </Text>
            </View>
          ) : (
            <Text numberOfLines={1} style={styles.title}>
              {titleLabel}
            </Text>
          )}
        </View>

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
      </View>
    </View>
  );
};

const getStyle = createGetStyles2024(({ colors2024 }) => ({
  outer: {
    width: '100%',
  },
  row: {
    height: ScreenLayouts.headerAreaHeight,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  left: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    minWidth: 0,
  },
  tokenTitleRow: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    minWidth: 0,
  },
  title: {
    flexShrink: 1,
    minWidth: 0,
    fontFamily: 'SF Pro Rounded',
    fontSize: 20,
    // Android 显式行高会裁切较高的 CJK 回退字形
    lineHeight: Platform.OS === 'android' ? undefined : 24,
    fontWeight: '800',
    color: colors2024['neutral-title-1'],
    includeFontPadding: false,
    textAlignVertical: 'center',
  },
  right: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    flexShrink: 0,
  },
}));
