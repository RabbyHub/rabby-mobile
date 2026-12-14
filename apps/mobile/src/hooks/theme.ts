import React, { useMemo } from 'react';
import {
  ColorSchemeName,
  Appearance,
  useColorScheme,
  useWindowDimensions,
  Platform,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { getDimensionsSnapshot } from '@/core/dimensions';

import {
  ThemeColorsOld,
  ThemeColorsTurbo,
  AppColorsOldVariants,
  AppThemeScheme,
  AppColorSchemes,
  AppColorsTurboVariants,
} from '@/constant/theme';
import {
  appJsonStore,
  MMKVStorageStrategy,
  zustandByMMKV,
} from '@/core/storage/mmkv';
import { createGetStylesOld, createGetStylesTurbo } from '@/utils/styles';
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
function coerceBinaryTheme(
  appTheme: AppThemeScheme,
  rnColorScheme: ColorSchemeName = 'light',
): Exclude<ColorSchemeName, null | void> {
  if (SHOULD_SUPPORT_DARK_MODE) {
    return appTheme === 'system'
      ? rnColorScheme || 'light'
      : coerceFinalThemeValue(appTheme, 'light');
  }

  return FORCE_THEME;
}

function appThemeToColorScheme(appTheme: AppThemeScheme): ColorSchemeName {
  return appTheme === 'system'
    ? null
    : appTheme === 'dark'
    ? appTheme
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

  return coerceBinaryTheme(appTheme, colorScheme);
}

export function useGetBinaryMode() {
  const appTheme = themeModeStore(s => s.appTheme);
  const colorScheme = useColorScheme();

  return coerceBinaryTheme(appTheme, colorScheme);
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
    () => coerceBinaryTheme(appTheme, colorScheme),
    [appTheme, colorScheme],
  );

  React.useEffect(() => {
    if (!options?.isAppTop) {
      return;
    }

    return applyAppThemeToAppearance(appTheme);
  }, [options?.isAppTop, appTheme]);

  const { setMode: rneui_setMode } = useThemeMode();

  const setRneuiMode = useMemoizedFn(rneui_setMode);
  React.useEffect(() => {
    if (!options?.isAppTop) {
      return;
    }

    setRneuiMode(binaryTheme === 'dark' ? 'dark' : 'light');
  }, [options?.isAppTop, setRneuiMode, binaryTheme]);

  React.useEffect(() => {
    if (!options?.isAppTop) {
      return;
    }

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

export const useThemeColorsOld = (): AppColorsOldVariants => {
  const binaryTheme = useGetBinaryMode();

  return ThemeColorsOld[binaryTheme];
};

export function useThemeStylesOld<
  T extends ReturnType<typeof createGetStylesOld>,
>(_getStyle: T, opts?: { isLight?: boolean }) {
  const appThemeMode = useGetBinaryMode();
  const colors = ThemeColorsOld[appThemeMode] as AppColorsOldVariants;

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
  getColorsTurbo,
};

export function getColorsTurbo(
  appThemeMode: ReturnType<typeof getBinaryMode> = getBinaryMode(),
) {
  const classicalColors = ThemeColorsOld[appThemeMode] as AppColorsOldVariants;
  const colorsTurbo = ThemeColorsTurbo[appThemeMode] as AppColorsTurboVariants;

  return {
    isLight: appThemeMode !== 'dark',
    classicalColors,
    colors: classicalColors,
    colorsTurbo,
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

function emptyGetStylesTurbo() {
  return createGetStylesTurbo();
}
const DefaultMakeStylesTurbo = emptyGetStylesTurbo();
export function useThemeTurbo<
  T extends ReturnType<typeof createGetStylesTurbo>,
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
  const { getStyle: makeStyles = DefaultMakeStylesTurbo } = opts || {};
  const getStyles = useMemoizedFn(
    makeStyles.getStyles || DefaultMakeStylesTurbo.getStyles,
  );
  const getReanimatedStyles =
    makeStyles.getReanimatedStyles ||
    DefaultMakeStylesTurbo.getReanimatedStyles;

  const classicalColors = ThemeColorsOld[appThemeMode] as AppColorsOldVariants;
  const colorsTurbo = ThemeColorsTurbo[appThemeMode] as AppColorsTurboVariants;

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
        colorsTurbo,
        classicalColors,
        isLight,
        safeAreaInsets,
        windowWidth,
        windowHeight,
        language,
      }) as T extends void ? void : ReturnType<T['getStyles']>,
    };
  }, [
    colorsTurbo,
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
            colorsTurbo,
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
  }, [colorsTurbo, isLight, getReanimatedStyles]);

  return {
    ...cs,
    reanimatedStyles,
    colors: classicalColors,
    classicalColors,
    colorsTurbo,
    appThemeMode,
    isLight,
    windowWidth,
    windowHeight,
    language,
  };
}

export function getThemeTurbo<
  T extends ReturnType<typeof createGetStylesTurbo>,
>(opts?: { getStyle?: T; isLight?: boolean }) {
  const appThemeMode = getBinaryMode();
  const safeAreaInsets = svsLayout.insets.value;
  const { width: windowWidth, height: windowHeight } =
    getDimensionsSnapshot('window');
  const language = getAppLanguage();
  const { getStyle: makeStyles = DefaultMakeStylesTurbo } = opts || {};
  const getStyles = makeStyles.getStyles || DefaultMakeStylesTurbo.getStyles;

  const classicalColors = ThemeColorsOld[appThemeMode] as AppColorsOldVariants;
  const colorsTurbo = ThemeColorsTurbo[appThemeMode] as AppColorsTurboVariants;

  const isLight =
    typeof opts?.isLight === 'boolean'
      ? opts?.isLight
      : appThemeMode === 'light';

  const styles = getStyles?.({
    colors: classicalColors,
    colorsTurbo,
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
    colorsTurbo,
    appThemeMode,
    isLight,
    windowWidth,
    windowHeight,
    language,
  };
}
