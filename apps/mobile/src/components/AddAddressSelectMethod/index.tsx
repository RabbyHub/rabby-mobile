import React, { useRef } from 'react';
import { View, Image } from 'react-native';
import { useTranslation } from 'react-i18next';
import NormalScreenContainer from '@/components/ScreenContainer/NormalScreenContainer';
import IconHardWare from '@/assets2024/icons/common/IconHardWare.png';
import IconImport from '@/assets2024/icons/common/IconImport.svg';
import IconCreate from '@/assets2024/icons/common/IconCreate.svg';
import IconSyncRabby from '@/assets2024/icons/common/iconSyncExtension.svg';

import { naviPush } from '@/utils/navigation';
import { RootNames } from '@/constant/layout';
import { useThemeTurbo } from '@/hooks/theme';
import { createGetStylesTurbo } from '@/utils/styles';
import { ListItem } from '@/components2024/ListItem/ListItem';
import type { useSetPasswordFirst } from '@/hooks/useLock';
import { keyringServiceApi } from '@/core/serviceApi/keyring';
import { Text } from '@/components/Typography';
import { useSeedPhrase } from '@/hooks/useSeedPhrase';
import { KEYRING_CLASS, KEYRING_TYPE } from '@rabby-wallet/keyring-utils';
import { apiMnemonic } from '@/core/apis';
import { addKeyringAndactiveAndPersistAccounts } from '@/core/apis/mnemonic';
import { ellipsisAddress } from '@/utils/address';
import { replaceToFirst } from '@/utils/navigation';
import { toast } from '@/components2024/Toast';
import { setAccountNeedsBackupReminder } from '@/hooks/account';
import { E2E_ID } from '@/constant/e2e';
import { makeTestIDProps } from '@/utils/makeTestIDProps';
import { ensureWalletUnlockedForAction } from '@/utils/walletUnlock';
import * as SecretVault from '@/core/utils/secretVault';
interface Props {
  onDone: (isNoMnemonic?: boolean) => void;
  shouldRedirectToSetPasswordBefore2024: ReturnType<
    typeof useSetPasswordFirst
  >['shouldRedirectToSetPasswordBefore2024'];
}

