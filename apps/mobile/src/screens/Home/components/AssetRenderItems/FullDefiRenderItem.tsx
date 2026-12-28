import React, { useCallback, useEffect, useMemo, useState } from 'react';
import type { ViewStyle, StyleProp } from 'react-native';
import { View, Pressable } from 'react-native';
import { useTheme2024 } from '@/hooks/theme';
import { createGetStyles2024 } from '@/utils/styles';
import { WrapperDappActionsMemoItem } from '../../components/ProtocolMoreItem';
import type { KeyringAccountWithAlias } from '@/hooks/account';
import type { KEYRING_TYPE } from '@rabby-wallet/keyring-utils';
import BigNumber from 'bignumber.js';
import { formatAssetNetworth } from '@/utils/math';
import { ellipsisAddress } from '@/utils/address';
import { browserApis } from '@/hooks/browser/useBrowser';
import { navigateToPreferredPerps } from '@/hooks/perps/navigation/navigateToPreferredPerps';
import { isAppChain } from '../../utils/appchain';
import { safeGetOrigin } from '@rabby-wallet/base-utils/dist/isomorphic/url';
import { AssetAvatar } from '@/components/AssetAvatar';
import { ellipsisOverflowedText } from '@/utils/text';
import { AccountOverview } from '../AccountOverview';
import { useProtocolConfig } from '../../utils/protocolConfig';
import JumpIconCC from '@/assets2024/icons/home/jump-cc.svg';
import { resetFetchHistoryTxCount } from '../../hooks/history';
import { ensureDappServiceReady, patchDappsSync } from '@/core/serviceApi/dapp';
import { CHAINS_ENUM } from '@/types/chain';
import { findChain } from '@/utils/chain';
import RcExpandCC from '@/assets/icons/home/defi-expand.svg';
import {
  parseActionAbi,
  isBlacklistMethodName,
  isWhitelistSpender,
} from '../DappActions/hook';
import type { IProtocolItem, IProtocolPortfolio } from '@/store/protocols';
import { formatUsdValue } from '@/utils/number';
import useProtocols from '@/store/protocols';
import { Text } from '@/components/Typography';
import { useSafeSetNavigationOptions } from '@/components/AppStatusBar';

