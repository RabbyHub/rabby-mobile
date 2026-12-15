import React, { useMemo } from 'react';
import {
  ColorSchemeName,
  Appearance,
  TurboModuleRegistry,
  useColorScheme,
  useWindowDimensions,
  Platform,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { getDimensionsSnapshot } from '@/core/dimensions';

import {
  ThemeColors,
  ThemeColors2024,
  AppColorsVariants,
  AppThemeScheme,
  AppColorSchemes,
  AppColors2024Variants,
} from '@/constant/theme';
import {
  appJsonStore,
  MMKVStorageStrategy,
  zustandByMMKV,
} from '@/core/storage/mmkv';
import { createGetStyles, createGetStyles2024 } from '@/utils/styles';
import { devLog } from '@/utils/logger';
import { useThemeMode } from '@rneui/themed';
import { TFunction } from 'i18next';
import { useMemoizedFn } from 'ahooks';
import { runDevIIFEFunc } from '@/core/utils/store';
import { useCreationWithShallowCompare } from './common/useMemozied';
import { isWorkletFunction, useAnimatedStyle } from 'react-native-reanimated';
import { svsLayout } from './useAppLayout';
import { applyAppAppearanceWhenReady } from '@/core/utils/appAppearanceHandoff';
import { getAppLanguage, useAppLanguage } from './lang';

export const SHOULD_SUPPORT_DARK_MODE = true;

function isValidAppTheme(themMode: any) {
  return ['light', 'dark', 'system'].includes(themMode);
}

function coerceFinalThemeValue<T extends AppThemeScheme | ColorSchemeName>(
  input: T,
  defaultValue: T,
): T {
  switch (input) {
    default:
      return defaultValue;
    case 'light':
      return 'light' as T;
    case 'dark':
      return 'dark' as T;
    case 'system':
      return 'system' as T;
  }
}

const FORCE_THEME = 'light' as const;

type NativeAppearanceModule = {
  getColorScheme?: () => 'light' | 'dark' | 'unspecified' | null;
};

let cachedSystemColorScheme: 'light' | 'dark' | null = null;
let didSubscribeSystemColorScheme = false;

function readNativeSystemColorScheme(): 'light' | 'dark' | null {
  try {
    const nativeAppearance = TurboModuleRegistry.get(
      'Appearance',
    ) as NativeAppearanceModule | null;
    const scheme = nativeAppearance?.getColorScheme?.();
    return scheme === 'dark' || scheme === 'light' ? scheme : null;
  } catch {
    return null;
  }
}

function subscribeSystemColorScheme() {
  if (didSubscribeSystemColorScheme) {
    return;
  }
  didSubscribeSystemColorScheme = true;
  try {
    // Keep the cached fallback in sync with the native appearance events; clear
    // it when RN reports 'unspecified' so the next read re-queries native.
    Appearance.addChangeListener(pref => {
      const scheme = pref?.colorScheme as string | undefined;
      cachedSystemColorScheme =
        scheme === 'dark' || scheme === 'light' ? scheme : null;
    });
  } catch {
    // ignore: the cache still refreshes lazily on the next read
  }
}

/**
 * Resolve the current system colour scheme, cached in the theme owner so theme
 * consumers (useTheme2024 / useThemeColors) do not synchronously hit native on
 * every render.
 *
 * React Native 0.82 changed `Appearance.setColorScheme()` to cache the value it
 * was given on the JS side (0.81 re-read the native scheme afterwards). The app
 * calls `setColorScheme('unspecified')` to follow the system, so right after
 * that `useColorScheme()` reports `'unspecified'` instead of the real scheme.
 */
function getSystemColorScheme(): 'light' | 'dark' | null {
  subscribeSystemColorScheme();
  if (cachedSystemColorScheme) {
    return cachedSystemColorScheme;
  }
  cachedSystemColorScheme = readNativeSystemColorScheme();
  return cachedSystemColorScheme;
}

function coerceBinaryTheme(
  appTheme: AppThemeScheme,
  rnColorScheme: ColorSchemeName = 'light',
): 'light' | 'dark' {
  if (SHOULD_SUPPORT_DARK_MODE) {
    if (appTheme === 'system') {
      // RN 0.82 reports 'unspecified' for "no explicit preference" (also right
      // after Appearance.setColorScheme('unspecified')). Theme tables are keyed
      // by a binary light/dark value, so resolve 'unspecified' against the real
      // system scheme instead of falling back to light.
      if (rnColorScheme === 'dark' || rnColorScheme === 'light') {
        return rnColorScheme;
      }
      return getSystemColorScheme() ?? 'light';
    }
    return coerceFinalThemeValue(appTheme, 'light') as 'light' | 'dark';
  }

  return FORCE_THEME;
}

function appThemeToColorScheme(appTheme: AppThemeScheme): ColorSchemeName {
  return appTheme === 'system'
    ? 'unspecified'
    : appTheme === 'dark'
    ? 'dark'
    : 'light';
}

function applyAppThemeToAppearance(appTheme: AppThemeScheme) {
  return applyAppAppearanceWhenReady(() => {
    Appearance.setColorScheme(appThemeToColorScheme(appTheme));
  });
}

// runDevIIFEFunc(() => {
//   appJsonStore.setItem('@AppTheme', 'dark');
// });

const themeModeStore = zustandByMMKV<{ appTheme: AppThemeScheme }>(
  '@AppTheme',
  { appTheme: 'system' },
  {
    storage: MMKVStorageStrategy.compatString,
    migrateFromAtom(ctx) {
      const newData = {
        state: {
          appTheme: (isValidAppTheme(ctx.oldData)
            ? ctx.oldData
            : 'system') as AppThemeScheme,
        },
        version: 0,
      };
      ctx.appJsonStore.setItem(ctx.key, newData);

      return { migrated: newData.state };
    },
  },
);

function toggleThemeMode(nextTheme?: AppThemeScheme) {
  // throw new Error(`cannot specify theme node!`);

  themeModeStore.setState(prev => {
    if (!nextTheme) {
      nextTheme =
        AppColorSchemes[
          (AppColorSchemes.indexOf(prev.appTheme) + 1) % AppColorSchemes.length
        ];
    }
    applyAppThemeToAppearance(nextTheme);
    return { ...prev, appTheme: nextTheme };
  });
}

export function getBinaryMode(appTheme = themeModeStore.getState().appTheme) {
  const colorScheme = Appearance.getColorScheme();

  return coerceBinaryTheme(appTheme, colorScheme ?? undefined);
}

export function useGetBinaryMode() {
  const appTheme = themeModeStore(s => s.appTheme);
  const colorScheme = useColorScheme();

  return coerceBinaryTheme(appTheme, colorScheme ?? undefined);
}

export function makeThemeOptions(t: TFunction) {
  return [
    {
      title: t('global.themeMode.option_System'),
      value: 'system' as const,
    },
    {
      title: t('global.themeMode.option_Light'),
      value: 'light' as const,
    },
    {
      title: t('global.themeMode.option_Dark'),
      value: 'dark' as const,
    },
  ] as const;
}

export function useAppThemeConfig() {
  const appTheme = themeModeStore(s => s.appTheme);
  return appTheme;
}

// The useColorScheme value is always either light or dark, but the built-in
// type suggests that it can be null. This will not happen in practice, so this
// makes it a bit easier to work with.
export const useAppTheme = (options?: { isAppTop?: boolean }) => {
  const appTheme = themeModeStore(s => s.appTheme);
  const colorScheme = useColorScheme();

  const binaryTheme: ColorSchemeName = React.useMemo(
    () => coerceBinaryTheme(appTheme, colorScheme ?? undefined),
    [appTheme, colorScheme],
  );

  React.useEffect(() => {
    if (!options?.isAppTop) return;

    return applyAppThemeToAppearance(appTheme);
  }, [options?.isAppTop, appTheme]);

  const { setMode: rneui_setMode } = useThemeMode();

  const setRneuiMode = useMemoizedFn(rneui_setMode);
  React.useEffect(() => {
    if (!options?.isAppTop) return;

    setRneuiMode(binaryTheme === 'dark' ? 'dark' : 'light');
  }, [options?.isAppTop, setRneuiMode, binaryTheme]);

  React.useEffect(() => {
    if (!options?.isAppTop) return;

    // will only triggered on `useColorScheme()`/`Appearance.getColorScheme()` equals to null (means 'system')
    const subp = Appearance.addChangeListener(
      (pref: Appearance.AppearancePreferences) => {
        devLog('system preference changed', pref);
      },
    );

    return () => {
      subp.remove();
    };
  }, [options?.isAppTop]);

  return {
    appTheme,
    binaryTheme,
    toggleThemeMode,
  };
};

export const useThemeColors = (): AppColorsVariants => {
  const binaryTheme = useGetBinaryMode();

  return ThemeColors[binaryTheme];
};

export function useThemeStyles<T extends ReturnType<typeof createGetStyles>>(
  _getStyle: T,
  opts?: { isLight?: boolean },
) {
  const appThemeMode = useGetBinaryMode();
  const colors = ThemeColors[appThemeMode] as AppColorsVariants;

  const isLight =
    typeof opts?.isLight === 'boolean'
      ? opts?.isLight
      : appThemeMode === 'light';

  const { safeAreaInsets } = useStyleSafeAreaInsets();
  const getStyle = useMemoizedFn(_getStyle || makeNoop());

  const cs = React.useMemo(() => {
    return {
      colors,
      styles: getStyle(colors, { isLight, safeAreaInsets }) as ReturnType<T>,
    };
  }, [colors, getStyle, isLight, safeAreaInsets]);

  return {
    ...cs,
    appThemeMode,
    isLight,
  };
}

const makeNoop = () => () => void 0;

export const apisTheme = {
  getBinaryMode,
  getColors2024,
};

export function getColors2024(
  appThemeMode: ReturnType<typeof getBinaryMode> = getBinaryMode(),
) {
  const classicalColors = ThemeColors[appThemeMode] as AppColorsVariants;
  const colors2024 = ThemeColors2024[appThemeMode] as AppColors2024Variants;

  return {
    isLight: appThemeMode !== 'dark',
    classicalColors,
    colors: classicalColors,
    colors2024,
  };
}

export function useStyleSafeAreaInsets() {
  const safeAreaInsetsOrig = useSafeAreaInsets();
  const safeAreaInsets = useMemo(() => {
    return {
      top: safeAreaInsetsOrig.top,
      bottom: safeAreaInsetsOrig.bottom,
      left: safeAreaInsetsOrig.left,
      right: safeAreaInsetsOrig.right,
    };
  }, [
    safeAreaInsetsOrig.top,
    safeAreaInsetsOrig.bottom,
    safeAreaInsetsOrig.left,
    safeAreaInsetsOrig.right,
  ]);

  return { safeAreaInsets };
}

function emptyGetStyles2024() {
  return createGetStyles2024();
}
const DefaultMakeStyles2024 = emptyGetStyles2024();
export function useTheme2024<
  T extends ReturnType<typeof createGetStyles2024>,
>(opts?: { getStyle?: T; isLight?: boolean }) {
  const appThemeMode = useGetBinaryMode();
  const { safeAreaInsets } = useStyleSafeAreaInsets();
  /**
   * Layout and language are passed into style factories so they stay reactive:
   * a fold, a rotation or a language switch must rebuild the styles. Reading
   * them inside a factory would only capture the value at call time.
   */
  const { width: windowWidth, height: windowHeight } = useWindowDimensions();
  const { currentLanguage: language } = useAppLanguage();
  const { getStyle: makeStyles = DefaultMakeStyles2024 } = opts || {};
  const getStyles = useMemoizedFn(
    makeStyles.getStyles || DefaultMakeStyles2024.getStyles,
  );
  const getReanimatedStyles =
    makeStyles.getReanimatedStyles || DefaultMakeStyles2024.getReanimatedStyles;

  const classicalColors = ThemeColors[appThemeMode] as AppColorsVariants;
  const colors2024 = ThemeColors2024[appThemeMode] as AppColors2024Variants;

  const isLight =
    typeof opts?.isLight === 'boolean'
      ? opts?.isLight
      : appThemeMode === 'light';

  const cs = React.useMemo(() => {
    // Referenced so the dependency is real: the factories below may read
    // `Dimensions` while they build, and those reads must not outlive a size
    // change.
    void windowWidth;
    void windowHeight;
    return {
      styles: getStyles?.({
        colors: classicalColors,
        colors2024,
        classicalColors,
        isLight,
        safeAreaInsets,
        windowWidth,
        windowHeight,
        language,
      }) as T extends void ? void : ReturnType<T['getStyles']>,
    };
  }, [
    colors2024,
    classicalColors,
    getStyles,
    isLight,
    safeAreaInsets,
    windowHeight,
    language,
    windowWidth,
  ]);

  const reanimatedStyles = React.useMemo(() => {
    type Fns = T['getReanimatedStyles'] & object;
    return Object.entries(getReanimatedStyles || {}).reduce(
      (acc, [key, workletFn]) => {
        if (!isWorkletFunction(workletFn)) {
          throw new Error(`reanimatedStyles.${key} is not a worklet function`);
        }
        // @ts-expect-error
        acc[key] = () => {
          'worklet';
          return workletFn({
            colors2024,
            isLight,
            safeAreaInsets: svsLayout.insets,
            winLayout: svsLayout.winLayout,
            scrLayout: svsLayout.screenLayout,
          });
        };
        return acc;
      },
      {} as { [P in keyof Fns]: () => ReturnType<Fns[P] & object> },
    );
  }, [colors2024, isLight, getReanimatedStyles]);

  return {
    ...cs,
    reanimatedStyles,
    colors: classicalColors,
    classicalColors,
    colors2024,
    appThemeMode,
    isLight,
    windowWidth,
    windowHeight,
    language,
  };
}

export function getTheme2024<
  T extends ReturnType<typeof createGetStyles2024>,
>(opts?: { getStyle?: T; isLight?: boolean }) {
  const appThemeMode = getBinaryMode();
  const safeAreaInsets = svsLayout.insets.value;
  const { width: windowWidth, height: windowHeight } =
    getDimensionsSnapshot('window');
  const language = getAppLanguage();
  const { getStyle: makeStyles = DefaultMakeStyles2024 } = opts || {};
  const getStyles = makeStyles.getStyles || DefaultMakeStyles2024.getStyles;

  const classicalColors = ThemeColors[appThemeMode] as AppColorsVariants;
  const colors2024 = ThemeColors2024[appThemeMode] as AppColors2024Variants;

  const isLight =
    typeof opts?.isLight === 'boolean'
      ? opts?.isLight
      : appThemeMode === 'light';

  const styles = getStyles?.({
    colors: classicalColors,
    colors2024,
    classicalColors,
    isLight,
    safeAreaInsets,
    windowWidth,
    windowHeight,
    language,
  }) as T extends void ? void : ReturnType<T['getStyles']>;

  return {
    ...styles,
    colors: classicalColors,
    classicalColors,
    colors2024,
    appThemeMode,
    isLight,
    windowWidth,
    windowHeight,
    language,
  };
}
