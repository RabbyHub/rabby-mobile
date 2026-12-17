import { useTheme2024 } from '@/hooks/theme';
import React from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import NormalScreenContainer from '@/components/ScreenContainer/NormalScreenContainer';
import { default as SeedCreateSuccessSVG } from '@/assets/icons/address/seed-create-success.svg';
import { ICloudIcon } from '@/assets/icons/address/icloud-icon';
import { GDriveIcon } from '@/assets/icons/address/gdrive-icon';
import { ManualIcon } from '@/assets/icons/address/manual-icon';
import { WalletItem } from './components/WalletItem';
import { apiMnemonic } from '@/core/apis';
import { keyringServiceApi } from '@/core/serviceApi/keyring';
import { useCreateAddressProc } from '@/hooks/address/useNewUser';
import { KEYRING_CLASS } from '@rabby-wallet/keyring-utils';
import { navigateDeprecated } from '@/utils/navigation';
import { RootNames } from '@/constant/layout';
import {
  createGlobalBottomSheetModal2024,
  removeGlobalBottomSheetModal2024,
} from '@/components2024/GlobalBottomSheetModal';
import { MODAL_NAMES } from '@/components2024/GlobalBottomSheetModal/types';
import { IS_IOS } from '@/core/native/utils';
import { useNavigation } from '@react-navigation/native';
import { Text } from '@/components/Typography';
import type { AppColorsVariants } from '@/utils/styles';

const getStyles = (colors: AppColorsVariants) =>
  StyleSheet.create({
    walletItem: {
      marginBottom: 16,
      borderRadius: 8,
      borderCurve: 'continuous',
      height: 64,
      gap: 4,
    },
    hero: {
      alignItems: 'center',
      marginBottom: 66,
      gap: 12,
    },
    heroTitle: {
      color: colors['green-default'],
      fontSize: 18,
      fontWeight: '500',
      lineHeight: 21,
    },
    body: {
      paddingHorizontal: 20,
      alignItems: 'center',
    },
    bodyTitle: {
      color: colors['neutral-title-1'],
      fontSize: 20,
      fontWeight: '500',
      lineHeight: 24,
      marginBottom: 12,
    },
    bodyDesc: {
      color: colors['neutral-foot'],
      fontSize: 14,
      lineHeight: 18,
      textAlign: 'center',
      marginBottom: 32,
    },
  });

export const PreCreateSeedPhraseScreen = () => {
  const { classicalColors: colors } = useTheme2024();
  const styles = React.useMemo(() => getStyles(colors), [colors]);
  const { t } = useTranslation();
  const nav = useNavigation();
  const { storeSeedPharse, storeAddressList } = useCreateAddressProc();
  const [seedReady, setSeedReady] = React.useState(false);

  const handleBackupToCloud = React.useCallback(() => {
    if (!seedReady) {
      return;
    }
    const id = createGlobalBottomSheetModal2024({
      name: MODAL_NAMES.SEED_PHRASE_BACKUP_TO_CLOUD,
      bottomSheetModalProps: {
        enableDynamicSizing: true,
        maxDynamicContentSize: 460,
      },
      onDone: () => {
        setTimeout(() => {
          removeGlobalBottomSheetModal2024(id);
        }, 0);
      },
      onUnavailable: () => {
        setTimeout(() => {
          removeGlobalBottomSheetModal2024(id);
        }, 0);
        nav.goBack();
      },
    });
  }, [nav, seedReady]);

  const handleBackupToPaper = React.useCallback(() => {
    if (!seedReady) {
      return;
    }
    navigateDeprecated(RootNames.StackAddress, {
      screen: RootNames.CreateMnemonic,
    });
  }, [seedReady]);

  React.useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const seedPhrase = await apiMnemonic.generatePreMnemonic();
        if (cancelled) {
          return;
        }
        const Keyring = (await keyringServiceApi.getKeyringClassForType(
          KEYRING_CLASS.MNEMONIC,
        )) as any;
        const keyring = new Keyring({ mnemonic: seedPhrase, passphrase: '' });
        const accountsToCreate: any[] = keyring?.getAddresses(0, 1) ?? [];
        storeSeedPharse(seedPhrase);
        storeAddressList(
          accountsToCreate.map(acc => ({
            address: acc.address,
            aliasName: '',
            index: acc.index,
          })),
        );
        if (!cancelled) {
          setSeedReady(true);
        }
      } catch (error) {
        console.error(
          '[PreCreateSeedPhraseScreen] generatePreMnemonic failed',
          error,
        );
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [storeAddressList, storeSeedPharse]);

  return (
    <NormalScreenContainer>
      <View style={styles.hero}>
        <SeedCreateSuccessSVG />
        <Text style={styles.heroTitle}>
          {t('page.newAddress.seedPhrase.createdSuccess')}
        </Text>
      </View>
      <View style={styles.body}>
        <Text style={styles.bodyTitle}>
          {t('page.newAddress.seedPhrase.chooseBackupMethodTitle')}
        </Text>
        <Text style={styles.bodyDesc}>
          {t('page.newAddress.seedPhrase.chooseBackupMethodDesc')}
        </Text>
        <WalletItem
          style={styles.walletItem}
          Icon={IS_IOS ? ICloudIcon : GDriveIcon}
          disable={!seedReady}
          title={
            IS_IOS
              ? t('page.newAddress.seedPhrase.icloudBackup')
              : t('page.newAddress.seedPhrase.googleDriveBackup')
          }
          onPress={handleBackupToCloud}
        />
        <WalletItem
          style={styles.walletItem}
          Icon={ManualIcon}
          disable={!seedReady}
          title={t('page.newAddress.seedPhrase.manuallyBackup')}
          onPress={handleBackupToPaper}
        />
      </View>
    </NormalScreenContainer>
  );
};
