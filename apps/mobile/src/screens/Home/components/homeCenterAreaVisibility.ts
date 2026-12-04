export type HomeCenterAreaBlocksVisibility = {
  setPasswordGuide: boolean;
  soloAccountToShowReceiveTip: boolean;
  rateGuideOnHome: boolean;
  offlineChainData: boolean;
  tipScreenshot: boolean;
  convertDustBanner: boolean;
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
  shouldShowConvertDustBanner: boolean;
  hasCompletedTransaction: boolean;
  hasOfflineChainData: boolean;
  viewedScreenShotReportTip: boolean;
  shouldShowRateGuideOnHome: boolean;
  shouldShowSetPasswordGuide: boolean;
};

function createEmptyVisibility(): HomeCenterAreaVisibility {
  return {
    blocksVisibility: {
      setPasswordGuide: false,
      soloAccountToShowReceiveTip: false,
      rateGuideOnHome: false,
      offlineChainData: false,
      tipScreenshot: false,
      convertDustBanner: false,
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
  shouldShowConvertDustBanner,
  hasCompletedTransaction,
  hasOfflineChainData,
  viewedScreenShotReportTip,
  shouldShowRateGuideOnHome,
  shouldShowSetPasswordGuide,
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

  if (isLoadingAccountToShowReceiveTip) {
    // Never keep a set-password tip that is no longer wanted.
    if (previousResolvedVisibility?.blocksVisibility.setPasswordGuide) {
      return createEmptyVisibility();
    }
    return previousResolvedVisibility ?? createEmptyVisibility();
  }

  const blocks = createEmptyVisibility().blocksVisibility;

  if (hasAccountToShowReceiveTip || forceShowDepositAssetsCard) {
    blocks.soloAccountToShowReceiveTip = true;
  } else if (shouldShowConvertDustBanner) {
    blocks.convertDustBanner = true;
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