type SectionListItem = {
  data: IProtocolPortfolio[];
  project: IProtocolItem;
  address: string;
  type: KEYRING_TYPE;
  aliasName: string;
  totalUsdValue: BigNumber;
};
interface Props {
  data: IProtocolItem;
  account?: KeyringAccountWithAlias | null;
  showAccount?: boolean;
  style?: StyleProp<ViewStyle>;
  disableAction?: boolean;
  defaultExpand?: boolean;
}
export const FullDefiRenderItem = ({
  data,
  account,
  showAccount,
  style,
  disableAction,
  defaultExpand,
}: Props) => {
  const [isExpand, setIsExpand] = useState(defaultExpand ?? false);
  const { styles, colors2024 } = useTheme2024({ getStyle });
  const isFromAppChain = useMemo(() => {
    return isAppChain(data?.chain || '');
  }, [data?.chain]);

  const updateSpecificProtocol = useProtocols.getState().updateSpecificProtocol;

  const { navigation } = useSafeSetNavigationOptions();
  const handleOpenSite = useCallback(async () => {
    if (data?.site_url) {
      if (data?.id === 'hyperliquid' && account) {
        await navigateToPreferredPerps({
          account,
          navigation,
          source: 'defi-protocol-site',
        });
      } else {
        const origin = safeGetOrigin(data?.site_url);
        const chain = findChain({ serverId: data.chain });
        try {
          await ensureDappServiceReady();
          patchDappsSync({
            [origin]: {
              currentAccount: account,
              chainId: isFromAppChain
                ? undefined
                : chain?.enum || CHAINS_ENUM.ETH,
              isDapp: true,
            },
          });
        } catch (error) {
          console.error('[FullDefiRenderItem] persist dapp failed', error);
        }
        browserApis.openTab(data?.site_url);
      }
    }
  }, [
    account,
    data.chain,
    data?.site_url,
    data?.id,
    isFromAppChain,
    navigation,
  ]);

  const sectionsMultiProject = useMemo(() => {
    if (!account) {
      return [];
    }
    const sectionsList: SectionListItem[] = [
      {
        data: data?._portfolios || [],
        project: data,
        totalUsdValue: new BigNumber(data?.netWorth || 0),
        type: account?.type,
        address: account?.address,
        aliasName: account?.aliasName || ellipsisAddress(account?.address),
      },
    ];
    return sectionsList;
  }, [account, data]);

  const sumNetWorth = useMemo(() => {
    const addressMap = new Map<string, SectionListItem>();
    sectionsMultiProject.forEach(item => {
      if (!addressMap.has(item.address.toLowerCase())) {
        addressMap.set(item.address.toLowerCase(), item);
      }
    });
    const res = Array.from(addressMap.values()).reduce((pre, cur) => {
      return pre.plus(cur.totalUsdValue);
    }, new BigNumber(0));
    return res
      ? formatAssetNetworth(res.toNumber())
      : formatUsdValue(data?.netWorth) || 0;
  }, [data?.netWorth, sectionsMultiProject]);

  const { config } = useProtocolConfig();
  const isInnerProtocol = useMemo(() => !!config[data.id], [data.id, config]);
  const ProtocolIcon = useMemo(
    () => config[data.id]?.icon || null,
    [data.id, config],
  );
  const handleRefresh = useCallback(async () => {
    setTimeout(() => {
      if (!account) {
        return;
      }
      // 首页 DappAction 原地提交成功后不会触发 focus 刷新，统一补一次 pending 刷新
      resetFetchHistoryTxCount();
      updateSpecificProtocol(account.address, data?.id, data?.chain || '');
    }, 200);
  }, [account, data?.chain, data?.id, updateSpecificProtocol]);

  const protocolActionList = useMemo(() => {
    // 协议中是否存在可以 Manage 的仓位
    const result: Set<string> = new Set();
    if (config?.[data.id]?.showManage) {
      const canShowManage = data._portfolios.some(item =>
        config[data.id]?.showManage?.(item, account),
      );
      const hasHandleManageFunc = !!config[data.id]?.onManage;
      if (canShowManage && hasHandleManageFunc) {
        result.add('Manage'); // 这里暂时不做 i18n，tag 的空间小，避免其他语种单词过长挤压其他空间
      }
    }

    for (let i = 0; i < data._portfolios.length; i++) {
      if (result.size >= 3 || !data.chain) {
        break; // 最多只有 3 个标签，发现标签足够就不需要再继续遍历下去了
      }
      const item = data._portfolios[i];
      const actions = item?._originPortfolio?.withdraw_actions || [];
      for (let k = 0; k < actions.length; k++) {
        const action = actions[k];
        if (!action) {
          continue;
        }
        if (
          action.need_approve?.to &&
          !isWhitelistSpender(action.need_approve.to, data.chain)
        ) {
          continue; // 需要 approve 但不在白名单内，直接跳过
        }
        try {
          const abi = parseActionAbi(action.func);
          if (isBlacklistMethodName(abi.name)) {
            continue;
          }
        } catch (error) {
          continue;
        }
        if (['withdraw', 'queue'].includes(action.type)) {
          result.add('Withdraw');
        }
        if (action.type === 'claim') {
          result.add('Claim');
        }
      }
    }
    return Array.from(result.values());
  }, [account, config, data]);

  useEffect(() => {
    setIsExpand(defaultExpand ?? false);
  }, [defaultExpand]);

  const handleToggleExpand = useCallback(() => {
    if (!isExpand && account?.address && data?.id && data?.chain) {
      updateSpecificProtocol(account.address, data?.id, data?.chain);
    }
    setIsExpand(pre => !pre);
  }, [
    account?.address,
    data?.chain,
    data?.id,
    isExpand,
    updateSpecificProtocol,
  ]);

  const portfolioEntries = useMemo(() => {
    const sorted = [...data._portfolios].sort(
      (a, b) => b.netWorth - a.netWorth,
    );
    const seenKeyCounts = new Map<string, number>();
    const addressKey = account?.address?.toLowerCase() || '';
    return sorted.map(item => {
      const baseKey = `${item.id}-${addressKey}`;
      const occurrence = seenKeyCounts.get(baseKey) || 0;
      seenKeyCounts.set(baseKey, occurrence + 1);
      return {
        item,
        key: occurrence === 0 ? baseKey : `${baseKey}-${occurrence}`,
      };
    });
  }, [account?.address, data]);

  if (!data || !account) {
    return null;
  }

  return (
    <View style={[styles.container, style]}>
      <Pressable onPress={handleToggleExpand}>
        <View style={styles.headerArea}>
          <View style={styles.headerLeft}>
            <AssetAvatar
              logo={data?.logo}
              logoStyle={styles.assetIcon}
              size={46}
              innerChainStyle={styles.chainLogo}
              chain={
                isFromAppChain
                  ? ''
                  : data?.chain || sectionsMultiProject[0]?.project?.chain
              }
              chainSize={18}
            />
            <View style={styles.tokenInfo}>
              <View style={styles.tokenInfoHeader}>
                <Text
                  style={styles.tokenSymbol}
                  numberOfLines={1}
                  ellipsizeMode="tail">
                  {/* {token?.name} */}
                  {ellipsisOverflowedText(
                    data?.name || sectionsMultiProject[0]?.project?.name,
                    20,
                  )}
                </Text>
                <Pressable hitSlop={20} onPress={handleOpenSite}>
                  <JumpIconCC
                    width={14}
                    height={14}
                    color={colors2024['neutral-secondary']}
                  />
                </Pressable>
              </View>
              {showAccount && account && <AccountOverview account={account} />}
            </View>
          </View>
          <View style={styles.headerRight}>
            <View style={styles.headerRightLeft}>
              <Text style={styles.projectHeaderNetWorth}>{sumNetWorth}</Text>
              {!isExpand && (
                <View style={styles.protocolActionsList}>
                  {protocolActionList.length > 0 &&
                    protocolActionList.map(item => (
                      <View
                        style={styles.protocolActionsItemWrapper}
                        key={item}>
                        <Text style={styles.protocolActionsItem} key={item}>
                          {item}
                        </Text>
                      </View>
                    ))}
                </View>
              )}
            </View>
            <View style={styles.expandIcon}>
              <RcExpandCC
                color={colors2024['neutral-title-1']}
                style={{
                  transform: [{ rotate: `${isExpand ? 180 : 0}deg` }],
                }}
              />
            </View>
          </View>
          {isInnerProtocol && isExpand && (
            <View style={styles.innerProtocolContainer} pointerEvents="none">
              {ProtocolIcon && <ProtocolIcon width={125} height={70} />}
            </View>
          )}
        </View>
      </Pressable>

      {isExpand && (
        <View style={styles.portfoliosContainer}>
          {portfolioEntries.map(({ item, key }, index) => (
            <WrapperDappActionsMemoItem
              item={item}
              chain={data?.chain}
              protocolLogo={data?.logo}
              onRefresh={handleRefresh}
              account={account}
              disableAction={disableAction}
              isLast={index === portfolioEntries.length - 1}
              manageAction={
                config?.[data.id]?.showManage &&
                config[data.id]?.showManage?.(item, account)
                  ? config[data.id]?.onManage
                  : undefined
              }
              key={key}
              session={
                data?.site_url && data?.logo
                  ? {
                      name: data?.name,
                      icon: data?.logo || '',
                      origin: data?.site_url || '',
                    }
                  : undefined
              }
            />
          ))}
        </View>
      )}
    </View>
  );
};

