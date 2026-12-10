import { DefaultToken } from '@/components/AssetAvatar';
import { safeParseURL } from '@rabby-wallet/base-utils/dist/isomorphic/url';
import React, { useCallback, useMemo, useState } from 'react';
import { type StyleProp, View, type ViewStyle } from 'react-native';
import FastImage from 'react-native-fast-image';

type PerpsProMarketLogoProps = {
  isLight: boolean;
  logoUrl?: string;
  fallbackLogoUrls?: readonly string[];
  marketKey: string;
  size: number;
  style?: StyleProp<ViewStyle>;
};

function isRemoteImageUrl(uri: string) {
  return /^https?:\/\//i.test(uri) && !!safeParseURL(uri)?.hostname;
}

function MarketLogoImage({
  isLight,
  logoUrl = '',
  fallbackLogoUrls,
  size,
}: Omit<PerpsProMarketLogoProps, 'marketKey' | 'style'>) {
  const candidates = useMemo(() => {
    const urls = fallbackLogoUrls
      ? [logoUrl, ...fallbackLogoUrls]
          .map(url => url.trim())
          .filter(isRemoteImageUrl)
      : [logoUrl];
    return urls.filter(
      url => url && !/^https?:\/\/.*\.svg(?:[?#]|$)/i.test(url),
    );
  }, [logoUrl, fallbackLogoUrls]);
  const [failedUrls, setFailedUrls] = useState<readonly string[]>([]);
  const uri = candidates.find(url => !failedUrls.includes(url));
  const imageStyle = useMemo(
    () => ({
      borderRadius: size / 2,
      borderCurve: 'continuous' as const,
      height: size,
      width: size,
    }),
    [size],
  );
  const source = useMemo(() => ({ uri }), [uri]);
  const handleError = useCallback(() => {
    if (uri) {
      setFailedUrls(previous =>
        previous.includes(uri) ? previous : [...previous, uri],
      );
    }
  }, [uri]);

  return uri ? (
    <FastImage
      key={uri}
      onError={handleError}
      source={source}
      style={imageStyle}
      testID="perps-pro-market-logo-image"
    />
  ) : (
    <DefaultToken isLight={isLight} size={size} style={imageStyle} />
  );
}

export const PerpsProMarketLogo = React.memo(function PerpsProMarketLogo({
  marketKey,
  size,
  style,
  ...props
}: PerpsProMarketLogoProps) {
  return (
    <View
      accessible={false}
      style={[{ height: size, width: size }, style]}
      testID="perps-pro-market-logo">
      <MarketLogoImage key={marketKey} size={size} {...props} />
    </View>
  );
});

PerpsProMarketLogo.displayName = 'PerpsProMarketLogo';
