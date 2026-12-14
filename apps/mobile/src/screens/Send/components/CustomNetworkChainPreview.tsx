import React from 'react';
import { StyleProp, StyleSheet, View, ViewStyle } from 'react-native';
import ChainIconImage from '@/components/Chain/ChainIconImage';
import { Text } from '@/components/Typography';
import { useThemeTurbo } from '@/hooks/theme';
import { createGetStylesTurbo } from '@/utils/styles';
import { findChainByServerID } from '@/utils/chain';

export function CustomNetworkChainPreview({
  top3Chains,
  style,
}: {
  top3Chains?: string[];
  style?: StyleProp<ViewStyle>;
}) {
  const { styles } = useThemeTurbo({ getStyle });

  if (!top3Chains?.length) {
    return null;
  }

  return (
    <View style={StyleSheet.flatten([styles.container, style])}>
      <View style={styles.chainIconsContainer}>
        {top3Chains.map((chainId, index) => (
          <View
            key={chainId}
            style={StyleSheet.flatten([
              styles.chainIconContainer,
              { marginLeft: index === 0 ? 0 : -8 },
            ])}>
            <ChainIconImage
              containerStyle={styles.chainIcon}
              size={18}
              chainEnum={findChainByServerID(chainId)?.enum}
            />
          </View>
        ))}
      </View>
      <Text style={styles.countChain}>All</Text>
    </View>
  );
}

const getStyle = createGetStylesTurbo(ctx => ({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: ctx.colorsTurbo['brand-light-1'],
    borderColor: ctx.colorsTurbo['brand-disable'],
    borderRadius: 8,
    borderCurve: 'continuous',
    borderWidth: 1,
    paddingHorizontal: 6,
    paddingVertical: 3,
    height: 32,
    overflow: 'hidden',
    opacity: 0.5,
  },
  chainIconsContainer: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  chainIconContainer: {
    width: 20,
    height: 20,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: ctx.colorsTurbo['neutral-bg-1'],
    borderRadius: 20,
    borderCurve: 'continuous',
  },
  chainIcon: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  countChain: {
    color: ctx.colorsTurbo['neutral-foot'],
    fontFamily: 'SF Pro Rounded',
    fontSize: 14,
    fontWeight: '500',
    lineHeight: 18,
    marginLeft: 2,
  },
}));
