const PERPS_PRO_HORIZONTAL_PADDING = 32;
const PERPS_PRO_DESIGN_CONTENT_WIDTH = 361;
const PERPS_PRO_DESIGN_ORDER_BOOK_WIDTH = 136;
const PERPS_PRO_DESIGN_COLUMN_GAP = 14;
const PERPS_PRO_MIN_ORDER_BOOK_WIDTH = 112;
// The book keeps its share of the column on wider windows instead of stopping
// at the design width (136 of 361) and leaving the rest to the trade form.
const PERPS_PRO_ORDER_BOOK_WIDTH_RATIO =
  PERPS_PRO_DESIGN_ORDER_BOOK_WIDTH / PERPS_PRO_DESIGN_CONTENT_WIDTH;

export const PERPS_PRO_MAIN_COLUMN_HEIGHT = 416;
export const PERPS_PRO_TRADE_AMOUNT_FIELD_HEIGHT = 42;

const PERPS_PRO_BOTTOM_SHEET_HANDLE_HEIGHT = 40;
const PERPS_PRO_PRECISION_CONTENT_TOP = 8 + 24 + 24;
const PERPS_PRO_PRECISION_OPTION_HEIGHT = 52;
const PERPS_PRO_PRECISION_OPTION_GAP = 8;
const PERPS_PRO_SHEET_MIN_BOTTOM_PADDING = 36;
const PERPS_PRO_PRECISION_MIN_HEIGHT = 150;
const PERPS_PRO_PRECISION_MAX_HEIGHT = 484;
const PERPS_PRO_SHEET_MIN_TOP_OFFSET = 24;
const PERPS_PRO_SHEET_TOP_SAFE_GAP = 16;
const PERPS_PRO_MARKET_SELECTOR_DESIGN_TOP = 104;
const PERPS_PRO_MARKET_SELECTOR_MIN_HEIGHT = 320;
export const PERPS_PRO_POSITION_TPSL_PAGE_HEADER_HEIGHT = 56;
// Stay above the collapsed market label (40 - 22) / 2 = 9 and chart icon,
// leaving only 8px of background below the top safe area.
const PERPS_PRO_POSITION_TPSL_TOP_GAP = 8;
const PERPS_PRO_POSITION_TPSL_DESIGN_HEIGHTS = {
  modify: 622,
  'position-modify': 616,
} as const;
const PERPS_PRO_POSITION_TPSL_SUBPAGE_CHROME_HEIGHT =
  PERPS_PRO_POSITION_TPSL_PAGE_HEADER_HEIGHT + 148;
const PERPS_PRO_POSITION_TPSL_TAB_CHROME_HEIGHT = 256;
export type PerpsProPositionTpSlPage =
  | 'form'
  | 'list'
  | 'add'
  | 'modify'
  | 'position-modify';

export type PerpsProPositionTpSlFormPresentation =
  | 'inline-empty'
  | 'position-modify'
  | 'subpage'
  | 'tab';

export type PerpsProColumnLayout = {
  contentWidth: number;
  gap: number;
  orderBookWidth: number;
  tradeWidth: number;
};

export const getPerpsProColumnLayout = (
  windowWidth: number,
): PerpsProColumnLayout => {
  const safeWindowWidth =
    Number.isFinite(windowWidth) && windowWidth > 0 ? windowWidth : 0;
  const contentWidth = Math.max(
    0,
    safeWindowWidth - PERPS_PRO_HORIZONTAL_PADDING,
  );
  const scale = Math.min(1, contentWidth / PERPS_PRO_DESIGN_CONTENT_WIDTH);
  const orderBookWidth = Math.min(
    contentWidth,
    Math.max(
      PERPS_PRO_MIN_ORDER_BOOK_WIDTH,
      Math.round(contentWidth * PERPS_PRO_ORDER_BOOK_WIDTH_RATIO),
    ),
  );
  const gap = Math.min(
    Math.max(0, contentWidth - orderBookWidth),
    Math.round(PERPS_PRO_DESIGN_COLUMN_GAP * scale),
  );

  return {
    contentWidth,
    gap,
    orderBookWidth,
    tradeWidth: Math.max(0, contentWidth - orderBookWidth - gap),
  };
};

export type PerpsProPrecisionSheetLayout = {
  bottomPadding: number;
  contentHeight: number;
  scrollEnabled: boolean;
  snapPoint: number;
};

