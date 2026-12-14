import React from 'react';
import { useThemeStylesOld } from '@/hooks/theme';

import { createGetStylesOld } from '@/utils/styles';

import { NFTBadgeType } from '../utils';
import { Text } from '@/components/Typography';

export default function ApprovalNFTBadge({
  style,
  type,
}: RNViewProps & {
  type: NFTBadgeType;
}) {
  const { styles } = useThemeStylesOld(getNFTBadgeStyle);

  return (
    <Text
      style={[styles.nftTypeBadge, style]}
      ellipsizeMode="tail"
      numberOfLines={1}>
      {type === 'nft' ? 'NFT' : 'Collection'}
    </Text>
  );
}

const getNFTBadgeStyle = createGetStylesOld(colors => {
  return {
    nftTypeBadge: {
      borderRadius: 2,
      borderCurve: 'continuous',
      borderStyle: 'solid',
      borderColor: colors['neutral-line'],
      borderWidth: 0.5,
      paddingVertical: 1,
      paddingHorizontal: 4,
      fontSize: 12,
      fontWeight: '400',
      color: colors['neutral-foot'],
    },
  };
});
