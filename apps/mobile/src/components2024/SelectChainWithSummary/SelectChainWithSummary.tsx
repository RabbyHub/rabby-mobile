import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import type { ViewStyle } from 'react-native';
import { Keyboard, Pressable, View } from 'react-native';
import RcIconEmpty from '@/assets/icons/dapp/dapp-history-empty.svg';
import RcIconEmptyDark from '@/assets/icons/dapp/dapp-history-empty-dark.svg';
// import RcIconSearchCC from '@/assets/icons/select-chain/icon-search-cc.svg';
import { RcNextSearchCC } from '@/assets/icons/common';
import type { CHAINS_ENUM, Chain } from '@/constant/chains';
import { useTheme2024 } from '@/hooks/theme';
import { useTranslation } from 'react-i18next';

import type { NetSwitchTabsKey } from '@/constant/netType';
import {
  useLoadMatteredChainBalances,
  useMatteredChainBalancesAll,
} from '@/hooks/accountChainBalance';
import {
  findChainByEnum,
  sortChainsByOrder,
  varyAndSortChainItems,
} from '@/utils/chain';
import NetSwitchTabs, {
  useSwitchNetTab,
} from '@/components2024/PillsSwitch/NetSwitchTabs';
import MixedFlatChainList, { type ChainBalanceMap } from './MixedFlatChainList';
import AutoLockView from '@/components/AutoLockView';
import { useChainList } from '@/hooks/useChainList';
import { FooterButton } from '../FooterButton/FooterButton';
import { RcIconAddCircle } from '@/assets/icons/address';
import { RootNames } from '@/constant/layout';
import { navigateDeprecated } from '@/utils/navigation';
import { createGetStyles2024 } from '@/utils/styles';
import { BottomSheetHandlableView } from '@/components/customized/BottomSheetHandle';
import { NextSearchBar } from '../SearchBar';
import type { Account } from '@/core/startupServices/preference';
import { useRendererDetect } from '@/components/Perf/PerfDetector';
import type { TextInput } from '@/components/Typography';
import { Text } from '@/components/Typography';
import { ensureCustomTestnetStoreHydrated } from '@/core/serviceApi/customTestnet';
const EMPTY_CHAIN_BALANCES = {};

const useHydrateCustomTestnets = () => {
  useEffect(() => {
    try {
      ensureCustomTestnetStoreHydrated();
    } catch (error) {
      console.error(
        '[SelectChainWithSummary] hydrate custom networks failed',
        error,
      );
    }
  }, []);
};

const usePlainChainSelectorList = ({
  supportChains,
  netTabKey,
}: {
  supportChains?: Chain['enum'][];
  netTabKey?: NetSwitchTabsKey;
}) => {
  const [search, setSearch] = useState('');

  useHydrateCustomTestnets();
  useRendererDetect({ name: 'SelectChainWithSummary' });

  const { mainnetList, testnetList } = useChainList();

  const { pinned, allSearched, matteredList, unmatteredList } = useMemo(() => {
    const searchKw = search?.trim().toLowerCase();
    const pinned: Chain['enum'][] = [];

    const result = varyAndSortChainItems({
      supportChains,
      searchKeyword: searchKw,
      matteredChainBalances: EMPTY_CHAIN_BALANCES,
      pinned,
      netTabKey,
      mainnetList,
      testnetList,
    });

    return {
      pinned,
      allSearched: result.allSearched,
      matteredList: searchKw
        ? []
        : supportChains
        ? sortChainsByOrder(
            [...result.matteredList, ...result.unmatteredList],
            supportChains,
          )
        : result.matteredList,
      unmatteredList: searchKw || supportChains ? [] : result.unmatteredList,
    };
  }, [search, supportChains, netTabKey, mainnetList, testnetList]);

  return {
    matteredList,
    unmatteredList: search?.trim() ? allSearched : unmatteredList,
    allSearched,
    testnetList,
    search,
    setSearch,
    pinned,
  };
};

