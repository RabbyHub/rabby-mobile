import { useTheme2024 } from '@/hooks/theme';
import { createGetStyles2024 } from '@/utils/styles';
import React from 'react';
import { useTranslation } from 'react-i18next';
import { FooterButtonScreenContainer } from '../ScreenContainer/FooterButtonScreenContainer';
import { BackupIcon } from './BackupIcon';

const getStyles = createGetStyles2024(
  ({ colors2024, classicalColors: colors }) => ({
    root: {
      height: 328,
      paddingTop: 52,
      backgroundColor: colors['neutral-bg-1'],
    },
    description: {
      color: colors2024['neutral-title-1'],
    },
  }),
);

interface Props {
  onConfirm: () => void;
}

export const BackupNotAvailableScreen: React.FC<Props> = ({ onConfirm }) => {
  const { styles } = useTheme2024({ getStyle: getStyles });
  const { t } = useTranslation();

  return (
    <FooterButtonScreenContainer
      buttonText={t('global.ok')}
      onPressButton={onConfirm}
      style={styles.root}
      disableColumnInset>
      <BackupIcon
        status="error"
        isGray
        description={t(
          'page.newAddress.seedPhrase.backupErrorCloudNotAvailable',
        )}
        descriptionStyle={styles.description}
      />
    </FooterButtonScreenContainer>
  );
};
