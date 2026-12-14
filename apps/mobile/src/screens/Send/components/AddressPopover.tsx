import React, { useMemo } from 'react';
import { StyleProp, View, ViewStyle } from 'react-native';

import { Text } from '@/components';
import { useThemeTurbo } from '@/hooks/theme';
import { createGetStylesTurbo } from '@/utils/styles';

interface IProps {
  address: string;
  style?: StyleProp<ViewStyle>;
  loading?: boolean;
}
const AddressPopover = ({ address, style, loading }: IProps) => {
  const { styles } = useThemeTurbo({ getStyle: getStyles });
  const addressSplit = useMemo(() => {
    if (!address) {
      return [];
    }
    const prefix = address.slice(0, 8);
    const middle = address.slice(8, -6);
    const suffix = address.slice(-6);

    return [prefix, middle, suffix];
  }, [address]);

  if (loading) {
    return (
      <View style={[styles.container, style]}>
        <View style={[styles.loadingBubble]} />
        <View style={[styles.arrow]} />
      </View>
    );
  }
  return (
    <View style={[styles.container, style]}>
      <View style={[styles.bubble]}>
        <Text style={styles.qrCardAddress}>
          <Text style={styles.highlightAddrPart}>{addressSplit[0]}</Text>
          {addressSplit[1]}
          <Text style={styles.highlightAddrPart}>{addressSplit[2]}</Text>
        </Text>
      </View>
      <View style={[styles.arrow]} />
    </View>
  );
};

export default AddressPopover;

const getStyles = createGetStylesTurbo(({ colorsTurbo }) => ({
  container: {
    position: 'relative',
    alignSelf: 'flex-start',
    marginBottom: 10,
    width: '100%',
  },
  bubble: {
    borderRadius: 12,
    borderCurve: 'continuous',
    backgroundColor: colorsTurbo['neutral-bg-4'],
    paddingHorizontal: 15.5,
    paddingVertical: 15,
    elevation: 5,
  },
  qrCardAddress: {
    width: '100%',
    fontSize: 16,
    lineHeight: 20,
    fontWeight: '500',
    fontFamily: 'SF Pro Rounded',
    color: colorsTurbo['neutral-secondary'],
    textAlign: 'center',
  },
  highlightAddrPart: {
    color: colorsTurbo['neutral-foot'],
    fontWeight: '700',
    fontSize: 16,
    lineHeight: 20,
    textAlign: 'center',
    fontFamily: 'SF Pro Rounded',
  },
  arrow: {
    position: 'absolute',
    left: '20%',
    bottom: -6,
    width: 12,
    height: 12,
    borderWidth: 1,
    borderColor: colorsTurbo['neutral-bg-4'],
    transform: [{ rotate: '45deg' }],
    borderBottomWidth: 0,
    borderRightWidth: 0,
    backgroundColor: colorsTurbo['neutral-bg-4'],
    borderRadius: 0,
  },
  loadingBubble: {
    borderRadius: 12,
    borderCurve: 'continuous',
    backgroundColor: colorsTurbo['neutral-bg-4'],
    paddingHorizontal: 15.5,
    paddingVertical: 15,
    elevation: 5,
    height: 70,
  },
}));
