import RcIconHistory from '@/assets/icons/dapp/icon-history.svg';
import type { DappInfo } from '@/core/services/dappService';
import { useThemeTurbo } from '@/hooks/theme';
import { createGetStylesTurbo } from '@/utils/styles';
import React from 'react';
import type { StyleProp, ViewStyle } from 'react-native';
import { View } from 'react-native';
import { DappHistoryCardList } from './DappHistoryCardList';
import { DappHistorySectionEmpty } from './DappHistorySectionEmpty';
import { Text } from '@/components/Typography';

export const DappHistorySection = ({
  HeaderComponent,
  data,
  style,
  onPress,
  onFavoritePress,
  onDeletePress,
}: {
  data: DappInfo[];
  style?: StyleProp<ViewStyle>;
  onPress?: (dapp: DappInfo) => void;
  onFavoritePress?: (dapp: DappInfo) => void;
  onDeletePress?: (dapp: DappInfo) => void;
  HeaderComponent?:
    | React.ComponentType<any>
    | React.ReactElement<any, string | React.JSXElementConstructor<any>>
    | null
    | undefined;
}) => {
  const { styles } = useThemeTurbo({ getStyle });

  const isEmpty = !data?.length;

  return (
    <View style={[styles.container, style]}>
      <DappHistoryCardList
        data={data}
        onPress={onPress}
        onFavoritePress={onFavoritePress}
        onDeletePress={onDeletePress}
        ListHeaderComponent={
          <>
            {HeaderComponent}
            <View style={styles.header}>
              <View style={styles.titleWarper}>
                {/* <RcIconHistory /> */}
                <Text style={styles.title}>History</Text>
                {isEmpty ? null : (
                  <Text style={styles.subTitle}>/Past 30 Days</Text>
                )}
              </View>
            </View>
          </>
        }
        ListEmptyComponent={DappHistorySectionEmpty}
      />
    </View>
  );
};

const getStyle = createGetStylesTurbo(({ colorsTurbo }) => ({
  container: {
    // paddingHorizontal: 24,
  },
  header: {
    display: 'flex',
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 12,
  },
  titleWarper: {
    display: 'flex',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    marginRight: 'auto',
  },
  title: {
    fontFamily: 'SF Pro Rounded',
    fontSize: 20,
    fontWeight: '700',
    lineHeight: 24,
    color: colorsTurbo['neutral-title-1'],
  },
  subTitle: {
    fontFamily: 'SF Pro Rounded',
    fontSize: 16,
    fontWeight: '500',
    lineHeight: 20,
    color: colorsTurbo['neutral-secondary'],
  },
}));
