import { RcIconBridge } from '@/assets2024/singleHome';
import { BSheetModal } from '@/components';
import AutoLockView from '@/components/AutoLockView';
import { toast } from '@/components2024/Toast';
import {
  BOTTOM_BUTTON_DOUBLE_HEIGHT,
  BOTTOM_BUTTON_TOP_OFFSET,
  RootNames,
} from '@/constant/layout';
import { KeyringAccountWithAlias } from '@/hooks/account';
import { useTheme2024 } from '@/hooks/theme';
import { RootStackParamsList } from '@/navigation-type';
import { createGetStyles2024 } from '@/utils/styles';
import { BottomSheetModal } from '@gorhom/bottom-sheet';
import {
  StackActions,
  useFocusEffect,
  useNavigation,
} from '@react-navigation/native';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useMemoizedFn } from 'ahooks';
import React, { useCallback } from 'react';
import { useTranslation } from 'react-i18next';
import { ColorValue, Pressable, View } from 'react-native';
// 后端 /v1/user/approval_status 已置空返回 []，暂停触发
// import { useApprovalAlert } from '../hooks/approvals';
import { useSwitchSceneCurrentAccount } from '@/hooks/accountsSwitcher';
import { useSendRoutes } from '@/hooks/useSendRoutes';
import { useGnosisQueueTotalPending } from '@/hooks/gnosis/useGnosisQueueTotalPending';
import { BadgeText } from './BadgeText';
import RcIconSendCC from '@/assets2024/singleHome/send.svg';
import RcIconSwapCC from '@/assets2024/singleHome/swap.svg';
import RcIconMoreCC from '@/assets/icons/home/more-cc.svg';
import RcIconReceiveCC from '@/assets2024/singleHome/receive-cc.svg';
import RcIconApprovalCC from '@/assets2024/singleHome/approvals-cc.svg';
import RcIconQueueCC from '@/assets2024/singleHome/queue-cc.svg';
import { KEYRING_TYPE } from '@rabby-wallet/keyring-utils';
import { Text } from '@/components/Typography';
import { enterSingleAddressTransactionFeature } from '../transactionFeatureEntry';
import { useBizMockAction } from '@/devtools/bizMock/useBizMockAction';

type HomeProps = NativeStackScreenProps<RootStackParamsList>;

const MORE_SHEET_MODAL_SNAPPOINTS = (actionsNum: number) => [
  80 + 70 * actionsNum,
];

