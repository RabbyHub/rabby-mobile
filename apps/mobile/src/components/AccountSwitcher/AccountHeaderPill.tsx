import React, { useCallback, useEffect, useMemo, useRef } from 'react';
import { StyleProp, TouchableOpacity, View, ViewStyle } from 'react-native';
import { useTranslation } from 'react-i18next';
import { isSameAddress } from '@rabby-wallet/base-utils/dist/isomorphic/address';
import type { KeyringAccount } from '@rabby-wallet/keyring-utils';

import RcIconRightCC from '@/assets2024/icons/common/right-cc.svg';
import { CaretArrowIconCC } from '@/components/Icons/CaretArrowIconCC';
import { Text } from '@/components/Typography';
import { WalletIcon } from '@/components2024/WalletIcon/WalletIcon';
import { apiContact } from '@/core/apis';
import {
  switchSceneCurrentAccount,
  usePreFetchBeforeEnterScene,
  useSceneAccountInfo,
} from '@/hooks/accountsSwitcher';
import { useTheme2024 } from '@/hooks/theme';
import { ellipsisAddress } from '@/utils/address';
import { isSameAccount } from '@/utils/isSameAccount';
import { createGetStyles2024 } from '@/utils/styles';

import { AccountSwitcherAopProps, useAccountSceneVisible } from './hooks';
import {
  StackedWalletAvatars,
  type StackedWalletAvatarAccount,
} from './StackedWalletAvatars';

const EMPTY_ACCOUNTS: readonly StackedWalletAvatarAccount[] = [];
const DEFAULT_ALIGN = {
  navigate: 'flex-start',
  labeled: 'center',
  compact: 'flex-end',
} as const;

export type AccountHeaderPillVariant =
  | 'navigate'
  | 'compact'
  | 'labeled'
  | 'static';
export type AccountHeaderPillAlign = 'flex-start' | 'center' | 'flex-end';
export type AccountHeaderPillAccount = Pick<
  KeyringAccount,
  'address' | 'type' | 'brandName'
> & { aliasName?: string };

export type AccountHeaderPillProps = {
  variant: AccountHeaderPillVariant;
  account?: AccountHeaderPillAccount | null;
  isAllAccounts?: boolean;
  allAccounts?: readonly StackedWalletAvatarAccount[];
  allLabel?: string;
  isOpen?: boolean;
  /** 视觉禁用态；未传 `onDisabledPress` 时同步禁用点击 */
  disabled?: boolean;
  onDisabledPress?: () => void;
  align?: AccountHeaderPillAlign;
  maxWidth?: number;
  avatarSize?: number;
  formatDefaultAliasAsAddress?: boolean;
  onPress?: () => void;
  style?: StyleProp<ViewStyle>;
  testID?: string;
};

const toAccountKey = (
  a?: Pick<KeyringAccount, 'address' | 'brandName' | 'type'> | null,
) => (a ? `${a.address.toLowerCase()}-${a.brandName}-${a.type}` : '');

export function resolveAccountHeaderDisplayName(
  account: AccountHeaderPillAccount | null | undefined,
  formatDefaultAliasAsAddress = false,
): string {
  if (!account?.address) {
    return '';
  }
  const shortAddr = ellipsisAddress(account.address);
  const alias =
    account.aliasName?.trim() ||
    apiContact.getAliasName(account.address)?.trim() ||
    shortAddr;
  if (
    alias.toLowerCase() === shortAddr.toLowerCase() ||
    isSameAddress(alias, account.address)
  ) {
    if (!formatDefaultAliasAsAddress) {
      return shortAddr;
    }
    const prefix = /^0x/i.test(account.address) ? 2 : 0;
    return `${account.address.slice(0, prefix + 6)}...${account.address.slice(
      -4,
    )}`;
  }
  return alias;
}

