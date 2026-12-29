import React, { useCallback, useEffect, useMemo, useRef } from 'react';
import type { NativeScrollEvent, NativeSyntheticEvent } from 'react-native';
import { View } from 'react-native';
import { useShallow } from 'zustand/shallow';

import type { CHAINS_ENUM, Chain } from '@/constant/chains';
import { createGetStyles2024 } from '@/utils/styles';
import { useTheme2024 } from '@/hooks/theme';
import ChainItem, { getChainItemStyle } from './ChainItem';
import { useAccountInfo } from '@/screens/Address/components/MultiAssets/hooks';
import { BottomSheetSectionList } from '@gorhom/bottom-sheet';
import type { Account } from '@/core/startupServices/preference';
import type { ITokenItem, TokenEntityId } from '@/store/tokens';
import {
  EMPTY_TOKEN_ENTITY_IDS,
  tokenEntityResourceStore,
  useTokenIndexStore,
} from '@/store/tokens';
import useTokenList from '@/store/tokens';

export type ChainBalanceMap = Record<
  string,
  { usd_value?: number } | undefined
>;

const EMPTY_CHAIN_TOKEN_IDS_BY_CHAIN: Record<string, TokenEntityId[]> = {};
const EMPTY_TOKEN_LIST: ITokenItem[] = [];
const EMPTY_SELECTED_ADDRESSES: string[] = [];
const EMPTY_CHAIN_BALANCE_MAP: ChainBalanceMap = {};

const getChainTokenUsdValue = (token: ITokenItem) => token.price * token.amount;

const buildStableTokenIds = (
  tokenIds: TokenEntityId[],
  previousTokenIds?: TokenEntityId[],
) => {
  if (!tokenIds.length) {
    return previousTokenIds?.length
      ? EMPTY_TOKEN_ENTITY_IDS
      : previousTokenIds || EMPTY_TOKEN_ENTITY_IDS;
  }

  const canReusePrevious = previousTokenIds?.length === tokenIds.length;
  let nextTokenIds: TokenEntityId[] | undefined = canReusePrevious
    ? undefined
    : [];

  tokenIds.forEach((tokenId, index) => {
    if (canReusePrevious && !nextTokenIds) {
      if (previousTokenIds![index] === tokenId) {
        return;
      }
      nextTokenIds = previousTokenIds!.slice(0, index);
    }
    nextTokenIds!.push(tokenId);
  });

  return nextTokenIds || previousTokenIds!;
};

const isSameTokenIdsMap = (
  previousMap: Record<string, TokenEntityId[]>,
  nextMap: Record<string, TokenEntityId[]>,
) => {
  if (previousMap === nextMap) {
    return true;
  }
  const previousKeys = Object.keys(previousMap);
  const nextKeys = Object.keys(nextMap);
  return (
    previousKeys.length === nextKeys.length &&
    nextKeys.every(chain => previousMap[chain] === nextMap[chain])
  );
};

const buildChainTokenIdsByChain = ({
  tokenIds,
  chainBalanceMap,
  previousMap,
}: {
  tokenIds: TokenEntityId[];
  chainBalanceMap: ChainBalanceMap;
  previousMap: Record<string, TokenEntityId[]>;
}) => {
  const tokenMap = tokenIds.reduce((map, tokenId) => {
    const token = tokenEntityResourceStore.getValue(tokenId);
    if (!token?.is_core || getChainTokenUsdValue(token) < 10) {
      return map;
    }

    const list = map[token.chain] || [];
    list.push({ tokenId, token });
    map[token.chain] = list;
    return map;
  }, {} as Record<string, Array<{ tokenId: TokenEntityId; token: ITokenItem }>>);

  const nextMap: Record<string, TokenEntityId[]> = {};
  Object.keys(tokenMap).forEach(chain => {
    const chainUsdValue = chainBalanceMap[chain]?.usd_value || 0;
    const previousTokenIds = previousMap[chain];
    nextMap[chain] = buildStableTokenIds(
      tokenMap[chain]
        .filter(item => getChainTokenUsdValue(item.token) > chainUsdValue * 0.1)
        .sort(
          (a, b) =>
            getChainTokenUsdValue(b.token) - getChainTokenUsdValue(a.token),
        )
        .slice(0, 5)
        .map(item => item.tokenId),
      previousTokenIds,
    );
  });

  return nextMap;
};

type MixedFlatChainListProps = RNViewProps & {
  value?: CHAINS_ENUM;
  hideBalance?: boolean;
  onChange?(value: CHAINS_ENUM): void;
  matteredList?: Chain[];
  unmatteredList?: Chain[];
  needAllAddresses?: boolean;
  supportChains?: CHAINS_ENUM[];
  unsupportedChainMode?: 'disabled' | 'hidden';
  onScrollBeginDrag?:
    | ((event: NativeSyntheticEvent<NativeScrollEvent>) => void)
    | undefined;
  disabledTips?: string | ((ctx: { chain: Chain }) => string);
  account?: Account | null;
  chainBalanceMap?: ChainBalanceMap;
  testnetChainBalanceMap?: ChainBalanceMap;
};