const useChainSelectorList = ({
  supportChains,
  netTabKey,
  needAllAddresses,
  account,
}: {
  supportChains?: Chain['enum'][];
  netTabKey?: NetSwitchTabsKey;
  needAllAddresses?: boolean;
  account?: Account;
}) => {
  const [search, setSearch] = useState('');

  useHydrateCustomTestnets();

  const { testnetMatteredChainBalances, matteredChainBalances } =
    useLoadMatteredChainBalances({
      account,
      enabled: !needAllAddresses,
    });

  useRendererDetect({ name: 'SelectChainWithSummary' });

  const { matteredChainBalancesAll } = useMatteredChainBalancesAll({
    enabled: !!needAllAddresses,
  });

  const { mainnetList, testnetList } = useChainList();
  const mainnetChainBalanceMap = needAllAddresses
    ? matteredChainBalancesAll
    : matteredChainBalances;

  const { pinned, allSearched, matteredList, unmatteredList } = useMemo(() => {
    const searchKw = search?.trim().toLowerCase();
    const pinned = [];
    const chainBalances =
      netTabKey === 'testnet'
        ? testnetMatteredChainBalances
        : mainnetChainBalanceMap;

    const result = varyAndSortChainItems({
      supportChains,
      searchKeyword: searchKw,
      matteredChainBalances: chainBalances,
      pinned,
      netTabKey,
      mainnetList,
      testnetList,
    });

    return {
      // TODO: not supported now
      pinned,
      chainBalances,
      allSearched: result.allSearched,
      matteredList: searchKw ? [] : result.matteredList,
      unmatteredList: searchKw ? [] : result.unmatteredList,
    };
  }, [
    search,
    supportChains,
    netTabKey,
    mainnetList,
    testnetList,
    testnetMatteredChainBalances,
    mainnetChainBalanceMap,
  ]);

  return {
    matteredList,
    unmatteredList: search?.trim() ? allSearched : unmatteredList,
    allSearched,
    testnetList,
    // handleStarChange,
    // handleSort,
    search,
    setSearch,
    pinned,
    chainBalanceMap: mainnetChainBalanceMap,
    testnetChainBalanceMap: testnetMatteredChainBalances,
  };
};

export type SelectSortedChainProps = {
  value?: CHAINS_ENUM | null;
  onChange?: (value: CHAINS_ENUM) => void;
  supportChains?: CHAINS_ENUM[];
  unsupportedChainMode?: 'disabled' | 'hidden';
  disabledTips?: string | ((ctx: { chain: Chain }) => string);
  hideTestnetTab?: boolean;
  hideMainnetTab?: boolean;
  handleStyle?: ViewStyle;
  titleText?: string;
  excludeChains?: CHAINS_ENUM[];
  needAllAddresses?: boolean;
  onClose?: () => void;
  account?: Account;
  /** no chain balances; the list then keeps the order of supportChains */
  hideBalance?: boolean;
};
type SelectChainWithSummaryViewProps = RNViewProps &
  SelectSortedChainProps & {
    isShowTestnet: boolean;
    selectedTab: NetSwitchTabsKey;
    onTabChange: (tab: NetSwitchTabsKey) => void;
    search: string;
    setSearch: (v: string) => void;
    matteredList: Chain[];
    unmatteredList: Chain[];
    testnetList: Chain[];
    chainBalanceMap?: ChainBalanceMap;
    testnetChainBalanceMap?: ChainBalanceMap;
  };

