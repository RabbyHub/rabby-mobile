import { IS_IOS } from '@/core/native/utils';
import { useTheme2024 } from '@/hooks/theme';
import { createGetStyles2024 } from '@/utils/styles';
import React from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';
import { BackupIcon } from './BackupIcon';

const getStyles = createGetStyles2024(
  ({ colors2024, classicalColors: colors }) => ({
    root: {
      alignItems: 'center',
      height: 320,
      paddingTop: 52,
    },
  }),
);

interface Props {}

export const BackupSuccessScreen: React.FC<Props> = () => {
  const { styles } = useTheme2024({ getStyle: getStyles });
  const { t } = useTranslation();
  const description = IS_IOS
    ? t('page.newAddress.seedPhrase.backupSuccessICloud')
    : t('page.newAddress.seedPhrase.backupSuccessGDrive');

  return (
    <View style={styles.root}>
      <BackupIcon status="success" isGray description={description} />
    </View>
  );
};
