import {
  resolveHomeCenterAreaVisibility,
  type HomeCenterAreaVisibility,
} from './homeCenterAreaVisibility';

const defaultParams = {
  previousResolvedVisibility: null,
  isLoadingAccountToShowReceiveTip: false,
  hasAccountToShowReceiveTip: false,
  forceShowDepositAssetsCard: false,
  hasCompletedTransaction: false,
  hasOfflineChainData: false,
  viewedScreenShotReportTip: true,
  shouldShowRateGuideOnHome: false,
  shouldShowSetPasswordGuide: false,
  shouldShowBackupReminder: false,
};

describe('resolveHomeCenterAreaVisibility', () => {
  it('keeps the center area empty before the first account-tip check resolves', () => {
    const result = resolveHomeCenterAreaVisibility({
      ...defaultParams,
      isLoadingAccountToShowReceiveTip: true,
    });

    expect(result).toEqual({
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
    });
  });

  it('preserves the resolved account tip and its layout throughout a refresh', () => {
    const resolved = resolveHomeCenterAreaVisibility({
      ...defaultParams,
      hasAccountToShowReceiveTip: true,
    });

    const refreshing = resolveHomeCenterAreaVisibility({
      ...defaultParams,
      previousResolvedVisibility: resolved,
      isLoadingAccountToShowReceiveTip: true,
    });

    expect(refreshing).toBe(resolved);
    expect(refreshing.blocksVisibility.soloAccountToShowReceiveTip).toBe(true);
    expect(refreshing.onlyOneContent).toBe(true);
  });

  it('recomputes the final state after refresh completes', () => {
    const previousResolvedVisibility: HomeCenterAreaVisibility =
      resolveHomeCenterAreaVisibility({
        ...defaultParams,
        hasAccountToShowReceiveTip: true,
      });

    const result = resolveHomeCenterAreaVisibility({
      ...defaultParams,
      previousResolvedVisibility,
      hasCompletedTransaction: true,
      hasOfflineChainData: true,
      viewedScreenShotReportTip: false,
    });

    expect(result.blocksVisibility).toEqual({
      setPasswordGuide: false,
      backupReminder: false,
      soloAccountToShowReceiveTip: false,
      rateGuideOnHome: false,
      offlineChainData: true,
      tipScreenshot: true,
    });
    expect(result.noBetweenContent).toBe(false);
    expect(result.onlyOneContent).toBe(false);
  });

  it('gives the set-password tip the whole slot over every other card', () => {
    const result = resolveHomeCenterAreaVisibility({
      ...defaultParams,
      shouldShowSetPasswordGuide: true,
      shouldShowBackupReminder: true,
      hasAccountToShowReceiveTip: true,
      forceShowDepositAssetsCard: true,
      hasCompletedTransaction: true,
      hasOfflineChainData: true,
      viewedScreenShotReportTip: false,
      shouldShowRateGuideOnHome: true,
    });

    expect(result).toEqual({
      blocksVisibility: {
        setPasswordGuide: true,
        backupReminder: false,
        soloAccountToShowReceiveTip: false,
        rateGuideOnHome: false,
        offlineChainData: false,
        tipScreenshot: false,
      },
      noBetweenContent: false,
      onlyOneContent: true,
    });
  });

  it('shows the set-password tip without waiting for the account-tip check', () => {
    const result = resolveHomeCenterAreaVisibility({
      ...defaultParams,
      isLoadingAccountToShowReceiveTip: true,
      shouldShowSetPasswordGuide: true,
    });

    expect(result.blocksVisibility.setPasswordGuide).toBe(true);
    expect(result.onlyOneContent).toBe(true);
  });

  it('drops the set-password tip during a refresh once the password is set', () => {
    const withTip = resolveHomeCenterAreaVisibility({
      ...defaultParams,
      shouldShowSetPasswordGuide: true,
    });

    const refreshing = resolveHomeCenterAreaVisibility({
      ...defaultParams,
      previousResolvedVisibility: withTip,
      isLoadingAccountToShowReceiveTip: true,
    });

    expect(refreshing.blocksVisibility.setPasswordGuide).toBe(false);
    expect(refreshing.noBetweenContent).toBe(true);
  });

  it('brings the other cards back after the password is set', () => {
    const result = resolveHomeCenterAreaVisibility({
      ...defaultParams,
      hasAccountToShowReceiveTip: true,
    });

    expect(result.blocksVisibility.setPasswordGuide).toBe(false);
    expect(result.blocksVisibility.soloAccountToShowReceiveTip).toBe(true);
  });

  it('shows backup reminder over deposit and lower-priority cards without waiting for account-tip check', () => {
    const result = resolveHomeCenterAreaVisibility({
      ...defaultParams,
      isLoadingAccountToShowReceiveTip: true,
      shouldShowBackupReminder: true,
      hasAccountToShowReceiveTip: true,
      forceShowDepositAssetsCard: true,
      hasCompletedTransaction: true,
      hasOfflineChainData: true,
      viewedScreenShotReportTip: false,
      shouldShowRateGuideOnHome: true,
    });

    expect(result).toEqual({
      blocksVisibility: {
        setPasswordGuide: false,
        backupReminder: true,
        soloAccountToShowReceiveTip: false,
        rateGuideOnHome: false,
        offlineChainData: false,
        tipScreenshot: false,
      },
      noBetweenContent: false,
      onlyOneContent: true,
    });
  });

  it('drops backup reminder during refresh once backup completes or mode switches, then restores other cards', () => {
    const withBackup = resolveHomeCenterAreaVisibility({
      ...defaultParams,
      shouldShowBackupReminder: true,
    });

    const refreshing = resolveHomeCenterAreaVisibility({
      ...defaultParams,
      previousResolvedVisibility: withBackup,
      isLoadingAccountToShowReceiveTip: true,
      shouldShowBackupReminder: false,
    });
    expect(refreshing.blocksVisibility.backupReminder).toBe(false);
    expect(refreshing.noBetweenContent).toBe(true);

    const afterRefresh = resolveHomeCenterAreaVisibility({
      ...defaultParams,
      previousResolvedVisibility: refreshing,
      hasAccountToShowReceiveTip: true,
    });
    expect(afterRefresh.blocksVisibility.backupReminder).toBe(false);
    expect(afterRefresh.blocksVisibility.soloAccountToShowReceiveTip).toBe(
      true,
    );
  });
});
