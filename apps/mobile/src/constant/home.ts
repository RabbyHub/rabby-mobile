import { IS_ANDROID } from '@/core/native/utils';

export const HOME_REFRESH_INTERVAL = 10 * 60 * 1000;
export const ITEM_LAYOUT_PADDING_HORIZONTAL = 16;
export const ITEM_GRID_GAP = 12;
export const SHOULD_SHOW_CUSTOM_INDICATOR_WHEN_LOADING = !IS_ANDROID;

export const HOME_TOP_HEADER_SIZES = {
  /** 顶部 Controls 行高度（含 44pt 地址胶囊），与下方指示条之间保留 10pt 间距 */
  headerControlsHeight: 44,
  headerHeight: 54,
  // headerHeight: 0,
  headerIndicatorHeight: 4,
  /**
   * Centre line of the header's title row, from the header's top: the Controls
   * row is 44pt tall starting at y = 0, so its centre sits at y = 22.
   */
  headerTitleCenterY: 22,
  /**
   * Top padding of a header box that is `topHeaderHeight` tall and centres
   * its title row, so that the row stays on `headerTitleCenterY`.
   */
  get headerTitlePaddingTop() {
    return Math.max(
      0,
      HOME_TOP_HEADER_SIZES.headerTitleCenterY * 2 -
        HOME_TOP_HEADER_SIZES.topHeaderHeight,
    );
  },
  headerOffsetAfterIndicator: 12,
  headerTabItemHeight: 32,
  headerTabItemPaddingBottom: IS_ANDROID ? 0 : 4,
  headerOffsetAfterTabItem: 12,
  get tabItemLineHeight() {
    return (
      HOME_TOP_HEADER_SIZES.headerIndicatorHeight +
      HOME_TOP_HEADER_SIZES.headerOffsetAfterIndicator +
      HOME_TOP_HEADER_SIZES.headerTabItemHeight +
      HOME_TOP_HEADER_SIZES.headerTabItemPaddingBottom +
      HOME_TOP_HEADER_SIZES.headerOffsetAfterTabItem
    );
  },
  homecardOffsetFromIndicator: 12,
  get topHeaderHeight() {
    return (
      HOME_TOP_HEADER_SIZES.headerHeight +
      HOME_TOP_HEADER_SIZES.headerIndicatorHeight
    );
  },
  get scrollableListTopOffset() {
    return (
      HOME_TOP_HEADER_SIZES.tabItemLineHeight -
      HOME_TOP_HEADER_SIZES.headerIndicatorHeight -
      (SHOULD_SHOW_CUSTOM_INDICATOR_WHEN_LOADING
        ? HOME_TOP_HEADER_SIZES.headerOffsetAfterTabItem
        : 0)
    );
  },
  get tabInnerHomeTopOffset() {
    return HOME_TOP_HEADER_SIZES.homecardOffsetFromIndicator;
  },
  portfolioContainerPx: 14,
};
