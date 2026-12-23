export type HomeCenterAreaBlocksVisibility = {
  setPasswordGuide: boolean;
  backupReminder: boolean;
  soloAccountToShowReceiveTip: boolean;
  rateGuideOnHome: boolean;
  offlineChainData: boolean;
  tipScreenshot: boolean;
};

export type HomeCenterAreaVisibility = {
  blocksVisibility: HomeCenterAreaBlocksVisibility;
  noBetweenContent: boolean;
  onlyOneContent: boolean;
};

type ResolveHomeCenterAreaVisibilityParams = {
  previousResolvedVisibility: HomeCenterAreaVisibility | null;
  isLoadingAccountToShowReceiveTip: boolean;
  hasAccountToShowReceiveTip: boolean;
  forceShowDepositAssetsCard: boolean;
  hasCompletedTransaction: boolean;
  hasOfflineChainData: boolean;
  viewedScreenShotReportTip: boolean;
  shouldShowRateGuideOnHome: boolean;
  shouldShowSetPasswordGuide: boolean;
  shouldShowBackupReminder?: boolean;
};

function createEmptyVisibility(): HomeCenterAreaVisibility {
  return {
    blocksVisibility: {
      setPasswordGuide: false,
      backupReminder: false,
      soloAccountToShowReceiveTip: false,
      rateGuideOnHome: false,
      offlineChainData: false,
      tipScreenshot: false,
    },
    noBetweenContent: true,
    onlyOneContent: false,
  };
}

export function resolveHomeCenterAreaVisibility({
  previousResolvedVisibility,
  isLoadingAccountToShowReceiveTip,
  hasAccountToShowReceiveTip,
  forceShowDepositAssetsCard,
  hasCompletedTransaction,
  hasOfflineChainData,
  viewedScreenShotReportTip,
  shouldShowRateGuideOnHome,
  shouldShowSetPasswordGuide,
  shouldShowBackupReminder = false,
}: ResolveHomeCenterAreaVisibilityParams): HomeCenterAreaVisibility {
  // The set-password tip owns the whole slot and does not depend on the
  // account-tip check, so it shows without waiting for that to resolve.
  if (shouldShowSetPasswordGuide) {
    const visibility = createEmptyVisibility();
    visibility.blocksVisibility.setPasswordGuide = true;
    visibility.noBetweenContent = false;
    visibility.onlyOneContent = true;
    return visibility;
  }

  // An unbacked-up single wallet takes priority over non-security tips and
  // does not need to wait for the async receive-tip check.
  if (shouldShowBackupReminder) {
    const visibility = createEmptyVisibility();
    visibility.blocksVisibility.backupReminder = true;
    visibility.noBetweenContent = false;
    visibility.onlyOneContent = true;
    return visibility;
  }

  if (isLoadingAccountToShowReceiveTip) {
    // Never keep a set-password or backup tip that is no longer wanted.
    if (
      previousResolvedVisibility?.blocksVisibility.setPasswordGuide ||
      previousResolvedVisibility?.blocksVisibility.backupReminder
    ) {
      return createEmptyVisibility();
    }
    return previousResolvedVisibility ?? createEmptyVisibility();
  }

  const blocks = createEmptyVisibility().blocksVisibility;

  if (hasAccountToShowReceiveTip || forceShowDepositAssetsCard) {
    blocks.soloAccountToShowReceiveTip = true;
  } else {
    if (hasCompletedTransaction && hasOfflineChainData) {
      blocks.offlineChainData = true;
    }
    if (hasCompletedTransaction && !viewedScreenShotReportTip) {
      blocks.tipScreenshot = true;
    } else if (shouldShowRateGuideOnHome) {
      blocks.rateGuideOnHome = true;
    }
  }

  const visibleBlocks = Object.values(blocks);
  return {
    blocksVisibility: blocks,
    noBetweenContent: !visibleBlocks.some(Boolean),
    onlyOneContent: visibleBlocks.filter(Boolean).length === 1,
  };
}
