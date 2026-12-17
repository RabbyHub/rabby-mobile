import { zustandByMMKV } from '@/core/storage/mmkv';
import { APP_MMKV_WEAK_KEYS } from '@/core/storage/mmkvConstants';

type HomeDrawerLastPageState = {
  /** The pager's name for the page; null until the user has been on one. */
  page: string | null;
};

let store: ReturnType<typeof createStore> | null = null;

const createStore = () =>
  zustandByMMKV<HomeDrawerLastPageState>(
    APP_MMKV_WEAK_KEYS.HOME_DRAWER_LAST_PAGE,
    { page: null },
  );

// Built on first use, when the second floor mounts, so importing the Home
// reads no storage.
const getStore = () => {
  if (!store) {
    store = createStore();
  }
  return store;
};

/**
 * The second floor's page the user was last on, kept across launches: the
 * floor opens on it again. Nothing renders from it, so there is no hook.
 */
export const homeDrawerLastPageApi = {
  get: (): string | null => getStore().getState().page,
  set: (page: string) => {
    const current = getStore();
    if (current.getState().page !== page) {
      current.setState({ page });
    }
  },
};
