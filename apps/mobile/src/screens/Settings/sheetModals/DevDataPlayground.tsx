import React, { useCallback, useEffect, useRef } from 'react';
import { View } from 'react-native';
import { RcArrowRightCC } from '@/assets/icons/common';

import { AppBottomSheetModal } from '@/components';
import { useSheetModals } from '@/hooks/useSheetModal';
import { createGetStyles2024 } from '@/utils/styles';
import { useTheme2024 } from '@/hooks/theme';
import { atom, useAtom } from 'jotai';
import AutoLockView from '@/components/AutoLockView';
import { useSafeAndroidBottomSizes } from '@/hooks/useAppLayout';

import { RcCode } from '@/assets/icons/settings';
import type { DevTestItem } from './testDevUtils';
import { GeneralTestItem } from './testDevUtils';
import { useRabbyAppNavigation } from '@/hooks/navigation';
import { StackActions } from '@react-navigation/native';
import { RootNames } from '@/constant/layout';
import { downloadDbFile } from '@/databases/dbfs';
import { IS_IOS } from '@/core/native/utils';
import { perpsServiceApi } from '@/core/serviceApi/perps';
import { toast } from '@/components2024/Toast';
import { naviPush } from '@/utils/navigation';
import { Text } from '@/components/Typography';

const devDataPlaygroundModalVisibleAtom = atom(false);
export function useDevDataPlaygroundModalVisible() {
  const [devDataPlaygroundModalVisible, setDataPlaygroundModalVisible] =
    useAtom(devDataPlaygroundModalVisibleAtom);

  return {
    devDataPlaygroundModalVisible,
    setDataPlaygroundModalVisible,
  };
}

export default function DevDataPlaygroundModal({
  onCancel,
}: RNViewProps & {
  onCancel?(): void;
}) {
  const modalRef = useRef<AppBottomSheetModal>(null);
  const { toggleShowSheetModal } = useSheetModals({
    devUIPlayground: modalRef,
  });

  const {
    devDataPlaygroundModalVisible: visible,
    setDataPlaygroundModalVisible,
  } = useDevDataPlaygroundModalVisible();

  useEffect(() => {
    toggleShowSheetModal('devUIPlayground', visible || 'destroy');
  }, [visible, toggleShowSheetModal]);

  const {
    styles,
    colors2024,
    classicalColors: colors,
  } = useTheme2024({ getStyle: getStyles });

  const handleCancel = useCallback(() => {
    setDataPlaygroundModalVisible(false);
    onCancel?.();
  }, [setDataPlaygroundModalVisible, onCancel]);

  const navigation = useRabbyAppNavigation();

  const Items = (() => {
    const list: DevTestItem[] = [
      {
        label: 'SQLite',
        icon: <RcCode style={styles.labelIcon} />,
        onPress: () => {
          navigation.dispatch(
            StackActions.push(RootNames.StackTestkits, {
              screen: RootNames.DevDataSQLite,
            }),
          );
        },
      },
      {
        label: 'Whitelist Data',
        icon: <RcCode style={styles.labelIcon} />,
        onPress: () => {
          navigation.dispatch(
            StackActions.push(RootNames.StackTestkits, {
              screen: RootNames.DevDataWhitelist,
            }),
          );
        },
      },
      {
        label: 'Keyring Vault',
        icon: <RcCode style={styles.labelIcon} />,
        onPress: () => {
          navigation.dispatch(
            StackActions.push(RootNames.StackTestkits, {
              screen: RootNames.DevDataKeyringVault,
            }),
          );
        },
      },
      {
        label: 'Contact Service',
        icon: <RcCode style={styles.labelIcon} />,
        onPress: () => {
          navigation.dispatch(
            StackActions.push(RootNames.StackTestkits, {
              screen: RootNames.DevDataContactService,
            }),
          );
        },
      },
      // {
      //   label: 'Clear All SQLite (No restart)',
      //   icon: <RcCode style={styles.labelIcon} />,
      //   onPress: async () => {
      //     exp_reConnectAppDataSource()
      //       .then(() => {
      //         Alert.alert('Clear All DB data (No restart)', 'Success');
      //       })
      //       .catch(error => {
      //         console.error(error);
      //         Alert.alert('Clear All DB data (No restart)', 'Failed');
      //       })
      //       .finally(() => {
      //         fetchSqliteStatics();
      //       });
      //   },
      // },
      {
        label: 'Benchmark Watch addresses',
        icon: <RcCode style={styles.labelIcon} />,
        onPress: () => {
          navigation.dispatch(
            StackActions.push(RootNames.StackTestkits, {
              screen: RootNames.DevWatchAddressFixtureImport,
            }),
          );
        },
      },
      {
        label: 'Reset Perps Store',
        icon: <RcCode style={styles.labelIcon} />,
        onPress: async () => {
          try {
            await perpsServiceApi.resetStore();
            toast.success('PERPS STORE RESET SUCCESS');
          } catch (error) {
            console.error(
              '[DevDataPlayground] reset perps store failed',
              error,
            );
            toast.error('PERPS STORE RESET FAILED');
          }
        },
      },
      {
        label: 'Download DB file',
        icon: <RcCode style={styles.labelIcon} />,
        visible: IS_IOS,
        onPress: async () => {
          downloadDbFile();
        },
      },
      {
        label: 'High performance',
        icon: <RcCode style={styles.labelIcon} />,
        onPress: async () => {
          naviPush(RootNames.StackTestkits, {
            screen: RootNames.DevPerf,
          });
        },
      },
    ];

    return list.filter(item => item.visible !== false);
  })();

  const { safeSizes } = useSafeAndroidBottomSizes({
    sheetHeight: getFullHeight(Items.length),
    containerPaddingBottom: SIZES.containerPb,
  });

  return (
    <AppBottomSheetModal
      backgroundStyle={styles.sheet}
      ref={modalRef}
      index={0}
      snapPoints={[safeSizes.sheetHeight]}
      handleStyle={styles.handleStyle}
      onDismiss={handleCancel}
      enableContentPanningGesture>
      <AutoLockView
        as="View"
        style={[
          styles.container,
          {
            paddingBottom: safeSizes.containerPaddingBottom,
          },
        ]}>
        <Text style={styles.title}>Data Playground</Text>
        <View style={styles.mainContainer}>
          {Items.map((item, idx) => {
            const itemKey = `testitem-${item.label}`;

            return (
              <GeneralTestItem
                {...item}
                key={itemKey}
                itemIndex={idx}
                afterPress={async result => {
                  if (!result?.keepModalVisible) {
                    setDataPlaygroundModalVisible(false);
                  }
                }}>
                <View style={styles.leftCol}>
                  <View style={styles.iconWrapper}>{item.icon}</View>
                  <Text style={styles.settingItemLabel}>{item.label}</Text>
                </View>
                {typeof item.rightNode === 'function'
                  ? item.rightNode()
                  : item.rightNode || (
                      <RcArrowRightCC color={colors2024['neutral-foot']} />
                    )}
              </GeneralTestItem>
            );
          })}
        </View>
      </AutoLockView>
    </AppBottomSheetModal>
  );
}