function MixedFlatChainListView({
  style,
  value,
  onChange,
  onScrollBeginDrag,
  matteredList = [],
  unmatteredList = [],
  supportChains,
  unsupportedChainMode = 'disabled',
  disabledTips = 'Not supported',
  hideBalance,
  getChainTokens,
  chainBalanceMap,
  testnetChainBalanceMap,
}: MixedFlatChainListProps & {
  getChainTokens?: (chainServerId: string) => ITokenItem[];
}) {
  const { styles } = useTheme2024({ getStyle });
  // Keep ChainItem's style factory separate from the list factory; only lift
  // the hook invocation so a long list does not mount one theme/layout
  // subscription set per row.
  const { styles: itemStyles } = useTheme2024({
    getStyle: getChainItemStyle,
  });
  const supportChainSet = useMemo(
    () => (supportChains ? new Set(supportChains) : undefined),
    [supportChains],
  );

  const sections = useMemo(() => {
    return [
      {
        title: 'Mattered',
        data: matteredList,
      },
      {
        title: 'Unmattered',
        data: unmatteredList,
      },
    ];
  }, [matteredList, unmatteredList]);
  const listFooter = useMemo(() => <View style={{ height: 32 }} />, []);

  const renderItem = useCallback(
    ({
      item,
      index,
      section,
    }: {
      item: Chain;
      index: number;
      section: { data: readonly Chain[] };
    }) => {
      const unsupported = supportChainSet
        ? !supportChainSet.has(item.enum)
        : false;
      if (unsupportedChainMode === 'hidden' && unsupported) {
        return null;
      }

      const isSectionFirst = index === 0;
      const isSectionLast = index === section.data.length - 1;
      const chainBalanceUsdValue = hideBalance
        ? undefined
        : (
            chainBalanceMap?.[item.serverId] ||
            testnetChainBalanceMap?.[item.serverId]
          )?.usd_value;
      return (
        <View
          style={[
            isSectionFirst && styles.sectionFirst,
            isSectionLast && styles.sectionLast,
          ]}>
          <ChainItem
            data={item}
            value={value}
            onPress={onChange}
            disabled={unsupported}
            disabledTips={disabledTips}
            tokens={getChainTokens ? getChainTokens(item.serverId) : undefined}
            hideBalance={hideBalance}
            chainBalanceUsdValue={chainBalanceUsdValue}
            itemStyles={itemStyles}
          />
        </View>
      );
    },
    [
      chainBalanceMap,
      disabledTips,
      getChainTokens,
      hideBalance,
      itemStyles,
      onChange,
      styles.sectionFirst,
      styles.sectionLast,
      supportChainSet,
      testnetChainBalanceMap,
      unsupportedChainMode,
      value,
    ],
  );

  return (
    <BottomSheetSectionList<Chain>
      sections={sections}
      onScrollBeginDrag={onScrollBeginDrag}
      style={style}
      ListFooterComponent={listFooter}
      keyExtractor={item => item.enum}
      renderItem={renderItem}
    />
  );
}

type MixedFlatChainListWithBalancesProps = MixedFlatChainListProps & {
  selectedAddresses?: string[];
};

