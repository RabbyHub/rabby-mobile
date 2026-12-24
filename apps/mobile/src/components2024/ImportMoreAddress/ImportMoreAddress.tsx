import React, { startTransition } from 'react';
import { TouchableOpacity, View } from 'react-native';
import { LedgerHDPathType } from '@rabby-wallet/eth-keyring-ledger/dist/utils';
import { addressUtils } from '@rabby-wallet/base-utils';
import { useAtom } from 'jotai';
import { useTranslation } from 'react-i18next';
import {
  HARDWARE_KEYRING_TYPES,
  KEYRING_CLASS,
  KEYRING_TYPE,
} from '@rabby-wallet/keyring-utils';

import { RootNames } from '@/constant/layout';
import {
  apiKeystone,
  apiLedger,
  apiMnemonic,
  apiOneKey,
  apiTrezor,
} from '@/core/apis';
import { useTheme2024 } from '@/hooks/theme';
import { replace } from '@/utils/navigation';

import { toast } from '@/components2024/Toast';
import {
  settingAtom,
  type Setting,
} from '@/components/HDSetting/MainContainer';
import { getAccountBalance } from '@/components/HDSetting/util';
import { ledgerErrorHandler, LEDGER_ERROR_CODES } from '@/hooks/ledger/error';
import { activeAndPersistAccountsByMnemonics } from '@/core/apis/mnemonic';

import { createGetStyles2024 } from '@/utils/styles';
import { KeyringAccountWithAlias, useAccounts } from '@/hooks/account';
import { AccountListView, ViewAccount } from './AccountListView';
import { LoadFailedSheet } from './LoadFailedSheet';
import { LoadingSkeleton } from './LoadingSkeleton';
import SettingSVG from '@/assets2024/icons/common/setting-cc.svg';
import {
  createGlobalBottomSheetModal2024,
  removeGlobalBottomSheetModal2024,
} from '@/components2024/GlobalBottomSheetModal';
import { MODAL_NAMES } from '@/components2024/GlobalBottomSheetModal/types';
import { Button } from '../Button';
import { resetNavigationOnTopOfHome } from '@/hooks/navigation';
import i18next from 'i18next';
import { Text } from '@/components/Typography';
import { ensureWalletUnlockedForAction } from '@/utils/walletUnlock';
import * as SecretVault from '@/core/utils/secretVault';

const { isSameAddress } = addressUtils;

export const MAX_ACCOUNT_COUNT = 50;
const MAX_STEP_COUNT = 10;
const LOAD_RETRY_DELAY = 2000;

export interface Props {
  params: {
    type: KEYRING_TYPE;
    mnemonicsVaultId?: string;
    keyringId?: number;
    /** @deprecated */
    isExistedKR?: boolean;
    account?: KeyringAccountWithAlias;
    brandName: string;
    skipSuccessAnimation?: boolean;
  };
  onCancel: () => void | Promise<void>;
}

const useGetAliasByAddress = () => {
  const { accounts } = useAccounts();
  const aliasMapRef = React.useRef<Map<string, string>>(new Map());

  React.useEffect(() => {
    const map = new Map<string, string>();
    for (const a of accounts) {
      if (a.aliasName && a.address) {
        map.set(a.address.toLowerCase(), a.aliasName);
      }
    }
    aliasMapRef.current = map;
  }, [accounts]);

  const getAliasByAddress = React.useCallback((address: string) => {
    return aliasMapRef.current.get(address.toLowerCase());
  }, []);

  return getAliasByAddress;
};