function SelectChainWithSummaryView({
  value,
  onChange,
  supportChains,
  unsupportedChainMode = 'disabled',
  disabledTips,
  hideMainnetTab = false,
  onClose,
  excludeChains,
  titleText,
  needAllAddresses,
  account,
  hideBalance,
  isShowTestnet,
  selectedTab,
  onTabChange,
  search,
  setSearch,
  matteredList: _matteredList,
  unmatteredList: _unmatteredList,
  testnetList,
  chainBalanceMap,
  testnetChainBalanceMap,
}: SelectChainWithSummaryViewProps) {
  const { t } = useTranslation();
  const [canSearch, setCanSearch] = useState(false);
  const { styles, colors2024, isLight } = useTheme2024({ getStyle });

  const isDark = !isLight;
  const inputRef = useRef<TextInput | null>(null);
  // Do not offer a Custom Network tab when the runtime has no custom networks.
  const showTestnetTab = isShowTestnet && testnetList.length > 0;

  const excludeChainSet = useMemo(
    () => (excludeChains?.length ? new Set(excludeChains) : undefined),
    [excludeChains],
  );
  const supportChainSet = useMemo(
    () => (supportChains?.length ? new Set(supportChains) : undefined),
    [supportChains],
  );
  const [matteredList, unmatteredList] = useMemo(() => {
    const filterChain = (chain: Chain) => {
      if (excludeChainSet?.has(chain.enum)) {
        return false;
      }

      if (
        unsupportedChainMode === 'hidden' &&
        supportChainSet &&
        !supportChainSet.has(chain.enum)
      ) {
        return false;
      }

      return true;
    };

    return [_matteredList, _unmatteredList].map(chains =>
      chains.filter(filterChain),
    ) as [Chain[], Chain[]];
  }, [
    excludeChainSet,
    _matteredList,
    _unmatteredList,
    supportChainSet,
    unsupportedChainMode,
  ]);

  useEffect(() => {
    const chain = findChainByEnum(value ?? undefined);
    const isTestnet = !!chain?.isTestnet;
    if (isTestnet) {
      onTabChange('testnet');
    }
  }, [onTabChange, value]);

  const handleToggleSearch = () => {
    setSearch('');
    if (canSearch) {
      setTimeout(() => {
        inputRef.current?.blur();
      }, 50);
    }
    setCanSearch(!canSearch);
  };
  const handleScrollBeginDrag = useCallback(() => {
    Keyboard.dismiss();
  }, []);

  return (
    <AutoLockView
      style={{
        ...styles.container,
        backgroundColor: isDark
          ? colors2024['neutral-bg-1']
          : colors2024['neutral-bg-0'],
      }}>
      <BottomSheetHandlableView style={styles.innerBlock}>
        {!canSearch && (
          <View style={{ ...styles.titleView, ...styles.titleViewWithText }}>
            {titleText && (
              <View style={styles.titleTextWrapper}>
                <Text style={styles.titleText}>{titleText}</Text>
              </View>
            )}
            <Pressable onPress={handleToggleSearch} style={styles.iconSearch}>
              <RcNextSearchCC
                color={colors2024['neutral-secondary']}
                width={20}
                height={20}
              />
            </Pressable>
          </View>
        )}
        {canSearch && (
          <View style={styles.titleView}>
            <NextSearchBar
              autoFocus
              alwaysShowCancel={true}
              onCancel={handleToggleSearch}
              style={styles.searchBar}
              placeholder={t('page.search.header.SearchChain')}
              value={search}
              onChangeText={v => {
                setSearch(v);
              }}
              returnKeyType="done"
              ref={inputRef}
            />
          </View>
        )}
        {showTestnetTab && !hideMainnetTab ? (
          <NetSwitchTabs
            value={selectedTab}
            onTabChange={onTabChange}
            style={styles.netSwitchTabs}
          />
        ) : null}
      </BottomSheetHandlableView>

      {matteredList.length === 0 && unmatteredList.length === 0 ? (
        <View style={[styles.chainListWrapper, styles.emptyDataWrapper]}>
          {selectedTab === 'testnet' ? (
            <>
              {isLight ? <RcIconEmpty /> : <RcIconEmptyDark />}
              <Text style={styles.emptyText}>No Custom Network</Text>
            </>
          ) : (
            <>
              {isLight ? <RcIconEmpty /> : <RcIconEmptyDark />}
              <Text style={styles.emptyText}>No Chains</Text>
            </>
          )}
        </View>
      ) : (
        <View style={[styles.chainListWrapper]}>
          <MixedFlatChainList
            needAllAddresses={needAllAddresses}
            onScrollBeginDrag={handleScrollBeginDrag}
            style={styles.innerBlock}
            matteredList={matteredList}
            unmatteredList={unmatteredList}
            value={value ?? undefined}
            onChange={onChange}
            supportChains={supportChains}
            unsupportedChainMode={unsupportedChainMode}
            disabledTips={disabledTips}
            account={account}
            hideBalance={hideBalance}
            chainBalanceMap={chainBalanceMap}
            testnetChainBalanceMap={testnetChainBalanceMap}
          />
        </View>
      )}
      {matteredList.length === 0 &&
      unmatteredList.length === 0 &&
      selectedTab === 'testnet' ? (
        <FooterButton
          title="Add Custom Network"
          footerStyle={{ position: 'absolute', bottom: 0 }}
          icon={
            <RcIconAddCircle
              width={22}
              height={22}
              color={colors2024['neutral-title-2']}
            />
          }
          onPress={() => {
            onClose?.();
            navigateDeprecated(RootNames.StackSettings, {
              screen: RootNames.CustomTestnet,
            });
          }}
        />
      ) : null}
    </AutoLockView>
  );
}

