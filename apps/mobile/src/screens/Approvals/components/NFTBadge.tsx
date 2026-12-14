import React from 'react';
import { useTheme2024 } from '@/hooks/theme';

import { createGetStyles2024 } from '@/utils/styles';

import { NFTBadgeType } from '../utils';
import { Text } from '@/components/Typography';

export default function ApprovalNFTBadge({
  style,
  type,
}: RNViewProps & {
  type: NFTBadgeType;
}) {
  const { styles } = useTheme2024({ getStyle: getNFTBadgeStyle });

  return (
    <Text
      style={[styles.nftTypeBadge, style]}
      ellipsizeMode="tail"
      numberOfLines={1}>
      {type === 'nft' ? 'NFT' : 'Collection'}
    </Text>
  );
}

const getNFTBadgeStyle = createGetStyles2024(
  ({ colors2024, classicalColors: colors }) => {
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
        color: colors2024['neutral-foot'],
      },
    };
  },
);
