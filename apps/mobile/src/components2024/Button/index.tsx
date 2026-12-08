// https://github.com/react-native-elements/react-native-elements/blob/9e26230cdfb90f22b26dc8b7362ef5ac5d5a9f81/packages/base/src/Button/Button.tsx
import React, { useCallback, useMemo, ReactNode } from 'react';
import {
  ActivityIndicator,
  ActivityIndicatorProps,
  Platform,
  StyleProp,
  StyleSheet,
  TextStyle,
  TouchableNativeFeedback,
  TouchableNativeFeedbackProps,
  View,
  ViewStyle,
  TouchableOpacityProps,
  TouchableOpacity,
} from 'react-native';

import { useThemeTurbo } from '@/hooks/theme';
import { Text } from '@/components/Text';
import { BOTTOM_BUTTON_TEXT_LINE_HEIGHT } from '@/constant/layout';
import { renderText } from '@/utils/renderNode';
import { createGetStylesTurbo } from '@/utils/styles';
import { CircleSpinnerCC } from '../CircleSpinner/CircleSpinnerCC';

export type ButtonProps = Omit<
  TouchableOpacityProps &
    TouchableNativeFeedbackProps & {
      height?: number;
      title?:
        | string
        | ((ctx: { titleStyle?: TextStyle }) => ReactNode)
        | React.ReactElement<{}>;
      titleStyle?: StyleProp<TextStyle>;
      buttonStyle?: StyleProp<ViewStyle> | StyleProp<ViewStyle>[];
      type?:
        | 'primary'
        | 'plain'
        | 'ghost'
        | 'success'
        | 'danger'
        | 'warning'
        | 'hyperliquid'
        | 'hyperliquid-light'
        | 'aave';
      loading?: boolean;
      loadingStyle?: StyleProp<ViewStyle>;
      loadingProps?: ActivityIndicatorProps;
      containerStyle?: StyleProp<ViewStyle>;
      TouchableComponent?:
        | React.FC<React.ComponentProps<typeof TouchableOpacity>>
        | typeof TouchableNativeFeedback;
      ViewComponent?: typeof React.Component;
      disabled?: boolean;
      disabledTitleStyle?: StyleProp<TextStyle>;
      noShadow?: boolean;
      icon?: ReactNode | ((ctx: { titleStyle?: TextStyle }) => ReactNode);
      iconRight?: ReactNode | ((ctx: { titleStyle?: TextStyle }) => ReactNode);
      showTextOnLoading?: boolean;
      loadingType?: 'indicator' | 'circle';
      splitAndroidCJKTitle?: boolean;
    },
  'children'
>;

const SHORT_CJK_TITLE_RE =
  /^[\u3040-\u30ff\u3400-\u4dbf\u4e00-\u9fff\uf900-\ufaff\uac00-\ud7af]{1,4}$/;

function shouldSplitAndroidCJKTitle(
  textNode: ReactNode,
  enabled: boolean,
): textNode is string {
  return (
    enabled &&
    Platform.OS === 'android' &&
    typeof textNode === 'string' &&
    SHORT_CJK_TITLE_RE.test(textNode)
  );
}

