import React from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { SvgProps, Rect, Path } from 'react-native-svg';
import RcIconOverview from '@/assets2024/icons/home/bottomBar/overview-cc.svg';

export { default as RcIconBackCC } from './back-cc.svg';
export { default as RcIconBack1CC } from './back-1-cc.svg';
export { default as RcIconForwardCC } from './forward-cc.svg';
export { default as RcIconRefreshCC } from './refresh-cc.svg';
export { default as RcIconMoreCC } from './more-cc.svg';
export { default as RcIconMore1CC } from './more-1-cc.svg';
export { default as RcIconClose1CC } from './close-1-cc.svg';
export { default as RcIconCloseHeaderCC } from './close-header-cc.svg';
export { default as RcIconHistoryCC } from './history-cc.svg';
export { default as RcIconTabsCC } from './tabs-cc.svg';
export { default as RcIconArrowTopLeftCC } from './arrow-top-left-cc.svg';
export { default as RcIconHomeCC } from './home-cc.svg';
export { default as RcIconStarCC } from './star-cc.svg';

export const RcIconAddPlusCircle = ({
  backgroundColor,
  borderColor,
  ...rest
}: SvgProps & {
  backgroundColor?: string;
  borderColor?: string;
}) => (
  <Svg
    width={44}
    height={44}
    viewBox="0 0 44 44"
    fill="none"
    // xmlns="http://www.w3.org/2000/svg"
    {...rest}>
    <Rect x={1} y={1} width={42} height={42} rx={21} fill={backgroundColor} />
    <Rect
      x={1}
      y={1}
      width={42}
      height={42}
      rx={21}
      stroke={borderColor}
      strokeWidth={2}
    />
    <Path
      d="M13.5 22H30"
      stroke="currentColor"
      strokeWidth={3}
      strokeLinecap="round"
    />
    <Path
      d="M21.75 30.25V13.75"
      stroke="currentColor"
      strokeWidth={3}
      strokeLinecap="round"
    />
  </Svg>
);

export const ReactIconHome = ({
  width = 44,
  height = 44,
  color,
  backgroundColor,
  style,
}: SvgProps & {
  backgroundColor?: string;
}) => {
  const numericWidth = typeof width === 'number' ? width : 44;
  const numericHeight = typeof height === 'number' ? height : 44;
  const minSize = Math.min(numericWidth, numericHeight);
  const iconSize = Math.round((minSize * 28) / 44);

  return (
    <View
      style={[
        styles.homeContainer,
        {
          width: numericWidth,
          height: numericHeight,
          borderRadius: minSize / 2,
          backgroundColor,
        },
        style,
      ]}>
      <RcIconOverview width={iconSize} height={iconSize} color={color} />
    </View>
  );
};

const styles = StyleSheet.create({
  homeContainer: {
    alignItems: 'center',
    justifyContent: 'center',
  },
});
