import React, { useCallback } from 'react';
import { View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { AccountHeaderPill } from '@/components/AccountSwitcher/AccountHeaderPill';
import { useHeaderAccountSelectModal } from '@/components/AccountSwitcher/useHeaderAccountSelectModal';
import { LeftAlignedStackHeader } from '@/components/LeftAlignedStackHeader';
import { HeaderBackButton } from '@/components/NavigationHeaderBack';
import { MODAL_NAMES } from '@/components2024/GlobalBottomSheetModal/types';
import { useTheme2024 } from '@/hooks/theme';
import type { Account } from '@/types/account';
import { createGetStyles2024 } from '@/utils/styles';

import {
  setApprovalsHeaderState,
  useApprovalsHeaderState,
} from '../../useApprovalsPage';
import { TopSearch } from '../TopSearch';
import { HeaderRight } from './HeaderRight';

// 顶栏内容高度 48pt，可容纳 46pt 搜索框与 ≥44pt 按钮热区
const HEADER_CONTENT_HEIGHT = 48;

type ApprovalsHeaderProps = {
  account?: Account | null;
  onSelectAccount?: (account: Account) => void;
};

/**
 * Approvals 路由级自定义 JS 顶栏。
 *
 * 非搜索态：左返回 + 标题 `Approvals`，右搜索图标 + 紧凑地址切换胶囊（点击弹出带 Approve 数量的选址弹窗）；
 * 搜索态：全宽搜索框 + 取消按钮。由 `route.params.account` 直接驱动首帧展示，不闪旧场景账户。
 */
export const ApprovalsHeader = ({
  account,
  onSelectAccount,
}: ApprovalsHeaderProps) => {
  const { t } = useTranslation();
  const { styles, colors2024, isLight } = useTheme2024({ getStyle });

  const searchKw = useApprovalsHeaderState(state => state.searchKw);
  const isSearching = useApprovalsHeaderState(state => state.isSearching);
  const setSearchKw = useCallback(
    (value: string) => setApprovalsHeaderState({ searchKw: value }),
    [],
  );
  const setIsSearching = useCallback(
    (value: boolean) => setApprovalsHeaderState({ isSearching: value }),
    [],
  );

  const { resolvedAccount, isSelectorOpen, handlePressAccountPill } =
    useHeaderAccountSelectModal({
      account,
      modalName: MODAL_NAMES.APPROVALS_ADDRESS_LIST,
      scene: 'Approvals',
      isLight,
      onSelectAccount,
    });

  const handleToggleSearch = useCallback(() => {
    if (isSearching) {
      setSearchKw('');
    }
    setIsSearching(!isSearching);
  }, [isSearching, setIsSearching, setSearchKw]);

  return (
    <LeftAlignedStackHeader
      testID="approvals-header"
      rowTestID="approvals-header-row"
      backgroundColor={colors2024['neutral-bg-1']}
      rowHeight={HEADER_CONTENT_HEIGHT}
      title={t('page.approvals.title')}
      customContent={
        isSearching ? (
          <>
            <View style={styles.backSlotSearching}>
              <HeaderBackButton
                style={styles.backButtonTouch}
                tintColor={colors2024['neutral-title-1']}
              />
            </View>
            <View style={styles.centerSearching}>
              <TopSearch value={searchKw} onChange={setSearchKw} />
            </View>
            <View style={styles.rightSlotSearching}>
              <HeaderRight isSearching onTap={handleToggleSearch} />
            </View>
          </>
        ) : undefined
      }
      right={
        <View style={styles.rightCluster}>
          <HeaderRight isSearching={false} onTap={handleToggleSearch} />
          {resolvedAccount ? (
            <AccountHeaderPill
              variant="compact"
              account={resolvedAccount}
              isOpen={isSelectorOpen}
              align="flex-end"
              onPress={handlePressAccountPill}
              testID="approvals-header-account-pill"
            />
          ) : null}
        </View>
      }
    />
  );
};

const getStyle = createGetStyles2024(() => ({
  backSlotSearching: {
    width: 24,
    height: HEADER_CONTENT_HEIGHT,
    alignItems: 'flex-start',
    justifyContent: 'center',
    flexShrink: 0,
  },
  backButtonTouch: {
    width: '100%',
    height: '100%',
    alignItems: 'flex-start',
    justifyContent: 'center',
  },
  centerSearching: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'stretch',
    minWidth: 0,
  },
  rightCluster: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    height: HEADER_CONTENT_HEIGHT,
    flexShrink: 0,
  },
  rightSlotSearching: {
    minWidth: 44,
    height: HEADER_CONTENT_HEIGHT,
    alignItems: 'flex-end',
    justifyContent: 'center',
    flexShrink: 0,
  },
}));
