import React, { useMemo } from 'react';
import { View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { default as RcIconEyeCC } from '@/assets/icons/receive/eye-cc.svg';
import { default as RcIconEyeCloseCC } from '@/assets/icons/receive/eye-close-cc.svg';
import { AccountHeaderPill } from '@/components/AccountSwitcher/AccountHeaderPill';
import { computeResponsivePillMaxWidth } from '@/components/AccountSwitcher/accountSelectHelpers';
import { useHeaderAccountSelectModal } from '@/components/AccountSwitcher/useHeaderAccountSelectModal';
import { CustomTouchableOpacity } from '@/components/CustomTouchableOpacity';
import {
  LEFT_ALIGNED_HEADER_HORIZONTAL_INSET,
  LeftAlignedStackHeader,
} from '@/components/LeftAlignedStackHeader';
import { MODAL_NAMES } from '@/components2024/GlobalBottomSheetModal/types';
import { useTheme2024 } from '@/hooks/theme';
import type { Account } from '@/types/account';
import { createGetStyles2024 } from '@/utils/styles';

const EYE_HIT_SLOP = { top: 0, bottom: 0, left: 6, right: 6 } as const;
const MAX_PILL_WIDTH = 168;
const MIN_PILL_WIDTH = 120;

type ReceiveHeaderProps = {
  account?: Account | null;
  showName: boolean;
  onToggleShowName: () => void;
  onSelectAccount: (account: Account) => void;
};

/**
 * Receive 收款页路由级 JS 顶栏。
 *
 * 左侧返回键 + Receive 标题 + 隐私显隐切换，右侧为带别名的地址切换胶囊；
 * 由 `route.params.account` 直接驱动首帧展示，避免切入时闪现旧场景账户。
 */
export const ReceiveHeader = ({
  account,
  showName,
  onToggleShowName,
  onSelectAccount,
}: ReceiveHeaderProps) => {
  const { t } = useTranslation();
  const { styles, colors2024, isLight, windowWidth } = useTheme2024({
    getStyle,
  });
  const { resolvedAccount, isSelectorOpen, handlePressAccountPill } =
    useHeaderAccountSelectModal({
      account,
      modalName: MODAL_NAMES.RECEIVE_ADDRESS_LIST,
      scene: 'Receive',
      isLight,
      onSelectAccount,
    });

  const pillAccount = useMemo(() => {
    if (!resolvedAccount) {
      return null;
    }
    return showName
      ? resolvedAccount
      : { ...resolvedAccount, aliasName: '******' };
  }, [resolvedAccount, showName]);

  // windowWidth 已为折叠屏可用内容列宽（Duo 外屏 382pt），不重复扣减 columnInset
  const pillMaxWidth = computeResponsivePillMaxWidth({
    windowWidth,
    horizontalPadding: LEFT_ALIGNED_HEADER_HORIZONTAL_INSET,
    ratio: 0.48,
    minWidth: MIN_PILL_WIDTH,
    maxWidth: MAX_PILL_WIDTH,
  });

  return (
    <LeftAlignedStackHeader
      testID="receive-header"
      rowTestID="receive-header-row"
      title={t('page.home.services.receive')}
      leftExtra={
        <CustomTouchableOpacity
          as="RNGHTouchableOpacity"
          testID="receive-header-eye-button"
          accessibilityRole="button"
          style={styles.eyeButton}
          hitSlop={EYE_HIT_SLOP}
          onPress={onToggleShowName}>
          {showName ? (
            <RcIconEyeCC
              width={16}
              height={16}
              color={colors2024['neutral-title-1']}
            />
          ) : (
            <RcIconEyeCloseCC
              width={16}
              height={16}
              color={colors2024['neutral-title-1']}
            />
          )}
        </CustomTouchableOpacity>
      }
      right={
        pillAccount ? (
          <View style={[styles.right, { maxWidth: pillMaxWidth }]}>
            <AccountHeaderPill
              variant="labeled"
              account={pillAccount}
              isOpen={isSelectorOpen}
              maxWidth={pillMaxWidth}
              align="flex-end"
              onPress={handlePressAccountPill}
              testID="receive-header-account-pill"
            />
          </View>
        ) : null
      }
    />
  );
};

const getStyle = createGetStyles2024(() => ({
  eyeButton: {
    width: 32,
    height: 44,
    flexShrink: 0,
    alignItems: 'center',
    justifyContent: 'center',
  },
  right: {
    flexShrink: 0,
  },
}));
