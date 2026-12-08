import { makeTxPageBackgroundColors } from '@/constant/layout';
import { getThemeTurbo, useThemeTurbo } from '@/hooks/theme';
import React from 'react';
import { View } from 'react-native';
import LinearGradient, {
  LinearGradientProps,
} from 'react-native-linear-gradient';

export type LinearGradientContainerProps = {
  type?:
    | 'linear'
    | 'bg0'
    | 'bg1'
    | 'bg2'
    | 'classical:bg2'
    | 'linear-bg2'
    | 'tx-page';
  inBottomSheet?: boolean;
} & Omit<LinearGradientProps, 'colors'>;

function makeTxPageColors({
  isLight,
  colorsTurbo,
}: Parameters<typeof makeTxPageBackgroundColors>[0]) {
  const bg = makeTxPageBackgroundColors({ isLight, colorsTurbo });

  return bg;
}

export function resolveBgColorByType(
  type: NonNullable<LinearGradientContainerProps['type']>,
  theme: Pick<
    ReturnType<typeof useThemeTurbo>,
    'isLight' | 'colors' | 'colorsTurbo'
  > = getThemeTurbo(),
) {
  const { isLight, colors, colorsTurbo } = theme;
  switch (type) {
    case 'bg1':
      return colorsTurbo['neutral-bg-1'];
    case 'bg2':
      return colorsTurbo['neutral-bg-2'];
    case 'classical:bg2':
      return colors['neutral-bg-2'];
    case 'linear-bg2':
      return colorsTurbo['neutral-bg-1'];
    case 'tx-page':
      return makeTxPageColors({ isLight, colorsTurbo });
    case 'bg0':
      return colorsTurbo['neutral-bg-0'];
    default:
      return colorsTurbo['neutral-bg-2'];
  }
}

export const LinearGradientContainer: React.FC<
  LinearGradientContainerProps
> = ({ type, inBottomSheet, ...props }) => {
  const theme2024 = useThemeTurbo();
  const { colorsTurbo } = theme2024;

  if (type === 'linear') {
    if (inBottomSheet) {
      return (
        <View {...props}>
          <LinearGradient
            colors={[colorsTurbo['neutral-bg-1'], colorsTurbo['neutral-bg-3']]}
            // eslint-disable-next-line react-native/no-inline-styles
            style={{
              position: 'absolute',
              top: 0,
              left: 0,
              right: 0,
              bottom: 0,
            }}
          />
          {props.children}
        </View>
      );
    }
    return (
      <LinearGradient
        colors={[colorsTurbo['neutral-bg-1'], colorsTurbo['neutral-bg-3']]}
        {...props}
      />
    );
  }

  return (
    <View
      {...props}
      style={[
        props.style,
        {
          backgroundColor: resolveBgColorByType(type!, theme2024),
        },
      ]}
    />
  );
};
