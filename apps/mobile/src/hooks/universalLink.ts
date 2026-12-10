import { useEffect, useLayoutEffect } from 'react';
import { Linking } from 'react-native';
import { StackActions } from '@react-navigation/native';
import { t } from 'i18next';
import {
  bindKeyringEvent,
  isKeyringUnlockedSnapshot,
} from '@/core/serviceApi/keyring';
import { urlUtils } from '@rabby-wallet/base-utils';
import { browserApis } from './browser/useBrowser';
import useMount from 'react-use/lib/useMount';
import { toastWithIcon } from '@/components2024/Toast';
import { RcIconInfoForToast } from '@/screens/Unlock/icons';
import {
  getRabbyLockInfo,
  isUnlockSessionValid,
  PasswordStatus,
} from '@/core/apis/lock';
import { getPwdStatus } from './useLock';
import {
  UL_MATCH_PREFIX,
  WALLETCONNECT_REDIRECT_PATH,
} from '@/constant/universalLink';
import type { RefLikeObject } from '@/utils/type';
import {
  markWalletConnectDappRedirectPending,
  pairWalletConnectUri,
  parseWalletConnectUriFromLink,
} from '@/core/walletconnect';
import { isNonPublicProductionEnv } from '@/constant';
import { RootNames } from '@/constant/layout';
import { navigationRef } from '@/utils/navigation';
import { sanitizeLinkForLogging } from '@/devtools/regressionScenarios/runtime';
import {
  canResetRootToHome,
  getRabbyGoTargetNestedRoute,
  isAllowedUniversalLinkUrl,
  makeOpenHomeRootState,
  parseOpenDappAction,
  parseOpenHomeAction,
  parseRabbyGoTargetAction,
  type RabbyGoTarget,
} from '@/utils/universalLinkOpenHome';
import { apisHomeTabIndex, UnlockUIManager } from './navigation';
import { getFallbackAccountSnapshot } from '@/core/serviceApi/preference';
import { switchSceneCurrentAccount } from './accountsSwitcher';

const nextAppLinkRef = {
  current: '' as string,
};

function getNextAppLink() {
  return nextAppLinkRef.current;
}

function setNextAppLink(linkOrSetter: string | ((prev: string) => string)) {
  if (typeof linkOrSetter === 'function') {
    nextAppLinkRef.current = linkOrSetter(nextAppLinkRef.current);
  } else {
    nextAppLinkRef.current = linkOrSetter || '';
  }
}

type OnParseUrlAndProcessAction = (payload: {
  type:
    | 'open-target'
    | 'open-dapp'
    | 'walletconnect-uri'
    | 'walletconnect-redirect';
  target?: RabbyGoTarget;
  dappUrl?: string;
  uri?: string;
}) => void;

function isWalletConnectRedirectLink(appLink: string) {
  const urlInfo = urlUtils.safeParseURL(appLink);
  if (!urlInfo) {
    return false;
  }

  if (urlInfo.protocol === 'rabby:') {
    const target = urlInfo.hostname || urlInfo.pathname.replace(/^\/+/, '');
    return target === WALLETCONNECT_REDIRECT_PATH || target === 'wc';
  }

  if (!isAllowedUniversalLinkUrl(urlInfo)) {
    return false;
  }

  if (!urlInfo.pathname.startsWith(UL_MATCH_PREFIX)) {
    return false;
  }

  const target = urlInfo.pathname
    .slice(UL_MATCH_PREFIX.length)
    .replace(/^\/+/, '')
    .split('/')[0];
  return target === WALLETCONNECT_REDIRECT_PATH || target === 'wc';
}

function parseActionAndProcessLink(
  appLink: string,
  onActions?: OnParseUrlAndProcessAction,
) {
  const walletConnectUri = parseWalletConnectUriFromLink(appLink);
  if (walletConnectUri) {
    onActions?.({
      type: 'walletconnect-uri',
      uri: walletConnectUri,
    });
    return;
  }

  if (isWalletConnectRedirectLink(appLink)) {
    onActions?.({
      type: 'walletconnect-redirect',
    });
    return;
  }

  const targetAction = parseRabbyGoTargetAction(appLink);
  if (targetAction) {
    onActions?.(targetAction);
    return;
  }

  const openHomeAction = parseOpenHomeAction(appLink);
  if (openHomeAction) {
    onActions?.(openHomeAction);
    return;
  }

  const urlInfo = urlUtils.safeParseURL(appLink);
  if (!urlInfo || !isAllowedUniversalLinkUrl(urlInfo)) {
    return;
  }
  const rabbyGoCmd = urlInfo.searchParams.get('_cmd');

  if (rabbyGoCmd === 'open-dapp') {
    const dappUrlRaw = urlInfo.searchParams.get('dapp');
    const dappUrl = dappUrlRaw || '';
    if (!dappUrl) {
      console.warn(
        '[useUniversalLinkOnTop] No dapp URL found in link:',
        sanitizeLinkForLogging(appLink),
      );
      return;
    }

    const openDappAction = parseOpenDappAction(dappUrl);
    if (openDappAction.type === 'open-dapp') {
      console.debug('[useUniversalLinkOnTop] Opening dapp URL:', dappUrl);
    }
    onActions?.(openDappAction);
    return;
  }

  if (rabbyGoCmd) {
    return;
  }
}

const toastTip = toastWithIcon(RcIconInfoForToast);
function runWhenNavigationReady(
  run: () => void,
  actionName: string,
  retryCount = 0,
) {
  if (navigationRef.isReady()) {
    run();
    return;
  }

  if (retryCount >= 40) {
    console.warn(
      `[useUniversalLinkOnTop] Navigation is not ready for ${actionName}`,
    );
    return;
  }

  setTimeout(() => {
    runWhenNavigationReady(run, actionName, retryCount + 1);
  }, 100);
}

