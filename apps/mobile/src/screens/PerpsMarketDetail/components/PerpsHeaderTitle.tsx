import { useThemeTurbo } from '@/hooks/theme';
import { createGetStylesTurbo } from '@/utils/styles';
import React, { useImperativeHandle, useMemo, useState } from 'react';
import { TouchableOpacity, View } from 'react-native';

import { AssetAvatar } from '@/components/AssetAvatar';
import { default as RcCaretDownCircleCC } from '@/components/AccountSwitcher/icons/caret-down-circle.svg';
import { default as RcCaretDownCircleDarkCC } from '@/components/AccountSwitcher/icons/caret-down-circle-dark.svg';
import { useTranslation } from 'react-i18next';
import { getAliasName } from '@/core/apis/contact';
import { PerpsAccountTrigger } from '../../PerpsShared/components/PerpsAccountTrigger';
import { resolvePerpsHeaderAccountLabel } from '../../PerpsShared/utils/resolvePerpsHeaderAccountLabel';
import type { Account } from '@/core/startupServices/preference';
import { formatPerpsCoin } from '@/utils/perps';
import { Text } from '@/components/Typography';
import { HeaderBackPressable } from '@/hooks/navigation';
import { PerpsFavoriteButton } from './PerpsFavoriteButton';
import { useCustomHeaderTop } from '@/hooks/useAppLayout';
import { useSystemColumnInset } from '@/components/SafeWindowFrame/backdrop';

import {
  EMPTY_ACCOUNT_QUOTE,
  sameAccountHeader,
  type AccountHeaderHandle,
  type AccountHeaderSnapshot,
} from './account/model';

export const PerpsHeaderTitle = React.memo(
  React.forwardRef<
    AccountHeaderHandle,
    {
      account?: Account | null;
      accountExpanded?: boolean;
      onSelectAccount?: () => void;
      snapshotRef?: React.RefObject<AccountHeaderSnapshot>;
      onSelectCoin?: () => void;
      popupIsOpen: boolean;
      coin: string;
      displayName: string;
      quoteCoin?: string;
      logoUrl?: string;
    }
  >(function PerpsHeaderTitle(
    {
      logoUrl,
      account,
      accountExpanded = false,
      onSelectAccount,
      coin,
      displayName,
      quoteCoin = 'USDC',
      snapshotRef,
      onSelectCoin,
      popupIsOpen,
    },
    ref,
  ) {
    const { styles, colorsTurbo, isLight } = useThemeTurbo({ getStyle });

    const { t } = useTranslation();
    const accountLabel = useMemo(
      () =>
        resolvePerpsHeaderAccountLabel(
          account,
          account?.address ? getAliasName(account.address) : null,
        ),
      [account],
    );
    const headerTop = useCustomHeaderTop();
    const columnInset = useSystemColumnInset();
    const IconCom = isLight ? RcCaretDownCircleCC : RcCaretDownCircleDarkCC;

    const [snapshot, setSnapshot] = useState<AccountHeaderSnapshot>(
      () =>
        snapshotRef?.current ?? { compact: false, quote: EMPTY_ACCOUNT_QUOTE },
    );
    useImperativeHandle(
      ref,
      () => ({
        update: next =>
          setSnapshot(previous =>
            sameAccountHeader(previous, next) ? previous : next,
          ),
      }),
      [],
    );
    const { compact, quote } = snapshot;

    return (
      <View
        style={[
          styles.headerOuter,
          {
            height: HEADER_HEIGHT + headerTop,
            paddingTop: headerTop,
            paddingLeft: 12 + columnInset.left,
            paddingRight: 16 + columnInset.right,
          },
        ]}>
        <View style={styles.headerInner}>
          <View style={styles.headerLeft}>
            <HeaderBackPressable tintColor={colorsTurbo['neutral-title-1']} />
            <AssetAvatar logo={logoUrl} logoStyle={styles.icon} size={26} />
            <TouchableOpacity onPress={onSelectCoin} style={styles.touchable}>
              <Text style={styles.text} numberOfLines={1}>
                {formatPerpsCoin(displayName)}/{quoteCoin}
              </Text>
              <IconCom
                width={18}
                height={18}
                style={[
                  styles.addressCaretIcon,
                  popupIsOpen && styles.reverseCaret,
                ]}
                color={colorsTurbo['neutral-bg-4']}
              />
            </TouchableOpacity>
            {!compact && (
              <View style={styles.favorite}>
                <PerpsFavoriteButton marketName={coin} />
              </View>
            )}
          </View>
          {compact ? (
            <View style={styles.quoteColumn}>
              <Text style={styles.price} numberOfLines={1}>
                {quote.price}
              </Text>
            </View>
          ) : (
            <View style={styles.account}>
              <PerpsAccountTrigger
                address={account?.address}
                brandName={account?.brandName}
                expanded={accountExpanded}
                label={accountLabel || t('component.AccountSelector.title')}
                onPress={onSelectAccount}
                variant="wallet-icon"
              />
            </View>
          )}
        </View>
      </View>
    );
  }),
);

const HEADER_HEIGHT = 56;

const getStyle = createGetStylesTurbo(({ colorsTurbo }) => ({
  headerOuter: {
    height: HEADER_HEIGHT,
    paddingLeft: 12,
    paddingRight: 16,
    justifyContent: 'center',
    // Figma 88081:166461: the status bar and title share the chart's bg-1.
    backgroundColor: colorsTurbo['neutral-bg-1'],
  },
  headerInner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  headerLeft: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flexShrink: 1,
    minWidth: 0,
  },
  touchable: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    flexShrink: 1,
    minWidth: 0,
  },
  text: {
    fontFamily: 'SF Pro Rounded',
    fontWeight: '700',
    fontSize: 17,
    lineHeight: 22,
    color: colorsTurbo['neutral-title-1'],
    flexShrink: 1,
  },
  icon: {
    width: 26,
    height: 26,
    borderRadius: 1000,
    borderCurve: 'continuous',
    backgroundColor: 'white',
  },
  addressCaretIcon: { flexShrink: 0 },
  reverseCaret: { transform: [{ rotate: '180deg' }] },
  favorite: { marginLeft: 2, flexShrink: 0 },
  account: { maxWidth: '32%', alignItems: 'flex-end' },
  quoteColumn: { alignItems: 'flex-end', flexShrink: 0 },
  price: {
    fontFamily: 'SF Pro Rounded',
    fontWeight: '700',
    fontSize: 18,
    lineHeight: 22,
    color: colorsTurbo['neutral-title-1'],
  },
}));
