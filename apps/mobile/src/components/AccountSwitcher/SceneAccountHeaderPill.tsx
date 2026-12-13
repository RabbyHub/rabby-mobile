import React, { useCallback, useEffect, useMemo, useRef } from 'react';

import {
  switchSceneCurrentAccount,
  toggleUseAllAccountsOnScene,
  usePreFetchBeforeEnterScene,
  useSceneAccountInfo,
} from '@/hooks/accountsSwitcher';
import { isSameAccount } from '@/utils/isSameAccount';

import { getAccountIdentityKey } from './accountSelectHelpers';
import {
  AccountHeaderPill,
  type AccountHeaderPillProps,
  type AccountHeaderPillVariant,
} from './AccountHeaderPill';
import { AccountSwitcherAopProps, useAccountSceneVisible } from './hooks';
import type { StackedWalletAvatarAccount } from './StackedWalletAvatars';

const EMPTY_ACCOUNTS: readonly StackedWalletAvatarAccount[] = [];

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
    isSceneSupportAllAccounts,
    isSceneUsingAllAccounts,
    sceneCurrentAccount,
    finalSceneCurrentAccount,
    sceneCurrentAccountDepKey,
    myAddresses = EMPTY_ACCOUNTS,
    safeAddresses = EMPTY_ACCOUNTS,
    watchAddresses = EMPTY_ACCOUNTS,
  } = useSceneAccountInfo({ forScene });

  // 支持全部钱包的场景（如 MultiHistory）首次进入默认切回全部钱包，对齐旧顶栏行为并兼容非首页入口
  const hasDefaultedAllAccountsRef = useRef(false);
  useEffect(() => {
    hasDefaultedAllAccountsRef.current = false;
  }, [forScene]);
  useEffect(() => {
    if (
      disableSwitch ||
      !isSceneSupportAllAccounts ||
      hasDefaultedAllAccountsRef.current
    ) {
      return;
    }
    hasDefaultedAllAccountsRef.current = true;
    toggleUseAllAccountsOnScene(forScene, true);
  }, [disableSwitch, forScene, isSceneSupportAllAccounts]);

  const resolvedDepKey =
    sceneCurrentAccountDepKey ??
    (isSceneUsingAllAccounts
      ? 'all'
      : getAccountIdentityKey(finalSceneCurrentAccount));
  const currentKey = getAccountIdentityKey(sceneCurrentAccount);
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

  const allAccounts = useMemo(() => {
    // MultiHistory 全部钱包模式仅查普通钱包 Top 10，有普通钱包时不补入 Safe/Watch 避免误导；
    // 无普通钱包时兜底展示 Safe/Watch，确保切换胶囊仍可见可点
    if (forScene === 'MultiHistory' && myAddresses.length > 0) {
      return myAddresses.slice(0, 3);
    }
    return (
      myAddresses.length >= 3
        ? myAddresses
        : [...myAddresses, ...safeAddresses, ...watchAddresses]
    ).slice(0, 3);
  }, [forScene, myAddresses, safeAddresses, watchAddresses]);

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
