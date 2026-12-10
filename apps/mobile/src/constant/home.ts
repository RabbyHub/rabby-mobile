import { IS_ANDROID } from '@/core/native/utils';

export const HOME_REFRESH_INTERVAL = 10 * 60 * 1000;
export const ITEM_LAYOUT_PADDING_HORIZONTAL = 16;
export const ITEM_GRID_GAP = 12;
export const SHOULD_SHOW_CUSTOM_INDICATOR_WHEN_LOADING = !IS_ANDROID;

export const HOME_TOP_HEADER_SIZES = {
  headerHeight: 46,
  // headerHeight: 0,
  headerIndicatorHeight: 4,
  /**
   * Centre line of the header's title row, from the header's top: the row is
   * 22 tall and starts at 15 in the design. It does not depend on the
   * indicator's height.
   */
  headerTitleCenterY: 26,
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