const getStyle = createGetStyles2024(({ isLight, colors2024 }) => ({
  projectHeaderNetWorth: {
    color: colors2024['neutral-title-1'],
    fontSize: 17,
    lineHeight: 22,
    fontWeight: '700',
    fontFamily: 'SF Pro Rounded',
    textAlign: 'right',
  },
  headerRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  expandIcon: {
    width: 20,
    height: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerArea: {
    width: '100%',
    height: 'auto',
    position: 'relative',
    display: 'flex',
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 8,
    alignItems: 'center',
    paddingHorizontal: 12,
  },
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
    gap: 8,
  },
  assetIcon: {
    borderRadius: 40,
    borderCurve: 'continuous',
  },
  chainLogo: {
    borderWidth: 1.5,
    borderColor: colors2024['neutral-bg-1'],
  },
  tokenInfo: {
    flexDirection: 'column',
    justifyContent: 'center',
    flex: 1,
    gap: 2,
  },
  tokenInfoHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  tokenSymbol: {
    flexShrink: 1,
    color: colors2024['neutral-title-1'],
    fontFamily: 'SF Pro Rounded',
    fontSize: 16,
    lineHeight: 20,
    fontWeight: '700',
    flexWrap: 'nowrap',
  },
  container: {
    position: 'relative',
    flexDirection: 'column',
    justifyContent: 'flex-start',
    alignItems: 'flex-start',
    backgroundColor: isLight
      ? colors2024['neutral-bg-1']
      : colors2024['neutral-bg-3'],
    marginHorizontal: 12,
    borderRadius: 16,
    borderCurve: 'continuous',
    paddingTop: 14,
    paddingBottom: 14,
  },
  portfoliosContainer: {
    width: '100%',
    marginTop: 12,
    borderTopColor: colors2024['neutral-line'],
    borderTopWidth: 1,
    paddingHorizontal: 12,
    paddingTop: 12,
  },
  innerProtocolContainer: {
    position: 'absolute',
    top: -12,
    right: 0,
  },
  protocolActionsList: {
    display: 'flex',
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 4,
  },
  protocolActionsItemWrapper: {
    borderRadius: 4,
    borderCurve: 'continuous',
    paddingHorizontal: 4,
    backgroundColor: colors2024['brand-light-1'],
  },
  protocolActionsItem: {
    color: colors2024['brand-default'],
    fontSize: 12,
    fontWeight: 500,
    lineHeight: 16,
  },
  headerRightLeft: {
    display: 'flex',
    flexDirection: 'column',
    gap: 4,
  },
}));
