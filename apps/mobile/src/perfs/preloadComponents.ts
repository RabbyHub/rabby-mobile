import { RootNames } from '@/constant/layout';
import { isCached, preload } from 'react-native-bundle-splitter';

export const loadablesAreEager =
  process.env.RABBY_MOBILE_MODULE_LOADING_MODE === 'eager';
const pendingNamedComponentPreloads = new Map<string, Promise<void>>();

export const PRELOAD_NAVIGATORS = {
  [RootNames.StackTransaction]: RootNames.StackTransaction,
};

export async function preloadNamedComponent(
  name?: string,
  { allowInDev = false }: { allowInDev?: boolean } = {},
) {
  if (
    (__DEV__ && !allowInDev) ||
    loadablesAreEager ||
    !name ||
    isCached(name)
  ) {
    return;
  }

  const pendingPreload = pendingNamedComponentPreloads.get(name);
  if (pendingPreload) {
    await pendingPreload;
    return;
  }

  const preloadPromise = Promise.resolve(preload().component(name)).then(
    () => undefined,
  );
  pendingNamedComponentPreloads.set(name, preloadPromise);

  try {
    await preloadPromise;
  } finally {
    if (pendingNamedComponentPreloads.get(name) === preloadPromise) {
      pendingNamedComponentPreloads.delete(name);
    }
  }
}

export async function preloadTransactionHotNavigator() {
  // Send / Swap / Bridge currently live under TransactionNavigator.
  await preloadNamedComponent(PRELOAD_NAVIGATORS[RootNames.StackTransaction]);
}

/**
 * Resolve the lazy TransactionNavigator before an explicit Perps route push.
 *
 * General startup preloads remain disabled in development, but entering Perps
 * must not transition to bundle-splitter's null Suspense fallback while the
 * shared navigator is still loading.
 */
export async function prepareTransactionNavigatorForPerpsNavigation() {
  await preloadNamedComponent(PRELOAD_NAVIGATORS[RootNames.StackTransaction], {
    allowInDev: true,
  });
}
