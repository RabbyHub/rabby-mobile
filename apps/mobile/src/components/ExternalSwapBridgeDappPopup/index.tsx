import { useThemeTurbo } from '@/hooks/theme';
import { createGetStylesTurbo } from '@/utils/styles';
import React, { useEffect, useMemo, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { Image, Keyboard, TouchableOpacity, View } from 'react-native';
import RcIconCircleWarning from '@/assets2024/icons/common/circle-warning.svg';
import { BottomSheetScrollView } from '@gorhom/bottom-sheet';

import RcIconExternalCC from '@/assets2024/icons/common/external-link-cc.svg';
import { AppBottomSheetModal } from '../customized/BottomSheet';
import { makeBottomSheetProps } from '@/components/GlobalBottomSheetModal/utils-help';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { safeGetOrigin } from '@rabby-wallet/base-utils/dist/isomorphic/url';
import { Text } from '@/components/Typography';

export const ExternalSwapBridgeDappTips = ({
  dappsAvailable,
}: {
  dappsAvailable?: boolean;
}) => {
  const { t } = useTranslation();
  const { styles } = useThemeTurbo({ getStyle });

  return (
    <View style={styles.tipContainer}>
      <Text style={styles.tipTitle} numberOfLines={1}>
        {t('component.externalSwapBrideDappPopup.noQuotesForChain')}
      </Text>
      <Text style={styles.tipDesc}>
        {t('component.externalSwapBrideDappPopup.thirdPartyDappToProceed')}
      </Text>
      <RcIconCircleWarning width={18} height={18} style={styles.tipIcon} />
    </View>
  );
};

type SwapBridgeExternalDappInfo = {
  name: string;
  url: string;
  logo: string;
};

function cleanURL(url: string) {
  return url.replace(/^(https?:\/\/)?(www\.)?/, '');
}

const Item = ({
  name,
  url,
  logo,
  onClose,
  openTab,
}: SwapBridgeExternalDappInfo & {
  onClose: () => void;
  openTab: (url: string) => void;
}) => {
  const openDapp = () => {
    Keyboard.dismiss();
    onClose();
    openTab(url + '?utm_source=rabby');
  };
  const { styles, colorsTurbo } = useThemeTurbo({ getStyle });

  return (
    <TouchableOpacity style={styles.item} onPress={openDapp}>
      <Image
        source={{ uri: logo }}
        alt={name}
        width={46}
        height={46}
        borderRadius={16}
      />
      <View
        style={{
          flex: 1,
        }}>
        <Text style={styles.subTitle} numberOfLines={1}>
          {name}
        </Text>
        <Text style={styles.subDesc} numberOfLines={1}>
          {cleanURL(url)}
        </Text>
      </View>

      <RcIconExternalCC
        width={16}
        height={16}
        color={colorsTurbo['neutral-body']}
        style={{
          marginLeft: 'auto',
        }}
      />
    </TouchableOpacity>
  );
};

const SwapBridgeDappPopupInner = ({
  dappList,
  onClose,
  openTab,
}: {
  dappList: SwapBridgeExternalDappInfo[];
  onClose: () => void;
  openTab: (url: string) => void;
}) => {
  const { bottom } = useSafeAreaInsets();
  const { styles } = useThemeTurbo({ getStyle });

  return (
    <BottomSheetScrollView
      contentContainerStyle={[
        styles.contentContainerStyle,
        {
          paddingBottom: bottom,
        },
      ]}>
      {dappList.map(e => (
        <Item
          name={e.name}
          logo={e.logo}
          url={e.url}
          key={e.url}
          onClose={onClose}
          openTab={openTab}
        />
      ))}
    </BottomSheetScrollView>
  );
};

export const SwapBridgeDappPopup = ({
  visible,
  onClose,
  dappList,
  openTab,
}: {
  visible: boolean;
  onClose: () => void;
  dappList: SwapBridgeExternalDappInfo[];
  openTab: (url: string) => void;
}) => {
  const { styles, colorsTurbo } = useThemeTurbo({ getStyle });

  const { t } = useTranslation();
  const snapPoints = useMemo(() => [402], []);
  const modalRef = useRef<AppBottomSheetModal>(null);

  const { bottom } = useSafeAreaInsets();

  useEffect(() => {
    if (visible) {
      modalRef?.current?.present();
    } else {
      modalRef?.current?.dismiss();
    }
  }, [visible]);

  return (
    <AppBottomSheetModal
      snapPoints={snapPoints}
      ref={modalRef}
      onDismiss={onClose}
      enableDismissOnClose
      {...makeBottomSheetProps({
        linearGradientType: 'bg1',
        colors: colorsTurbo,
      })}>
      <View
        style={{
          flex: 1,
          backgroundColor: colorsTurbo['neutral-bg-1'],
          paddingBottom: bottom,
        }}>
        <Text style={styles.title}>
          {t('component.externalSwapBrideDappPopup.selectADapp')}
        </Text>
        <SwapBridgeDappPopupInner
          dappList={dappList}
          onClose={onClose}
          openTab={openTab}
        />
      </View>
    </AppBottomSheetModal>
  );
};

const getStyle = createGetStylesTurbo(ctx => ({
  title: {
    color: ctx.colorsTurbo['neutral-title-1'],
    textAlign: 'center',
    fontFamily: 'SF Pro Rounded',
    fontSize: 20,
    fontStyle: 'normal',
    fontWeight: '700',
    lineHeight: 24,
    paddingBottom: 24,
  },
  contentContainerStyle: {
    paddingHorizontal: 20,
    gap: 12,
  },
  tipContainer: {
    backgroundColor: ctx.colorsTurbo['orange-light-1'],
    borderRadius: 8,
    borderCurve: 'continuous',
    paddingHorizontal: 16,
    paddingVertical: 8,
    paddingLeft: 42,
    gap: 4,
    marginTop: 16,
  },
  tipTitle: {
    color: ctx.colorsTurbo['neutral-body'],
    fontFamily: 'SF Pro Rounded',
    fontSize: 14,
    fontStyle: 'normal',
    fontWeight: '500',
    lineHeight: 18,
  },
  tipDesc: {
    color: ctx.colorsTurbo['neutral-foot'],
    fontFamily: 'SF Pro',
    fontSize: 12,
    fontStyle: 'normal',
    fontWeight: '400',
  },
  tipIcon: {
    position: 'absolute',
    left: 16,
    top: 8,
  },

  item: {
    height: 78,
    padding: 16,
    paddingRight: 20,
    borderRadius: 20,
    borderCurve: 'continuous',
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderStyle: 'solid',
    borderColor: ctx.colorsTurbo['neutral-line'],
    gap: 8,
  },

  subTitle: {
    color: ctx.colorsTurbo['neutral-title-1'],

    fontFamily: 'SF Pro Rounded',
    fontSize: 16,
    fontStyle: 'normal',
    fontWeight: '700',
    lineHeight: 20,
  },
  subDesc: {
    color: ctx.colorsTurbo['neutral-secondary'],
    fontFamily: 'SF Pro Rounded',
    fontSize: 16,
    fontStyle: 'normal',
    fontWeight: '500',
    lineHeight: 20,
  },
}));
