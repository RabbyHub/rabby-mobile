import type { AppColorsTurboVariants } from '@/constant/theme';

/**
 * Surface colors shared by the history detail pages (HistoryDetail and
 * HistoryLocalDetail). The page itself sits on bg-0 (light) / bg-1 (dark).
 */
export function makeHistoryDetailColors({
  isLight,
  colorsTurbo,
}: {
  isLight?: boolean;
  colorsTurbo: AppColorsTurboVariants;
}) {
  return {
    /** A card placed on the page background. */
    card: isLight ? colorsTurbo['neutral-bg-1'] : colorsTurbo['neutral-bg-3'],
    /** A surface nested inside a card: the address block, the arrow circle. */
    cardInner: isLight
      ? colorsTurbo['neutral-bg-2']
      : colorsTurbo['neutral-bg-5'],
    /** The fixed bottom action area; it blends into the page in dark mode. */
    footer: colorsTurbo['neutral-bg-1'],
  };
}