const SIZES = {
  ITEM_HEIGHT: 60,
  ITEM_GAP: 12,
  titleMt: 6,
  titleHeight: 24,
  titleMb: 16,
  HANDLE_HEIGHT: 8,
  containerPb: 42,
};

function getFullHeight(itemsLen: number) {
  return (
    SIZES.HANDLE_HEIGHT +
    (SIZES.titleMt + SIZES.titleHeight + SIZES.titleMb) +
    (SIZES.ITEM_HEIGHT + SIZES.ITEM_GAP) * (itemsLen - 1) +
    SIZES.ITEM_HEIGHT +
    SIZES.containerPb
  );
}
const getStyles = createGetStyles2024(
  ({ colors2024, classicalColors: colors, isLight }) => {
    return {
      sheet: {
        backgroundColor: colors['neutral-bg-2'],
      },
      handleStyle: {
        height: 8,
        backgroundColor: colors['neutral-bg-2'],
      },
      container: {
        flex: 1,
        paddingVertical: 0,
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'flex-start',
        height: '100%',
        paddingBottom: SIZES.containerPb,
        // ...makeDebugBorder('blue')
      },
      title: {
        fontSize: 20,
        fontWeight: '500',
        color: colors2024['neutral-title-1'],
        textAlign: 'center',

        marginTop: SIZES.titleMt,
        minHeight: SIZES.titleHeight,
        marginBottom: SIZES.titleMb,
        // ...makeDebugBorder('red'),
      },
      mainContainer: {
        width: '100%',
        paddingHorizontal: 20,
      },

      settingItem: {
        width: '100%',
        height: SIZES.ITEM_HEIGHT,
        paddingTop: 18,
        paddingBottom: 18,
        paddingHorizontal: 12,
        backgroundColor: !isLight
          ? colors2024['neutral-card-1']
          : colors['neutral-bg1'],
        borderRadius: 8,
        borderCurve: 'continuous',

        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
      },
      notFirstOne: {
        marginTop: SIZES.ITEM_GAP,
      },
      leftCol: {
        flexDirection: 'row',
        alignItems: 'center',
      },
      labelIcon: { width: 18, height: 18 },
      iconWrapper: {
        width: 18,
        height: 18,
        marginRight: 8,
      },
      settingItemLabel: {
        color: colors2024['neutral-title-1'],
        fontSize: 16,
        fontStyle: 'normal',
        fontWeight: '500',
      },
    };
  },
);
