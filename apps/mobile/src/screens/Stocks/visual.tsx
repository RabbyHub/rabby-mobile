import React from 'react';
import { View, type DimensionValue } from 'react-native';
import { Text } from '@/components/Typography';
import { RoundedFontStyles } from '@/core/utils/fonts';
import { useThemeTurbo } from '@/hooks/theme';
import type { AppColorsTurboVariants } from '@/constant/theme';
import Pre from '@/assets2024/icons/stocks/pre.svg';
import Regular from '@/assets2024/icons/stocks/regular.svg';
import Post from '@/assets2024/icons/stocks/post.svg';
import Overnight from '@/assets2024/icons/stocks/overnight.svg';
import OvernightHeader from '@/assets2024/icons/stocks/overnight-header.svg';
import Closed from '@/assets2024/icons/stocks/closed.svg';
import type { Session } from './types';

export function StockText({
  size = 14,
  height = 18,
  weight = 'regular',
  color,
  style,
  ...props
}: React.ComponentProps<typeof Text> & {
  size?: number;
  height?: number;
  weight?: 'regular' | 'medium' | 'bold' | 'heavy';
  color?: string;
}) {
  const { colorsTurbo } = useThemeTurbo();
  return (
    <Text
      {...props}
      style={[
        RoundedFontStyles[weight],
        {
          fontSize: size,
          lineHeight: height,
          color: color ?? colorsTurbo['neutral-title-1'],
        },
        style,
      ]}
    />
  );
}
export const sessionColor = {
  pre: 'orange-default',
  regular: 'green-default',
  post: 'market-post',
  overnight: 'blue-default',
  closed: 'neutral-line',
} as const;
const icons = {
  pre: Pre,
  regular: Regular,
  post: Post,
  overnight: Overnight,
  closed: Closed,
};
export function SessionIcon({
  session,
  size = 16,
}: {
  session: Session;
  size?: number;
}) {
  const { colorsTurbo } = useThemeTurbo();
  const Icon =
    session === 'overnight' && size === 24 ? OvernightHeader : icons[session];
  return (
    <Icon
      width={size}
      height={session === 'pre' || session === 'post' ? (size * 11) / 14 : size}
      color={colorsTurbo[sessionColor[session]]}
    />
  );
}
export function changeColor(
  colors: AppColorsTurboVariants,
  value?: number | null,
) {
  return value == null || value === 0
    ? colors['neutral-secondary']
    : value > 0
    ? colors['green-default']
    : colors['trading-down'];
}

export function StockPlaceholder({
  width,
  height,
  testID,
}: {
  width: DimensionValue;
  height: number;
  testID?: string;
}) {
  const { colorsTurbo: c } = useThemeTurbo();
  return (
    <View
      testID={testID}
      style={{
        width,
        height,
        borderRadius: 4,
        backgroundColor: c['neutral-bg-5'],
      }}
    />
  );
}
