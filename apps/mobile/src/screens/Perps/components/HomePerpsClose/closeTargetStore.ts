import type { Account } from '@/core/startupServices/preference';
import { zCreate } from '@/core/utils/reexports';
import type { PerpsCardPlace } from '@/screens/Home/utils/homeEntryAnalytics';

export type HomePerpsCloseTarget = Readonly<{
  account: Account;
  coin: string;
  /** Where the card was tapped, for analytics. */
  place: PerpsCardPlace;
}>;

/**
 * The position being closed from the Home. It lives outside the card list
 * because the list unmounts once the last position closes, while the sheet
 * still has to show the result.
 */
const homePerpsCloseStore = zCreate<{ target: HomePerpsCloseTarget | null }>(
  () => ({ target: null }),
);

export const useHomePerpsCloseTarget = () =>
  homePerpsCloseStore(state => state.target);

export const openHomePerpsClose = (target: HomePerpsCloseTarget) => {
  // One sheet at a time: a second tap must not replace a close in progress.
  if (!homePerpsCloseStore.getState().target) {
    homePerpsCloseStore.setState({ target });
  }
};

export const clearHomePerpsClose = () => {
  homePerpsCloseStore.setState({ target: null });
};
