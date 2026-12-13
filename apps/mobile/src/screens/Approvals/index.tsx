import React from 'react';
import { useTranslation } from 'react-i18next';
import { View, Platform } from 'react-native';
import type {
  CollapsibleRef,
  MaterialTabBar,
} from 'react-native-collapsible-tab-view';
import { Tabs, MaterialTabItem } from 'react-native-collapsible-tab-view';
import { useFocusEffect, useRoute } from '@react-navigation/native';

import { getAccountIdentityKey } from '@/components/AccountSwitcher/accountSelectHelpers';
import NormalScreenContainer2024 from '@/components2024/ScreenContainer/NormalScreenContainer';
import { CustomMaterialTabBar } from '@/components2024/CustomTabs/CustomMaterialTabBar';
import type { Account } from '@/core/startupServices/preference';
import { switchSceneCurrentAccount } from '@/hooks/accountsSwitcher';
import { useTheme2024 } from '@/hooks/theme';
import type { GetNestedScreenRouteProp } from '@/navigation-type';
import { createGetStyles2024 } from '@/utils/styles';

import { useAccountScopedRequestGuard } from './accountRequestGuard';
import BottomSheetApprovalAsset from './components/BottomSheetApprovalAsset';
import BottomSheetApprovalContract from './components/BottomSheetApprovalContract';
import { ApprovalsBottomArea, NotMatchedHolder } from './components/Layout';
import EIP7702RevokeList from './EIP7702Revoke';
import { ApprovalsLayouts } from './layout';
import ListByAssets from './ListByAssets';
import ListByContracts from './ListByContracts';
import {
  ApprovalsPageContext,
  FILTER_TYPES,
  setApprovalsHeaderState,
  useApprovalsPage,
  useApprovalsPageOnTop,
} from './useApprovalsPage';
import {
  EIP7702ApprovalsProvider,
  useEIP7702Approvals,
} from './useEIP7702Approvals';

const isAndroid = Platform.OS === 'android';
const TAB_BAR_BORDER_WIDTH = 0.5;

const ApprovalScreenContainer: React.FC<{
  account: Account | null;
  accountKey: string;
}> = ({ account: currentAccount, accountKey }) => {
  const { styles, colors2024 } = useTheme2024({ getStyle });
  const { filterType, setFilterType, loadApprovals } = useApprovalsPage();
  const { totalCount: eip7702TotalCount, refresh: refreshEIP7702 } =
    useEIP7702Approvals();
  const tabsRef = React.useRef<CollapsibleRef>(null);
  const prevAccountKeyRef = React.useRef(accountKey);
  const hasBlurredRef = React.useRef(false);
  const latestRefreshRef = React.useRef({ loadApprovals, refreshEIP7702 });
  latestRefreshRef.current = { loadApprovals, refreshEIP7702 };

  const { t } = useTranslation();

  // 切地址时把非受控 Tabs.Container 同步回默认 Contract Tab，避免 UI 与 store 脱节
  React.useEffect(() => {
    if (prevAccountKeyRef.current === accountKey) {
      return;
    }
    prevAccountKeyRef.current = accountKey;
    tabsRef.current?.jumpToTab(FILTER_TYPES.contract);
  }, [accountKey]);

  // 仅从子页（如 BatchRevoke）返回重新聚焦时刷新，首进或页内切址不重复触发请求
  useFocusEffect(
    React.useCallback(() => {
      if (hasBlurredRef.current) {
        hasBlurredRef.current = false;
        latestRefreshRef.current.loadApprovals().catch(() => undefined);
        latestRefreshRef.current.refreshEIP7702();
      }
      return () => {
        hasBlurredRef.current = true;
      };
    }, []),
  );

  const renderTabItem = React.useCallback<
    React.ComponentProps<typeof MaterialTabBar>['TabItemComponent'] & object
  >(
    props => (
      <MaterialTabItem
        {...(isAndroid && {
          pressColor: 'transparent',
        })}
        {...props}
        inactiveOpacity={1}
      />
    ),
    [],
  );

  const renderTabBar = React.useCallback<
    React.ComponentProps<typeof Tabs.Container>['renderTabBar'] & object
  >(
    props => (
      <CustomMaterialTabBar
        {...props}
        style={styles.tabBarWrap}
        contentContainerStyle={styles.tabBarContent}
        indicatorStyle={styles.indicator}
        tabStyle={styles.tabBar}
        TabItemComponent={renderTabItem}
        activeColor={colors2024['brand-default']}
        inactiveColor={colors2024['neutral-secondary']}
        labelStyle={styles.label}
      />
    ),
    [
      colors2024,
      renderTabItem,
      styles.indicator,
      styles.label,
      styles.tabBar,
      styles.tabBarContent,
      styles.tabBarWrap,
    ],
  );

  const eip7702Label = React.useMemo(() => {
    if (!eip7702TotalCount) {
      return 'EIP-7702';
    }
    return `EIP-7702 (${eip7702TotalCount})`;
  }, [eip7702TotalCount]);

  if (!currentAccount?.address) {
    return (
      <View testID="approvals-empty-account" style={styles.emptyAccountWrap}>
        <NotMatchedHolder
          text={t('component.AccountSelectPopup.noAvailableAddress')}
        />
      </View>
    );
  }

  return (
    <Tabs.Container
      ref={tabsRef}
      initialTabName={filterType}
      onTabChange={({ tabName }) => {
        setFilterType(tabName as any);
      }}
      lazy
      allowHeaderOverscroll={false}
      containerStyle={[styles.tabContainer]}
      renderTabBar={renderTabBar}
      headerContainerStyle={styles.tabHeaderContainer}>
      <Tabs.Tab
        label={t('page.approvals.tab-switch.contract')}
        name={FILTER_TYPES.contract}>
        <ListByContracts />
      </Tabs.Tab>

      <Tabs.Tab
        label={t('page.approvals.tab-switch.assets')}
        name={FILTER_TYPES.assets}>
        <ListByAssets />
      </Tabs.Tab>

      <Tabs.Tab label={eip7702Label} name={FILTER_TYPES.EIP7702}>
        <EIP7702RevokeList />
      </Tabs.Tab>
    </Tabs.Container>
  );
};

