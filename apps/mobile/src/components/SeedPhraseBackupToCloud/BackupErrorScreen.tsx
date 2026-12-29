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
  }),
);

interface Props {
  onConfirm: () => void;
  errorMessage?: string;
}

export const BackupErrorScreen: React.FC<Props> = ({
  onConfirm,
  errorMessage,
}) => {
  const { styles } = useTheme2024({ getStyle: getStyles });
  const { t } = useTranslation();

  return (
    <FooterButtonScreenContainer
      buttonText={t('page.newAddress.seedPhrase.backupFailedButton')}
      onPressButton={onConfirm}
      style={styles.root}>
      <BackupIcon
        status="error"
        isGray
        description={
          errorMessage || t('page.newAddress.seedPhrase.backupFailedTitle')
        }
      />
    </FooterButtonScreenContainer>
  );
};
