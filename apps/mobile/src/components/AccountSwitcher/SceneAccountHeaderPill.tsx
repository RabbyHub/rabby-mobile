import React, { useCallback, useEffect, useMemo, useRef } from 'react';
import type { KeyringAccount } from '@rabby-wallet/keyring-utils';

import {
  switchSceneCurrentAccount,
  usePreFetchBeforeEnterScene,
  useSceneAccountInfo,
} from '@/hooks/accountsSwitcher';
import { isSameAccount } from '@/utils/isSameAccount';

import {
  AccountHeaderPill,
  type AccountHeaderPillProps,
  type AccountHeaderPillVariant,
} from './AccountHeaderPill';
import { AccountSwitcherAopProps, useAccountSceneVisible } from './hooks';
import type { StackedWalletAvatarAccount } from './StackedWalletAvatars';

const EMPTY_ACCOUNTS: readonly StackedWalletAvatarAccount[] = [];

const toAccountKey = (
  a?: Pick<KeyringAccount, 'address' | 'brandName' | 'type'> | null,
) => (a ? `${a.address.toLowerCase()}-${a.brandName}-${a.type}` : '');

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

  // 仅在场景账户与 store 不一致时同步一次，避免余额刷新引起重复写入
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
