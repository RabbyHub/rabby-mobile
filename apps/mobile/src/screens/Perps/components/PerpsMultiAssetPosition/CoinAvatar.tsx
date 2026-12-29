import React, { useMemo } from 'react';
import { View } from 'react-native';
import { SvgUri } from 'react-native-svg';

import { AssetAvatar } from '@/components';

// AssetAvatar deliberately won't render remote svg (virtual-list constraint);
// these surfaces aren't virtualized, so render the svg fallback locally.
export const CoinAvatar = ({ logo, size }: { logo: string; size: number }) => {
  const svgStyle = useMemo(
    () => ({
      width: size,
      height: size,
      borderRadius: size / 2,
      borderCurve: 'continuous' as const,
      overflow: 'hidden' as const,
    }),
    [size],
  );
  if (!/\.svg(\?|$)/i.test(logo)) {
    return <AssetAvatar logo={logo} size={size} />;
  }
  return (
    <View style={svgStyle}>
      <SvgUri
        uri={logo}
        width={size}
        height={size}
        fallback={<AssetAvatar logo="" size={size} />}
      />
    </View>
  );
};
