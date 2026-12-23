import React, { useCallback, useMemo, useState } from 'react';
import {
  View,
  TouchableOpacity,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { useTheme2024 } from '@/hooks/theme';
import { createGetStyles2024 } from '@/utils/styles';
import { perpsStore } from '@/hooks/perps/usePerpsStore';
import type { Account } from '@/core/startupServices/preference';
import type { AssetPosition } from '@rabby-wallet/hyperliquid-sdk';
import RcIconHyperliquid from '@/assets2024/icons/perps/IconHyper.svg';
import { AssetAvatar } from '@/components';
import { formatUsdValue } from '@/utils/number';
import { DistanceToLiquidationTag } from '../PerpsPositionSection/DistanceToLiquidationTag';
import { useTranslation } from 'react-i18next';
import { WalletIcon } from '@/components2024/WalletIcon/WalletIcon';
import { ellipsisAddress } from '@/utils/address';
import { calculateDistanceToLiquidation } from '../PerpsPositionSection/utils';
import { PerpsRiskLevelPopup } from '../PerpsPositionSection/PerpsRiskLevelPopup';
import { useRabbyAppNavigation } from '@/hooks/navigation';
import { navigateToPreferredPerps } from '@/hooks/perps/navigation/navigateToPreferredPerps';
import { trackHomeControlClick } from '@/screens/Home/utils/homeEntryAnalytics';
import { formatPerpsCoin, getFallbackCoinLogoUrl } from '@/utils/perps';
import { SvgUri } from 'react-native-svg';
import { Text } from '@/components/Typography';
import { useActivityStore } from '@/hooks/storeActivity/useActivityStore';
import {
  areHomePerpsPositionsEqual,
  selectHomePerpsPositionAddresses,
  selectHomePerpsPositions,
} from './positionSelector';
import {
  useFindHomePositionAccount,
  useHomePositionAccountLookup,
  type HomePositionAccountLookup,
} from './useHomePositionAccounts';

/** The Hyperliquid mark beside "Hyperliquid Position", as in the design. */
const HYPERLIQUID_ICON_WIDTH = 9.74;
const HYPERLIQUID_ICON_HEIGHT = 7.65;

const calculateMarkPrice = (position: AssetPosition['position']) => {
  const entryPxDecimals = position.entryPx?.split('.')[1]?.length || 2;
  const px = Number(position.positionValue) / Math.abs(Number(position.szi));
  return px.toFixed(entryPxDecimals);
};

interface AssetPositionWithAccount {
  account: Account;
  assetPositions: AssetPosition;
  logoUrl: string;
  quoteAsset: string;
  displayName: string;
}

let lastCardItemsSource: {
  clearinghouseStateMap: Parameters<
    typeof selectHomePerpsPositions
  >[0]['clearinghouseStateMap'];
  marketMetadataByCoin: ReturnType<
    typeof selectHomePerpsPositions
  >['marketMetadataByCoin'];
  accountLookup: HomePositionAccountLookup;
  items: AssetPositionWithAccount[];
} | null = null;

function selectHomePerpsPositionItems(
  clearinghouseStateMap: Parameters<
    typeof selectHomePerpsPositions
  >[0]['clearinghouseStateMap'],
  marketMetadataByCoin: ReturnType<
    typeof selectHomePerpsPositions
  >['marketMetadataByCoin'],
  accountLookup: HomePositionAccountLookup,
) {
  if (
    lastCardItemsSource &&
    lastCardItemsSource.clearinghouseStateMap === clearinghouseStateMap &&
    lastCardItemsSource.marketMetadataByCoin === marketMetadataByCoin &&
    lastCardItemsSource.accountLookup === accountLookup
  ) {
    return lastCardItemsSource.items;
  }

  const resList: AssetPositionWithAccount[] = [];

  Object.keys(clearinghouseStateMap).forEach(item => {
    const clearinghouseState = clearinghouseStateMap[item];
    if (!clearinghouseState) {
      return;
    }
    const account = accountLookup.get(item.toLowerCase());
    if (!account) {
      return;
    }
    const assetPositions = clearinghouseState.assetPositions || [];
    assetPositions.forEach(assetPosition => {
      const coin = assetPosition.position.coin;
      const metadata = marketMetadataByCoin[coin];
      resList.push({
        account,
        quoteAsset: metadata?.quoteAsset || 'USDC',
        assetPositions: assetPosition,
        // Meta can be missing while the boot fetch retries — fall back to
        // the bundled PNG, then HL's svg.
        logoUrl: metadata?.logoUrl || getFallbackCoinLogoUrl(coin),
        displayName: metadata?.displayName || coin,
      });
    });
  });

  const items = resList.sort(
    (a, b) =>
      Number(b.assetPositions.position.marginUsed) -
      Number(a.assetPositions.position.marginUsed),
  );
  lastCardItemsSource = {
    clearinghouseStateMap,
    marketMetadataByCoin,
    accountLookup,
    items,
  };
  return items;
}

// AssetAvatar deliberately won't render remote svg (virtual-list constraint);
// this card isn't virtualized, so render the svg fallback locally.
const CoinAvatar = ({ logo, size }: { logo: string; size: number }) => {
  const svgStyle = useMemo(
    () => ({
      width: size,
      height: size,
      borderRadius: size / 2,
      borderCurve: 'continuous' as const,
      overflow: 'hidden' as const,
    }),
    [size],
  );
  if (!/\.svg(\?|$)/i.test(logo)) {
    return <AssetAvatar logo={logo} size={size} />;
  }
  return (
    <View style={svgStyle}>
      <SvgUri
        uri={logo}
        width={size}
        height={size}
        fallback={<AssetAvatar logo="" size={size} />}
      />
    </View>
  );
};

const AssetPositionItemInner = ({
  item,
  onShowRiskPopup,
}: {
  item: AssetPositionWithAccount;
  onShowRiskPopup: (item: AssetPositionWithAccount) => void;
}) => {
  const { styles, colors2024 } = useTheme2024({ getStyle });
  const { t } = useTranslation();
  const navigation = useRabbyAppNavigation();
  const logoUrl = item.logoUrl;
  const coin = item.assetPositions.position.coin;
  const leverageType = item.assetPositions.position.leverage.type || 'isolated';
  const side = Number(item.assetPositions.position.szi) > 0 ? 'Long' : 'Short';
  const leverageText = `${item.assetPositions.position.leverage.value}x`;
  const liquidationPx = item.assetPositions.position.liquidationPx;
  const marginUsed = item.assetPositions.position.marginUsed;
  const isUp = Number(item.assetPositions.position.unrealizedPnl) >= 0;
  const absPnlUsd = Math.abs(
    Number(item.assetPositions.position.unrealizedPnl),
  );
  const calculateMarkPx = useMemo(() => {
    return calculateMarkPrice(item.assetPositions.position);
  }, [item]);
  const handleDistanceTagPress = useCallback(() => {
    onShowRiskPopup(item);
  }, [item, onShowRiskPopup]);
  const pnlText = `${isUp ? '+' : '-'}${formatUsdValue(absPnlUsd)}`;

  const handleHyperliquidPress = useCallback(() => {
    // The cards are only on the Home. Their risk tag is not reported.
    trackHomeControlClick('perps_card');
    void navigateToPreferredPerps({
      account: item.account,
      canonicalMarket: coin,
      navigation,
      simpleDetail: {
        market: coin,
        showOpenPosition: false,
      },
      source: 'home-position-card',
    });
  }, [item, navigation, coin]);

  return (
    <TouchableOpacity style={styles.card} onPress={handleHyperliquidPress}>
      <View style={styles.mainContent}>
        {/* Left section: icon + coin info */}
        <View style={styles.leftSection}>
          <View style={styles.coinInfoRow}>
            <CoinAvatar logo={logoUrl} size={28} />
            <View style={styles.coinInfo}>
              <View style={styles.coinNameRow}>
                <Text style={styles.coinName}>
                  {formatPerpsCoin(item.displayName || coin)}
                </Text>
                <Text style={styles.quote}>{`/${item.quoteAsset}`}</Text>
              </View>
            </View>
          </View>
          <View style={styles.tagRow}>
            <View
              style={[
                styles.leverageTag,
                {
                  backgroundColor:
                    side === 'Long'
                      ? colors2024['green-light-1']
                      : colors2024['red-light-1'],
                },
              ]}>
              <Text
                style={[
                  styles.leverageText,
                  side === 'Long' ? styles.longText : styles.shortText,
                ]}>
                {side} {leverageText}
              </Text>
            </View>
            <View style={styles.crossTag}>
              <Text style={styles.crossText}>
                {leverageType === 'cross'
                  ? t('page.perpsDetail.PerpsPosition.cross')
                  : t('page.perpsDetail.PerpsPosition.isolated')}
              </Text>
            </View>
            <DistanceToLiquidationTag
              liquidationPrice={liquidationPx}
              markPrice={calculateMarkPx}
              onPress={handleDistanceTagPress}
            />
          </View>
        </View>

        {/* Right section: margin + PnL */}
        <View style={styles.rightSection}>
          <Text style={styles.marginText}>
            {formatUsdValue(Number(marginUsed))}
          </Text>
          <Text
            style={[
              styles.pnlText,
              isUp ? styles.pnlTextUp : styles.pnlTextDown,
            ]}>
            {pnlText}
          </Text>
        </View>
      </View>

      <View style={styles.bottomSection}>
        <View style={[styles.bottomNameRow, styles.addressRow]}>
          <WalletIcon
            width={14}
            height={14}
            style={styles.walletIcon}
            type={item.account.brandName}
            address={item.account.address}
          />
          <Text numberOfLines={1} ellipsizeMode="tail" style={styles.address}>
            {item.account.aliasName || ellipsisAddress(item.account.address)}
          </Text>
        </View>
        <View style={styles.bottomNameRow}>
          <RcIconHyperliquid
            width={HYPERLIQUID_ICON_WIDTH}
            height={HYPERLIQUID_ICON_HEIGHT}
          />
          <Text style={styles.hyperliquidText}>
            {t('page.perps.assetPage.hyperliquidPosition')}
          </Text>
        </View>
      </View>
    </TouchableOpacity>
  );
};

/**
 * Whether a card shows the same of two snapshots of its position. Every push
 * parses the positions anew, so a push that leaves what the card shows as it
 * was would otherwise still render it.
 */
function showsSamePosition(
  previous: AssetPosition['position'],
  next: AssetPosition['position'],
) {
  return (
    previous === next ||
    (previous.coin === next.coin &&
      previous.szi === next.szi &&
      previous.entryPx === next.entryPx &&
      previous.positionValue === next.positionValue &&
      previous.liquidationPx === next.liquidationPx &&
      previous.marginUsed === next.marginUsed &&
      previous.unrealizedPnl === next.unrealizedPnl &&
      previous.leverage.type === next.leverage.type &&
      previous.leverage.value === next.leverage.value)
  );
}

// The card's handlers only read the account and the coin, and the risk popup
// reads the latest position from the store, so a skipped render keeps no
// stale value in reach.
const AssetPositionItem = React.memo(
  AssetPositionItemInner,
  (previous, next) =>
    previous.item.account === next.item.account &&
    showsSamePosition(
      previous.item.assetPositions.position,
      next.item.assetPositions.position,
    ) &&
    previous.item.logoUrl === next.item.logoUrl &&
    previous.item.quoteAsset === next.item.quoteAsset &&
    previous.item.displayName === next.item.displayName &&
    previous.onShowRiskPopup === next.onShowRiskPopup,
);
AssetPositionItem.displayName = 'AssetPositionItem';

/**
 * Whether the Home lists a Perps position card: an account of the wallet
 * holds an open position. Re-renders only when that answer can change, not on
 * the store's market ticks or PnL updates.
 */
export function useHasHomePerpsPositions() {
  const positionAddresses = useActivityStore(
    perpsStore,
    selectHomePerpsPositionAddresses,
    Object.is,
    { storeLabel: 'home-overview-perps-position-presence' },
  );
  const getAccountByAddress = useFindHomePositionAccount();

  return useMemo(
    () =>
      !!positionAddresses &&
      positionAddresses
        .split(',')
        .some(address => !!getAccountByAddress(address)),
    [getAccountByAddress, positionAddresses],
  );
}

/**
 * The open Perps positions of every account of the wallet, one card each,
 * largest margin first. Nothing at all without a position: `style` only
 * applies to the list.
 */
export const PerpsMultiAssetPosition: React.FC<{
  style?: StyleProp<ViewStyle>;
}> = ({ style }) => {
  const accountLookup = useHomePositionAccountLookup();
  const { clearinghouseStateMap, marketMetadataByCoin } = useActivityStore(
    perpsStore,
    selectHomePerpsPositions,
    areHomePerpsPositionsEqual,
    { storeLabel: 'home-overview-perps-positions' },
  );
  const [selectedPositionKey, setSelectedPositionKey] = useState<{
    address: string;
    coin: string;
  } | null>(null);
  const { styles } = useTheme2024({ getStyle });

  const dataList = useMemo(
    () =>
      selectHomePerpsPositionItems(
        clearinghouseStateMap,
        marketMetadataByCoin,
        accountLookup,
      ),
    [clearinghouseStateMap, marketMetadataByCoin, accountLookup],
  );

  const riskPopupData = useMemo(() => {
    if (!selectedPositionKey) {
      return null;
    }

    const { address, coin } = selectedPositionKey;
    const clearinghouseState = clearinghouseStateMap[address];
    const assetPositions = clearinghouseState?.assetPositions || [];
    const freshAssetPosition = assetPositions?.find(
      p => p.position.coin === coin,
    );

    if (!freshAssetPosition) {
      return null;
    }

    const markPrice = Number(calculateMarkPrice(freshAssetPosition.position));
    const liquidationPrice = Number(
      freshAssetPosition.position.liquidationPx || 0,
    );

    const distanceLiquidation = calculateDistanceToLiquidation(
      freshAssetPosition.position.liquidationPx,
      markPrice,
    );
    return {
      distanceLiquidation,
      isCross: freshAssetPosition.position.leverage.type === 'cross',
      direction:
        Number(freshAssetPosition.position.szi || 0) > 0
          ? 'Long'
          : ('Short' as 'Long' | 'Short'),
      currentPrice: markPrice,
      pxDecimals:
        freshAssetPosition.position.entryPx?.split('.')[1]?.length || 2,
      liquidationPrice,
    };
  }, [selectedPositionKey, clearinghouseStateMap]);

  const handleShowRiskPopup = useCallback(
    (item: AssetPositionWithAccount) => {
      setSelectedPositionKey({
        // The positions map is keyed by lowercase address; the account keeps
        // its own spelling.
        address: item.account.address.toLowerCase(),
        coin: item.assetPositions.position.coin,
      });
    },
    [setSelectedPositionKey],
  );

  const handleCloseRiskPopup = useCallback(() => {
    setSelectedPositionKey(null);
  }, [setSelectedPositionKey]);

  return (
    <>
      {!!dataList.length && (
        <View style={[styles.container, style]}>
          {dataList.map(item => {
            return (
              <AssetPositionItem
                key={`${item.account.address}-${item.assetPositions.position.coin}`}
                item={item}
                onShowRiskPopup={handleShowRiskPopup}
              />
            );
          })}
        </View>
      )}
      {riskPopupData && (
        <PerpsRiskLevelPopup
          direction={riskPopupData.direction}
          isCross={riskPopupData.isCross}
          visible={!!riskPopupData}
          pxDecimals={riskPopupData?.pxDecimals || 2}
          onClose={handleCloseRiskPopup}
          distanceLiquidation={riskPopupData.distanceLiquidation}
          currentPrice={riskPopupData.currentPrice}
          liquidationPrice={riskPopupData.liquidationPrice}
        />
      )}
    </>
  );
};

const getStyle = createGetStyles2024(({ isLight, colors2024 }) => ({
  container: {
    width: '100%',
    flexDirection: 'column',
    gap: 12,
    alignItems: 'center',
  },
  card: {
    width: '100%',
    backgroundColor: isLight
      ? colors2024['neutral-bg-1']
      : colors2024['neutral-bg-2'],
    borderRadius: 16,
    borderCurve: 'continuous',
    paddingVertical: 14,
  },
  mainContent: {
    flexDirection: 'row',
    paddingHorizontal: 14,
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  leftSection: {
    flexDirection: 'column',
    gap: 8,
    flex: 1,
  },
  coinInfoRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  coinInfo: {
    flex: 1,
  },
  coinNameRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  bottomNameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  coinName: {
    fontFamily: 'SF Pro Rounded',
    fontSize: 16,
    lineHeight: 20,
    fontWeight: '700',
    color: colors2024['neutral-title-1'],
  },
  quote: {
    fontFamily: 'SF Pro Rounded',
    fontSize: 16,
    lineHeight: 20,
    fontWeight: '700',
    color: colors2024['neutral-info'],
  },
  crossText: {
    fontFamily: 'SF Pro Rounded',
    fontSize: 12,
    lineHeight: 16,
    fontWeight: '500',
    color: colors2024['neutral-foot'],
  },
  crossTag: {
    borderRadius: 4,
    borderCurve: 'continuous',
    paddingHorizontal: 4,
    justifyContent: 'center',
    alignItems: 'center',
    height: 20,
    backgroundColor: colors2024['neutral-bg-5'],
  },
  tagRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  leverageTag: {
    borderRadius: 4,
    borderCurve: 'continuous',
    paddingHorizontal: 4,
    justifyContent: 'center',
    alignItems: 'center',
    height: 20,
  },
  leverageText: {
    fontFamily: 'SF Pro Rounded',
    fontSize: 12,
    lineHeight: 16,
    fontWeight: '500',
  },
  longText: {
    color: colors2024['green-default'],
  },
  shortText: {
    color: colors2024['red-default'],
  },
  bottomSection: {
    flexDirection: 'row',
    marginTop: 10,
    gap: 8,
    paddingTop: 10,
    borderTopWidth: 0.5,
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 12,
    borderTopColor: colors2024['neutral-bg-5'],
  },
  rightSection: {
    alignItems: 'flex-end',
    gap: 5,
  },
  marginText: {
    fontFamily: 'SF Pro Rounded',
    fontSize: 17,
    lineHeight: 22,
    fontWeight: '500',
    color: colors2024['neutral-title-1'],
  },
  pnlText: {
    fontFamily: 'SF Pro Rounded',
    fontSize: 14,
    lineHeight: 18,
    fontWeight: '500',
  },
  pnlTextUp: {
    color: colors2024['green-default'],
  },
  pnlTextDown: {
    color: colors2024['red-default'],
  },
  walletIcon: {
    width: 14,
    flexShrink: 0,
  },
  addressRow: {
    flex: 1,
    flexShrink: 1,
  },
  address: {
    fontFamily: 'SF Pro Rounded',
    fontSize: 13,
    fontWeight: '400',
    lineHeight: 16,
    flexShrink: 1,
    color: colors2024['neutral-secondary'],
  },
  hyperliquidText: {
    fontFamily: 'SF Pro Rounded',
    fontSize: 12,
    lineHeight: 16,
    fontWeight: '500',
    color: colors2024['neutral-info'],
  },
}));
