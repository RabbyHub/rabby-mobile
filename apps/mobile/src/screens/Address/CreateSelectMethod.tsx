import NormalScreenContainer from '@/components/ScreenContainer/NormalScreenContainer';
import React, { useRef } from 'react';

import {
  ScrollView,
  View,
  TouchableWithoutFeedback,
  Keyboard,
  TouchableOpacity,
} from 'react-native';
import { RootNames } from '@/constant/layout';
import { KEYRING_CLASS, KEYRING_TYPE } from '@rabby-wallet/keyring-utils';
import IcRightArrow from '@/assets2024/icons/common/IcRightArrow.svg';
import { useTranslation } from 'react-i18next';
import { useThemeTurbo } from '@/hooks/theme';
import { createGetStylesTurbo } from '@/utils/styles';
import { useSeedPhrase } from '@/hooks/useSeedPhrase';
import { SeedPhraseGroup } from './CreateSelectOnCurrentSeed/SeedPhraseGroup';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Text } from '@/components/Typography';
import { apiMnemonic } from '@/core/apis';
import { addKeyringAndactiveAndPersistAccounts } from '@/core/apis/mnemonic';
import { keyringServiceApi } from '@/core/serviceApi/keyring';
import { ellipsisAddress } from '@/utils/address';
import { replaceToFirst } from '@/utils/navigation';
import { toast } from '@/components2024/Toast';
import { setAccountNeedsBackupReminder } from '@/hooks/account';
import { ensureWalletUnlockedForAction } from '@/utils/walletUnlock';
import * as SecretVault from '@/core/utils/secretVault';

function MainListBlocks() {
  const { t } = useTranslation();
  const { styles, colorsTurbo } = useThemeTurbo({ getStyle });
  const { seedPhraseList, handleAddSeedPhraseAddress2024 } = useSeedPhrase();
  const { bottom } = useSafeAreaInsets();
  const creatingRef = useRef(false);

  const handleCreateNewSeed = React.useCallback(async () => {
    if (creatingRef.current) {
      return;
    }
    if (!(await ensureWalletUnlockedForAction())) {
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
    <TouchableWithoutFeedback
      onPress={() => {
        Keyboard.dismiss();
      }}>
      <ScrollView
        style={styles.container}
        contentContainerStyle={[
          styles.content,
          { paddingBottom: Math.max(bottom, 20) },
        ]}>
        <TouchableOpacity
          style={styles.titleContainer}
          onPress={handleCreateNewSeed}>
          <Text style={styles.titleText}>
            {t('page.nextComponent.createNewAddress.createNewSeedPhrase')}
          </Text>
          <IcRightArrow
            color={colorsTurbo['neutral-title-1']}
            width={12}
            height={12}
          />
        </TouchableOpacity>

        {Boolean(seedPhraseList.length) &&
          seedPhraseList.map((item, index) => (
            <SeedPhraseGroup
              onAddAddress={handleAddSeedPhraseAddress2024}
              key={index}
              index={index}
              data={item}
              style={styles.group}
            />
          ))}
      </ScrollView>
    </TouchableWithoutFeedback>
  );
}

function CreateSelectMethod(): JSX.Element {
  const { colorsTurbo } = useThemeTurbo({ getStyle });
  return (
    <NormalScreenContainer
      overwriteStyle={{
        backgroundColor: colorsTurbo['neutral-bg-0'],
      }}>
      <MainListBlocks />
    </NormalScreenContainer>
  );
}

const getStyle = createGetStylesTurbo(({ colorsTurbo, isLight }) => ({
  titleContainer: {
    display: 'flex',
    flexWrap: 'nowrap',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    width: '100%',
    padding: 16,
    borderRadius: 16,
    borderCurve: 'continuous',
    backgroundColor: isLight
      ? colorsTurbo['neutral-bg-1']
      : colorsTurbo['neutral-bg-2'],
  },
  marginTop: {
    marginTop: 28,
  },
  titleText: {
    fontFamily: 'SF Pro Rounded',
    fontSize: 16,
    fontWeight: '700',
    lineHeight: 20,
    textAlign: 'left',
    color: colorsTurbo['neutral-title-1'],
    // marginRight: 4,
  },
  tipText: {
    color: colorsTurbo['neutral-secondary'],
    fontWeight: '400',
    fontSize: 17,
    lineHeight: 22,
    textAlign: 'left',
    fontFamily: 'SF Pro Rounded',
    marginTop: 10,
    marginBottom: 12,
  },
  listItem: {
    position: 'relative',
    width: '100%',
    // marginBottom: 12,
    borderRadius: 30,
    borderCurve: 'continuous',
    display: 'flex',
    alignItems: 'flex-start',
    // padding: 24,
    // gap: 10,
  },
  text: {
    color: colorsTurbo['neutral-secondary'],
    fontWeight: '400',
    fontSize: 17,
    marginTop: 34,
    marginBottom: 12,
    textAlign: 'center',
    fontFamily: 'SF Pro Rounded',
  },
  container: {
    flex: 1,
    display: 'flex',
  },
  content: {
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 24,
  },
  inputContainer: {
    marginVertical: 8,
    display: 'flex',
    justifyContent: 'center',
    alignItems: 'center',
  },
  addressText: {
    fontSize: 16,
    lineHeight: 20,
    fontWeight: '400',
    color: colorsTurbo['neutral-secondary'],
    fontFamily: 'SF Pro Rounded',
  },
  inputInner: {
    width: '100%',
    textAlignVertical: 'center',
    height: 54,
    padding: 0,
    fontSize: 36,
    borderWidth: 0,
    backgroundColor: 'transparent',
    lineHeight: 42,
    fontWeight: '700',
    color: colorsTurbo['neutral-title-1'],
    fontFamily: 'SF Pro Rounded',
    textAlign: 'center',
  },
  group: {
    width: '100%',
    backgroundColor: isLight
      ? colorsTurbo['neutral-bg-1']
      : colorsTurbo['neutral-bg-2'],
    borderRadius: 16,
    borderCurve: 'continuous',
  },
}));

export default CreateSelectMethod;
