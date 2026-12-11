import React from 'react';
import { View } from 'react-native';
import { useThemeTurbo } from '@/hooks/theme';
import { createGetStylesTurbo } from '@/utils/styles';
import { useTranslation } from 'react-i18next';
import { AccountSwitcher } from '@/components/AccountSwitcher/InScreenSwitch';
import { AccountSwitcherScene } from '@/components/AccountSwitcher/hooks';
import { Text } from '@/components/Typography';

function FromAddressControl2024({
  style,
  disableSwitch,
}: React.PropsWithChildren<
  RNViewProps & { disableSwitch?: boolean; forScene?: AccountSwitcherScene }
>) {
  const { styles } = useThemeTurbo({ getStyle });

  const { t } = useTranslation();

  return (
    <View style={[styles.control, style]}>
      <View style={styles.titleContainer}>
        <Text style={styles.sectionTitle}>{t('page.sendToken.From')}</Text>
      </View>
      <AccountSwitcher forScene={'SendNFT'} disableSwitch={disableSwitch} />
    </View>
  );
}

export default React.memo(FromAddressControl2024);

const getStyle = createGetStylesTurbo(({ colorsTurbo }) => {
  return {
    control: {
      width: '100%',
      gap: 12,
    },

    titleContainer: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
    },

    sectionTitle: {
      color: colorsTurbo['neutral-title-1'],
      fontSize: 17,
      fontWeight: '700',
      fontFamily: 'SF Pro Rounded',
    },
  };
});
