import React, { useCallback, useEffect, useMemo, useRef } from 'react';
import { atom, useAtom } from 'jotai';
import { AppBottomSheetModal } from '@/components';
import {
  RcEarth,
  RcFaceId,
  RcFingerprint,
  RcInfo,
} from '@/assets/icons/settings';
import { toast } from '@/components2024/Toast';
import { AuthenticationModal2024 } from '@/components/AuthenticationModal/AuthenticationModal2024';
import { INTERNAL_REQUEST_SESSION } from '@/constant';
import { RootNames } from '@/constant/layout';
import { sendRequest } from '@/core/apis/sendRequest';
import { getFallbackAccountSnapshot } from '@/core/serviceApi/preference';
import { useBiometrics } from '@/hooks/biometrics';
import { useRabbyAppNavigation } from '@/hooks/navigation';
import { useSheetModals } from '@/hooks/useSheetModal';
import { useTheme2024 } from '@/hooks/theme';
import { RABBY_GENESIS_NFT_DATA } from '@/screens/SendNFT/testData';
import { createGetStyles2024 } from '@/utils/styles';
import { useShowMarkdownInWebVIewTester } from '../MarkdownInWebViewTester';
import { DevKitsItem, DevKitsListScroll, DevKitsSheet } from './shared';

const devLabModalVisibleAtom = atom(false);

export function useDevLabModalVisible() {
  const [devLabModalVisible, setDevLabModalVisible] = useAtom(
    devLabModalVisibleAtom,
  );
  return { devLabModalVisible, setDevLabModalVisible };
}

export default function DevLabModal({
  onCancel,
}: RNViewProps & {
  onCancel?(): void;
}) {
  const modalRef = useRef<AppBottomSheetModal>(null);
  const { toggleShowSheetModal } = useSheetModals({
    devLab: modalRef,
  });
  const { devLabModalVisible: visible, setDevLabModalVisible: setVisible } =
    useDevLabModalVisible();
  const { styles } = useTheme2024({ getStyle });
  const navigation = useRabbyAppNavigation();
  const { viewMarkdownInWebView } = useShowMarkdownInWebVIewTester();
  const {
    computed: { isFaceID },
  } = useBiometrics({ autoFetch: true });
  const currentAccount = getFallbackAccountSnapshot();

  useEffect(() => {
    toggleShowSheetModal('devLab', visible || 'destroy');
  }, [toggleShowSheetModal, visible]);

  const handleDismiss = useCallback(() => {
    setVisible(false);
    onCancel?.();
  }, [onCancel, setVisible]);

  const items = useMemo(
    () => [
      {
        label: 'Markdown Webview Test',
        icon: <RcEarth style={styles.labelIcon} />,
        onPress: () => {
          setVisible(false);
          viewMarkdownInWebView();
        },
      },
      {
        label: 'ProviderController Test',
        icon: <RcEarth style={styles.labelIcon} />,
        onPress: () => {
          setVisible(false);
          navigation.push(RootNames.StackSettings, {
            screen: RootNames.ProviderControllerTester,
          });
        },
      },
      {
        label: 'Test Authentication Modal',
        icon: isFaceID ? (
          <RcFaceId style={styles.labelIcon} />
        ) : (
          <RcFingerprint style={styles.labelIcon} />
        ),
        onPress: () => {
          setVisible(false);
          AuthenticationModal2024.show({
            title: 'Test Authentication Modal',
            authType: ['biometrics', 'password'],
            onFinished: ctx => {
              toast.show(JSON.stringify(ctx, null, 2));
            },
            onCancel: () => {
              toast.show('Canceled, But this handler has beed deprecated');
            },
          });
        },
      },
      {
        label: 'View Rabby Genesis NFT Detail',
        icon: <RcInfo style={styles.labelIcon} />,
        onPress: () => {
          setVisible(false);
          navigation.push(RootNames.StackTransaction, {
            screen: RootNames.SendNFT,
            params: {
              nftItem: RABBY_GENESIS_NFT_DATA.nftToken,
              fromAccount: currentAccount!,
            },
          });
        },
      },
      {
        label: 'Test EIP-7702',
        icon: <RcInfo style={styles.labelIcon} />,
        onPress: () => {
          setVisible(false);
          sendRequest({
            data: {
              method: 'eth_sendTransaction',
              params: [
                {
                  from: '0x5853eD4f26A3fceA565b3FBC698bb19cdF6DEB85',
                  to: '0x093ccbaecb0e0006c8bffca92e9929d117fec583',
                  value: '0x0',
                  data: '0x13af40350000000000000000000000007c754e12423bc46a2120303ad239b955ccb94f1a',
                  chainId: 1,
                  authorizationList: [],
                },
              ],
            },
            session: INTERNAL_REQUEST_SESSION,
            account: currentAccount!,
          });
        },
      },
      {
        label: 'Test OFAC Blocked Transaction',
        icon: <RcInfo style={styles.labelIcon} />,
        onPress: () => {
          setVisible(false);
          sendRequest({
            data: {
              method: 'eth_sendTransaction',
              params: [
                {
                  from: '0x5853eD4f26A3fceA565b3FBC698bb19cdF6DEB85',
                  to: '0xe7aa314c77f4233c18c6cc84384a9247c0cf367b',
                  value: '0x0',
                  data: '0x',
                  chainId: 1,
                },
              ],
            },
            session: INTERNAL_REQUEST_SESSION,
            account: currentAccount!,
          });
        },
      },
    ],
    [
      currentAccount,
      isFaceID,
      navigation,
      setVisible,
      styles.labelIcon,
      viewMarkdownInWebView,
    ],
  );

  return (
    <DevKitsSheet
      modalRef={modalRef}
      visible={visible}
      onDismiss={handleDismiss}
      title="Dev Lab"
      canGoBack={false}
      onBack={() => undefined}>
      <DevKitsListScroll>
        {items.map((item, idx) => (
          <DevKitsItem
            {...item}
            key={`dev-lab-${item.label}`}
            itemIndex={idx}
          />
        ))}
      </DevKitsListScroll>
    </DevKitsSheet>
  );
}

const getStyle = createGetStyles2024(({ colors2024 }) => ({
  labelIcon: {
    width: 18,
    height: 18,
    color: colors2024['neutral-body'],
  },
}));
