import React, { useEffect, useMemo, useRef } from 'react';
import { StyleSheet, TouchableOpacity, View } from 'react-native';

import { RcIconDisconnectCC } from '@/assets/icons/dapp';
import { AppBottomSheetModal } from '@/components';
import AutoLockView from '@/components/AutoLockView';
import { AccountSelector } from '@/components2024/AccountSelector';
import { ChainSelector } from '@/components2024/ChainSelector';
import { makeBottomSheetProps } from '@/components/GlobalBottomSheetModal/utils-help';
import type { DappInfo } from '@/core/services/dappService';
import { useThemeTurbo } from '@/hooks/theme';
import { DappIcon } from '@/screens/Dapps/components/DappIcon';
import { createGetStylesTurbo } from '@/utils/styles';
import { CHAINS_ENUM } from '@/types/chain';
import { useTranslation } from 'react-i18next';
import { apisDapp } from '@/core/apis';
import type { Account } from '@/core/startupServices/preference';
import { Text } from '@/components/Typography';

interface Props {
  visible?: boolean;
  onClose?: () => void;
  dapp: DappInfo;
  account?: Account | null;
  origin?: string;
}

export function CurrentDappPopup({
  visible,
  onClose,
  dapp,
  account,
  origin,
}: Props) {
  const { colorsTurbo, styles, isLight } = useThemeTurbo({
    getStyle,
  });

  const { t } = useTranslation();

  const modalRef = useRef<AppBottomSheetModal>(null);

  useEffect(() => {
    if (visible) {
      modalRef.current?.present();
    } else {
      modalRef.current?.dismiss();
    }
  }, [visible]);

  return (
    <AppBottomSheetModal
      ref={modalRef}
      snapPoints={[400]}
      onDismiss={() => {
        onClose?.();
      }}
      {...makeBottomSheetProps({
        colors: colorsTurbo,
        linearGradientType: isLight ? 'bg0' : 'bg1',
      })}>
      <AutoLockView style={styles.container}>
        <View style={styles.header}>
          <Text style={styles.title}>
            {t('page.browser.CurrentPopup.title')}
          </Text>
        </View>
        <View style={styles.body}>
          <View style={styles.connectContent}>
            <View style={styles.connectCard}>
              <DappIcon
                origin={dapp.origin}
                source={
                  dapp.icon || dapp.info?.logo_url
                    ? { uri: dapp.icon || dapp.info?.logo_url || '' }
                    : undefined
                }
                style={styles.dappIcon}
              />
              <Text style={styles.connectOrigin}>{origin || dapp.origin}</Text>
            </View>
            <View style={styles.row}>
              <Text style={styles.labelText}>
                {t('page.browser.CurrentPopup.connectChain')}
              </Text>
              <View>
                <ChainSelector
                  account={account}
                  value={dapp.chainId || CHAINS_ENUM.ETH}
                  onChange={v => {
                    void apisDapp
                      .updateDappChain({
                        ...dapp,
                        chainId: v,
                      })
                      .catch(console.error);
                  }}
                />
              </View>
            </View>
            <View style={styles.row}>
              <Text style={styles.labelText}>
                {t('page.browser.CurrentPopup.connectWallet')}
              </Text>
              <View style={styles.rowValue}>
                <AccountSelector
                  value={account}
                  onChange={v => {
                    void apisDapp
                      .setCurrentAccountForDapp(origin || dapp.origin, v)
                      .catch(console.error);
                  }}
                />
              </View>
            </View>
          </View>
        </View>
        <View style={styles.footer}>
          <TouchableOpacity
            style={styles.button}
            onPress={() => {
              void apisDapp
                .disconnect(origin || dapp.origin)
                .catch(console.error);
              onClose?.();
            }}>
            <RcIconDisconnectCC color={colorsTurbo['red-default']} />
            <Text style={styles.buttonText}>
              {t('page.browser.CurrentPopup.disconnect')}
            </Text>
          </TouchableOpacity>
        </View>
      </AutoLockView>
    </AppBottomSheetModal>
  );
}
const getStyle = createGetStylesTurbo(({ colorsTurbo, isLight }) => ({
  handleStyle: {
    backgroundColor: colorsTurbo['neutral-bg-0'],
  },
  container: {
    backgroundColor: isLight
      ? colorsTurbo['neutral-bg-0']
      : colorsTurbo['neutral-bg-1'],
    height: '100%',
    display: 'flex',
    flexDirection: 'column',
  },
  header: {
    marginBottom: 20,
  },
  title: {
    fontFamily: 'SF Pro Rounded',
    fontSize: 20,
    fontWeight: '800',
    lineHeight: 24,
    color: colorsTurbo['neutral-title-1'],
    textAlign: 'center',
  },
  dappIcon: {
    width: 23,
    height: 23,
    borderRadius: 4,
    borderCurve: 'continuous',
  },
  body: {
    flex: 1,
  },
  connectContent: {
    borderRadius: 16,
    borderCurve: 'continuous',
    backgroundColor: isLight
      ? colorsTurbo['neutral-bg-1']
      : colorsTurbo['neutral-bg-2'],
    marginHorizontal: 16,
  },
  connectCard: {
    padding: 23,
    position: 'relative',
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderStyle: 'solid',
    borderColor: colorsTurbo['neutral-line'],
    display: 'flex',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  connectOrigin: {
    fontWeight: '500',
    fontSize: 18,
    lineHeight: 22,
    textAlign: 'center',
    color: colorsTurbo['neutral-title-1'],
    fontFamily: 'SF Pro Rounded',
  },
  row: {
    display: 'flex',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    paddingHorizontal: 16,
    paddingVertical: 10,
  },
  labelText: {
    fontFamily: 'SF Pro Rounded',
    fontSize: 16,
    lineHeight: 20,
    fontWeight: '500',
    color: colorsTurbo['neutral-secondary'],
  },
  rowValue: {
    flexShrink: 1,
  },
  footer: {
    paddingHorizontal: 20,
    paddingTop: 20,
    paddingBottom: 48,
    backgroundColor: colorsTurbo['neutral-bg-1'],
  },
  button: {
    borderRadius: 16,
    borderCurve: 'continuous',
    backgroundColor: colorsTurbo['red-light-1'],
    display: 'flex',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    minHeight: 56,
  },
  buttonText: {
    fontFamily: 'SF Pro Rounded',
    fontSize: 20,
    lineHeight: 24,
    fontWeight: '700',
    color: colorsTurbo['red-default'],
  },
}));
