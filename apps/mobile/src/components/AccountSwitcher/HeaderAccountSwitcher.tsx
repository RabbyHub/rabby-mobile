import React, { useEffect, useMemo } from 'react';
import { StyleProp, TouchableOpacity, View, ViewStyle } from 'react-native';

import { WalletIcon } from '@/components2024/WalletIcon/WalletIcon';
import { apiContact } from '@/core/apis';
import {
  switchSceneCurrentAccount,
  usePreFetchBeforeEnterScene,
  useSceneAccountInfo,
} from '@/hooks/accountsSwitcher';
import { useThemeTurbo } from '@/hooks/theme';
import { ellipsisAddress } from '@/utils/address';
import { createGetStylesTurbo } from '@/utils/styles';
import { CaretArrowIconCC } from '@/components/Icons/CaretArrowIconCC';
import { Text } from '@/components/Typography';

import { AccountSwitcherAopProps, useAccountSceneVisible } from './hooks';

const formatDefaultAliasInHeader = (address: string) => {
  const prefixLength = /^0x/i.test(address) ? 2 : 0;
  return `${address.slice(0, prefixLength + 6)}...${address.slice(-4)}`;
};

const getHeaderAccountName = (
  address: string,
  aliasName?: string,
  formatDefaultAliasAsAddress = false,
) => {
  const fallbackAlias =
    apiContact.getAliasName(address) || ellipsisAddress(address);
  const finalAlias = aliasName || fallbackAlias;

  return formatDefaultAliasAsAddress &&
    finalAlias.toLowerCase() === ellipsisAddress(address).toLowerCase()
    ? formatDefaultAliasInHeader(address)
    : finalAlias;
};

export function HeaderAccountSwitcher({
  forScene,
  disableSwitch = false,
  onDisabledPress,
  formatDefaultAliasAsAddress = false,
  hideAccountName = false,
  showCaretWhenDisabled = false,
  maxWidth = 180,
  style,
}: AccountSwitcherAopProps<{
  disableSwitch?: boolean;
  onDisabledPress?: () => void;
  formatDefaultAliasAsAddress?: boolean;
  hideAccountName?: boolean;
  showCaretWhenDisabled?: boolean;
  maxWidth?: number;
  style?: StyleProp<ViewStyle>;
}>) {
  const { styles, colorsTurbo } = useThemeTurbo({ getStyle });
  const { isVisible, toggleSceneVisible } = useAccountSceneVisible(forScene);
  const { preFetchData } = usePreFetchBeforeEnterScene();
  const { isSceneUsingAllAccounts, finalSceneCurrentAccount } =
    useSceneAccountInfo({
      forScene,
    });

  useEffect(() => {
    if (!isSceneUsingAllAccounts && finalSceneCurrentAccount) {
      switchSceneCurrentAccount(forScene, finalSceneCurrentAccount, {
        maybeReEntrant: true,
      });
    }
  }, [finalSceneCurrentAccount, forScene, isSceneUsingAllAccounts]);

  const accountName = useMemo(() => {
    if (!finalSceneCurrentAccount?.address) {
      return '';
    }

    return getHeaderAccountName(
      finalSceneCurrentAccount.address,
      finalSceneCurrentAccount.aliasName,
      formatDefaultAliasAsAddress,
    );
  }, [finalSceneCurrentAccount, formatDefaultAliasAsAddress]);

  if (!finalSceneCurrentAccount) {
    return null;
  }

  return (
    <View style={[styles.accountSelectorContainer, { maxWidth }, style]}>
      <View style={styles.accountSelectorWidthLimiter}>
        <TouchableOpacity
          disabled={disableSwitch && !onDisabledPress}
          style={styles.accountSelector}
          onPress={() => {
            if (disableSwitch) {
              onDisabledPress?.();
              return;
            }
            const nextVisible = !isVisible;
            toggleSceneVisible(forScene, nextVisible);
            if (nextVisible) {
              preFetchData();
            }
          }}>
          <WalletIcon
            width={18}
            height={18}
            type={finalSceneCurrentAccount.brandName}
            address={finalSceneCurrentAccount.address}
          />
          {!hideAccountName && (
            <Text style={styles.accountName} numberOfLines={1}>
              {accountName}
            </Text>
          )}
          {(!disableSwitch || showCaretWhenDisabled) && (
            <CaretArrowIconCC
              dir="down"
              style={isVisible ? styles.reverseCaret : null}
              width={14}
              height={14}
              bgColor={colorsTurbo['neutral-bg-5']}
              lineColor={
                disableSwitch
                  ? colorsTurbo['neutral-foot']
                  : colorsTurbo['neutral-title-1']
              }
            />
          )}
        </TouchableOpacity>
      </View>
    </View>
  );
}

const getStyle = createGetStylesTurbo(({ colorsTurbo }) => ({
  accountSelectorContainer: {
    flexShrink: 1,
    minWidth: 0,
  },
  accountSelectorWidthLimiter: {
    maxWidth: '100%',
    minWidth: 0,
    flexShrink: 1,
    alignSelf: 'flex-end',
  },
  accountSelector: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    maxWidth: '100%',
    minWidth: 0,
    backgroundColor: colorsTurbo['neutral-bg-5'],
    borderWidth: 1,
    borderColor: colorsTurbo['neutral-line'],
    borderRadius: 8,
    borderCurve: 'continuous',
    paddingHorizontal: 8,
    paddingVertical: 6,
  },
  accountName: {
    fontFamily: 'SF Pro Rounded',
    fontSize: 14,
    fontWeight: '500',
    lineHeight: 18,
    color: colorsTurbo['neutral-foot'],
    flexShrink: 1,
    minWidth: 0,
  },
  reverseCaret: {
    transform: [{ rotate: '180deg' }],
  },
}));