function SelectChainWithSummaryWithoutBalance(
  props: RNViewProps & SelectSortedChainProps,
) {
  const { isShowTestnet, selectedTab, onTabChange } = useSwitchNetTab({
    hideTestnetTab: props.hideTestnetTab ?? false,
  });
  const list = usePlainChainSelectorList({
    supportChains: props.supportChains,
    netTabKey: !props.hideMainnetTab ? selectedTab : 'testnet',
  });

  return (
    <SelectChainWithSummaryView
      {...props}
      isShowTestnet={isShowTestnet}
      selectedTab={selectedTab}
      onTabChange={onTabChange}
      search={list.search}
      setSearch={list.setSearch}
      matteredList={list.matteredList}
      unmatteredList={list.unmatteredList}
      testnetList={list.testnetList}
    />
  );
}

function SelectChainWithSummaryWithBalance(
  props: RNViewProps & SelectSortedChainProps,
) {
  const { isShowTestnet, selectedTab, onTabChange } = useSwitchNetTab({
    hideTestnetTab: props.hideTestnetTab ?? false,
  });
  const list = useChainSelectorList({
    // set undefined to allow all main chains
    supportChains: props.supportChains,
    needAllAddresses: props.needAllAddresses,
    netTabKey: !props.hideMainnetTab ? selectedTab : 'testnet',
    account: props.account,
  });

  return (
    <SelectChainWithSummaryView
      {...props}
      isShowTestnet={isShowTestnet}
      selectedTab={selectedTab}
      onTabChange={onTabChange}
      search={list.search}
      setSearch={list.setSearch}
      matteredList={list.matteredList}
      unmatteredList={list.unmatteredList}
      testnetList={list.testnetList}
      chainBalanceMap={list.chainBalanceMap}
      testnetChainBalanceMap={list.testnetChainBalanceMap}
    />
  );
}

export default function SelectChainWithSummary(
  props: RNViewProps & SelectSortedChainProps,
) {
  if (props.hideBalance) {
    return <SelectChainWithSummaryWithoutBalance {...props} />;
  }
  return <SelectChainWithSummaryWithBalance {...props} />;
}

const getStyle = createGetStyles2024(({ colors2024 }) => ({
  container: {
    height: '100%',
    paddingHorizontal: 0,
    paddingTop: 10,
  },
  searchBar: {
    flex: 1,
  },
  titleText: {
    color: colors2024['neutral-title-1'],
    fontSize: 20,
    fontWeight: '800',
    fontFamily: 'SF Pro Rounded',
    textAlign: 'center',
    lineHeight: 24,
  },
  titleTextWrapper: {
    flex: 1,
  },
  netSwitchTabs: {
    marginBottom: 20,
  },
  innerBlock: {
    paddingHorizontal: 16,
  },
  inputContainerStyle: {
    height: 46,
    borderRadius: 12,
    borderCurve: 'continuous',
    paddingHorizontal: 20,
    borderBottomWidth: 0,
  },
  inputText: {
    color: colors2024['neutral-title-1'],
    marginLeft: 7,
    fontSize: 17,
    fontWeight: '400',
    paddingTop: 0,
    paddingBottom: 0,
    fontFamily: 'SF Pro Rounded',
  },

  chainListWrapper: {
    flexShrink: 1,
    height: '100%',
  },

  emptyDataWrapper: {
    alignItems: 'center',
    justifyContent: 'center',
    height: '100%',
    maxHeight: 400,
    // ...makeDebugBorder()
  },

  emptyText: {
    paddingTop: 21,
    textAlign: 'center',
    fontFamily: 'SF Pro Rounded',
    fontSize: 16,
    lineHeight: 20,
    color: colors2024['neutral-info'],
  },

  titleView: {
    display: 'flex',
    flexDirection: 'row',
    width: '100%',
    alignItems: 'center',
    marginBottom: 12,
  },

  inputWrapper: {
    marginRight: 15,
    flex: 1,
    overflow: 'hidden',
  },

  cancelText: {
    color: colors2024['neutral-secondary'],
    fontFamily: 'SF Pro',
    fontSize: 17,
    lineHeight: 22,
  },

  titleViewWithText: {
    marginBottom: 34,
  },

  iconSearch: {
    position: 'absolute',
    right: 4,
  },
}));