/** 统一顶部地址指示/切换胶囊（不依赖模糊/液态玻璃） */
export const AccountHeaderPill: React.FC<AccountHeaderPillProps> = ({
  variant,
  account,
  isAllAccounts = false,
  allAccounts = EMPTY_ACCOUNTS,
  allLabel,
  isOpen = false,
  disabled = false,
  onDisabledPress,
  align,
  maxWidth = 180,
  avatarSize = 18,
  formatDefaultAliasAsAddress = false,
  onPress,
  style,
  testID,
}) => {
  const { styles, colors2024 } = useTheme2024({ getStyle });
  const { t } = useTranslation();

  const stackedCandidates = useMemo(
    () =>
      allAccounts.length ? allAccounts : account ? [account] : EMPTY_ACCOUNTS,
    [account, allAccounts],
  );
  const displayName = useMemo(
    () =>
      isAllAccounts
        ? allLabel || t('component.AccountSelector.allWallets')
        : resolveAccountHeaderDisplayName(account, formatDefaultAliasAsAddress),
    [account, allLabel, formatDefaultAliasAsAddress, isAllAccounts, t],
  );

  if (isAllAccounts ? !stackedCandidates.length : !account) {
    return null;
  }

  const avatarNode = isAllAccounts ? (
    <StackedWalletAvatars
      accounts={stackedCandidates}
      size={avatarSize}
      maxCount={3}
      borderColor={colors2024['neutral-bg-4']}
    />
  ) : account ? (
    <WalletIcon
      width={avatarSize}
      height={avatarSize}
      borderRadius={Math.max(4, Math.round(avatarSize * 0.3))}
      type={account.brandName || account.type}
      address={account.address}
    />
  ) : null;

  if (variant === 'static') {
    return (
      <View
        testID={testID}
        style={[
          styles.staticContainer,
          { maxWidth },
          align ? { alignSelf: align } : null,
          style,
        ]}>
        {avatarNode}
        {!!displayName && (
          <Text style={styles.staticName} numberOfLines={1}>
            {displayName}
          </Text>
        )}
      </View>
    );
  }

  return (
    <View style={[styles.outerContainer, { maxWidth }, style]}>
      <View
        style={[
          styles.widthLimiter,
          { alignSelf: align ?? DEFAULT_ALIGN[variant] },
        ]}>
        <TouchableOpacity
          testID={testID}
          disabled={disabled ? !onDisabledPress : !onPress}
          activeOpacity={0.7}
          style={[
            styles.pill,
            variant === 'compact' ? styles.pillCompact : styles.pillLabeled,
            disabled && styles.pillDisabled,
          ]}
          onPress={disabled ? onDisabledPress : onPress}>
          {avatarNode}
          {variant !== 'compact' && !!displayName && (
            <Text style={styles.pillLabel} numberOfLines={1}>
              {displayName}
            </Text>
          )}
          {variant === 'navigate' ? (
            <RcIconRightCC
              width={14}
              height={14}
              color={colors2024['neutral-foot']}
            />
          ) : (
            <CaretArrowIconCC
              dir="down"
              style={isOpen ? styles.reverseCaret : null}
              width={14}
              height={14}
              bgColor={colors2024['neutral-bg-5']}
              lineColor={
                colors2024[disabled ? 'neutral-foot' : 'neutral-title-1']
              }
            />
          )}
        </TouchableOpacity>
      </View>
    </View>
  );
};

export type SceneAccountHeaderPillProps = AccountSwitcherAopProps<
  Omit<
    AccountHeaderPillProps,
    | 'variant'
    | 'account'
    | 'isAllAccounts'
    | 'allAccounts'
    | 'isOpen'
    | 'disabled'
    | 'onPress'
  > & {
    variant?: Exclude<AccountHeaderPillVariant, 'navigate'>;
    disableSwitch?: boolean;
    onPressOverride?: () => void;
  }
>;

const StaticScenePill: React.FC<SceneAccountHeaderPillProps> = ({
  forScene,
  variant: _v,
  disableSwitch: _d,
  onDisabledPress: _dp,
  onPressOverride: _op,
  ...rest
}) => {
  const { finalSceneCurrentAccount } = useSceneAccountInfo({ forScene });
  return (
    <AccountHeaderPill
      {...rest}
      variant="static"
      account={finalSceneCurrentAccount}
      isAllAccounts={false}
    />
  );
};

const InteractiveScenePill: React.FC<
  SceneAccountHeaderPillProps & {
    variant: Exclude<AccountHeaderPillVariant, 'navigate' | 'static'>;
  }
