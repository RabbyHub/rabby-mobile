import { isNonPublicProductionEnv } from '@/constant';
import { AppRootName, RootNames } from '@/constant/layout';
import { isCached, preload } from 'react-native-bundle-splitter';
import { loadablesAreEager, preloadNamedComponent } from './preloadComponents';

export {
  PRELOAD_NAVIGATORS,
  preloadTransactionHotNavigator,
  prepareTransactionNavigatorForPerpsNavigation,
} from './preloadComponents';

// Names must match the ones the loadables register: bundle-splitter throws on
// an unknown name, and the screen then opens on its blank Suspense fallback.
export const PRELOAD_SCREENS = {
  [RootNames.StackSettings]: RootNames.StackSettings,
  [RootNames.Settings]: RootNames.Settings,
};

export async function preloadSettingsScreen() {
  // The lazy SettingsNavigator no longer evaluates the registration module at
  // startup; load that lightweight module before preloading its screen name.
  if (!loadablesAreEager) {
    await import('@/perfs/loadables/settingsNavigatorScreens');
  }
  // Settings is nested in its own navigator, which is a loadable as well.
  await Promise.all([
    preloadNamedComponent(PRELOAD_SCREENS[RootNames.StackSettings]),
    preloadNamedComponent(PRELOAD_SCREENS[RootNames.Settings]),
  ]);
}

export async function preloadHomeShortcutNavigators() {
  await preloadSettingsScreen();
}

export const TESTKITS_PRELOAD_SCREENS = {
  [RootNames.DevUIFontShowCase]: 'DevUIFontShowCase',
  [RootNames.DevUIAnimatedTextAndView]: 'DevUIAnimatedTextAndView',
  [RootNames.DevUIAutoFitTitlePlayground]: 'DevUIAutoFitTitlePlayground',
  [RootNames.DevUIFormShowCase]: 'DevUIFormShowCase',
  [RootNames.DevUIAccountShowCase]: 'DevUIAccountShowCase',
  [RootNames.DevUIComponents2024ShowCase]: 'DevUIComponents2024ShowCase',
  [RootNames.DevUISafeSvgMedia]: 'DevUISafeSvgMedia',
  [RootNames.DevUIScreenContainerShowCase]: 'DevUIScreenContainerShowCase',
  [RootNames.DevUIToast]: 'DevUIToast',
  [RootNames.DevUINotifications]: 'DevUINotifications',
  [RootNames.DevUIDapps]: 'DevUIDapps',
  [RootNames.DevUIPermissions]: 'DevUIPermissions',
  [RootNames.DevUIWalletConnect]: 'DevUIWalletConnect',
  [RootNames.DevCapabilityFile]: 'DevCapabilityFile',
  [RootNames.DevUIBuiltInPages]: 'DevUIBuiltInPages',
  [RootNames.DevDataSQLite]: 'DevDataSQLite',
  [RootNames.DevWatchAddressFixtureImport]: 'DevWatchAddressFixtureImport',
  [RootNames.DevDataKeychain]: 'DevDataKeychain',
  [RootNames.DevDataKeyringVault]: 'DevDataKeyringVault',
  [RootNames.DevDataContactService]: 'DevDataContactService',
  [RootNames.DevDataWhitelist]: 'DevDataWhitelist',
  [RootNames.DevSwitches]: 'DevSwitches',
  [RootNames.DevPerf]: 'DevPerf',
  [RootNames.DebugLogViewer]: 'DebugLogViewer',
  [RootNames.StartupPerformanceLogViewer]: 'StartupPerformanceLogViewer',
  [RootNames.InMemoryLogViewer]: 'InMemoryLogViewer',
} as const satisfies Partial<Record<AppRootName, AppRootName>>;

export async function preloadNonProductionScreens() {
  if (!isNonPublicProductionEnv || loadablesAreEager) {
    return;
  }

  console.debug('Preloading non-production screens');

  return Promise.all(
    Object.values(TESTKITS_PRELOAD_SCREENS).map(screen => {
      if (isCached(screen)) {
        console.debug('Screen already cached --- %s', screen);
        return;
      }

      console.debug('Preloading non-production screen --- %s', screen);

      return preload().component(screen);
    }),
  );
}

// export const NON_PROD_NAVIGATORS = {
//   [RootNames.StackTestkits]: RootNames.StackTestkits,
// };

// async function preloadNonProductionNavigators() {
//   if (!isNonPublicProductionEnv) return ;

//   console.debug('Preloading non-production navigators:');

//   return Promise.all(
//     Object.values(NON_PROD_NAVIGATORS).map((navigator) => {
//       if (isCached(navigator)) return;

//       console.debug('Preloading non-production navigator --- %s', navigator);
//       return preload().component(navigator);
//     }),
//   )/* .then(() => preloadNonProductionScreens()) */;
// }

// export function usePreloadNonProductionNavigators() {
//   useLayoutEffect(() => {
//     preloadNonProductionNavigators();
//   }, []);
// }