const useHDConfig = (type: KEYRING_TYPE) =>
  React.useMemo(() => {
    const defaults = {
      apiHD: null,
      hdType: HARDWARE_KEYRING_TYPES.Keystone.type as KEYRING_TYPE,
      hdBrandName: HARDWARE_KEYRING_TYPES.Keystone.brandName,
      settingModalName: MODAL_NAMES.SETTING_KEYSTONE,
    };
    switch (type) {
      case KEYRING_TYPE.LedgerKeyring:
        return {
          ...defaults,
          apiHD: apiLedger,
          hdType: KEYRING_TYPE.LedgerKeyring,
          hdBrandName: KEYRING_CLASS.HARDWARE.LEDGER,
          settingModalName: MODAL_NAMES.SETTING_LEDGER,
        };
      case KEYRING_TYPE.OneKeyKeyring:
        return {
          ...defaults,
          apiHD: apiOneKey,
          hdType: KEYRING_TYPE.OneKeyKeyring,
          hdBrandName: KEYRING_CLASS.HARDWARE.ONEKEY,
          settingModalName: MODAL_NAMES.SETTING_ONEKEY,
        };
      case KEYRING_TYPE.KeystoneKeyring:
        return {
          ...defaults,
          apiHD: apiKeystone,
          hdType: HARDWARE_KEYRING_TYPES.Keystone.type as KEYRING_TYPE,
          hdBrandName: HARDWARE_KEYRING_TYPES.Keystone.brandName,
          settingModalName: MODAL_NAMES.SETTING_KEYSTONE,
        };
      case KEYRING_TYPE.TrezorKeyring:
        return {
          ...defaults,
          apiHD: apiTrezor,
          hdType: KEYRING_TYPE.TrezorKeyring,
          hdBrandName: KEYRING_CLASS.HARDWARE.TREZOR,
          settingModalName: MODAL_NAMES.SETTING_TREZOR,
        };
      case KEYRING_TYPE.HdKeyring:
        return {
          ...defaults,
          apiHD: null,
          hdType: KEYRING_TYPE.HdKeyring,
          hdBrandName: KEYRING_CLASS.MNEMONIC,
          settingModalName: MODAL_NAMES.SETTING_HDKEYRING,
        };
      default:
        return defaults;
    }
  }, [type]);

// The brand to show for a hardware wallet, undefined for a seed phrase.
// `brandName` can't be shown: for some brands it holds the keyring type.
const getHardwareBrand = (type: KEYRING_TYPE) =>
  Object.values(HARDWARE_KEYRING_TYPES).find(item => item.type === type)
    ?.brandName;

// These wallets need the user to unlock, reconnect or approve something, and a
// read can open another app. A failed read must ask before it tries again.
const asksBeforeRetry = (type: KEYRING_TYPE) =>
  type === KEYRING_TYPE.LedgerKeyring ||
  type === KEYRING_TYPE.TrezorKeyring ||
  type === KEYRING_TYPE.OneKeyKeyring;

const LEDGER_LOCKED_CODES = [
  LEDGER_ERROR_CODES.LOCKED_OR_NO_ETH_APP,
  LEDGER_ERROR_CODES.OFF_OR_LOCKED,
  LEDGER_ERROR_CODES.DISCONNECTED,
];

// How many addresses to derive per request.
const getStepCount = (type: KEYRING_TYPE, hdPath: LedgerHDPathType) => {
  if (type === KEYRING_TYPE.HdKeyring) {
    return MAX_STEP_COUNT;
  }
  if (
    type === KEYRING_TYPE.TrezorKeyring &&
    hdPath === LedgerHDPathType.LedgerLive
  ) {
    return MAX_ACCOUNT_COUNT;
  }
  return 1;
};

function yieldToRN(): Promise<void> {
  return new Promise(resolve => requestIdleCallback(() => resolve()));
}

