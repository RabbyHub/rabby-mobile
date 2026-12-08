import React, { useCallback } from 'react';
import { Pressable } from 'react-native';
import Clipboard from '@react-native-clipboard/clipboard';
import { trigger } from 'react-native-haptic-feedback';

import { toastCopyAddressSuccess } from '@/components/AddressViewer/CopyAddress';
import { useThemeTurbo } from '@/hooks/theme';
import { createGetStylesTurbo } from '@/utils/styles';
import { shortEllipsisAddress } from '@/utils/address';

import RcIconCopy from '@/assets2024/singleHome/copy.svg';
import { Text } from '@/components/Typography';

interface IProps {
  address: string;
}
const AddressView = ({ address }: IProps) => {
  const { styles } = useThemeTurbo({ getStyle: getStyles });

  const handleCopyAddress = useCallback(
    evt => {
      evt.stopPropagation();
      if (!address) {
        return;
      }
      trigger('impactLight', {
        enableVibrateFallback: true,
        ignoreAndroidSystemSettings: false,
      });
      Clipboard.setString(address);
      toastCopyAddressSuccess(address);
    },
    [address],
  );

  return (
    <Pressable style={styles.container} onPress={handleCopyAddress}>
      <Text style={styles.addressItem} ellipsizeMode="tail" numberOfLines={1}>
        {address ? shortEllipsisAddress(address, 4) : '-'}
      </Text>
      <RcIconCopy width={10} height={10} style={styles.copy} />
    </Pressable>
  );
};

export default AddressView;

const getStyles = createGetStylesTurbo(({ colorsTurbo }) => ({
  container: {
    position: 'relative',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
    justifyContent: 'flex-end',
  },
  addressItem: {
    fontSize: 12,
    fontWeight: '500',
    color: colorsTurbo['neutral-secondary'],
    fontFamily: 'SF Pro Rounded',
  },
  copy: {
    width: 10,
    height: 10,
  },
}));
