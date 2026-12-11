import { useThemeTurbo } from '@/hooks/theme';
import { createGetStylesTurbo } from '@/utils/styles';
import React, { useMemo } from 'react';
import { View } from 'react-native';
import AutoLockView from '@/components/AutoLockView';
import { Button, ButtonProps } from '../Button';
import { useTranslation } from 'react-i18next';
import { Text } from '@/components/Typography';

export const AddressHightDesc: React.FC<{
  address: string;
  nextButtonProps?: ButtonProps;
}> = ({ address, nextButtonProps }) => {
  const { styles } = useThemeTurbo({ getStyle: getStyles });
  const { t } = useTranslation();
  const addressSplit = useMemo(() => {
    if (!address) {
      return [];
    }
    const prefix = address.slice(0, 8);
    const middle = address.slice(8, -6);
    const suffix = address.slice(-6);

    return [prefix, middle, suffix];
  }, [address]);
  return (
    <AutoLockView as="BottomSheetView" style={styles.container}>
      <Text style={[styles.title]}>{t('page.sendToken.addressDetail')}</Text>
      <View style={[styles.addressContainer]}>
        <View style={[styles.bubble]}>
          <Text style={styles.qrCardAddress}>
            <Text style={styles.highlightAddrPart}>{addressSplit[0]}</Text>
            {addressSplit[1]}
            <Text style={styles.highlightAddrPart}>{addressSplit[2]}</Text>
          </Text>
        </View>
      </View>
      {nextButtonProps && (
        <Button containerStyle={styles.button} {...nextButtonProps} />
      )}
    </AutoLockView>
  );
};
const getStyles = createGetStylesTurbo(({ colorsTurbo }) => ({
  container: {
    paddingHorizontal: 20,
    height: '100%',
    position: 'relative',
    display: 'flex',
    alignItems: 'center',
  },
  title: {
    fontSize: 20,
    lineHeight: 24,
    fontWeight: '800',
    fontFamily: 'SF Pro Rounded',
    color: colorsTurbo['neutral-title-1'],
    textAlign: 'center',
  },
  addressContainer: {
    marginTop: 21,
    width: '100%',
  },
  bubble: {
    borderRadius: 12,
    borderCurve: 'continuous',
    backgroundColor: colorsTurbo['neutral-bg-4'],
    paddingHorizontal: 42,
    paddingVertical: 9,
  },
  qrCardAddress: {
    width: '100%',
    fontSize: 16,
    lineHeight: 22,
    fontWeight: '500',
    fontFamily: 'SF Pro Rounded',
    color: colorsTurbo['neutral-secondary'],
    textAlign: 'center',
  },
  highlightAddrPart: {
    color: colorsTurbo['neutral-body'],
    fontWeight: '700',
    fontSize: 16,
    lineHeight: 22,
    textAlign: 'center',
    fontFamily: 'SF Pro Rounded',
  },
  button: {
    position: 'absolute',
    bottom: 48,
    width: '100%',
  },
}));
