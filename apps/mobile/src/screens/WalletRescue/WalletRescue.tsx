import React from 'react';
import {
  ActivityIndicator,
  AppState,
  Keyboard,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import NormalScreenContainer from '@/components/ScreenContainer/NormalScreenContainer';
import { Text } from '@/components/Typography';
import { Button } from '@/components2024/Button';
import { NextInput } from '@/components2024/Form/Input';
import {
  BOTTOM_BUTTON_SINGLE_HEIGHT,
  BOTTOM_BUTTON_TITLE_STYLE,
  BOTTOM_BUTTON_TOP_OFFSET,
  getBottomButtonBottomOffset,
} from '@/constant/layout';
import { bindKeyringEventAfterRegistration } from '@/core/serviceApi/keyring';
import {
  walletRescueApi,
  type WalletRescueBackup,
  type WalletRescueCredential,
} from '@/core/serviceApi/walletRescue';
import { useTheme2024 } from '@/hooks/theme';
import { createGetStyles2024 } from '@/utils/styles';
import { WalletRescueCredentials } from './WalletRescueCredentials';

type RescueMethod = Parameters<typeof walletRescueApi.authenticate>[1];
type FailureStatus = Exclude<
  Awaited<ReturnType<typeof walletRescueApi.authenticate>>['status'],
  'authenticated'
>;

const BACKUP_LABEL_KEYS = {
  current: 'page.walletRescue.currentBackup',
  history: 'page.walletRescue.historicalBackup',
  staged: 'page.walletRescue.stagedBackup',
} as const;

const FAILURE_KEYS = {
  cancelled: 'page.walletRescue.cancelled',
  unavailable: 'page.walletRescue.unavailable',
  invalid: 'page.walletRescue.invalid',
  wrongPassword: 'page.walletRescue.wrongPassword',
  rateLimited: 'page.walletRescue.rateLimited',
} as const;

export default function WalletRescueScreen() {
  const navigation = useNavigation();
  const { t } = useTranslation();
  const { styles, colors2024 } = useTheme2024({ getStyle });
  const { bottom } = useSafeAreaInsets();
  const [backups, setBackups] = React.useState<WalletRescueBackup[]>();
  const [backupId, setBackupId] = React.useState<string>();
  const [password, setPassword] = React.useState('');
  const [failure, setFailure] = React.useState<FailureStatus>();
  const [submitting, setSubmitting] = React.useState(false);
  const [credentials, setCredentials] =
    React.useState<WalletRescueCredential[]>();
  const generation = React.useRef(0);
  const focused = React.useRef(false);
  const requestActive = React.useRef(false);

  const clearSession = React.useCallback(() => {
    generation.current += 1;
    setPassword('');
    setCredentials(undefined);
    setFailure(undefined);
  }, []);

  useFocusEffect(
    React.useCallback(() => {
      focused.current = true;
      clearSession();

      const refreshBackups = async () => {
        const ticket = generation.current;
        setBackupId(undefined);
        setBackups(undefined);
        const { backups: available, invalid } = await walletRescueApi
          .listBackups()
          .catch(() => ({ backups: [], invalid: true }));
        if (!focused.current || ticket !== generation.current) return;
        setBackups(available);
        setBackupId(available.length === 1 ? available[0].id : undefined);
        if (!available.length && invalid) setFailure('invalid');
      };

      void refreshBackups();
      const stopLock = bindKeyringEventAfterRegistration('lock', clearSession);
      const stopUnlock = bindKeyringEventAfterRegistration(
        'unlock',
        clearSession,
      );
      let needsRefresh = false;
      const subscription = AppState.addEventListener('change', state => {
        if (
          state === 'background' ||
          (state === 'inactive' && !requestActive.current)
        ) {
          needsRefresh = true;
          clearSession();
        } else if (state === 'active' && needsRefresh) {
          needsRefresh = false;
          void refreshBackups();
        }
      });

      return () => {
        focused.current = false;
        clearSession();
        subscription.remove();
        stopLock();
        stopUnlock();
      };
    }, [clearSession]),
  );

  const backup = backups?.find(item => item.id === backupId);
  const authenticate = async (method: RescueMethod) => {
    if (!backup || requestActive.current) return;
    requestActive.current = true;
    setSubmitting(true);
    setPassword('');
    setFailure(undefined);
    Keyboard.dismiss();

    const ticket = generation.current;
    const isSessionActive = () =>
      focused.current && ticket === generation.current;

    try {
      const result = await walletRescueApi.authenticate(
        backup.id,
        method,
        isSessionActive,
      );
      if (!isSessionActive() || AppState.currentState === 'background') return;
      if (result.status === 'authenticated') {
        setCredentials(result.credentials);
      } else {
        setFailure(result.status);
      }
    } finally {
      requestActive.current = false;
      if (focused.current) setSubmitting(false);
    }
  };

  const passwordAllowed =
    backup?.passwordOrigin === 'user' || backup?.passwordOrigin === 'unknown';
  const systemAuthenticationAllowed =
    backup && backup.passwordOrigin !== 'user';
  const authenticateByPassword = () => {
    if (password) void authenticate({ kind: 'password', password });
  };
  const selectBackup = (id: string) => {
    if (id === backupId) return;
    setBackupId(id);
    setFailure(undefined);
    setPassword('');
  };

  const errorMessage = failure && (
    <Text accessibilityLiveRegion="polite" style={styles.error}>
      {t(FAILURE_KEYS[failure])}
    </Text>
  );
  const verification = backup && (
    <View style={styles.verification}>
      {passwordAllowed && (
        <>
          <NextInput
            fieldName={t('page.walletRescue.password')}
            inputProps={{
              accessibilityLabel: t('page.walletRescue.password'),
              value: password,
              onChangeText: setPassword,
              autoCorrect: false,
              autoCapitalize: 'none',
              autoComplete: 'off',
              secureTextEntry: true,
              textContentType: 'none',
              editable: !submitting,
              returnKeyType: 'done',
              onSubmitEditing: authenticateByPassword,
            }}
          />
          <Button
            type="primary"
            height={BOTTOM_BUTTON_SINGLE_HEIGHT}
            titleStyle={BOTTOM_BUTTON_TITLE_STYLE}
            title={t('page.walletRescue.verifyPassword')}
            disabled={!password || submitting}
            onPress={authenticateByPassword}
          />
        </>
      )}
      {systemAuthenticationAllowed && (
        <Button
          type={passwordAllowed ? 'plain' : 'primary'}
          height={BOTTOM_BUTTON_SINGLE_HEIGHT}
          titleStyle={BOTTOM_BUTTON_TITLE_STYLE}
          title={t('page.walletRescue.verifyDevice')}
          disabled={submitting}
          onPress={() => void authenticate({ kind: 'system' })}
        />
      )}
      {submitting && <ActivityIndicator color={colors2024['brand-default']} />}
      {errorMessage}
    </View>
  );

  return (
    <NormalScreenContainer>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={styles.flex}>
        <ScrollView
          key={credentials ? 'credentials' : 'backups'}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={styles.content}>
          {credentials ? (
            <>
              <Text style={styles.description}>
                {credentials.length
                  ? t('page.walletRescue.verified')
                  : t('page.walletRescue.noCredentials')}
              </Text>
              <WalletRescueCredentials credentials={credentials} />
            </>
          ) : (
            <>
              <Text style={styles.description}>
                {t('page.walletRescue.intro')}
              </Text>
              {backups === undefined ? (
                <ActivityIndicator color={colors2024['brand-default']} />
              ) : !backups.length && !failure ? (
                <Text style={styles.description}>
                  {t('page.walletRescue.noBackup')}
                </Text>
              ) : null}
              {backups?.map(item => {
                const checked = item.id === backupId;
                const status = t(BACKUP_LABEL_KEYS[item.status]);
                const date = new Date(item.createdAt).toLocaleString();
                const details = (
                  <View style={styles.backupDetails}>
                    <Text style={styles.status}>{status}</Text>
                    <Text style={styles.backupDate}>{date}</Text>
                  </View>
                );

                return (
                  <View key={item.id} style={styles.backupCard}>
                    {backups.length === 1 ? (
                      <View style={styles.backupRow}>{details}</View>
                    ) : (
                      <Pressable
                        accessibilityRole="radio"
                        accessibilityLabel={`${status}, ${date}`}
                        accessibilityState={{ checked, disabled: submitting }}
                        disabled={submitting}
                        style={styles.backupRow}
                        onPress={() => selectBackup(item.id)}>
                        {details}
                        <View
                          style={[
                            styles.radio,
                            checked && styles.radioChecked,
                          ]}>
                          {checked && <View style={styles.radioDot} />}
                        </View>
                      </Pressable>
                    )}
                    {checked && verification}
                  </View>
                );
              })}
              {!backup && errorMessage}
            </>
          )}
        </ScrollView>
        {!!credentials && (
          <View
            style={[
              styles.footer,
              { paddingBottom: getBottomButtonBottomOffset(bottom) },
            ]}>
            <Button
              type="primary"
              height={BOTTOM_BUTTON_SINGLE_HEIGHT}
              titleStyle={BOTTOM_BUTTON_TITLE_STYLE}
              title={t('global.Done')}
              onPress={() => {
                clearSession();
                navigation.goBack();
              }}
            />
          </View>
        )}
      </KeyboardAvoidingView>
    </NormalScreenContainer>
  );
}

const getStyle = createGetStyles2024(({ colors2024 }) =>
  StyleSheet.create({
    flex: { flex: 1 },
    content: { padding: 20, gap: 16 },
    description: { color: colors2024['neutral-body'], fontSize: 16 },
    status: {
      color: colors2024['neutral-title-1'],
      fontFamily: 'SF Pro Rounded',
      fontSize: 16,
      fontWeight: '700',
    },
    backupDate: { color: colors2024['neutral-foot'], fontSize: 14 },
    error: { color: colors2024['red-default'], fontSize: 14 },
    backupCard: {
      borderRadius: 12,
      backgroundColor: colors2024['neutral-card-1'],
    },
    backupRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 12,
      padding: 16,
    },
    backupDetails: { flex: 1, gap: 4 },
    radio: {
      width: 20,
      height: 20,
      borderRadius: 10,
      borderWidth: 1.5,
      borderColor: colors2024['neutral-line'],
      alignItems: 'center',
      justifyContent: 'center',
    },
    radioChecked: { borderColor: colors2024['brand-default'] },
    radioDot: {
      width: 10,
      height: 10,
      borderRadius: 5,
      backgroundColor: colors2024['brand-default'],
    },
    verification: { gap: 12, paddingHorizontal: 16, paddingBottom: 16 },
    footer: { paddingHorizontal: 20, paddingTop: BOTTOM_BUTTON_TOP_OFFSET },
  }),
);
