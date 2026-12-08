import RcIconEmpty from '@/assets/icons/dapp/dapp-history-empty.svg';
import RcIconEmptyDark from '@/assets/icons/dapp/dapp-history-empty-dark.svg';
import { useThemeTurbo } from '@/hooks/theme';
import { createGetStylesTurbo } from '@/utils/styles';
import React from 'react';
import { View } from 'react-native';
import { Text } from '@/components/Typography';

export const DappHistorySectionEmpty = () => {
  const { styles, isLight } = useThemeTurbo({ getStyle });

  return (
    <View style={styles.empty}>
      {isLight ? (
        <RcIconEmpty style={styles.emptyIcon} />
      ) : (
        <RcIconEmptyDark style={styles.emptyIcon} />
      )}
      <Text style={styles.emptyText}>No history in the past 30 days</Text>
    </View>
  );
};

const getStyle = createGetStylesTurbo(({ colorsTurbo }) => ({
  empty: {
    borderRadius: 20,
    borderCurve: 'continuous',
    backgroundColor: colorsTurbo['neutral-bg-1'],
    borderStyle: 'solid',
    borderColor: colorsTurbo['neutral-line'],
    borderWidth: 1,
    paddingVertical: 20,

    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    gap: 6,

    marginHorizontal: 4,
  },
  emptyIcon: {
    width: 163,
    height: 126,
  },
  emptyText: {
    fontSize: 16,
    lineHeight: 20,
    fontFamily: 'SF Pro Rounded',
    color: colorsTurbo['neutral-info'],
    textAlign: 'center',
  },
}));
