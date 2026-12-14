import RcIconClose from '@/assets/icons/dapp/icon-close.svg';
import RcIconRight from '@/assets/icons/dapp/icon-right.svg';
import { MODAL_NAMES } from '@/components/GlobalBottomSheetModal/types';
import type { CHAINS_ENUM } from '@/constant/chains';
import type { DappInfo } from '@/core/services/dappService';
import { useThemeTurbo } from '@/hooks/theme';
import { findChainByEnum } from '@/utils/chain';
import { createGetStylesTurbo } from '@/utils/styles';
import React from 'react';
import type { FlatListProps } from 'react-native';
import { Image, Keyboard, Platform, View } from 'react-native';
import {
  FlatList,
  TouchableOpacity,
  TouchableWithoutFeedback,
} from 'react-native-gesture-handler';
import { useTranslation } from 'react-i18next';
import { DappCard } from '../../components/DappCard';
import {
  createGlobalBottomSheetModalTurbo,
  removeGlobalBottomSheetModalTurbo,
} from '@/components/GlobalBottomSheetModal';
import type { Account } from '@/core/startupServices/preference';
import { Text } from '@/components/Typography';

export const DappSearchCardList = ({
  keyword,
  data,
  onPress,
  onFavoritePress,
  onEndReached,
  total,
  chain,
  onChainChange,
  loading,
  ListEmptyComponent,
  account,
}: {
  keyword?: string;
  data: DappInfo[];
  onPress?: (dapp: DappInfo) => void;
  onFavoritePress?: (dapp: DappInfo) => void;
  onEndReached?: () => void;
  total?: number;
  chain?: CHAINS_ENUM;
  onChainChange?: (chain?: CHAINS_ENUM) => void;
  loading?: boolean;
  ListEmptyComponent?: FlatListProps<any>['ListEmptyComponent'];
  account?: Account;
}) => {
  const { t } = useTranslation();
  const { styles } = useThemeTurbo({ getStyle });
  const chainInfo = React.useMemo(() => {
    return findChainByEnum(chain);
  }, [chain]);

  const activeSelectChainPopup = () => {
    if (!account) {
      return;
    }
    const id = createGlobalBottomSheetModalTurbo({
      name: MODAL_NAMES.SELECT_CHAIN_WITH_SUMMARY,
      value: chain,
      hideTestnetTab: true,
      titleText: t('page.receiveAddressList.selectChainTitle'),
      account,
      bottomSheetModalProps: {
        rootViewType: 'View',
      },
      onChange: (v: CHAINS_ENUM) => {
        onChainChange?.(v);
        removeGlobalBottomSheetModalTurbo(id);
      },
      onClose: () => {
        removeGlobalBottomSheetModalTurbo(id);
      },
    });
  };

  return (
    <>
      <View style={styles.listHeader}>
        <Text style={styles.listHeaderText}>
          Found{' '}
          <Text style={styles.listHeaderTextStrong}>
            {total != null ? total : '-'}
          </Text>{' '}
          {Platform.OS === 'ios'
            ? (total || 0) > 1
              ? 'Websites'
              : 'Website'
            : (total || 0) > 1
            ? 'Dapps'
            : 'Dapp'}
        </Text>
        <TouchableOpacity
          onPress={() => {
            activeSelectChainPopup();
            Keyboard.dismiss();
          }}>
          {chainInfo ? (
            <View
              style={styles.chainInfoContainer}
              onStartShouldSetResponder={() => true}>
              <View style={styles.chainInfo}>
                <Image
                  source={{
                    uri: chainInfo.logo,
                  }}
                  style={styles.chainIcon}
                />
                <Text style={styles.chainName}>{chainInfo.name}</Text>
              </View>
              <TouchableWithoutFeedback
                disallowInterruption={true}
                style={styles.close}
                onPress={() => {
                  onChainChange?.(undefined);
                }}>
                <RcIconClose />
              </TouchableWithoutFeedback>
            </View>
          ) : (
            <View style={styles.selectChain}>
              <Text style={styles.selectChainText}>Select Chain</Text>
              <RcIconRight />
            </View>
          )}
        </TouchableOpacity>
      </View>
      {loading ? null : (
        <FlatList
          data={data}
          style={styles.list}
          keyExtractor={item => item.origin}
          onEndReached={onEndReached}
          onEndReachedThreshold={0.8}
          showsVerticalScrollIndicator={false}
          ListEmptyComponent={ListEmptyComponent}
          renderItem={({ item }) => {
            return (
              <View style={styles.listItem}>
                <DappCard
                  keyword={keyword}
                  data={item}
                  onFavoritePress={onFavoritePress}
                  onPress={onPress}
                  isShowDesc
                />
              </View>
            );
          }}
        />
      )}
    </>
  );
};

const getStyle = createGetStylesTurbo(({ colorsTurbo }) => ({
  list: {
    paddingHorizontal: 20,
    flex: 1,
  },
  listHeader: {
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 16,
    paddingHorizontal: 20,
  },
  listHeaderText: {
    fontSize: 20,
    lineHeight: 24,
    color: colorsTurbo['neutral-title-1'],
    fontFamily: 'SF Pro Rounded',
    fontWeight: '700',
  },
  listHeaderTextStrong: {},
  listItem: {
    marginBottom: 12,
  },
  selectChain: {
    display: 'flex',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  selectChainText: {
    fontSize: 16,
    lineHeight: 20,
    color: colorsTurbo['neutral-secondary'],
    fontFamily: 'SF Pro Rounded',
    fontWeight: '500',
  },
  chainInfoContainer: {
    display: 'flex',
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 4,
    borderCurve: 'continuous',
    backgroundColor: colorsTurbo['neutral-bg-2'],
  },
  chainInfo: {
    paddingLeft: 10,
    paddingVertical: 6,
    display: 'flex',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  chainIcon: {
    width: 20,
    height: 20,
    borderRadius: 1000,
    borderCurve: 'continuous',
  },
  chainName: {
    //todo
  },
  close: {
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
}));
