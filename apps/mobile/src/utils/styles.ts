import { AppColorsOldVariants, AppColorsTurboVariants } from '@/constant/theme';
import { FontNames, getRoundedFontStyle } from '@/core/utils/fonts';
import { getDimensionsSnapshot } from '@/core/dimensions';
import {
  ImageStyle,
  ScaledSize,
  StyleSheet,
  TextStyle,
  ViewStyle,
} from 'react-native';
import { SharedValue } from 'react-native-reanimated';
import { EdgeInsets } from 'react-native-safe-area-context';
type StyleType = ViewStyle | TextStyle | ImageStyle;
type NamedStyles<T> = { [P in keyof T]: StyleType };

type CreateStylesOldOptions = {
  isLight: boolean;
  /**
   * @description safe area inset value
   */
  safeAreaInsets: EdgeInsets;
};
export const createGetStylesOld =
  <T extends NamedStyles<any>>(
    styles: (colors: AppColorsOldVariants, ctx?: CreateStylesOldOptions) => T,
  ) =>
  (colors: AppColorsOldVariants, ctx?: CreateStylesOldOptions) =>
    StyleSheet.create(mutateStyles(styles(colors, ctx)));

type CreateStylesTurboOptions = {
  isLight?: boolean;
  /**
   * @description same as classicalColors
   */
  classicalColors: AppColorsOldVariants;
  /**
   * @description same as classicalColors
   */
  colors: AppColorsOldVariants;
  /**
   * @description same as colors
   */
  colorsTurbo: AppColorsTurboVariants;
  /**
   * @description safe area inset value
   */
  safeAreaInsets: EdgeInsets;
  /**
   * Live window size in dp.
   *
   * Filled by `useThemeTurbo` / `getThemeTurbo`; direct `getStyles(ctx)` callers
   * (tests, one-off builders) may omit them and get a `Dimensions` snapshot.
   */
  windowWidth?: number;
  windowHeight?: number;
  /**
   * Resolved app language (e.g. `en-US`).
   *
   * Filled by `useThemeTurbo` / `getThemeTurbo`; omitted values stay undefined
   * for direct callers so a factory can fall back to its own default.
   */
  language?: string;
};
type CreateStylesTurboWithReanimatedOptions = Pick<
  CreateStylesTurboOptions,
  'isLight' | 'colorsTurbo'
> & {
  safeAreaInsets: SharedValue<EdgeInsets>;
  winLayout: SharedValue<ScaledSize>;
  scrLayout: SharedValue<ScaledSize>;
};

function emptyGetStylesTurbo() {
  return {
    getStyles: (_ctx: CreateStylesTurboOptions) => StyleSheet.create({}),
    getReanimatedStyles: {} as Record<
      string,
      (ctx: CreateStylesTurboWithReanimatedOptions) => StyleType
    >,
  };
}

const DefaultGetStyles = emptyGetStylesTurbo().getStyles;

export function createGetStylesTurbo<T extends NamedStyles<any>>(
  styles?: (ctx: CreateStylesTurboOptions) => T,
): {
  getStyles: (ctx: CreateStylesTurboOptions) => T;
  getReanimatedStyles: Record<
    string,
    (ctx: CreateStylesTurboWithReanimatedOptions) => StyleType
  >;
};
export function createGetStylesTurbo<
  R extends NamedStyles<any>,
  T extends NamedStyles<any>,
