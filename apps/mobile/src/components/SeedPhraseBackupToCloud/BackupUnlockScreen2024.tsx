import { APP_TEST_PWD } from '@/constant';
import { keyringServiceApi } from '@/core/serviceApi/keyring';
import { useThemeTurbo } from '@/hooks/theme';
import React from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';
import { BackupIcon } from '@/components/SeedPhraseBackupToCloud2024/BackupIcon';
import { NextInput } from '@/components2024/Form/Input';
import { createGetStylesTurbo } from '@/utils/styles';
import { FooterButtonGroup } from '@/components2024/FooterButtonGroup';
import { Text } from '@/components/Typography';

const getStyle = createGetStylesTurbo(colors => ({
  title: {
    color: colors.colorsTurbo['neutral-title-1'],
    fontSize: 20,
    lineHeight: 24,
    fontWeight: '700',
    fontFamily: 'SF Pro Rounded',
    marginTop: 25,
  },
  root: {
    alignItems: 'center',
  },
  description: {
    color: colors.colorsTurbo['neutral-secondary'],
    fontSize: 14,
    lineHeight: 22,
    textAlign: 'center',
    marginTop: 17,
  },
  input: {
    marginTop: 23,
  },
  container: {
    backgroundColor: colors.colorsTurbo['neutral-bg-1'],
    paddingTop: 24,
    height: '100%',
    paddingHorizontal: 20,
    display: 'flex',
    justifyContent: 'space-between',
  },
  errorText: {
    color: colors['red-default'],
    marginTop: 12,
    fontSize: 14,
    minHeight: 20,
    marginBottom: 30,
  },
  inputWrapper: {
    width: '100%',
  },
  btns: {
    padding: 0,
    marginTop: 20,
    paddingBottom: 56,
  },
}));

interface Props {
  onConfirm: (password: string) => void;
  description?: string;
  title?: string;
  onCancel?: () => void;
  ignoreValidation?: boolean;
  isError?: boolean;
  onClearError?: () => void;
}

export const BackupUnlockScreen: React.FC<Props> = ({
  onConfirm,
  description,
  title,
  onCancel,
  ignoreValidation,
  isError,
  onClearError,
}) => {
  const [password, setPassword] = React.useState<string>(APP_TEST_PWD);
  const { styles, colorsTurbo } = useThemeTurbo({ getStyle });
  const [error, setError] = React.useState<string>();
  const { t } = useTranslation();
  const [loading, setLoading] = React.useState(false);

  const handleConfirm = React.useCallback(async () => {
    if (!password) {
      return;
    }
    if (password.length < 8) {
      setError(t('page.newAddress.seedPhrase.passwordMinTip'));
      return;
    }

    setLoading(true);
    try {
      if (!ignoreValidation) {
        await keyringServiceApi.verifyPassword(password);
      }
      onConfirm(password);
    } catch (e) {
      setError(t('page.unlock.password.error'));
    } finally {
      setLoading(false);
    }
  }, [ignoreValidation, onConfirm, password, t]);

  React.useEffect(() => {
    if (isError) {
      setError(t('page.unlock.password.error'));
    }
  }, [isError, t]);

  return (
    <View style={styles.container}>
      <View style={styles.root}>
        <BackupIcon status="unlock" isGray isDown={true} />
        <Text style={styles.title}>
          {title || t('page.newAddress.seedPhrase.backupUnlockTitle')}
        </Text>
        <Text style={styles.description}>
          {description || t('page.newAddress.seedPhrase.backupUnlockDesc')}
        </Text>
        <View style={styles.inputWrapper}>
          <NextInput.Password
            // initialPasswordVisible
            as={'BottomSheetTextInput'}
            fieldName="Enter the Password to Confirm"
            containerStyle={Object.assign(
              {},
              error
                ? {}
                : {
                    borderColor: 'transparent',
                  },
            )}
            inputProps={{
              value: password,
              secureTextEntry: true,
              inputMode: 'text',
              returnKeyType: 'done',
              placeholderTextColor: colorsTurbo['neutral-foot'],
              onChangeText: v => {
                setPassword(v);
                setError('');
                onClearError?.();
              },
            }}
            style={styles.input}
            hasError={Boolean(error)}
            fieldErrorContainerStyle={{ paddingLeft: 4, marginTop: 8 }}
            tipText={error || t('page.newAddress.seedPhrase.passwordMinTip')}
          />
        </View>
      </View>
      <FooterButtonGroup
        style={styles.btns}
        onCancel={onCancel}
        disable={!password}
        loading={loading}
        onConfirm={handleConfirm}
      />
    </View>
  );
};
