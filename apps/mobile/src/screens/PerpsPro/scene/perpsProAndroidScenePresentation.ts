import { getPerpsProHeaderGeometry } from '../components/header/usePerpsProHeaderCollapse';
import { getPerpsProMarketTop } from '../components/market/perpsProMarketSticky';

export const getPerpsProAndroidScenePresentationGeometry = ({
  announcementNaturalTop,
  infoTabsAnchorY,
  marketBarHeight,
  marketNaturalAnchorY,
  rawOffset,
  sceneLeadInHeight,
  visibilityProgress,
  warningAlertNaturalTop,
}: {
  /** Lead-in position of the announcement; it scrolls and never sticks. */
  announcementNaturalTop: number;
  infoTabsAnchorY: number;
  marketBarHeight: number;
  marketNaturalAnchorY: number;
  rawOffset: number;
  sceneLeadInHeight: number;
  visibilityProgress: number;
  /** Lead-in position of the warning alert; it scrolls and never sticks. */
  warningAlertNaturalTop: number;
}) => {
  'worklet';
  const offset = Number.isFinite(rawOffset) ? Math.max(rawOffset, 0) : 0;
  const header = getPerpsProHeaderGeometry(offset, visibilityProgress);
  const marketTop = getPerpsProMarketTop({
    headerMarketTop: header.marketTranslateY,
    naturalAnchorY: marketNaturalAnchorY,
    scrollY: offset,
  });

  return {
    announcementTranslateY: announcementNaturalTop - offset,
    headerOpacity: header.headerOpacity,
    headerTranslateY: header.headerTranslateY,
    infoTabsTranslateY: Math.max(
      infoTabsAnchorY - offset,
      marketTop + marketBarHeight,
    ),
    marketTranslateY: marketTop,
    regionAlertTranslateY: warningAlertNaturalTop - offset,
    tradeTranslateY: sceneLeadInHeight - offset,
  };
};