export default function ApprovalsScreen() {
  const { styles } = useTheme2024({ getStyle });
  const route =
    useRoute<
      GetNestedScreenRouteProp<'TransactionNavigatorParamList', 'Approvals'>
    >();

  const account = route.params?.account ?? null;
  const accountKey = React.useMemo(
    () => getAccountIdentityKey(account),
    [account],
  );
  const requestGuard = useAccountScopedRequestGuard(account);

  // 切地址时同步重置顶栏筛选、搜索关键词和搜索展开态，并同步 Approvals 场景账户
  const prevSyncedAccountKeyRef = React.useRef(accountKey);
  React.useEffect(() => {
    if (account) {
      switchSceneCurrentAccount('Approvals', account).catch(() => undefined);
    }
    if (prevSyncedAccountKeyRef.current !== accountKey) {
      prevSyncedAccountKeyRef.current = accountKey;
      setApprovalsHeaderState({
        filterType: FILTER_TYPES.contract,
        searchKw: '',
        isSearching: false,
      });
    }
  }, [account, accountKey]);

  const approvalsPageCtx = useApprovalsPageOnTop({
    isTestnet: false,
    account,
    requestGuard,
  });

  const { loadApprovals } = approvalsPageCtx;

  React.useEffect(() => {
    loadApprovals().catch(() => undefined);
  }, [loadApprovals]);

  return (
    <NormalScreenContainer2024 overwriteStyle={styles.root}>
      <ApprovalsPageContext.Provider value={approvalsPageCtx}>
        <EIP7702ApprovalsProvider
          account={account}
          isActive={approvalsPageCtx.filterType === FILTER_TYPES.EIP7702}
          prefetch
          searchKeyword={approvalsPageCtx.searchKw}
          requestGuard={requestGuard}>
          <View style={styles.verticalContainer}>
            <ApprovalScreenContainer
              account={account}
              accountKey={accountKey}
            />

            {account ? (
              <>
                <BottomSheetApprovalContract account={account} />
                <BottomSheetApprovalAsset account={account} />
                <ApprovalsBottomArea account={account} />
              </>
            ) : null}
          </View>
        </EIP7702ApprovalsProvider>
      </ApprovalsPageContext.Provider>
    </NormalScreenContainer2024>
  );
}

const getStyle = createGetStyles2024(({ colors2024, isLight }) => ({
  root: {},
  verticalContainer: {
    flex: 1,
    alignItems: 'center',
    position: 'relative',
  },
  emptyAccountWrap: {
    flex: 1,
    width: '100%',
    alignItems: 'center',
    justifyContent: 'center',
  },
  tabContainer: {
    backgroundColor: isLight
      ? colors2024['neutral-bg-0']
      : colors2024['neutral-bg-1'],
  },
  tabHeaderContainer: {
    shadowColor: 'transparent',
    borderTopWidth: 0,
    borderColor: colors2024['neutral-line'],
  },
  tabBar: {
    height: ApprovalsLayouts.tabbarHeight - TAB_BAR_BORDER_WIDTH,
    paddingHorizontal: 0,
  },
  tabBarWrap: {
    backgroundColor: colors2024['neutral-bg-1'],
    borderBottomWidth: TAB_BAR_BORDER_WIDTH,
    borderColor: colors2024['neutral-line'],
  },
  tabBarContent: {
    paddingHorizontal: 16,
    columnGap: 20,
  },
  label: {
    fontSize: 16,
    fontWeight: '700',
    fontFamily: 'SF Pro Rounded',
    textTransform: 'none',
  },
  indicator: {
    backgroundColor: colors2024['brand-default'],
    height: 4,
    borderRadius: 100,
    borderCurve: 'continuous',
  },
}));