export const Button = ({
  height = undefined,
  title = '',
  titleStyle: passedTitleStyle,
  TouchableComponent = TouchableOpacity,
  containerStyle,
  onPress = () => console.log('Please attach a method to this component'),
  buttonStyle,
  type = 'primary',
  loading = false,
  loadingStyle,
  loadingProps: passedLoadingProps,
  loadingType = 'indicator',
  noShadow = false,
  disabled = false,
  showTextOnLoading = false,
  disabledTitleStyle,
  icon,
  iconRight,
  splitAndroidCJKTitle = false,
  ViewComponent = View,
  ...rest
}: ButtonProps) => {
  // const isLight = useGetBinaryMode() === 'light';
  const { styles, colorsTurbo, isLight } = useThemeTurbo({ getStyle });
  const { currentColor, bgColor } = useMemo(() => {
    const colorMap = {
      primary: {
        bg: colorsTurbo['brand-default'],
        currentColor: colorsTurbo['neutral-InvertHighlight'],
      },
      plain: {
        bg: colorsTurbo['neutral-bg-5'],
        currentColor: disabled
          ? colorsTurbo['neutral-info']
          : colorsTurbo['neutral-title-1'],
      },
      ghost: {
        bg: colorsTurbo['neutral-bg-1'],
        currentColor: disabled
          ? colorsTurbo['brand-disable']
          : colorsTurbo['brand-default'],
      },
      success: {
        bg: colorsTurbo['green-default'],
        currentColor: colorsTurbo['neutral-InvertHighlight'],
      },
      danger: {
        bg: colorsTurbo['red-default'],
        currentColor: colorsTurbo['neutral-InvertHighlight'],
      },
      warning: {
        bg: colorsTurbo['orange-default'],
        currentColor: colorsTurbo['neutral-InvertHighlight'],
      },
      hyperliquid: {
        bg: '#50D2C1',
        currentColor: 'rgba(25, 41, 69, 1)',
      },
      'hyperliquid-light': {
        bg: 'rgba(80, 210, 193, 0.12)',
        currentColor: isLight ? colorsTurbo['neutral-title-1'] : '#50D2C1',
      },
      aave: {
        bg: isLight ? '#131416' : '#fff',
        currentColor: colorsTurbo['neutral-contrast'],
      },
    };
    return {
      currentColor:
        colorMap[type].currentColor || colorsTurbo['neutral-InvertHighlight'],
      bgColor: colorMap[type].bg || colorsTurbo['blue-default'],
    };
  }, [colorsTurbo, disabled, isLight, type]);

  const handleOnPress = useCallback(
    (evt: any) => {
      if (!loading && !disabled) {
        onPress(evt);
      }
    },
    [disabled, loading, onPress],
  );

  // Refactor to Pressable
  const TouchableComponentInternal =
    TouchableComponent ||
    Platform.select({
      // android: linearGradientProps ? TouchableOpacity : TouchableNativeFeedback,
      // default: TouchableOpacity,????
      android: TouchableNativeFeedback,
      // default: TouchableOpacity,
    });

  const titleStyle: StyleProp<TextStyle> = useMemo(() => {
    return StyleSheet.flatten([
      { color: currentColor },
      styles.title,
      // 行高不要等于按钮高度，否则行盒撑满按钮，alignItems 无法再把字形居中。
      // iOS 用略高于字号的行高。Android 不设行高，避免 SF Pro Rounded 裁切中文。
      // 调用方 titleStyle 里的 lineHeight 仍然优先。
      typeof height === 'number' &&
        (Platform.OS === 'android'
          ? {
              includeFontPadding: false,
              textAlignVertical: 'center' as const,
              paddingVertical: 0,
            }
          : {
              lineHeight: BOTTOM_BUTTON_TEXT_LINE_HEIGHT,
              paddingVertical: 0,
            }),
      passedTitleStyle,
      disabled && disabledTitleStyle,
    ]);
  }, [
    currentColor,
    styles.title,
    height,
    passedTitleStyle,
    disabled,
    disabledTitleStyle,
  ]);

  const styleWithHeight = useMemo(
    () => typeof height === 'number' && { height },
    [height],
  );
  const treatAsDisabled = disabled || loading;
  const innerStyle = useMemo(() => {
    return StyleSheet.flatten([
      styles.button,
      styleWithHeight,
      {
        backgroundColor: bgColor,
        borderColor:
          type === 'ghost' ? colorsTurbo['brand-default'] : 'transparent',
        borderWidth: 1,
      },
      type === 'primary' && !noShadow && styles.shadowButton,
      treatAsDisabled &&
        (type === 'ghost'
          ? {
              borderColor: colorsTurbo['brand-disable'],
            }
          : type === 'plain'
          ? {
              backgroundColor: colorsTurbo['neutral-bg-5'],
            }
          : type === 'hyperliquid'
          ? {
              backgroundColor: 'rgba(80, 210, 193, 0.5)',
            }
          : type === 'aave'
          ? {
              backgroundColor: isLight
                ? 'rgba(19, 20, 22, 0.5)'
                : 'rgba(255, 255, 255, 0.5)',
            }
          : {
              backgroundColor: colorsTurbo['brand-disable'],
            }),
      buttonStyle,
    ]);
  }, [
    isLight,
    treatAsDisabled,
    styles.button,
    styleWithHeight,
    styles.shadowButton,
    bgColor,
    type,
    colorsTurbo,
    buttonStyle,
    noShadow,
  ]);

  const loadingProps: ActivityIndicatorProps = {
    color: currentColor,
    size: 'small',
    ...passedLoadingProps,
  };

  const accessibilityState = {
    disabled: !!disabled,
    busy: !!loading,
  };

  const textNode = useMemo(() => {
    if (typeof title === 'function') {
      return title({ titleStyle });
    }
    return title;
  }, [title, titleStyle]);

  const iconNode = useMemo(() => {
    const i = icon || iconRight;
    if (typeof i === 'function') {
      return i({ titleStyle });
    }
    return i;
  }, [icon, iconRight, titleStyle]);

  const splitCJKTitle = shouldSplitAndroidCJKTitle(
    textNode,
    splitAndroidCJKTitle,
  )
    ? textNode
    : undefined;
  const titleNode = useMemo(() => {
    if (!textNode) {
      return null;
    }

    if (splitCJKTitle) {
      return (
        <View style={styles.cjkTitleRow}>
          {Array.from(splitCJKTitle).map((char, index) => (
            <Text key={`${char}-${index}`} style={titleStyle}>
              {char}
            </Text>
          ))}
        </View>
      );
    }

    return renderText(textNode, {
      style: titleStyle,
    });
  }, [splitCJKTitle, styles.cjkTitleRow, textNode, titleStyle]);

  return (
    <View
      style={StyleSheet.flatten([
        styles.container,
        containerStyle,
        styleWithHeight,
      ])}
      testID="RABBY_BUTTON_WRAPPER">
      <TouchableComponentInternal
        onPress={handleOnPress}
        delayPressIn={0}
        activeOpacity={treatAsDisabled ? 1 : 0.3}
        accessibilityRole="button"
        accessibilityState={accessibilityState}
        {...rest}
        accessibilityLabel={rest.accessibilityLabel ?? splitCJKTitle}
        style={StyleSheet.flatten([rest.style, styleWithHeight])}>
        <ViewComponent style={innerStyle}>
          {/* Activity Indicator on loading */}
          {loading && (
            <>
              {loadingType === 'indicator' ? (
                <ActivityIndicator
                  style={StyleSheet.flatten([styles.loading, loadingStyle])}
                  color={loadingProps.color}
                  size={loadingProps.size}
                  {...loadingProps}
                />
              ) : (
                <CircleSpinnerCC size={24} style={loadingStyle} />
              )}
              {!!showTextOnLoading && !!titleNode && titleNode}
            </>
          )}
          {!loading && (
            <>
              {iconNode && !iconRight && (
                <View style={StyleSheet.flatten([styles.iconContainer])}>
                  {iconNode}
                </View>
              )}
              {/* Title for Button */}
              {!!titleNode && titleNode}
              {iconNode && iconRight && (
                <View style={StyleSheet.flatten([styles.iconContainer])}>
                  {iconNode}
                </View>
              )}
            </>
          )}
        </ViewComponent>
      </TouchableComponentInternal>
    </View>
  );
};

const getStyle = createGetStylesTurbo(ctx => ({
  container: {
    position: 'relative',
    display: 'flex',
    gap: 8,
  },
  button: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 0,
    width: '100%',
    borderRadius: 12,
    borderCurve: 'continuous',
    height: 56,
  },
  shadowButton: {
    shadowColor: ctx.colorsTurbo['brand-default'],
    shadowOffset: { width: 0, height: 8 },
    shadowRadius: 24,
    shadowOpacity: 0.1,
    // elevation: 4,
  },
  title: {
    fontSize: 18,
    textAlign: 'center',
    fontFamily: 'SF Pro Rounded',
    fontWeight: '700',
  },
  cjkTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconContainer: {
    marginHorizontal: 8,
  },
  loading: {
    marginVertical: 2,
  },
}));

Button.displayName = 'Button';
