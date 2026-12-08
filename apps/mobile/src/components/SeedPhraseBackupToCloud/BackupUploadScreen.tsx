import { IS_IOS } from '@/core/native/utils';
import { useThemeStylesOld } from '@/hooks/theme';
import { createGetStylesOld } from '@/utils/styles';
import React from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';
import { BackupIcon } from './BackupIcon';

const getStyles = createGetStylesOld(colors => ({
  root: {
    alignItems: 'center',
    height: 320,
    paddingTop: 52,
  },
}));

interface Props {}

export const BackupUploadScreen: React.FC<Props> = () => {
  const { styles } = useThemeStylesOld(getStyles);
  const { t } = useTranslation();
  const description = IS_IOS
    ? t('page.newAddress.seedPhrase.backupUploadToICloud')
    : t('page.newAddress.seedPhrase.backupUploadToGDrive');

  return (
    <View style={styles.root}>
      <BackupIcon status="uploading" isGray description={description} />
    </View>
  );
};
