import React, { useMemo } from 'react';

import { getTokenIcon } from '@/utils/tokenIcon';
import { AssetAvatar } from '@/components/AssetAvatar';
import { CHAINS_ENUM } from '@/types/chain';
import { useFindChain } from '@/hooks/useFindChain';
import { createGetStylesTurbo } from '@/utils/styles';
import { useThemeTurbo } from '@/hooks/theme';

const TokenIcon = ({
  tokenSymbol,
  chain,
  size = 46,
  chainSize,
}: {
  tokenSymbol: string;
  chain?: string;
  size?: number;
  chainSize?: number;
}) => {
  const tokenLogoUrl = useMemo(() => getTokenIcon(tokenSymbol), [tokenSymbol]);
  const chainInfo = useFindChain({
    enum: chain || CHAINS_ENUM.ETH,
  });
  const { styles } = useThemeTurbo({ getStyle: getStyles });

  return (
    <AssetAvatar
      logo={tokenLogoUrl}
      size={size}
      chain={chainInfo?.serverId}
      chainIconPosition="br"
      chainSize={chainSize}
      innerChainStyle={
        chainSize && chainSize > 0 ? styles.innerChainStyle : undefined
      }
    />
  );
};
const getStyles = createGetStylesTurbo(({ colorsTurbo }) => ({
  innerChainStyle: {
    borderWidth: 1,
    borderColor: colorsTurbo['neutral-bg-1'],
  },
}));

export default TokenIcon;
