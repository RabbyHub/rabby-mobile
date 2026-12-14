import { useThemeStylesOld } from '@/hooks/theme';
import { createGetStylesOld } from '@/utils/styles';
import React from 'react';
import { useTranslation } from 'react-i18next';
import { FooterButtonScreenContainer } from '../ScreenContainer/FooterButtonScreenContainer';
import { BackupIcon } from './BackupIcon';

const getStyles = createGetStylesOld(colors => ({
  root: {
    height: 328,
    paddingTop: 52,
    backgroundColor: colors['neutral-bg-1'],
  },
}));

interface Props {
  onConfirm: () => void;
  errorMessage?: string;
}

export const BackupErrorScreen: React.FC<Props> = ({
  onConfirm,
  errorMessage,
}) => {
  const { styles } = useThemeStylesOld(getStyles);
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
