import React from 'react';
import { View, NativeScrollEvent, NativeSyntheticEvent } from 'react-native';
import { createGetStylesTurbo } from '@/utils/styles';
import { useThemeTurbo } from '@/hooks/theme';
import ChainItem from './ChainItem';
import { BottomSheetFlatList } from '@gorhom/bottom-sheet';
import type { ChainListItem } from './index';

export default function MixedFlatChainList({
  style,
  value,
  onChange,
  onScrollBeginDrag,
  chainList,
}: RNViewProps & {
  value?: ChainListItem;
  onChange?(value: ChainListItem): void;
  chainList?: ChainListItem[];
  onScrollBeginDrag?:
    | ((event: NativeSyntheticEvent<NativeScrollEvent>) => void)
    | undefined;
}) {
  const { styles } = useThemeTurbo({ getStyle });

  return (
    <BottomSheetFlatList<ChainListItem>
      data={chainList}
      onScrollBeginDrag={onScrollBeginDrag}
      style={style}
      ListFooterComponent={<View style={{ height: 32 }} />}
      keyExtractor={item => item.chain}
      renderItem={({ item, index }) => {
        const isSectionFirst = index === 0;
        const isSectionLast = index === (chainList?.length || 0) - 1;
        return (
          <View
            style={[
              isSectionFirst && styles.sectionFirst,
              isSectionLast && styles.sectionLast,
            ]}>
            <ChainItem data={item} value={value} onPress={onChange} />
          </View>
        );
      }}
    />
  );
}

const RADIUS_VALUE = 24;

const getStyle = createGetStylesTurbo(() => ({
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
