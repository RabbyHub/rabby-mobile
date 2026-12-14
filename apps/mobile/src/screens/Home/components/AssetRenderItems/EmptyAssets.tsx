import RcIconEmptyNft from '@/assets2024/singleHome/empty-nft.svg';
import RcIconEmptyNftDark from '@/assets2024/singleHome/empty-nft-dark.svg';
import IconEmptyDefi from '@/assets2024/singleHome/empty-defi.png';
import IconEmptyDefiDark from '@/assets2024/singleHome/empty-defi-dark.png';
import RcIconEmptyToken from '@/assets2024/singleHome/empty-token.svg';
import RcIconEmptyTokenDark from '@/assets2024/singleHome/empty-token-dark.svg';
import { useThemeTurbo } from '@/hooks/theme';
import { createGetStylesTurbo } from '@/utils/styles';
import React, { useMemo } from 'react';
import { View, ViewProps, Image } from 'react-native';
import { Text } from '@/components/Typography';

export const EmptyAssets = ({
  style,
  desc = '',
  type = 'empty-assets',
}: {
  style?: ViewProps['style'];
  desc?: string | null;
  type?: 'empty-assets' | 'empty-defi' | 'empty-nft';
}) => {
  const { styles, isLight } = useThemeTurbo({ getStyle });
  const icon = useMemo(() => {
    switch (type) {
      case 'empty-defi':
        return (
          <Image
            source={isLight ? IconEmptyDefi : IconEmptyDefiDark}
            width={160}
            height={120}
            style={{
              width: 163,
              height: 126,
            }}
          />
        );
      case 'empty-nft':
        return isLight ? <RcIconEmptyNft /> : <RcIconEmptyNftDark />;
      case 'empty-assets':
      default:
        return isLight ? <RcIconEmptyToken /> : <RcIconEmptyTokenDark />;
    }
  }, [type, isLight]);
  return (
    <View style={[styles.container, style]}>
      <View style={styles.empty}>
        {icon}
        <Text style={styles.title}>{desc}</Text>
      </View>
    </View>
  );
};

const getStyle = createGetStylesTurbo(({ colors, colorsTurbo, isLight }) => ({
  container: {
    height: 195,
    flexDirection: 'column',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'transparent',
    //backgroundColor: isLight
    //  ? colorsTurbo['neutral-bg-1']
    //  : colorsTurbo['neutral-bg-2'],
    //borderRadius: 16,
    marginHorizontal: 16,
  },
  empty: {
    flexDirection: 'column',
    justifyContent: 'center',
    gap: 21,
    alignItems: 'center',
  },
  title: {
    color: colorsTurbo['neutral-info'],
    fontFamily: 'SF Pro Rounded',
    fontSize: 16,
    lineHeight: 20,
    fontWeight: '400',
  },
}));
