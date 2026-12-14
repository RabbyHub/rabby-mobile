import React, { useMemo } from 'react';
import { useTranslation } from 'react-i18next';

import { useThemeStylesOld } from '@/hooks/theme';
import { createGetStylesOld } from '@/utils/styles';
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
  const { styles } = useThemeStylesOld(getStyles);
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

const getStyles = createGetStylesOld(colors => {
  return {
    clickable: {
      // textDecorationLine: 'underline',
    },
  };
});
