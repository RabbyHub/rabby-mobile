import React, { useCallback, useEffect, useState } from 'react';
import { View } from 'react-native';
import { BottomSheetScrollView } from '@gorhom/bottom-sheet';
import { RcArrowRightCC } from '@/assets/icons/common';
import { Text } from '@/components/Typography';
import { Button } from '@/components2024/Button';
import TouchableView from '@/components/Touchable/TouchableView';
import { AuthenticationModal2024 } from '@/components/AuthenticationModal/AuthenticationModal2024';
import { getUnencryptedKeyringDataForDev } from '@/core/serviceApi/keyring';
import {
  KEYCHAIN_AUTH_TYPES,
  RequestGenericPurpose,
  getAuthenticationType,
  getAuthenticationTypeLabel,
  requestGenericPassword,
  resetGenericPassword,
  setGenericPassword,
} from '@/core/apis/keychain';
import { useTheme2024 } from '@/hooks/theme';
import { createGetStyles2024 } from '@/utils/styles';
import { LastUnlockTimeLabel } from '../../components/LockAbout';

const KEYCHAIN_AUTH_OPTIONS: Array<{
  label: string;
  description: string;
  type: KEYCHAIN_AUTH_TYPES;
  requiresPassword?: boolean;
}> = [
  {
    label: 'Biometrics (BIOMETRY_CURRENT_SET)',
    description: 'Stores the password behind the current biometrics set.',
    type: KEYCHAIN_AUTH_TYPES.BIOMETRICS,
    requiresPassword: true,
  },
  {
    label: 'Biometrics+Passcode (BIOMETRY_ANY_OR_DEVICE_PASSCODE)',
    description: 'Allows either biometrics or the device passcode.',
    type: KEYCHAIN_AUTH_TYPES.BIOMETRICS_OR_PASSCODE,
    requiresPassword: true,
  },
  {
    label: 'Passcode only (DEVICE_PASSCODE)',
    description: 'Requires the device passcode.',
    type: KEYCHAIN_AUTH_TYPES.PASSCODE,
    requiresPassword: true,
  },
  {
    label: 'Remember Me (no access control)',
    description: 'Stores the password without an access-control prompt.',
    type: KEYCHAIN_AUTH_TYPES.REMEMBER_ME,
    requiresPassword: true,
  },
  {
    label: 'Reset keychain entry',
    description: 'Clears the stored keychain entry.',
    type: KEYCHAIN_AUTH_TYPES.APPLICATION_PASSWORD,
  },
];

function getErrorMessage(error: unknown) {
  return error instanceof Error ? error.message : String(error);
}

export function KeychainStatusContent() {
  const { styles } = useTheme2024({ getStyle });
  const [authType, setAuthType] = useState(() => getAuthenticationType());
  const [authLabel, setAuthLabel] = useState(() =>
    getAuthenticationTypeLabel(),
  );
  const [keyringDataText, setKeyringDataText] = useState<string | null>(null);
  const [keyringDataError, setKeyringDataError] = useState<string | null>(null);
  const [loadingKeyringData, setLoadingKeyringData] = useState(false);

  const loadKeyringData = useCallback(async () => {
    setLoadingKeyringData(true);
    setKeyringDataError(null);
    try {
      const data = await getUnencryptedKeyringDataForDev();
      setKeyringDataText(JSON.stringify(data, null, 2));
      setAuthType(getAuthenticationType());
      setAuthLabel(getAuthenticationTypeLabel());
    } catch (error: unknown) {
      setKeyringDataError(getErrorMessage(error));
    } finally {
      setLoadingKeyringData(false);
    }
  }, []);

  useEffect(() => {
    void loadKeyringData();
  }, [loadKeyringData]);

  return (
    <BottomSheetScrollView
      style={styles.scroll}
      contentContainerStyle={styles.scrollContent}
      showsVerticalScrollIndicator={false}
      keyboardShouldPersistTaps="handled">
      <View style={styles.sectionCard}>
        <Text style={styles.sectionTitle}>Current status</Text>
        <View style={styles.infoRow}>
          <Text style={styles.infoLabel}>Time since last unlock</Text>
          <View style={styles.infoValueRow}>
            <LastUnlockTimeLabel />
          </View>
        </View>
        <View style={styles.infoRow}>
          <Text style={styles.infoLabel}>Authentication type</Text>
          <Text style={styles.infoValue}>
            {authLabel} ({authType})
          </Text>
        </View>
      </View>

      <View style={styles.sectionCard}>
        <Text style={styles.sectionTitle}>Unencrypted keyring data</Text>
        <Text style={styles.helper}>
          Debug dump of the in-memory keyring entries.
        </Text>
        <Button
          title={loadingKeyringData ? 'Loading...' : 'Refresh'}
          type="ghost"
          height={36}
          containerStyle={styles.cardActionButton}
          disabled={loadingKeyringData}
          onPress={() => {
            void loadKeyringData();
          }}
        />
        {keyringDataError ? (
          <Text style={[styles.codeBlock, styles.errorText]}>
            {keyringDataError}
          </Text>
        ) : null}
        {keyringDataText ? (
          <Text selectable style={styles.codeBlock}>
            {keyringDataText}
          </Text>
        ) : null}
      </View>
    </BottomSheetScrollView>
  );
}

