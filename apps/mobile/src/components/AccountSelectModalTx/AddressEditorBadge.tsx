import { TouchableOpacity, View } from 'react-native';

import { useThemeTurbo } from '@/hooks/theme';
import { createGetStylesTurbo } from '@/utils/styles';
import { RcEditPenCC } from '@/assets/icons/send';
import { touchedFeedback } from '@/utils/touch';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useAliasNameEditModal } from '@/components2024/AliasNameEditModal/useAliasNameEditModal';
import type { KeyringAccountWithAlias } from '@/hooks/account';
import { useAccounts } from '@/hooks/account';
import { useTranslation } from 'react-i18next';
import {
  contactServiceApi,
  getContactAliasSnapshot,
} from '@/core/serviceApi/contact';
import { isValidHexAddress } from '@metamask/utils';
import { IS_IOS } from '@/core/native/utils';
import { Text } from '@/components/Typography';

export function AddressEditorBadge({
  style,
  account,
  onUpdatedAlias,
}: {
  account: KeyringAccountWithAlias;
  onUpdatedAlias?: (ctx: {
    account: KeyringAccountWithAlias;
    newAlias: string;
  }) => void;
} & RNViewProps) {
  const { styles, colorsTurbo } = useThemeTurbo({ getStyle });

  const editAliasName = useAliasNameEditModal();

  const { t } = useTranslation();

  const [storedAlias, setStoredAlias] = useState('');
  const fetchAlias = useCallback(() => {
    if (isValidHexAddress(account.address as `0x${string}`)) {
      const alias = getContactAliasSnapshot(account.address, {
        keepEmptyIfNotFound: true,
      })?.alias;
      setStoredAlias(alias || '');
    }
  }, [account.address]);
  useEffect(() => {
    fetchAlias();
  }, [fetchAlias]);

  return (
    <TouchableOpacity
      activeOpacity={0.6}
      style={[styles.container, style]}
      onPress={() => {
        touchedFeedback();

        editAliasName.show(
          {
            ...account,
            aliasName: storedAlias || account.aliasName,
          },
          undefined,
          alias => {
            if (alias.trim().length) {
              void contactServiceApi
                .updateAlias({
                  address: account.address,
                  name: alias,
                })
                .then(() => {
                  fetchAlias();
                  onUpdatedAlias?.({ account, newAlias: alias });
                })
                .catch(error => {
                  console.error(
                    '[AddressEditorBadge] update alias failed',
                    error,
                  );
                });
            }
          },
        );
      }}>
      <RcEditPenCC color={colorsTurbo['brand-default']} />
      <Text style={styles.addressText} numberOfLines={1} ellipsizeMode="middle">
        {storedAlias ||
          t('page.selectAccountSheetModal.addressEditorBadge.nameUnknown')}
      </Text>
    </TouchableOpacity>
  );
}

const getStyle = createGetStylesTurbo(({ colorsTurbo }) => ({
  container: {
    paddingVertical: 4,
    paddingHorizontal: 12,
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 4,
    backgroundColor: colorsTurbo['brand-light-1'],
    borderRadius: 12,
    borderCurve: 'continuous',
    height: 26,
  },
  containerNoAddr: {
    minWidth: 146,
  },
  addressText: {
    maxWidth: '60%',
    color: colorsTurbo['brand-default'],
    fontFamily: 'SF Pro Rounded',
    fontSize: 14,
    fontWeight: '500',
    lineHeight: 20,
    marginLeft: 2,
    ...(IS_IOS && {
      position: 'relative',
      top: -2,
    }),
  },
}));
