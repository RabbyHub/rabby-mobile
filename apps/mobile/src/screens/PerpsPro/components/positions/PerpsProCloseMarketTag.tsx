import { Text } from '@/components/Typography';
import { useThemeTurbo } from '@/hooks/theme';
import { createGetStylesTurbo } from '@/utils/styles';
import React from 'react';
import { View } from 'react-native';

import { resolvePerpsProCloseMarketSourceTag } from '../../model/positionAction';
import {
  getPerpsProMetadataTagContainerStyle,
  getPerpsProMetadataTagTextStyle,
} from '../common/perpsProSemanticTagStyles';

export const PerpsProCloseMarketTag: React.FC<{
  sourceTag: string | null | undefined;
}> = React.memo(({ sourceTag }) => {
  const { styles } = useThemeTurbo({ getStyle });
  const label = resolvePerpsProCloseMarketSourceTag(sourceTag);

  if (!label) {
    return null;
  }

  return (
    <View style={styles.tag} testID="perps-pro-close-market-tag">
      <Text style={styles.text}>{label}</Text>
    </View>
  );
});

PerpsProCloseMarketTag.displayName = 'PerpsProCloseMarketTag';

const getStyle = createGetStylesTurbo(({ colorsTurbo }) => ({
  tag: getPerpsProMetadataTagContainerStyle(colorsTurbo),
  text: getPerpsProMetadataTagTextStyle(colorsTurbo),
}));