export function StoredPasswordContent() {
  const { styles } = useTheme2024({ getStyle });
  const [resultText, setResultText] = useState<string | null>(null);
  const [resultError, setResultError] = useState(false);
  const [busyAction, setBusyAction] = useState<'verify' | 'get' | null>(null);

  const runRequest = useCallback(async (purpose: RequestGenericPurpose) => {
    setBusyAction(purpose === RequestGenericPurpose.VERIFY ? 'verify' : 'get');
    setResultText(null);
    setResultError(false);
    const plainPasswords: string[] = [];
    try {
      const result = await requestGenericPassword({
        purpose,
        onPlainPassword: (password: string) => {
          plainPasswords.push(password);
        },
      });
      if (!result || !result.actionSuccess) {
        setResultError(true);
        setResultText(
          `Failed to retrieve password from keychain.\n\n${JSON.stringify(
            result,
            null,
            2,
          )}`,
        );
      } else {
        setResultText(
          [
            plainPasswords.length
              ? `Password: ${plainPasswords.join(', ')}`
              : '',
            JSON.stringify(result, null, 2),
          ]
            .filter(Boolean)
            .join('\n\n'),
        );
      }
    } catch (error: unknown) {
      setResultError(true);
      setResultText(getErrorMessage(error));
    } finally {
      setBusyAction(null);
    }
  }, []);

  return (
    <BottomSheetScrollView
      style={styles.scroll}
      contentContainerStyle={styles.scrollContent}
      showsVerticalScrollIndicator={false}
      keyboardShouldPersistTaps="handled">
      <View style={styles.sectionCard}>
        <Text style={styles.sectionTitle}>Read stored keychain password</Text>
        <Text style={styles.helper}>
          Verify checks the stored password without decrypting it. Get Stored
          Password requests the decrypted value.
        </Text>
        <View style={styles.actionRow}>
          <Button
            title={
              busyAction === 'verify'
                ? 'Verifying...'
                : 'Verify Stored Password'
            }
            type="primary"
            height={40}
            containerStyle={styles.actionButton}
            disabled={!!busyAction}
            onPress={() => {
              void runRequest(RequestGenericPurpose.VERIFY);
            }}
          />
          <Button
            title={busyAction === 'get' ? 'Loading...' : 'Get Stored Password'}
            type="ghost"
            height={40}
            containerStyle={styles.actionButton}
            disabled={!!busyAction}
            onPress={() => {
              void runRequest(RequestGenericPurpose.DECRYPT_PWD);
            }}
          />
        </View>
      </View>
      {resultText ? (
        <View style={styles.sectionCard}>
          <Text style={styles.sectionTitle}>Result</Text>
          <Text
            selectable
            style={[styles.codeBlock, resultError && styles.errorText]}>
            {resultText}
          </Text>
        </View>
      ) : null}
    </BottomSheetScrollView>
  );
}