export const AddAddressSelectMethod: React.FC<Props> = ({
  onDone,
  shouldRedirectToSetPasswordBefore2024,
}) => {
  const { t } = useTranslation();
  const { styles } = useThemeTurbo({ getStyle: getStyles });
  const { seedPhraseList } = useSeedPhrase();
  const creatingRef = useRef(false);

  const handleCreateNewSeed = React.useCallback(async () => {
    if (creatingRef.current) {
      return;
    }
    creatingRef.current = true;
    try {
      const seedPhrase = await apiMnemonic.generatePreMnemonic();
      const Keyring = (await keyringServiceApi.getKeyringClassForType(
        KEYRING_CLASS.MNEMONIC,
      )) as any;
      const keyring = new Keyring({ mnemonic: seedPhrase, passphrase: '' });
      const accountsToCreate = keyring?.getAddresses(0, 1);
      const address = accountsToCreate?.[0]?.address;

      await addKeyringAndactiveAndPersistAccounts(
        seedPhrase,
        '',
        accountsToCreate.map((acc: any) => ({
          address: acc.address,
          aliasName: '',
          index: acc.index,
        })),
        false,
      );
      await keyringServiceApi.removePreMnemonics();

      await setAccountNeedsBackupReminder(
        {
          address,
          type: KEYRING_TYPE.HdKeyring,
          brandName: KEYRING_CLASS.MNEMONIC,
        },
        true,
      );

      replaceToFirst(RootNames.StackAddress, {
        screen: RootNames.ImportSuccess2024,
        params: {
          type: KEYRING_TYPE.HdKeyring,
          brandName: KEYRING_CLASS.MNEMONIC,
          isFirstCreate: true,
          address: [address],
          mnemonicsVaultId: SecretVault.storeMnemonicsPayload({
            mnemonics: seedPhrase,
            passphrase: '',
          }),
          isExistedKR: false,
          alias: ellipsisAddress(address),
          showBackup: true,
        },
      });
    } catch (e) {
      console.error('handleCreateNewSeed error', e);
      toast.show('Failed to create wallet');
    } finally {
      creatingRef.current = false;
    }
  }, []);

  return (
    <NormalScreenContainer overwriteStyle={styles.wrapper}>
      <Text style={styles.title}>
        {t('page.nextComponent.addAddress.selectAddMethod')}
      </Text>
      <View style={styles.section}>
        <ListItem
          disableArrow={true}
          onPress={async () => {
            if (!(await ensureWalletUnlockedForAction())) {
              return;
            }

            if (
              await shouldRedirectToSetPasswordBefore2024({
                backScreen: RootNames.CreateSelectMethod,
              })
            ) {
              onDone();
              return;
            }

            if (seedPhraseList.length > 0) {
              naviPush(RootNames.StackAddress, {
                screen: RootNames.CreateSelectMethod,
              });
            } else {
              await handleCreateNewSeed();
            }
            onDone();
          }}
          style={styles.importItem}
          title={t('page.nextComponent.addAddress.createAddress')}
          Icon={<IconCreate style={styles.icon} />}
        />
        <ListItem
          disableArrow={true}
          onPress={() => {
            naviPush(RootNames.StackAddress, {
              screen: RootNames.ImportMethods,
              params: {
                isNotNewUserProc: true,
              },
            });
            onDone();
          }}
          style={styles.importItem}
          title={t('page.nextComponent.addAddress.importAddress')}
          Icon={<IconImport style={styles.icon} />}
          {...makeTestIDProps(E2E_ID.home.addAddressImportAddress)}
        />
        <ListItem
          disableArrow={true}
          onPress={() => {
            naviPush(RootNames.StackAddress, {
              screen: RootNames.ImportHardwareAddress,
            });
            onDone();
          }}
          style={styles.importItem}
          title={t('page.nextComponent.addAddress.hardwareWallet')}
          Icon={<Image source={IconHardWare} style={styles.icon} />}
        />

        <ListItem
          disableArrow={true}
          onPress={() => {
            naviPush(RootNames.Scanner, { syncExtension: true });
            onDone();
          }}
          style={styles.importItem}
          title={t('page.nextComponent.addAddress.syncRabbyExtension')}
          Icon={<IconSyncRabby style={styles.icon} />}
        />
      </View>
    </NormalScreenContainer>
  );
};

const getStyles = createGetStylesTurbo(ctx => ({
  wrapper: {
    display: 'flex',
    paddingTop: 0,
    alignItems: 'center',
    backgroundColor: ctx.colorsTurbo['neutral-bg-1'],
  },
  title: {
    fontSize: 20,
    lineHeight: 24,
    fontWeight: '900',
    color: ctx.colorsTurbo['neutral-title-1'],
    textAlign: 'center',
    marginBottom: 0,
    marginTop: 12,
  },
  icon: {
    width: 40,
    height: 40,
  },
  section: {
    width: '100%',
    padding: 24,
    // marginBottom: 20,
    display: 'flex',
    justifyContent: 'center',
    gap: 12,
  },
  item: {
    paddingHorizontal: 24,
    paddingVertical: 12,
  },
  importItem: {
    // height: 88,
    borderRadius: 20,
    borderCurve: 'continuous',
    paddingHorizontal: 20,
    paddingVertical: 20,
    display: 'flex',
    flexDirection: 'row',
    backgroundColor: ctx.colorsTurbo['neutral-bg-1'],
    // borderRadius: 30,
    borderWidth: 1,
    borderColor: ctx.colorsTurbo['neutral-line'],
    justifyContent: 'space-between',
    padding: 0,
    gap: 12,
  },
  importType: {
    fontSize: 18,
    lineHeight: 22,
    fontWeight: '700',
  },
}));