export const BottomBtns = ({
  currentAccount,
}: {
  currentAccount?: KeyringAccountWithAlias | null;
}) => {
  const { t } = useTranslation();
  const { styles, colors2024 } = useTheme2024({ getStyle: getStyles });

  const navigation = useNavigation<HomeProps['navigation']>();
  const moreSheetModalRef = React.useRef<BottomSheetModal>(null);
  // 后端 /v1/user/approval_status 已置空返回 []，暂停触发
  // const { approvalRiskAlert, loadApprovalStatus } = useApprovalAlert({
  //   account: currentAccount,
  // });
  const approvalRiskAlert = 0;
  const isGnosisKeyring = currentAccount?.type === KEYRING_TYPE.GnosisKeyring;
  const { total: gnosisTotal, refreshAsync } = useGnosisQueueTotalPending({
    // address: isGnosisKeyring ? currentAccount?.address : undefined,
    address: undefined,
  });

  useFocusEffect(
    useMemoizedFn(() => {
      refreshAsync();
    }),
  );

  const { switchSceneCurrentAccount } = useSwitchSceneCurrentAccount();
  const { navigateToSendPolyScreen } = useSendRoutes();

  const toastDisabledAction = useCallback(() => {
    toast.show(t('page.dashboard.assets.comingSoon'));
  }, [t]);

  const moreItems: {
    title: string;
    key: string;
    Icon: React.ComponentType<import('react-native-svg').SvgProps>;
    iconColor?: ColorValue;
    onPress: () => void;
    disabled?: boolean;
    badge?: number;
    badgeAlert?: boolean;
  }[] = [
    {
      key: 'Receive',
      title: t('page.home.services.receive'),
      Icon: RcIconReceiveCC,
      iconColor: colors2024['blue-default'],
      onPress: async () => {
        if (!currentAccount) {
          return;
        }
        navigation.dispatch(
          StackActions.push(RootNames.StackTransaction, {
            screen: RootNames.Receive,
            params: {
              account: currentAccount,
            },
          }),
        );
      },
    },
    {
      key: 'Bridge',
      title: t('page.home.services.bridge'),
      Icon: RcIconBridge,
      onPress: async () => {
        await enterSingleAddressTransactionFeature('bridge', currentAccount, {
          switchSceneCurrentAccount: account =>
            switchSceneCurrentAccount('MakeTransactionAbout', account),
          navigateToSend: () => navigateToSendPolyScreen(true),
          navigateToSwapBridge: activeTab => {
            navigation.push(RootNames.StackTransaction, {
              screen: RootNames.SwapBridge,
              params: { activeTab },
            });
          },
        });
      },
    },
    {
      title: t('page.home.services.approvals'),
      key: t('page.home.services.approvals'),
      iconColor: colors2024['red-default'],
      Icon: RcIconApprovalCC,
      onPress: () => {
        if (!currentAccount) {
          return;
        }
        navigation.push(RootNames.StackTransaction, {
          screen: RootNames.Approvals,
          params: {
            account: currentAccount,
          },
        });
        moreSheetModalRef.current?.dismiss();
      },
      badge: approvalRiskAlert,
      badgeAlert: approvalRiskAlert > 0,
    },
    ...(isGnosisKeyring
      ? [
          {
            key: 'Queue',
            title: t('page.home.services.queue'),
            iconColor: colors2024['orange-default'],
            badge: gnosisTotal,
            Icon: RcIconQueueCC,
            onPress: () => {
              if (!currentAccount) {
                return;
              }
              navigation.push(RootNames.StackTransaction, {
                screen: RootNames.GnosisTransactionQueue,
                params: {
                  account: currentAccount,
                },
              });
            },
          },
        ]
      : []),
  ];
  const handleSend = async () => {
    await enterSingleAddressTransactionFeature('send', currentAccount, {
      switchSceneCurrentAccount: account =>
        switchSceneCurrentAccount('MakeTransactionAbout', account),
      navigateToSend: () => navigateToSendPolyScreen(true),
      navigateToSwapBridge: activeTab => {
        navigation.push(RootNames.StackTransaction, {
          screen: RootNames.SwapBridge,
          params: { activeTab },
        });
      },
    });
  };
  const handleSwap = async () => {
    await enterSingleAddressTransactionFeature('swap', currentAccount, {
      switchSceneCurrentAccount: account =>
        switchSceneCurrentAccount('MakeTransactionAbout', account),
      navigateToSend: () => navigateToSendPolyScreen(true),
      navigateToSwapBridge: activeTab => {
        navigation.push(RootNames.StackTransaction, {
          screen: RootNames.SwapBridge,
          params: { activeTab },
        });
      },
    });
  };
  const handleMore = () => {
    // 后端 /v1/user/approval_status 已置空返回 []，暂停触发
    // loadApprovalStatus();
    moreSheetModalRef.current?.present();
  };

  // Biz-mock: expose the real handlers, never a test-only re-implementation.
  const sendActionHandler = useBizMockAction({
    id: 'home.action.send',
    testID: 'home-bottom-send',
    handler: handleSend,
  });
  const swapActionHandler = useBizMockAction({
    id: 'home.action.swap',
    testID: 'home-bottom-swap',
    handler: handleSwap,
  });

  return (
    <>
      <View style={[styles.container]}>
        <View style={styles.group}>
          <View style={styles.leftActions}>
            <Pressable style={styles.action} onPress={sendActionHandler}>
              <RcIconSendCC width={22} height={22} style={styles.actionIcon} />
              <Text
                numberOfLines={1}
                ellipsizeMode="tail"
                style={[styles.actionText]}>
                {t('page.home.services.send')}
              </Text>
            </Pressable>
            <Pressable
              style={[styles.action, styles.blueAction]}
              onPress={swapActionHandler}>
              <RcIconSwapCC width={22} height={22} style={styles.actionIcon} />
              <Text
                numberOfLines={1}
                ellipsizeMode="tail"
                style={[styles.actionText]}>
                {t('page.home.services.swap')}
              </Text>
            </Pressable>
          </View>
          <Pressable style={[styles.moreAction]} onPress={handleMore}>
            <RcIconMoreCC
              width={22}
              height={22}
              color={colors2024['neutral-body']}
            />
          </Pressable>
        </View>
      </View>

      <BSheetModal
        ref={moreSheetModalRef}
        backgroundStyle={styles.sheetModal}
        handleStyle={styles.sheetModal}
        // containerStyle={styles.sheetModal}
        snapPoints={MORE_SHEET_MODAL_SNAPPOINTS(moreItems.length)}>
        <AutoLockView as="BottomSheetView" style={styles.list}>
          {moreItems.map(item => (
            <Pressable
              style={[
                styles.item,
                styles.moreItem,
                !!item?.disabled && styles.disabledAction,
              ]}
              onPress={
                item.disabled
                  ? toastDisabledAction
                  : () => {
                      moreSheetModalRef.current?.dismiss();
                      item.onPress();
                    }
              }
              key={item.key}>
              <View style={[styles.sheetModalItemLeft]}>
                <item.Icon width={40} height={40} color={item.iconColor} />
                <Text style={styles.itemText}>{item.title}</Text>
              </View>
              <View style={[styles.sheetModalItemRight]}>
                {item.badgeAlert && item.badge && item.badge > 0 && (
                  <BadgeText count={item.badge} />
                )}
              </View>
            </Pressable>
          ))}
        </AutoLockView>
      </BSheetModal>
    </>
  );
};

