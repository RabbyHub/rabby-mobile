import RcIconEmpty from '@/assets/icons/dapp/dapp-history-empty.svg';
import RcIconEmptyDark from '@/assets/icons/dapp/dapp-history-empty-dark.svg';
import { useThemeTurbo } from '@/hooks/theme';
import { createGetStylesTurbo } from '@/utils/styles';
import React from 'react';
import { View } from 'react-native';
import { TouchableOpacity } from 'react-native-gesture-handler';
import { Text } from '@/components/Typography';

interface Props {
  onLinkPress?(): void;
}

export const DappSearchEmpty: React.FC<Props> = ({ onLinkPress }) => {
  const { styles, isLight } = useThemeTurbo({ getStyle });

  return (
    <View style={styles.empty}>
      {isLight ? <RcIconEmpty /> : <RcIconEmptyDark />}
      <View style={styles.emptyContent}>
        <Text style={styles.emptyText}>No Results Found</Text>
        <TouchableOpacity onPress={onLinkPress}>
          <Text style={styles.emptyLink}>Try Enter a url directly</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
};

const getStyle = createGetStylesTurbo(({ colorsTurbo }) => ({
  empty: {
    paddingTop: 140,
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 21,
  },
  emptyContent: {
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
  },
  emptyText: {
    fontSize: 16,
    lineHeight: 20,
    fontFamily: 'SF Pro Rounded',
    color: colorsTurbo['neutral-info'],
    textAlign: 'center',
  },
  emptyLink: {
    fontSize: 16,
    lineHeight: 20,
    fontFamily: 'SF Pro Rounded',
    color: colorsTurbo['brand-default'],
    fontWeight: '700',
    textAlign: 'center',
  },
}));
