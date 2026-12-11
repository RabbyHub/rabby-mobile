import React from 'react';
import { View, StyleSheet } from 'react-native';

import { IconDefaultNFT } from '@/assets/icons/nft';
import { MEDIA_TYPE, Media } from '@/components/Media';
import { useTheme2024 } from '@/hooks/theme';
import { createGetStyles2024 } from '@/utils/styles';

export default function NFTAvatar<T extends React.ComponentType<any>>({
  style,
  size = 28,
  ViewComponent = View,
  nftImageUrl,
  ...props
}: RNViewProps & {
  size?: number;
  nftImageUrl?: string;
  ViewComponent?: T;
} & React.ComponentProps<T>) {
  const { styles } = useTheme2024({ getStyle: getStyle });

  nftImageUrl = nftImageUrl || '';
  const placeholder = <IconDefaultNFT width="100%" height="100%" />;

  return (
    <ViewComponent
      {...props}
      style={StyleSheet.flatten([
        styles.imagesView,
        { width: size, height: size },
        style,
      ])}>
      <Media
        failedPlaceholder={placeholder}
        loadingPlaceholder={placeholder}
        type={MEDIA_TYPE.IMAGE_URL}
        src={nftImageUrl}
        thumbnail={nftImageUrl}
        mediaStyle={styles.images}
        style={styles.images}
      />
    </ViewComponent>
  );
}

const getStyle = createGetStyles2024(
  ({ colors2024, classicalColors: colors }) => {
    return {
      imagesView: {
        borderRadius: 4,
        borderCurve: 'continuous',
        justifyContent: 'center',
        alignItems: 'center',
        position: 'relative',
        margin: 5,
        // ...makeDebugBorder('blue'),
      },
      images: {
        width: '100%',
        height: '100%',
        borderRadius: 4,
        borderCurve: 'continuous',
      },
    };
  },
);