function MixedFlatChainListWithBalances({
  selectedAddresses = EMPTY_SELECTED_ADDRESSES,
  chainBalanceMap,
  ...props
}: MixedFlatChainListWithBalancesProps) {
  useEffect(() => {
    if (!selectedAddresses.length) {
      return;
    }
    const tokenIndexState = useTokenIndexStore.getState();
    const missingAddresses = selectedAddresses.filter(
      address => !tokenIndexState.addressTokenIds?.[address.toLowerCase()],
    );
    if (missingAddresses.length) {
      tokenIndexState.syncFromTokenListMap(
        useTokenList.getState().tokenListMap,
        missingAddresses,
      );
    }
  }, [selectedAddresses]);

  const addressTokenIdLists = useTokenIndexStore(
    useShallow(state =>
      selectedAddresses.map(
        address =>
          state.addressTokenIds[address.toLowerCase()] ||
          EMPTY_TOKEN_ENTITY_IDS,
      ),
    ),
  );
  const tokenIds = useMemo(() => {
    if (!addressTokenIdLists.length) {
      return EMPTY_TOKEN_ENTITY_IDS;
    }
    const ids: TokenEntityId[] = [];
    const seen = new Set<TokenEntityId>();
    addressTokenIdLists.forEach(addressTokenIds => {
      addressTokenIds.forEach(tokenId => {
        if (seen.has(tokenId)) {
          return;
        }
        seen.add(tokenId);
        ids.push(tokenId);
      });
    });
    return ids;
  }, [addressTokenIdLists]);
  const selectedAddressVersions = tokenEntityResourceStore.useStore(
    useShallow(() =>
      selectedAddresses.map(address =>
        tokenEntityResourceStore.getAddressVersion(address),
      ),
    ),
  );

  const previousChainTokenIdsRef = useRef<Record<string, TokenEntityId[]>>(
    EMPTY_CHAIN_TOKEN_IDS_BY_CHAIN,
  );
  const chainTokenIdsByChain = useMemo(() => {
    // Token price/amount updates don't necessarily change tokenIds; the
    // per-address revision snapshot is the invalidation signal for the store
    // reads below, without scanning every token in every render.
    void selectedAddressVersions;
    const previousMap = previousChainTokenIdsRef.current;
    const nextMap = buildChainTokenIdsByChain({
      tokenIds,
      chainBalanceMap: chainBalanceMap || EMPTY_CHAIN_BALANCE_MAP,
      previousMap,
    });
    const result = isSameTokenIdsMap(previousMap, nextMap)
      ? previousMap
      : nextMap;
    previousChainTokenIdsRef.current = result;
    return result;
  }, [chainBalanceMap, tokenIds, selectedAddressVersions]);

  const previousTokensByChainRef = useRef<Record<string, ITokenItem[]>>({});
  const tokensByChain = useMemo(() => {
    // Token entity updates (for example a logo refresh) can keep the same
    // token IDs while replacing the resolved token objects, so re-read the
    // store whenever the selected address revisions change. Chains whose
    // resolved tokens are unchanged keep their previous array identity.
    void selectedAddressVersions;
    const previousMap = previousTokensByChainRef.current;
    const nextMap: Record<string, ITokenItem[]> = {};
    let hasChangedChain = false;
    Object.keys(chainTokenIdsByChain).forEach(chainServerId => {
      const chainTokenIds = chainTokenIdsByChain[chainServerId];
      if (!chainTokenIds?.length) {
        return;
      }
      const tokens = chainTokenIds
        .map(tokenId => tokenEntityResourceStore.getValue(tokenId))
        .filter((token): token is ITokenItem => !!token);
      if (!tokens.length) {
        return;
      }
      const previousTokens = previousMap[chainServerId];
      if (
        previousTokens &&
        previousTokens.length === tokens.length &&
        previousTokens.every((token, index) => token === tokens[index])
      ) {
        nextMap[chainServerId] = previousTokens;
      } else {
        nextMap[chainServerId] = tokens;
        hasChangedChain = true;
      }
    });
    if (
      !hasChangedChain &&
      Object.keys(previousMap).length === Object.keys(nextMap).length
    ) {
      return previousMap;
    }
    previousTokensByChainRef.current = nextMap;
    return nextMap;
  }, [chainTokenIdsByChain, selectedAddressVersions]);
  const getChainTokens = useCallback(
    (chainServerId: string) => tokensByChain[chainServerId] || EMPTY_TOKEN_LIST,
    [tokensByChain],
  );

  return (
    <MixedFlatChainListView
      {...props}
      chainBalanceMap={chainBalanceMap}
      getChainTokens={getChainTokens}
    />
  );
}

function MixedFlatChainListAllAddresses(props: MixedFlatChainListProps) {
  const { myTop10Addresses } = useAccountInfo();
  return (
    <MixedFlatChainListWithBalances
      {...props}
      selectedAddresses={myTop10Addresses}
    />
  );
}

function MixedFlatChainListCurrentAccount(props: MixedFlatChainListProps) {
  const address = props.account?.address;
  const selectedAddresses = useMemo(
    () => (address ? [address] : EMPTY_SELECTED_ADDRESSES),
    [address],
  );
  return (
    <MixedFlatChainListWithBalances
      {...props}
      selectedAddresses={selectedAddresses}
    />
  );
}

export default function MixedFlatChainList(props: MixedFlatChainListProps) {
  if (props.hideBalance) {
    return <MixedFlatChainListView {...props} />;
  }
  if (props.needAllAddresses) {
    return <MixedFlatChainListAllAddresses {...props} />;
  }
  return <MixedFlatChainListCurrentAccount {...props} />;
}

const RADIUS_VALUE = 24;

const getStyle = createGetStyles2024(() => ({
  sectionFirst: {
    borderTopLeftRadius: RADIUS_VALUE,
    borderTopRightRadius: RADIUS_VALUE,
    borderCurve: 'continuous',
  },
  sectionLast: {
    borderBottomLeftRadius: RADIUS_VALUE,
    borderBottomRightRadius: RADIUS_VALUE,
    borderCurve: 'continuous',
  },
}));
