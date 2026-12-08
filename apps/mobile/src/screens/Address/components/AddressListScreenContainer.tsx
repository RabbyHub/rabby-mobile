import React, { useEffect } from 'react';
import { useAccounts } from '@/hooks/account';
import { useThemeTurbo } from '@/hooks/theme';
import { useNavigation } from '@react-navigation/core';
import { RootStackParamsList } from '@/navigation-type';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { redirectToAddAddressEntry } from '@/utils/navigation';
import { createGetStylesTurbo } from '@/utils/styles';
import NormalScreenContainer2024 from '@/components2024/ScreenContainer/NormalScreenContainer';

export type CurrentAddressProps = NativeStackScreenProps<
  RootStackParamsList,
  'StackAddress'
>;

export const AddressListScreenContainer: React.FC<any> = ({
  children,
  style,
}) => {
  const { accounts } = useAccounts();
  const { styles } = useThemeTurbo({ getStyle });

  const navigation = useNavigation<CurrentAddressProps['navigation']>();

  useEffect(() => {
    if (!accounts?.length) {
      redirectToAddAddressEntry({ action: 'classical:resetTo' });
    }
  }, [accounts, navigation]);

  return (
    <NormalScreenContainer2024 overwriteStyle={[styles.root, style]}>
      {children}
      {/* <LinearGradient
        pointerEvents="none"
        colors={[
          colord(colorsTurbo['neutral-bg-3']).alpha(0.3).toHex(),
          colorsTurbo['neutral-bg-1'],
        ]}
        style={styles.footerShadow}
      /> */}
    </NormalScreenContainer2024>
  );
};

const getStyle = createGetStylesTurbo(({ colorsTurbo }) => ({
  root: {
    position: 'relative',
  },
  buttonTitleText: {
    fontSize: 17,
    fontWeight: '700',
    fontFamily: 'SF Pro Rounded',
    color: colorsTurbo['brand-default'],
  },
  footer: {
    alignItems: 'center',
  },
  footerShadow: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    alignItems: 'center',
    height: 122,
  },
  button: {
    width: 200,
    margin: 'auto',
    backgroundColor: colorsTurbo['neutral-bg-3'],
  },
  buttonWrapper: {
    position: 'absolute',
    zIndex: 1,
    bottom: 56,
    width: 200,
    left: '50%',
    marginLeft: -100,
  },
}));
