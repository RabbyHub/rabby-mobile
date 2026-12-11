import { Image, View } from 'react-native';

import RcIconChecked from '@/assets/icons/select-chain/icon-checked.svg';
import { createGetStylesTurbo } from '@/utils/styles';
import { useGetBinaryMode, useThemeTurbo } from '@/hooks/theme';
import TouchableView from '@/components/Touchable/TouchableView';
import { RPCStatusBadge } from '@/components/Chain/RPCStatusBadge';
import type { ChainListItem } from './index';
import { useFindChain } from '@/hooks/useFindChain';
import { Text } from '@/components/Typography';
import { formatAssetNetworth } from '@/utils/math';
export default function ChainItem({
  data,
  value,
  style,
  onPress,
}: RNViewProps & {
  data: ChainListItem;
  value?: ChainListItem;
  onPress?(value: ChainListItem): void;
}) {
  const { styles, colorsTurbo } = useThemeTurbo({ getStyle });
  const isDark = useGetBinaryMode() === 'dark';
  const chainItem = useFindChain({
    serverId: data.chain || null,
  });
  const isSelected = value && value.chain === data?.chain;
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
        onPress?.(data);
      }}>
      <RPCStatusBadge
        size={styles.logo.width}
        chainEnum={chainItem?.enum}
        badgeStyle={styles.badgeStyle}
        badgeSize={9}>
        <Image
          source={{
            uri: chainItem?.logo,
          }}
          style={styles.logo}
        />
      </RPCStatusBadge>

      <View style={styles.contentContainer}>
        <View style={styles.leftBasic}>
          <Text style={styles.nameText}>{chainItem?.name}</Text>
          {!data.isAppended ? (
            <View style={styles.chainSummary}>
              <View style={styles.selectChainItemBalance}>
                <Text style={styles.usdValueText}>
                  {formatAssetNetworth(data.total || 0)}
                </Text>
                <Text style={styles.percentageText}>
                  {`${Math.floor(data.percentage)}%`}
                </Text>
              </View>
            </View>
          ) : null}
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
    paddingTop: 14,
    paddingBottom: 14,
    paddingLeft: 16,
    paddingRight: 16,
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
    width: 38,
    height: 38,
    borderRadius: 16,
    borderCurve: 'continuous',
  },
  contentContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flex: 1,
  },
  leftBasic: {
    flexDirection: 'column',
  },
  nameText: {
    fontSize: 16,
    lineHeight: 20,
    color: colorsTurbo['neutral-foot'],
    fontWeight: '500',
    fontFamily: 'SF Pro Rounded',
  },
  selectChainItemBalance: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  percentageText: {
    fontSize: 16,
    lineHeight: 20,
    fontWeight: '500',
    color: colorsTurbo['neutral-foot'],
    fontFamily: 'SF Pro Rounded',
  },
  walletIcon: {
    color: colorsTurbo['neutral-foot'],
    width: 14,
    height: 14,
    marginRight: 6,
  },
  usdValueText: {
    fontSize: 16,
    fontWeight: '700',
    lineHeight: 20,
    color: colorsTurbo['neutral-title-1'],
    fontFamily: 'SF Pro Rounded',
  },
  rightArea: {},
  badgeStyle: {
    top: 0,
    right: 0,
    backgroundColor: colorsTurbo['green-default'],
    borderColor: colorsTurbo['neutral-title-2'],
  },
  chainSummary: {
    display: 'flex',
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 4,
  },
}));