export const getPerpsProPrecisionSheetLayout = ({
  bottomInset,
  optionCount,
  topInset,
  windowHeight,
}: {
  bottomInset: number;
  optionCount: number;
  topInset: number;
  windowHeight: number;
}): PerpsProPrecisionSheetLayout => {
  const safeBottomInset =
    Number.isFinite(bottomInset) && bottomInset > 0 ? bottomInset : 0;
  const safeTopInset = Number.isFinite(topInset) && topInset > 0 ? topInset : 0;
  const safeOptionCount =
    Number.isFinite(optionCount) && optionCount > 0
      ? Math.floor(optionCount)
      : 0;
  const safeWindowHeight =
    Number.isFinite(windowHeight) && windowHeight > 0 ? windowHeight : 0;
  const bottomPadding = Math.max(
    PERPS_PRO_SHEET_MIN_BOTTOM_PADDING,
    safeBottomInset,
  );
  const contentHeight =
    PERPS_PRO_BOTTOM_SHEET_HANDLE_HEIGHT +
    PERPS_PRO_PRECISION_CONTENT_TOP +
    safeOptionCount * PERPS_PRO_PRECISION_OPTION_HEIGHT +
    Math.max(0, safeOptionCount - 1) * PERPS_PRO_PRECISION_OPTION_GAP +
    bottomPadding;
  const availableHeight = Math.max(
    0,
    safeWindowHeight -
      Math.max(
        PERPS_PRO_SHEET_MIN_TOP_OFFSET,
        safeTopInset + PERPS_PRO_SHEET_TOP_SAFE_GAP,
      ),
  );
  const maxHeight = Math.min(
    PERPS_PRO_PRECISION_MAX_HEIGHT,
    availableHeight || PERPS_PRO_PRECISION_MAX_HEIGHT,
  );
  const snapPoint = Math.min(
    Math.max(
      Math.min(PERPS_PRO_PRECISION_MIN_HEIGHT, maxHeight),
      contentHeight,
    ),
    maxHeight,
  );

  return {
    bottomPadding,
    contentHeight,
    scrollEnabled: contentHeight > snapPoint,
    snapPoint,
  };
};

export const getPerpsProMarketSelectorSnapPoint = ({
  topInset,
  windowHeight,
}: {
  topInset: number;
  windowHeight: number;
}) => {
  const safeTopInset = Number.isFinite(topInset) && topInset > 0 ? topInset : 0;
  const safeWindowHeight =
    Number.isFinite(windowHeight) && windowHeight > 0 ? windowHeight : 0;
  const topOffset = Math.max(
    PERPS_PRO_MARKET_SELECTOR_DESIGN_TOP,
    safeTopInset + PERPS_PRO_SHEET_TOP_SAFE_GAP,
  );

  return Math.min(
    safeWindowHeight,
    Math.max(
      Math.min(PERPS_PRO_MARKET_SELECTOR_MIN_HEIGHT, safeWindowHeight),
      safeWindowHeight - topOffset,
    ),
  );
};

export const getPerpsProPositionTpSlSnapPoint = ({
  formBottomPaddingExtra = 0,
  page,
  topInset,
  windowHeight,
}: {
  formBottomPaddingExtra?: number;
  page: PerpsProPositionTpSlPage;
  topInset: number;
  windowHeight: number;
}) => {
  const safeTopInset = Number.isFinite(topInset) && topInset > 0 ? topInset : 0;
  const safeWindowHeight =
    Number.isFinite(windowHeight) && windowHeight > 0 ? windowHeight : 0;
  if (page === 'form' || page === 'list' || page === 'add') {
    return Math.max(
      0,
      safeWindowHeight - safeTopInset - PERPS_PRO_POSITION_TPSL_TOP_GAP,
    );
  }
  const availableHeight = Math.max(
    0,
    safeWindowHeight - safeTopInset - PERPS_PRO_SHEET_TOP_SAFE_GAP,
  );
  const extraBottomPadding = Number.isFinite(formBottomPaddingExtra)
    ? Math.max(0, formBottomPaddingExtra)
    : 0;
  return Math.min(
    availableHeight,
    PERPS_PRO_POSITION_TPSL_DESIGN_HEIGHTS[page] + extraBottomPadding,
  );
};

export const getPerpsProPositionTpSlFormMinimumHeight = ({
  presentation,
  snapPoint,
}: {
  presentation: PerpsProPositionTpSlFormPresentation;
  snapPoint: number;
}) => {
  const safeSnapPoint =
    Number.isFinite(snapPoint) && snapPoint > 0 ? snapPoint : 0;
  const chromeHeight =
    presentation === 'subpage' || presentation === 'position-modify'
      ? PERPS_PRO_POSITION_TPSL_SUBPAGE_CHROME_HEIGHT
      : PERPS_PRO_POSITION_TPSL_TAB_CHROME_HEIGHT;

  return Math.max(
    0,
    safeSnapPoint - PERPS_PRO_BOTTOM_SHEET_HANDLE_HEIGHT - chromeHeight,
  );
};
