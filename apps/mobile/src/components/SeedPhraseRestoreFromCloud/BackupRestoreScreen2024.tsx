import { useTheme2024 } from '@/hooks/theme';
import { createGetStyles2024 } from '@/utils/styles';
import React from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';
import { BackupIcon } from '@/components/SeedPhraseBackupToCloud2024/BackupIcon';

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

export const BackupRestoreScreen: React.FC<Props> = () => {
  const { styles } = useTheme2024({ getStyle: getStyles });
  const { t } = useTranslation();
  const description = t(
    'page.newAddress.seedPhrase.backupRestoreDownloadTitle',
  );

  return (
    <View style={styles.root}>
      <BackupIcon
        status="downloading"
        isGray
        description={description}
        isDown={true}
      />
    </View>
  );
};
