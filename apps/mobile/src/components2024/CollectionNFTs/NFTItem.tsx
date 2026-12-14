import { IconDefaultNFT } from '@/assets/icons/nft';
import { Text } from '@/components';
import { CustomTouchableOpacity } from '@/components/CustomTouchableOpacity';
import { MEDIA_TYPE, Media } from '@/components/Media';
import { useThemeTurbo } from '@/hooks/theme';
import { abbreviateNumber } from '@/utils/math';
import React, { useMemo } from 'react';
import { StyleSheet, View } from 'react-native';
import { getDimensionsSnapshot } from '@/core/dimensions';
import { NFTItem } from '@rabby-wallet/rabby-api/dist/types';
import { createGetStylesTurbo } from '@/utils/styles';

type ItemProps = {
  item: NFTItem;
  onPress: () => void;
};
export const Item = ({ item, onPress }: ItemProps) => {
  const { styles } = useThemeTurbo({ getStyle });
  const width = getDimensionsSnapshot('window').width;
  const detailWidth = (width - 88) / 3;

  const numberDisplay = useMemo(() => {
    let v = abbreviateNumber(item.amount || 0);
    if (v?.endsWith('T')) {
      let tmp = v.slice(0, -1);
      if (Number(tmp) > 999) {
        v += '+';
      }
    }
    return v;
  }, [item.amount]);

  return (
    <CustomTouchableOpacity
      style={StyleSheet.flatten([
        styles.imagesView,
        {
          width: detailWidth,
          height: detailWidth,
        },
      ])}
      onPress={onPress}>
      <Media
        failedPlaceholder={<IconDefaultNFT width="100%" height="100%" />}
        type={item?.content_type || MEDIA_TYPE.IMAGE_URL}
        src={item?.content}
        thumbnail={item?.content}
        mediaStyle={styles.images}
        style={styles.images}
        playIconSize={36}
      />
      {item?.amount > 1 ? (
        <View style={styles.corner}>
          <Text style={styles.cornerNumber}>{numberDisplay}</Text>
        </View>
      ) : null}
    </CustomTouchableOpacity>
  );
};
const getStyle = createGetStylesTurbo(({ colorsTurbo }) => ({
  imagesView: {
    borderRadius: 4,
    borderCurve: 'continuous',
    justifyContent: 'center',
    alignItems: 'center',
    position: 'relative',
    // margin: 5,
    // ...makeDebugBorder('blue'),
  },
  images: {
    width: '100%',
    height: '100%',
    borderRadius: 4,
    borderCurve: 'continuous',
  },
  corner: {
    backgroundColor: colorsTurbo['neutral-black'],
    position: 'absolute',
    right: 4,
    top: 4,
    paddingHorizontal: 4,
    paddingVertical: 1,
    borderRadius: 3,
    borderCurve: 'continuous',
    alignItems: 'center',
    opacity: 0.8,
  },
  cornerNumber: {
    color: colorsTurbo['neutral-title-2'],
    fontSize: 12,
    fontWeight: '400',
    fontFamily: 'SF Pro Rounded',
    lineHeight: 14,
  },
}));
