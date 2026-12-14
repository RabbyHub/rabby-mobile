import RcIconDisconnect from '@/assets/icons/dapp/icon-disconnect-circle.svg';
import { TestnetChainLogo } from '@/components/Chain/TestnetChainLogo';
import type { DappInfo } from '@/core/services/dappService';
import { useThemeTurbo } from '@/hooks/theme';
import { findChain } from '@/utils/chain';
import { createGetStylesTurbo } from '@/utils/styles';
import React, { useMemo } from 'react';
import type { StyleProp, ViewStyle } from 'react-native';
import { Image, useWindowDimensions, View } from 'react-native';
import { TouchableOpacity } from 'react-native-gesture-handler';
import { DappIcon } from '../DappIcon';
import { Text } from '@/components/Typography';

export const DappFavoriteItem = ({
  data,
  onPress,
  style,
}: {
  data: DappInfo;
  style?: StyleProp<ViewStyle>;
  onPress?: (dapp: DappInfo) => void;
}) => {
  const { styles } = useThemeTurbo({ getStyle });

  const chain = findChain({ enum: data.chainId });
  const { width } = useWindowDimensions();
  const maxWidth = useMemo(() => {
    return Math.round((width - 48) / 4) - 2;
  }, [width]);

  return (
    <TouchableOpacity
      style={[styles.dappCard, style]}
      onPress={() => {
        onPress?.(data);
      }}>
      <View style={styles.container}>
        <View style={styles.dappIconWarper}>
          <DappIcon
            source={
              data?.info?.logo_url
                ? {
                    uri: data.info?.logo_url,
                  }
                : undefined
            }
            origin={data.origin}
            style={styles.dappIcon}
          />
          <>
            {data?.isConnected && chain ? (
              chain.isTestnet ? (
                <TestnetChainLogo
                  name={chain.name}
                  style={styles.chainIcon}
                  size={styles.chainIcon.width}
                />
              ) : (
                <Image
                  source={{
                    uri: chain?.logo,
                  }}
                  style={styles.chainIcon}
                />
              )
            ) : null}
            {/* {!data?.isConnected ? (
              <RcIconDisconnect
                width={styles.chainIcon.width}
                height={styles.chainIcon.height}
                style={styles.chainIcon}
              />
            ) : null} */}
          </>
        </View>
        <Text style={[styles.dappName, { maxWidth }]} numberOfLines={1}>
          {data?.info?.name}
        </Text>
      </View>
    </TouchableOpacity>
  );
};

const getStyle = createGetStylesTurbo(({ colorsTurbo }) => ({
  dappCard: {},
  container: {
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    gap: 6,
  },

  dappName: {
    color: colorsTurbo['neutral-title-1'],
    fontFamily: 'SF Pro Rounded',
    fontSize: 16,
    lineHeight: 20,
    fontWeight: '500',
    flexShrink: 1,
    textAlign: 'center',
    width: 80,
  },
  dappIconWarper: {
    position: 'relative',
  },
  dappIcon: {
    width: 56,
    height: 56,
    borderRadius: 12,
    borderCurve: 'continuous',
  },
  chainIcon: {
    width: 20,
    height: 20,
    borderRadius: 100,
    borderCurve: 'continuous',
    position: 'absolute',
    right: 0,
    bottom: 0,
    borderWidth: 1.5,
    borderColor: colorsTurbo['neutral-bg-1'],
  },
}));