export const ImportMoreAddress: React.FC<Props> = ({ params, onCancel }) => {
  const { apiHD, hdType, hdBrandName, settingModalName } = useHDConfig(
    params.type,
  );
  const hardwareBrand = getHardwareBrand(params.type);
  const [accounts, setAccounts] = React.useState<ViewAccount[]>([]);
  const { styles, colors2024 } = useTheme2024({ getStyle });
  const [, setSetting] = useAtom(settingAtom);
  const getAliasByAddress = useGetAliasByAddress();

  const abortLoadRef = React.useRef<(() => void) | null>(null);
  const unmountedRef = React.useRef(false);
  // Index of the first address to list, updated by applySetting
  const startNumberRef = React.useRef(0);
  const [currentAccounts, setCurrentAccounts] = React.useState<ViewAccount[]>(
    [],
  );
  const { t } = useTranslation();
  const [selectedAccounts, setSelectedAccounts] = React.useState<ViewAccount[]>(
    [],
  );
  const [importing, setImporting] = React.useState(false);
  const [loading, setLoading] = React.useState(false);
  const [loadError, setLoadError] = React.useState<string>();
  const [failedReason, setFailedReason] = React.useState<string>();
  // Set while a failed load waits for the user to retry or cancel
  const [answerFailure, setAnswerFailure] =
    React.useState<(shouldRetry: boolean) => void>();
  const settingModalIdRef =
    React.useRef<ReturnType<typeof createGlobalBottomSheetModal2024>>(
      undefined,
    );
  const maxCountRef = React.useRef(MAX_ACCOUNT_COUNT);
  const stepCountRef = React.useRef(
    params.type === KEYRING_TYPE.HdKeyring ? MAX_STEP_COUNT : 1,
  );

  // The loader reads refs, so a confirmed setting must land here before the
  // reload starts; waiting for the atom to re-render would load the old range.
  const applySetting = React.useCallback(
    (setting: Setting) => {
      startNumberRef.current = (setting.startNumber || 1) - 1;
      stepCountRef.current = getStepCount(params.type, setting.hdPath);
    },
    [params.type],
  );

  const mnemonicsPayloadRef =
    React.useRef<SecretVault.MnemonicsVaultPayload | null>(null);
  const mnemonicsPayloadFetchedRef = React.useRef(false);
  React.useEffect(() => {
    if (mnemonicsPayloadFetchedRef.current) {
      return;
    }
    mnemonicsPayloadFetchedRef.current = true;
    if (params.mnemonicsVaultId) {
      mnemonicsPayloadRef.current = SecretVault.retrieveMnemonicsPayload(
        params.mnemonicsVaultId,
      );
    }
    if (
      params.type === KEYRING_TYPE.HdKeyring &&
      !mnemonicsPayloadRef.current
    ) {
      toast.show('Import session expired. Please try again.');
      onCancel();
    }
  }, [params.mnemonicsVaultId, params.type, onCancel]);

  const mnemonicKeyringRef = React.useRef<
    ReturnType<typeof apiMnemonic.getKeyringByMnemonic> | undefined
  >(undefined);
  const getMnemonicKeyring = React.useCallback(() => {
    const mnemonicsPayload = mnemonicsPayloadRef.current;
    if (params.type === KEYRING_TYPE.HdKeyring && mnemonicsPayload) {
      if (!mnemonicKeyringRef.current) {
        mnemonicKeyringRef.current = apiMnemonic.getKeyringByMnemonic(
          mnemonicsPayload.mnemonics,
          mnemonicsPayload.passphrase,
        );
      }
      return mnemonicKeyringRef.current;
    }
    return undefined;
  }, [params.type]);

  const loadAddress = React.useCallback(
    async (index: number, count: number) => {
      const res =
        params.type === KEYRING_TYPE.HdKeyring
          ? await getMnemonicKeyring()?.getAddresses(index, index + count)
          : (await apiHD?.getAddresses(index, index + count)) || [];

      if (res.length) {
        const balances = await Promise.all(
          res.map(async a => {
            return {
              address: a.address,
              balance: await getAccountBalance(a.address),
            };
          }),
        );

        return balances.map((b, idx) => {
          return {
            address: b.address,
            index: res[idx].index,
            balance: b.balance,
            aliasName: getAliasByAddress(b.address),
          };
        });
      }
    },
    [apiHD, getMnemonicKeyring, params.type, getAliasByAddress],
  );

  const currentAccountsRequestRef = React.useRef(0);
  const refreshCurrentAccounts = React.useCallback(async () => {
    const requestId = ++currentAccountsRequestRef.current;
    let nextAccounts: ViewAccount[] | undefined;

    if (params.type === KEYRING_TYPE.HdKeyring) {
      const api = getMnemonicKeyring();
      const res = await api?.getAccounts();
      nextAccounts = res?.map((address, idx) => ({
        address,
        index: api?.getInfoByAddress(address)?.index ?? idx,
        aliasName: getAliasByAddress(address),
      }));
    } else {
      const res = await apiHD?.getCurrentAccounts();
      nextAccounts = res?.map(a => ({
        ...a,
        aliasName: a.aliasName || getAliasByAddress(a.address),
      }));
    }

    if (nextAccounts && requestId === currentAccountsRequestRef.current) {
      setCurrentAccounts(nextAccounts);
    }
  }, [apiHD, getMnemonicKeyring, params.type, getAliasByAddress]);

  const handleLoadAddress = React.useCallback(
    (options?: { refreshImported?: boolean }) => {
      let isAborted = false;
      let refreshImported = !!options?.refreshImported;
      const abort = () => {
        isAborted = true;
      };

      const run = async () => {
        setLoading(true);
        setLoadError(undefined);
        setAnswerFailure(undefined);
        const start = startNumberRef.current;
        const stepCount = stepCountRef.current;
        let i = start;

        while (!isAborted) {
          try {
            await yieldToRN();
            maxCountRef.current =
              (await apiHD?.getMaxAccountLimit()) ?? MAX_ACCOUNT_COUNT;

            for (; i < start + maxCountRef.current && !isAborted; ) {
              await yieldToRN();
              const nextAccounts = await loadAddress(i, stepCount);
              // The setting may have changed while the device was answering.
              // This address belongs to the previous HD path, drop it.
              if (isAborted) {
                return;
              }
              setLoadError(undefined);
              if (nextAccounts) {
                startTransition(() => {
                  setAccounts(prev => {
                    return [...prev, ...nextAccounts];
                  });
                });
              }
              i += stepCount;

              // After the first batch, so that Trezor reuses the public keys it
              // just returned instead of prompting for them a second time.
              if (refreshImported) {
                refreshImported = false;
                refreshCurrentAccounts().catch(err => {
                  console.warn('refresh imported addresses failed', err);
                });
              }
            }
            break;
          } catch (err: any) {
            if (isAborted) {
              return;
            }
            const errorCode = ledgerErrorHandler(err);

            if (asksBeforeRetry(params.type)) {
              setFailedReason(
                params.type === KEYRING_TYPE.LedgerKeyring &&
                  LEDGER_LOCKED_CODES.includes(errorCode)
                  ? t('page.newAddress.ledger.error.lockedOrNoEthApp')
                  : err.message,
              );
              const shouldRetry = await new Promise<boolean>(resolve =>
                setAnswerFailure(() => resolve),
              );
              if (isAborted) {
                return;
              }
              setAnswerFailure(undefined);
              if (shouldRetry) {
                continue;
              }
              if (i === start) {
                // Nothing to pick from
                if (settingModalIdRef.current) {
                  removeGlobalBottomSheetModal2024(settingModalIdRef.current);
                }
                onCancel();
              } else {
                setLoading(false);
              }
              return;
            }

            setLoadError(
              errorCode === LEDGER_ERROR_CODES.UNKNOWN
                ? t('page.newAddress.ledger.error.unknown')
                : err.message,
            );
            // The error stays on the page while we retry from the failed index:
            // the list keeps the loaded rows.
            await new Promise(resolve => setTimeout(resolve, LOAD_RETRY_DELAY));
          }
        }

        if (isAborted) return;

        setLoading(false);
      };

      run();
      return abort;
    },
    [apiHD, loadAddress, onCancel, params.type, refreshCurrentAccounts, t],
  );

  const handleSelectIndex = React.useCallback(
    async (address, index) => {
      setSelectedAccounts(prev => {
        if (prev.length >= maxCountRef.current) {
          toast.info(t('page.newAddress.seedPhrase.maxAccountCount'));
          return prev;
        }
        if (prev.some(a => isSameAddress(a.address, address))) {
          return prev.filter(a => !isSameAddress(a.address, address));
        }
        return [
          ...prev,
          {
            address,
            index,
          },
        ];
      });
    },
    [t],
  );

  const handleSettingChange = React.useCallback(
    (nextSetting?: Setting) => {
      // Applying a setting can wait for the device, the page may be gone by now
      if (unmountedRef.current) {
        return;
      }
      abortLoadRef.current?.();
      if (nextSetting) {
        applySetting(nextSetting);
      }
      setAccounts([]);
      setSelectedAccounts([]);
      abortLoadRef.current = handleLoadAddress({ refreshImported: true });
    },
    [applySetting, handleLoadAddress],
  );

  // Init HD path settings - must run BEFORE the initial load effect
  React.useEffect(() => {
    const getDefaultPath = () => {
      // OneKey only supports BIP44
      if (params.type === KEYRING_TYPE.OneKeyKeyring) {
        return LedgerHDPathType.BIP44;
      }
      // HdKeyring defaults to BIP44
      if (params.type === KEYRING_TYPE.HdKeyring) {
        return LedgerHDPathType.BIP44;
      }
      // Ledger, Trezor, Keystone default to LedgerLive (matches settingAtom default)
      return LedgerHDPathType.LedgerLive;
    };
    const defaultSetting = { hdPath: getDefaultPath(), startNumber: 1 };
    applySetting(defaultSetting);
    setSetting(defaultSetting);
  }, [applySetting, setSetting, params.type]);

  React.useEffect(() => {
    refreshCurrentAccounts().catch(err => {
      console.warn('load imported addresses failed', err);
    });
  }, [refreshCurrentAccounts]);

  // initial load
  React.useEffect(() => {
    abortLoadRef.current = handleLoadAddress();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // cleanup on unmount
  React.useEffect(() => {
    unmountedRef.current = false;
    return () => {
      unmountedRef.current = true;
      abortLoadRef.current?.();
      setSetting(prev => ({ ...prev, startNumber: 1 }));
    };
  }, [setSetting]);

  const importToastHiddenRef = React.useRef<() => void>(() => {});

  const handleConfirm = React.useCallback(async () => {
    if (
      params.type === KEYRING_TYPE.HdKeyring &&
      !(await ensureWalletUnlockedForAction())
    ) {
      return;
    }

    setImporting(true);
    importToastHiddenRef.current = toast.show(
      i18next.t('page.newAddress.importing'),
      {
        duration: 100000,
      },
    );

    if (params.type === KEYRING_TYPE.HdKeyring) {
      const mnemonicsPayload = mnemonicsPayloadRef.current;
      setTimeout(() => {
        (async () => {
          let imported = false;
          try {
            await activeAndPersistAccountsByMnemonics(
              mnemonicsPayload!.mnemonics,
              mnemonicsPayload?.passphrase || '',
              selectedAccounts,
              true,
            );
            imported = true;
          } catch (err: any) {
            console.error(err);
            toast.show(err.message);
          } finally {
            importToastHiddenRef.current?.();
            setImporting(false);
            await onCancel();
          }

          if (imported) {
            resetNavigationOnTopOfHome(RootNames.StackAddress, {
              screen: RootNames.ImportSuccess2024,
              params: {
                type: hdType,
                brandName: hdBrandName,
                address: selectedAccounts.map(a => a.address),
                mnemonicsVaultId: mnemonicsPayload
                  ? SecretVault.storeMnemonicsPayload(mnemonicsPayload)
                  : undefined,
                keyringId: params.keyringId,
                isExistedKR: params.isExistedKR,
                skipSuccessAnimation: params.skipSuccessAnimation,
              },
            });
          }
        })().catch(err => {
          console.error(err);
        });
      });

      return;
    }

    let imported = false;
    try {
      for (const acc of selectedAccounts) {
        await apiHD?.importAddress(acc.index - 1, acc.address);
      }
      imported = true;
    } catch (err: any) {
      console.error(err);
      toast.show(err.message);
    } finally {
      importToastHiddenRef.current?.();
      setImporting(false);
      await onCancel();
    }

    if (imported) {
      resetNavigationOnTopOfHome(RootNames.StackAddress, {
        screen: RootNames.ImportSuccess2024,
        params: {
          type: hdType,
          brandName: hdBrandName,
          address: selectedAccounts.map(a => a.address),
          skipSuccessAnimation: params.skipSuccessAnimation,
        },
      });
    }
  }, [
    params.type,
    params.keyringId,
    params.isExistedKR,
    params.skipSuccessAnimation,
    selectedAccounts,
    hdType,
    hdBrandName,
    onCancel,
    apiHD,
  ]);

  React.useEffect(() => {
    return () => {
      importToastHiddenRef.current?.();
    };
  }, []);

  const handleSetting = React.useCallback(() => {
    const id = createGlobalBottomSheetModal2024({
      name: settingModalName!,
      brand: params.brandName,
      onDone: (nextSetting?: Setting) => {
        handleSettingChange(nextSetting);
        removeGlobalBottomSheetModal2024(id);
        settingModalIdRef.current = undefined;
      },
      ...(params.type === KEYRING_TYPE.KeystoneKeyring
        ? {
            onSwitchDevice: () => {
              onCancel();
              replace(RootNames.StackAddress, {
                screen: RootNames.ImportHardwareAddress,
              });
            },
          }
        : {}),
      ...(params.type
        ? {
            keyringId: params.keyringId,
            mnemonics: mnemonicsPayloadRef.current?.mnemonics,
            passphrase: mnemonicsPayloadRef.current?.passphrase,
          }
        : {}),
    });
    settingModalIdRef.current = id;
  }, [
    params.brandName,
    params.keyringId,
    params.type,
    settingModalName,
    onCancel,
    handleSettingChange,
  ]);

  return (
    <View style={styles.root}>
      <TouchableOpacity
        style={styles.settingButton}
        hitSlop={20}
        onPress={handleSetting}>
        <SettingSVG color={colors2024['neutral-secondary']} />
      </TouchableOpacity>
      <View style={styles.info}>
        <Text style={styles.title}>
          {hardwareBrand
            ? t('page.newAddress.hd.addMoreWalletTitle', {
                brand: hardwareBrand,
              })
            : t('page.newAddress.seedPhrase.addMoreWalletTitle')}
        </Text>
        <View style={styles.loading}>
          <Text style={[styles.loadingText, loadError && styles.loadErrorText]}>
            {loadError ||
              (!accounts.length
                ? t('page.newAddress.generatingWallets')
                : t('page.newAddress.selectAddressesToAdd'))}
          </Text>
        </View>
      </View>
      {!accounts.length && loading ? (
        <LoadingSkeleton />
      ) : (
        <AccountListView
          title={hardwareBrand ?? t('page.manageAddress.seed-phrase')}
          accounts={accounts}
          currentAccounts={currentAccounts}
          selectedAccounts={selectedAccounts}
          handleSelectIndex={handleSelectIndex}
          loading={loading}
          brandName={params.brandName}
        />
      )}
      {selectedAccounts.length ? (
        <View style={styles.footerContainer}>
          <Button
            type="primary"
            title={t('global.confirm')}
            onPress={handleConfirm}
            disabled={importing || !selectedAccounts.length}
            loading={importing}
          />
        </View>
      ) : null}
      <LoadFailedSheet
        visible={!!answerFailure}
        type={params.type}
        brand={hardwareBrand}
        reason={failedReason}
        onClosed={shouldRetry => answerFailure?.(shouldRetry)}
      />
    </View>
  );
};

const getStyle = createGetStyles2024(({ colors2024 }) => ({
  root: {
    height: '100%',
    position: 'relative',
    backgroundColor: colors2024['neutral-bg-0'],
  },
  info: {
    padding: 20,
    alignItems: 'center',
  },
  nameText: {
    fontSize: 20,
    fontWeight: '700',
    fontFamily: 'SF Pro Rounded',
    lineHeight: 24,
    color: colors2024['neutral-title-1'],
    marginTop: 25,
  },
  title: {
    fontSize: 20,
    fontWeight: '800',
    fontFamily: 'SF Pro Rounded',
    lineHeight: 24,
    color: colors2024['neutral-title-1'],
    marginTop: 5,
  },
  loading: {
    marginTop: 15,
    alignItems: 'center',
  },
  loadingText: {
    fontSize: 17,
    fontWeight: '400',
    fontFamily: 'SF Pro Rounded',
    lineHeight: 22,
    color: colors2024['neutral-secondary'],
    textAlign: 'center',
  },
  loadErrorText: {
    color: colors2024['red-default'],
  },
  settingButton: {
    position: 'absolute',
    right: 24,
    top: 0,
    zIndex: 1,
  },
  footerContainer: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    backgroundColor: colors2024['neutral-bg-1'],
    paddingHorizontal: 20,
    paddingTop: 16,
    paddingBottom: 35,
  },
}));
