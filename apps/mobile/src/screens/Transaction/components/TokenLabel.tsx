import React, { useMemo } from 'react';
import { useTranslation } from 'react-i18next';

import { useTheme2024 } from '@/hooks/theme';
import { createGetStyles2024 } from '@/utils/styles';
import { getTokenSymbol } from '@/utils/token';
import { NFTItem, TokenItem } from '@rabby-wallet/rabby-api/dist/types';
import { KeyringAccountWithAlias } from '@/hooks/account';
import { ellipsisOverflowedText } from '@/utils/text';
import { Text } from '@/components/Typography';

export default function TokenLabel({
  token,
  isNft,
  style,
}: RNViewProps & {
  isMyOwn?: boolean;
  disableClickToken?: boolean;
  isForMultipleAddress?: boolean;
  address?: KeyringAccountWithAlias;
} & (
    | {
        token: TokenItem;
        isNft?: false;
      }
    | {
        token: NFTItem;
        isNft: true;
      }
  )) {
  const { styles } = useTheme2024({ getStyle: getStyles });
  const { t } = useTranslation();

  const symbolName = useMemo(() => {
    const symbol = isNft ? '' : getTokenSymbol(token);

    return isNft
      ? t('page.singleHome.sectionHeader.Nft')
      : getTokenSymbol(token);
  }, [t, isNft, token]);

  return (
    <Text style={style} numberOfLines={1} ellipsizeMode="tail">
      {ellipsisOverflowedText(symbolName, 6)}
    </Text>
  );
}

const getStyles = createGetStyles2024(
  ({ colors2024, classicalColors: colors }) => {
    return {
      clickable: {
        // textDecorationLine: 'underline',
      },
    };
  },
);