> = ({
  forScene,
  variant,
  disableSwitch = false,
  onDisabledPress,
  onPressOverride,
  ...rest
}) => {
  const { isVisible, toggleSceneVisible } = useAccountSceneVisible(forScene);
  const { preFetchData } = usePreFetchBeforeEnterScene();
  const {
    isSceneUsingAllAccounts,
    sceneCurrentAccount,
    finalSceneCurrentAccount,
    sceneCurrentAccountDepKey,
    myAddresses = EMPTY_ACCOUNTS,
    safeAddresses = EMPTY_ACCOUNTS,
    watchAddresses = EMPTY_ACCOUNTS,
  } = useSceneAccountInfo({ forScene });

  const resolvedDepKey =
    sceneCurrentAccountDepKey ??
    (isSceneUsingAllAccounts ? 'all' : toAccountKey(finalSceneCurrentAccount));
  const currentKey = toAccountKey(sceneCurrentAccount);
  const latestRef = useRef({ sceneCurrentAccount, finalSceneCurrentAccount });
  latestRef.current = { sceneCurrentAccount, finalSceneCurrentAccount };

  useEffect(() => {
    const { sceneCurrentAccount: stored, finalSceneCurrentAccount: target } =
      latestRef.current;
    if (
      disableSwitch ||
      isSceneUsingAllAccounts ||
      !target ||
      isSameAccount(stored, target)
    ) {
      return;
    }
    switchSceneCurrentAccount(forScene, target, { maybeReEntrant: true });
  }, [
    currentKey,
    disableSwitch,
    forScene,
    isSceneUsingAllAccounts,
    resolvedDepKey,
  ]);

  const allAccounts = useMemo(
    () =>
      (myAddresses.length >= 3
        ? myAddresses
        : [...myAddresses, ...safeAddresses, ...watchAddresses]
      ).slice(0, 3),
    [myAddresses, safeAddresses, watchAddresses],
  );

  const handlePress = useCallback(() => {
    if (onPressOverride) {
      return onPressOverride();
    }
    const next = !isVisible;
    toggleSceneVisible(forScene, next);
    if (next) {
      preFetchData();
    }
  }, [forScene, isVisible, onPressOverride, preFetchData, toggleSceneVisible]);

  return (
    <AccountHeaderPill
      {...rest}
      variant={variant}
      account={finalSceneCurrentAccount}
      isAllAccounts={isSceneUsingAllAccounts}
      allAccounts={allAccounts}
      isOpen={!!isVisible}
      disabled={disableSwitch}
      onDisabledPress={onDisabledPress}
      onPress={handlePress}
    />
  );
};

/** 场景头部胶囊：静态模式独立子组件，不订阅弹窗显隐与预拉取 */
export const SceneAccountHeaderPill: React.FC<
  SceneAccountHeaderPillProps
> = props =>
  props.variant === 'static' ? (
    <StaticScenePill {...props} />
  ) : (
    <InteractiveScenePill {...props} variant={props.variant ?? 'compact'} />
  );

const labelBase = {
  flexShrink: 1,
  minWidth: 0,
  fontFamily: 'SF Pro Rounded',
  fontSize: 14,
  lineHeight: 18,
} as const;

const getStyle = createGetStyles2024(({ colors2024 }) => ({
  outerContainer: { flexShrink: 1, minWidth: 0 },
  widthLimiter: { maxWidth: '100%', minWidth: 0, flexShrink: 1 },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    maxWidth: '100%',
    minWidth: 0,
    minHeight: 32,
    backgroundColor: colors2024['neutral-bg-5'],
    borderWidth: 1,
    borderColor: colors2024['neutral-line'],
    borderRadius: 9999,
    borderCurve: 'continuous',
  },
  pillCompact: { gap: 4, paddingHorizontal: 8, paddingVertical: 5 },
  pillLabeled: { gap: 6, paddingHorizontal: 10, paddingVertical: 6 },
  pillDisabled: { opacity: 0.7 },
  pillLabel: {
    ...labelBase,
    fontWeight: '700',
    color: colors2024['neutral-title-1'],
  },
  staticContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flexShrink: 1,
    minWidth: 0,
  },
  staticName: {
    ...labelBase,
    fontWeight: '500',
    color: colors2024['neutral-foot'],
  },
  reverseCaret: { transform: [{ rotate: '180deg' }] },
}));