>(
  input: {
    reanimatedStyles?: {
      [P in keyof R]: (ctx: CreateStylesTurboWithReanimatedOptions) => R[P];
    };
    styles?: T;
  },
  styles: (ctx: CreateStylesTurboOptions) => T,
): {
  getStyles: (ctx: CreateStylesTurboOptions) => T;
  getReanimatedStyles: {
    [P in keyof R]: (ctx: CreateStylesTurboWithReanimatedOptions) => R[P];
  };
};
export function createGetStylesTurbo(...args: any[]) {
  let styles: (ctx: CreateStylesTurboOptions) => NamedStyles<any> = args[0];
  let input:
    | {
        reanimatedStyles?: {
          [P in keyof any]: (
            ctx: CreateStylesTurboWithReanimatedOptions,
          ) => any;
        };
        styles?: (ctx: CreateStylesTurboOptions) => NamedStyles<any>;
      }
    | undefined;
  if (args.length === 2) {
    input = args[0];
    styles = args[1];
  }

  const stylesFn = input?.styles || styles || DefaultGetStyles;

  const getStyles = (ctx: CreateStylesTurboOptions) => {
    // Keep direct callers working: fill the layout snapshot while leaving an
    // explicitly supplied value untouched.
    const { width, height } = getDimensionsSnapshot('window');
    const withLayout: CreateStylesTurboOptions = {
      ...ctx,
      windowWidth: ctx.windowWidth ?? width,
      windowHeight: ctx.windowHeight ?? height,
    };
    return StyleSheet.create(mutateStyles(stylesFn(withLayout)));
  };
  const reanimatedStyles = input?.reanimatedStyles || {};

  return {
    getStyles,
    getReanimatedStyles: reanimatedStyles,
  };
}

type TriAngleConf = {
  dir?: 'up' | 'down' | 'left' | 'right';
  size?: number;
  color?: string;
  backgroundColor?: string;
};
export function makeTriangleStyle(
  conf: TriAngleConf['dir'] | TriAngleConf = {},
): ViewStyle {
  conf = typeof conf === 'string' ? { dir: conf } : conf;

  const {
    dir = 'up',
    size = 6,
    color = 'blue',
    backgroundColor = 'transparent',
  } = conf || {};

  const retStyle: ViewStyle = {
    width: 0,
    height: 0,
    borderStyle: 'solid',
    borderWidth: size,
    borderLeftColor: backgroundColor,
    borderTopColor: backgroundColor,
    borderBottomColor: backgroundColor,
    borderRightColor: backgroundColor,
  };

  switch (dir) {
    default:
    case 'up': {
      retStyle.borderBottomColor = color;
      break;
    }
    case 'down': {
      retStyle.borderTopColor = color;
      break;
    }
    case 'left': {
      retStyle.borderRightColor = color;
      break;
    }
    case 'right': {
      retStyle.borderLeftColor = color;
      break;
    }
  }

  return retStyle;
}

export function makeDevOnlyStyle<T extends any = ViewStyle>(input: T): T | {} {
  'worklet';
  if (!__DEV__) {
    return {};
  }

  return input;
}

export function makeDebugBorder(color = 'blue'): ViewStyle {
  'worklet';
  return makeDevOnlyStyle({
    borderWidth: 1,
    borderColor: color,
  });
}

export function makeProdBorder(color = 'blue'): ViewStyle {
  return {
    borderWidth: 1,
    borderColor: color,
  };
}

export function mutateStyles<T extends NamedStyles<any>>(input: T): T {
  try {
    input = JSON.parse(JSON.stringify(input));
    // if (IS_IOS) return input;
    Object.keys(input).forEach(key => {
      const debugKey = '__DEBUG_FONT_STYLE__';
      const style = input[key] as Record<string, any>;
      const debugSymbol = style?.[debugKey];
      delete style[debugKey];

      const tInput = input[key] as TextStyle;
      if (!tInput?.fontFamily) {
        return;
      }

      const lcFontFamily = tInput?.fontFamily?.toLowerCase();
      const fontWeight = tInput?.fontWeight;

      let shouldDevLog = false;
      if (lcFontFamily && debugSymbol && __DEV__) {
        shouldDevLog = true;
        // console.debug('mutateStyles', input);
        console.debug(`[mutateStyles] ${key} fontFamily:`, tInput.fontFamily);
      }

      // like sf pro rounded
      if (lcFontFamily && /^sf(.?)pro(.?)rounded$/i.test(lcFontFamily)) {
        Object.assign(tInput, getRoundedFontStyle(fontWeight));
      } else if (lcFontFamily && /^sf(.?)pro$/i.test(lcFontFamily)) {
        tInput.fontFamily = FontNames.sf_pro;
      }

      if (__DEV__ && shouldDevLog) {
        console.debug(
          `[mutateStyles] fontFamily mutated ${key}::fontFamily:`,
          tInput.fontFamily,
        );
      }
    });
  } catch (error) {
    if (__DEV__) {
      console.error('[mutateStyles] error', error);
    }
  }

  return input;
}
