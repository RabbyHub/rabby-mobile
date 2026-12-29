import React from 'react';
import { View } from 'react-native';

import { useFeedbackUnreadCount } from '@/components/Screenshot/useFeedbackUnreadCount';
import { MultiHomeFeatTitle } from '@/constant/newStyle';
import { useHomePostStartupReady } from '@/core/utils/homeStartupReady';
import { useTheme2024 } from '@/hooks/theme';
import { useCouldUpgrade } from '@/hooks/version';
import { createGetStyles2024 } from '@/utils/styles';
// 后端 /v1/user/approval_status 已置空返回 []，暂停触发
// import { useHomeApprovalAlertCount } from '../../hooks/approvals';
import { useHomePendingTxCount } from '../../hooks/history';
// import { BadgeText } from '../BadgeText';
import { HomePendingBadge } from '../HomePending';
import { LendingHF } from '../LendingHF';
import { PerpsPnl } from '../PerpsPnl';

function HistoryBadge() {
  const pendingTxCount = useHomePendingTxCount();

  return pendingTxCount > 0 ? (
    <HomePendingBadge number={pendingTxCount} />
  ) : null;
}

function ApprovalBadge() {
  // 后端 /v1/user/approval_status 已置空返回 []，暂停触发
  // const approvalTotal = useHomeApprovalAlertCount();
  //
  // return approvalTotal > 0 ? <BadgeText count={approvalTotal} /> : null;
  return null;
}

function SupportUnreadDotInner() {
  const unreadCount = useFeedbackUnreadCount();
  const { styles } = useTheme2024({ getStyle });

  return unreadCount > 0 ? (
    <View
      pointerEvents="none"
      testID="home-feature-support-unread-dot"
      style={styles.titleRedDot}
    />
  ) : null;
}

/** 仅 Support 卡片挂载：在 Support 文案右上角展示未读红点，无未读时不渲染。 */
export const SupportTitleUnreadDot = React.memo(
  function SupportTitleUnreadDot() {
    const startupReady = useHomePostStartupReady();

    if (!startupReady) {
      return null;
    }

    return <SupportUnreadDotInner />;
  },
);

function SettingsUpgradeDotInner() {
  const couldUpgrade = useCouldUpgrade();
  const { styles } = useTheme2024({ getStyle });

  return couldUpgrade ? (
    <View
      pointerEvents="none"
      testID="home-feature-settings-upgrade-dot"
      style={styles.titleRedDot}
    />
  ) : null;
}

/** 仅 Settings 卡片挂载：有可升级版本时在 Settings 文案右上角展示红点，无更新时不渲染。 */
export const SettingsTitleUpgradeDot = React.memo(
  function SettingsTitleUpgradeDot() {
    const startupReady = useHomePostStartupReady();

    if (!startupReady) {
      return null;
    }

    return <SettingsUpgradeDotInner />;
  },
);

/**
 * The top-right figure of a feature card. Every badge subscribes on its own,
 * so a balance or a pending count changing repaints one card, not the grid.
 * Gas Deposit and Memecoin show none, by product decision.
 */
export const HomeFeatureBadge = React.memo(function HomeFeatureBadge({
  featureKey,
}: {
  featureKey: MultiHomeFeatTitle;
}) {
  const startupReady = useHomePostStartupReady();

  if (!startupReady) {
    return null;
  }

  switch (featureKey) {
    case MultiHomeFeatTitle.Perps:
      return <PerpsPnl />;
    case MultiHomeFeatTitle.History:
      return <HistoryBadge />;
    case MultiHomeFeatTitle.Approvals:
      return <ApprovalBadge />;
    case MultiHomeFeatTitle.Lending:
      return <LendingHF />;
    default:
      return null;
  }
});

const getStyle = createGetStyles2024(({ colors2024 }) => ({
  titleRedDot: {
    width: 5,
    height: 5,
    borderRadius: 3,
    borderCurve: 'continuous',
    backgroundColor: colors2024['red-default'],
    position: 'absolute',
    top: 2,
    right: -5,
  },
}));
