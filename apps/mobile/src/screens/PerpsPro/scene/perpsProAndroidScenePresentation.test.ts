import { getPerpsProAndroidScenePresentationGeometry } from './perpsProAndroidScenePresentation';

describe('getPerpsProAndroidScenePresentationGeometry', () => {
  const base = {
    announcementNaturalTop: 56,
    infoTabsAnchorY: 536,
    marketBarHeight: 40,
    marketNaturalAnchorY: 56,
    sceneLeadInHeight: 96,
    warningAlertNaturalTop: 96,
  };

  it('keeps every overlay on the same offset at the top', () => {
    expect(
      getPerpsProAndroidScenePresentationGeometry({
        ...base,
        rawOffset: 0,
        visibilityProgress: 1,
      }),
    ).toEqual({
      announcementTranslateY: 56,
      headerOpacity: 1,
      headerTranslateY: 0,
      infoTabsTranslateY: 536,
      marketTranslateY: 56,
      regionAlertTranslateY: 96,
      tradeTranslateY: 96,
    });
  });

  it('uses one collapsed geometry for Trade, Market and Info Tabs', () => {
    expect(
      getPerpsProAndroidScenePresentationGeometry({
        ...base,
        rawOffset: 500,
        visibilityProgress: 0,
      }),
    ).toEqual({
      announcementTranslateY: -444,
      headerOpacity: 0,
      headerTranslateY: -56,
      infoTabsTranslateY: 40,
      marketTranslateY: 0,
      regionAlertTranslateY: -404,
      tradeTranslateY: -404,
    });
  });

  it('scrolls the region alert away and lets the market stick under it', () => {
    expect(
      getPerpsProAndroidScenePresentationGeometry({
        ...base,
        infoTabsAnchorY: 600,
        marketNaturalAnchorY: 120,
        rawOffset: 500,
        sceneLeadInHeight: 160,
        visibilityProgress: 0,
        warningAlertNaturalTop: 56,
      }),
    ).toEqual({
      announcementTranslateY: -444,
      headerOpacity: 0,
      headerTranslateY: -56,
      infoTabsTranslateY: 100,
      marketTranslateY: 0,
      regionAlertTranslateY: -444,
      tradeTranslateY: -340,
    });
  });
});