const getStyles = createGetStyles2024(ctx => ({
  container: {
    position: 'relative',
    paddingHorizontal: 16,
    paddingTop: BOTTOM_BUTTON_TOP_OFFSET,
  },
  group: {
    // justifyContent: 'space-between',
    flexDirection: 'row',
    gap: 10,
  },
  leftActions: {
    flex: 1,
    flexDirection: 'row',
    gap: 10,
  },
  action: {
    gap: 4,
    height: BOTTOM_BUTTON_DOUBLE_HEIGHT,
    flex: 1,
    paddingHorizontal: 37,
    backgroundColor: ctx.colors2024['green-default'],
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    position: 'relative',
    borderRadius: 10,
    borderCurve: 'continuous',
  },
  blueAction: {
    backgroundColor: ctx.colors2024['brand-default'],
  },
  disabledAction: {
    opacity: 0.6,
  },
  item: {
    height: 40,
    flexDirection: 'row',
    alignItems: 'center',
  },
  moreItem: {
    justifyContent: 'space-between',
  },
  sheetModalItemLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-start',
    flexShrink: 1,
    width: '100%',
  },
  actionIcon: {
    width: 22,
    height: 22,
  },
  moreAction: {
    height: BOTTOM_BUTTON_DOUBLE_HEIGHT,
    width: BOTTOM_BUTTON_DOUBLE_HEIGHT,
    justifyContent: 'center',
    alignItems: 'center',
    borderRadius: 12,
    borderCurve: 'continuous',
    borderWidth: 1,
    borderColor: ctx.colors2024['neutral-line'],
  },
  itemText: {
    marginLeft: 16,
    color: ctx.colors2024['neutral-title-1'],

    fontSize: 18,
    lineHeight: 22,
    fontWeight: '700',
    fontFamily: 'SF Pro Rounded',
  },
  sheetModalItemRight: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    flexShrink: 0,
    maxWidth: '50%',
    // ...makeDebugBorder(),
  },
  list: {
    gap: 40,
    paddingTop: 16,
    paddingHorizontal: 20,
  },
  sheetModal: {
    backgroundColor: ctx.colors2024['neutral-bg-1'],
  },
  actionText: {
    color: ctx.colors2024['neutral-InvertHighlight'],
    textAlign: 'center',
    fontSize: 18,
    fontWeight: '700',
    fontFamily: 'SF Pro Rounded',
  },
}));
