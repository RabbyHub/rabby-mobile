import { Image, View } from 'react-native';

import RcIconChecked from '@/assets/icons/select-chain/icon-checked.svg';
import { createGetStylesTurbo } from '@/utils/styles';
import { useGetBinaryMode, useThemeTurbo } from '@/hooks/theme';
import TouchableView from '@/components/Touchable/TouchableView';
import { RPCStatusBadge } from '@/components/Chain/RPCStatusBadge';
import { useFindChain } from '@/hooks/useFindChain';
import { CustomMarket, getMarketLogo, MarketDataType } from '../config/market';
import { Text } from '@/components/Typography';
import { formatAssetNetworth } from '@/utils/math';

interface MarketItem {
  chain: string;
}
export default function MarketItem({
  data,
  value,
  usdValue,
  style,
  onPress,
}: RNViewProps & {
  data: MarketDataType;
  value?: CustomMarket;
  usdValue?: number;
  onPress?(value: CustomMarket): void;
}) {
  const { styles, colorsTurbo } = useThemeTurbo({ getStyle });
  const isDark = useGetBinaryMode() === 'dark';
  const chainItem = useFindChain({
    id: data.chainId,
  });
  const isSelected = value && value === data?.market;
  return (
    <TouchableView
      style={[
        styles.container,
        {
          backgroundColor: isDark
            ? colorsTurbo['neutral-bg-2']
            : colorsTurbo['neutral-bg-1'],
        },
        isSelected && styles.isSelected,
        style,
      ]}
      onPress={() => {
        onPress?.(data?.market);
      }}>
      <RPCStatusBadge
        size={styles.logo.width}
        chainEnum={chainItem?.enum}
        badgeStyle={styles.badgeStyle}
        badgeSize={9}>
        <Image
          source={{
            uri: getMarketLogo(data?.market)?.uri || chainItem?.logo,
          }}
          style={styles.logo}
        />
      </RPCStatusBadge>

      <View style={styles.contentContainer}>
        <View style={styles.leftBasic}>
          <Text style={styles.nameText} numberOfLines={1}>
            {data?.marketTitle}
          </Text>
          {!!usdValue && (
            <Text style={styles.usdValueText}>
              {formatAssetNetworth(usdValue || 0)}
            </Text>
          )}
        </View>
        <View style={styles.rightArea}>
          {isSelected ? <RcIconChecked /> : null}
        </View>
      </View>
    </TouchableView>
  );
}

const getStyle = createGetStylesTurbo(({ colorsTurbo }) => ({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    width: '100%',
    gap: 12,
    paddingTop: 16,
    paddingBottom: 16,
    paddingLeft: 12,
    paddingRight: 12,
    marginBottom: 8,
    borderRadius: 20,
    borderCurve: 'continuous',
    borderWidth: 1,
    borderColor: 'transparent',
  },
  isSelected: {
    backgroundColor: colorsTurbo['brand-light-1'],
    borderColor: colorsTurbo['brand-light-2'],
  },
  logo: {
    width: 46,
    height: 46,
    borderRadius: 12,
    borderCurve: 'continuous',
  },
  contentContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flex: 1,
    gap: 12,
  },
  leftBasic: {
    flexDirection: 'column',
    flex: 1,
    flexShrink: 1,
    gap: 4,
  },
  nameText: {
    fontSize: 16,
    lineHeight: 20,
    color: colorsTurbo['neutral-title-1'],
    fontWeight: '700',
    fontFamily: 'SF Pro Rounded',
  },
  usdValueText: {
    fontSize: 16,
    fontWeight: '500',
    lineHeight: 20,
    color: colorsTurbo['neutral-secondary'],
    fontFamily: 'SF Pro',
  },
  rightArea: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    gap: 8,
  },
  badgeStyle: {
    top: 0,
    right: 0,
    backgroundColor: colorsTurbo['green-default'],
    borderColor: colorsTurbo['neutral-title-2'],
  },
}));