export function KeychainAuthPlaygroundContent() {
  const { styles, colors2024 } = useTheme2024({ getStyle });
  const [currentType, setCurrentType] = useState(() => getAuthenticationType());
  const [currentLabel, setCurrentLabel] = useState(() =>
    getAuthenticationTypeLabel(),
  );
  const [resultText, setResultText] = useState<string | null>(null);
  const [resultError, setResultError] = useState(false);

  const refreshCurrent = useCallback(() => {
    setCurrentType(getAuthenticationType());
    setCurrentLabel(getAuthenticationTypeLabel());
  }, []);

  const showResult = useCallback((message: string, isError = false) => {
    setResultError(isError);
    setResultText(message);
  }, []);

  const handleSelectOption = useCallback(
    (option: (typeof KEYCHAIN_AUTH_OPTIONS)[number]) => {
      if (!option.requiresPassword) {
        void (async () => {
          try {
            await resetGenericPassword();
            refreshCurrent();
            showResult('Keychain entry cleared');
          } catch (error: unknown) {
            showResult(getErrorMessage(error), true);
          }
        })();
        return;
      }

      AuthenticationModal2024.show({
        confirmText: 'Store',
        title: `Store password as ${option.label}`,
        authType: ['password'],
        async onFinished({ getValidatedPassword }) {
          const password = getValidatedPassword();
          try {
            await setGenericPassword(password, option.type);
            refreshCurrent();
            showResult(`${option.label} — stored successfully`);
          } catch (error: unknown) {
            showResult(getErrorMessage(error), true);
          }
        },
      });
    },
    [refreshCurrent, showResult],
  );

  return (
    <BottomSheetScrollView
      style={styles.scroll}
      contentContainerStyle={styles.scrollContent}
      showsVerticalScrollIndicator={false}
      keyboardShouldPersistTaps="handled">
      <View style={styles.sectionCard}>
        <Text style={styles.sectionTitle}>Current authentication</Text>
        <Text style={styles.currentValue}>
          {currentLabel} ({currentType})
        </Text>
      </View>

      <View style={styles.sectionCard}>
        <Text style={styles.sectionTitle}>Store a test password</Text>
        <Text style={styles.helper}>
          Choose an authentication type. Storing requires confirming the
          password first.
        </Text>
        {KEYCHAIN_AUTH_OPTIONS.map(option => (
          <TouchableView
            key={`keychain-auth-${option.type}`}
            style={styles.optionRow}
            onPress={() => handleSelectOption(option)}>
            <View style={styles.flex1}>
              <Text style={styles.optionLabel}>{option.label}</Text>
              <Text style={styles.optionDescription}>{option.description}</Text>
            </View>
            <RcArrowRightCC
              color={colors2024['neutral-foot']}
              width={16}
              height={16}
            />
          </TouchableView>
        ))}
      </View>

      {resultText ? (
        <View style={styles.sectionCard}>
          <Text style={styles.sectionTitle}>Result</Text>
          <Text
            selectable
            style={[styles.codeBlock, resultError && styles.errorText]}>
            {resultText}
          </Text>
        </View>
      ) : null}
    </BottomSheetScrollView>
  );
}

const getStyle = createGetStyles2024(({ colors2024 }) => ({
  scroll: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: 20,
    paddingBottom: 24,
    gap: 12,
  },
  sectionCard: {
    backgroundColor: colors2024['neutral-bg-2'],
    borderRadius: 14,
    borderCurve: 'continuous',
    padding: 14,
  },
  sectionTitle: {
    fontSize: 15,
    lineHeight: 19,
    fontFamily: 'SF Pro Rounded',
    fontWeight: '700',
    color: colors2024['neutral-title-1'],
  },
  helper: {
    marginTop: 4,
    fontSize: 12,
    lineHeight: 16,
    color: colors2024['neutral-foot'],
    fontFamily: 'SF Pro Rounded',
  },
  infoRow: {
    marginTop: 10,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  infoLabel: {
    fontSize: 13,
    lineHeight: 17,
    color: colors2024['neutral-body'],
    fontFamily: 'SF Pro Rounded',
  },
  infoValue: {
    fontSize: 13,
    lineHeight: 17,
    color: colors2024['neutral-title-1'],
    fontFamily: 'SF Pro Rounded',
    fontWeight: '600',
    flexShrink: 1,
    textAlign: 'right',
  },
  infoValueRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexShrink: 0,
  },
  cardActionButton: {
    marginTop: 10,
  },
  flex1: {
    flex: 1,
  },
  codeBlock: {
    marginTop: 10,
    padding: 10,
    borderRadius: 10,
    borderCurve: 'continuous',
    backgroundColor: colors2024['neutral-bg-gray'],
    fontSize: 12,
    lineHeight: 17,
    color: colors2024['neutral-title-1'],
  },
  errorText: {
    color: colors2024['red-default'],
  },
  actionRow: {
    marginTop: 12,
    gap: 8,
  },
  actionButton: {
    width: '100%',
  },
  currentValue: {
    marginTop: 6,
    fontSize: 13,
    lineHeight: 17,
    color: colors2024['neutral-title-1'],
    fontFamily: 'SF Pro Rounded',
    fontWeight: '600',
  },
  optionRow: {
    marginTop: 8,
    padding: 10,
    borderRadius: 10,
    borderCurve: 'continuous',
    backgroundColor: colors2024['neutral-bg-1'],
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  optionLabel: {
    fontSize: 13,
    lineHeight: 17,
    fontFamily: 'SF Pro Rounded',
    fontWeight: '600',
    color: colors2024['neutral-title-1'],
  },
  optionDescription: {
    marginTop: 2,
    fontSize: 11,
    lineHeight: 15,
    color: colors2024['neutral-foot'],
    fontFamily: 'SF Pro Rounded',
  },
}));
