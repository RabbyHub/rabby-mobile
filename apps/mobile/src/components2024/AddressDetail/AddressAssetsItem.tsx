import React, { useMemo } from 'react';
import { useThemeTurbo } from '@/hooks/theme';
import { KeyringAccountWithAlias } from '@/hooks/account';
import { formatAssetUsdValue } from '@/utils/number';
import { KEYRING_TYPE } from '@rabby-wallet/keyring-utils';
import { useTranslation } from 'react-i18next';
import { LedgerHDPathTypeLabel, useAccountsInfo } from '@/hooks/useAccountInfo';
import { useAddressSource } from '@/hooks/useAddressSource';
import { GnosisSafeInfoBar } from './GnosisSafeInfoBar';
import { SeedPhraseBar } from './SeedPhraseBar';
import { createGetStylesTurbo } from '@/utils/styles';
import { Card } from '../Card';
import { Item } from './Item';

interface AddressInfoProps {
  account: KeyringAccountWithAlias;
  active?: boolean;
  onCancel: () => void;
}

export const AddressAssetsItem: React.FC<AddressInfoProps> = props => {
  const { account, active, onCancel } = props;
  const { styles } = useThemeTurbo({ getStyle });
  const { t } = useTranslation();

  const useValue = useMemo(() => {
    return formatAssetUsdValue(account.balance || 0);
  }, [account.balance]);

  const accountInfo = useAccountsInfo(
    account.type,
    account.address,
    account.brandName,
  );

  const source = useAddressSource({
    type: account.type,
    brandName: account.brandName,
    byImport: account.byImport,
    address: account.address,
    needPassphrase: account.needPassphrase,
  });

  const fallbackHdPathTypeLabel = account.hdPathType
    ? LedgerHDPathTypeLabel[
        account.hdPathType as keyof typeof LedgerHDPathTypeLabel
      ] || account.hdPathType
    : '';
  const fallbackHdPathValue =
    fallbackHdPathTypeLabel && account.hdPathIndex !== undefined
      ? `${fallbackHdPathTypeLabel} #${account.hdPathIndex + 1}`
      : '';
  const hdPathValue = accountInfo
    ? `${accountInfo.hdPathTypeLabel} #${accountInfo.index}`
    : fallbackHdPathValue;

  return (
    <Card style={styles.card}>
      <Item
        label={t('page.addressDetail.assets')}
        value={useValue}
        labelStyle={styles.fixedLabel}
      />
      <Item
        label={t('page.addressDetail.source')}
        value={source}
        labelStyle={styles.fixedLabel}
      />

      {account.type === KEYRING_TYPE.HdKeyring && (
        <Item style={styles.subItemView}>
          <SeedPhraseBar account={account} onCancel={onCancel} />
        </Item>
      )}

      {account.type === KEYRING_TYPE.GnosisKeyring ? (
        <GnosisSafeInfoBar
          active={active}
          address={account.address}
          type={account.type}
          brandName={account.brandName}
        />
      ) : null}

      {hdPathValue ? (
        <Item
          label={t('page.addressDetail.hd-path')}
          value={hdPathValue}
          labelStyle={styles.fixedLabel}
        />
      ) : null}
    </Card>
  );
};

const getStyle = createGetStylesTurbo(({}) => ({
  card: {
    gap: 24,
    marginHorizontal: 16,
    width: 'auto',
  },
  subItemView: {
    marginTop: -12,
  },
  // Keep the label at its natural width so a long value wraps instead of
  // squeezing the label below its longest word (ru/fr broke words mid-way).
  fixedLabel: {
    flexShrink: 0,
  },
}));
