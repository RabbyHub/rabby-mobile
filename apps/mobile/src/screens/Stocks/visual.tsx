import React from 'react';
import { View, type DimensionValue } from 'react-native';
import { Text } from '@/components/Typography';
import { RoundedFontStyles } from '@/core/utils/fonts';
import { useTheme2024 } from '@/hooks/theme';
import type { AppColors2024Variants } from '@/constant/theme';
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
  const { colors2024 } = useTheme2024();
  return (
    <Text
      {...props}
      style={[
        RoundedFontStyles[weight],
        {
          fontSize: size,
          lineHeight: height,
          color: color ?? colors2024['neutral-title-1'],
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
  const { colors2024 } = useTheme2024();
  const Icon =
    session === 'overnight' && size === 24 ? OvernightHeader : icons[session];
  return (
    <Icon
      width={size}
      height={session === 'pre' || session === 'post' ? (size * 11) / 14 : size}
      color={colors2024[sessionColor[session]]}
    />
  );
}
export function changeColor(
  colors: AppColors2024Variants,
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
  const { colors2024: c } = useTheme2024();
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