function dispatchWhenNavigationReady(
  action: ReturnType<typeof StackActions.push>,
  actionName: string,
) {
  runWhenNavigationReady(() => navigationRef.dispatch(action), actionName);
}

function resetExistingHomeFlowToOverview() {
  const rootState = navigationRef.getRootState();
  if (!rootState || !canResetRootToHome(rootState)) {
    return false;
  }

  const activeRootRoute = rootState.routes[rootState.index];
  if (
    rootState.routes.length !== 1 ||
    activeRootRoute?.name !== RootNames.StackRoot ||
    navigationRef.getCurrentRoute()?.name !== RootNames.Home
  ) {
    navigationRef.resetRoot(makeOpenHomeRootState());
  }

  apisHomeTabIndex.setTabIndex(0);
  return true;
}

async function openRabbyGoTarget(target: RabbyGoTarget) {
  if (!resetExistingHomeFlowToOverview()) {
    return;
  }

  const nestedRoute = getRabbyGoTargetNestedRoute(target);
  if (!nestedRoute) {
    return;
  }

  if (target === 'swap' || target === 'bridge') {
    const currentAccount = getFallbackAccountSnapshot();
    if (!currentAccount) {
      return;
    }
    await switchSceneCurrentAccount('MakeTransactionAbout', currentAccount);
  }

  navigationRef.dispatch(
    StackActions.push(RootNames.StackTransaction, nestedRoute),
  );
}

const handleActions: OnParseUrlAndProcessAction = payload => {
  switch (payload.type) {
    case 'open-target': {
      const target = payload.target || 'home';
      runWhenNavigationReady(() => {
        const rootState = navigationRef.getRootState();
        if (!rootState) {
          // The newer @react-navigation typings allow a momentarily missing
          // root state right after the container reports ready. There is
          // nothing to route into (and no unlock state to inspect) yet.
          return;
        }
        const activeRootRoute = rootState.routes[rootState.index];
        if (activeRootRoute?.name === RootNames.Unlock) {
          UnlockUIManager.queueResetNaviOnTopOfHomeWhenUnlock(
            async ({ defaultAction }) => {
              await defaultAction?.();
              await openRabbyGoTarget(target);
            },
            { forceWaitUnlock: true },
          );
          return;
        }

        void openRabbyGoTarget(target);
      }, `open-${target}`);
      break;
    }
    case 'open-dapp':
      if (!payload.dappUrl) {
        return;
      }
      browserApis.openTab(payload.dappUrl, {
        isNewTab: true,
      });
      break;
    case 'walletconnect-uri':
      if (!payload.uri) {
        return;
      }
      pairWalletConnectUri({
        uri: payload.uri,
        source: 'deeplink',
      }).catch(() => {
        // WalletConnectModalHost consumes the pairing error event once.
      });
      break;
    case 'walletconnect-redirect':
      markWalletConnectDappRedirectPending('metadata_redirect');
      break;
  }
};

const hideToastRef: RefLikeObject<() => void | null> = { current: () => null };
const handleAppLink = async (url: string, isInit = false) => {
  if (isNonPublicProductionEnv) {
    const { handleDebugDeeplink } = await import('@/devtools/debugDeeplink');
    const handled = await handleDebugDeeplink(url, {
      runWhenNavigationReady,
      dispatchWhenNavigationReady,
      openRabbyGoTarget,
    });
    if (handled) {
      setNextAppLink('');
      return;
    }
  }

  if (isKeyringUnlockedSnapshot() || isUnlockSessionValid()) {
    // Parse the link when the wallet is fully unlocked or in a valid post-unlock session.
    parseActionAndProcessLink(url, handleActions);
    setNextAppLink('');
  } else if (
    getPwdStatus() === PasswordStatus.UseBuiltIn ||
    (await getRabbyLockInfo()).isUseBuiltInPwd
  ) {
    hideToastRef.current = toastTip(
      t('page.universalLink.error.setupWalletFirst'),
      {
        duration: 3000,
        hideOnPress: true,
      },
    );
    setNextAppLink('');
  } else {
    if (isInit) {
      setNextAppLink(prev => prev || url);
    } else {
      setNextAppLink(url);
    }
  }
};

export function useUniversalLinkOnTop() {
  useMount(() => {
    Linking.getInitialURL().then(url => {
      if (url) {
        console.debug(
          '[useUniversalLinkOnTop] Initial URL:',
          sanitizeLinkForLogging(url),
        );
        handleAppLink(url, true);
      }
    });
  });

  useEffect(() => {
    const subscription = Linking.addEventListener('url', event => {
      console.debug(
        '[useUniversalLinkOnTop] App Link:',
        sanitizeLinkForLogging(event.url),
      );
      handleAppLink(event.url);
    });

    return () => {
      subscription.remove();
    };
  }, []);

  useLayoutEffect(() => {
    let disposed = false;
    let cleanup: (() => void) | undefined;

    const onUnlock = () => {
      hideToastRef.current?.();
      const nextAppLink = getNextAppLink();
      if (nextAppLink) {
        setNextAppLink(''); // Clear the link after handling
        void handleAppLink(nextAppLink);
      }
    };

    void bindKeyringEvent('unlock', onUnlock)
      .then(nextCleanup => {
        if (disposed) {
          nextCleanup();
          return;
        }

        cleanup = nextCleanup;
      })
      .catch(console.error);

    return () => {
      disposed = true;
      cleanup?.();
    };
  }, []);
}
