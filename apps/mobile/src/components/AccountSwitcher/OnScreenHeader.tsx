import { useThemeTurbo } from '@/hooks/theme';
import { createGetStylesTurbo } from '@/utils/styles';
import { RoundedFontStyles } from '@/core/utils/fonts';
import { useMemo } from 'react';
import { View, useWindowDimensions } from 'react-native';

// caret-down-cc.svg
import { default as RcCaretDownCircleCC } from './icons/caret-down-circle.svg';
import { default as RcCaretDownCircleDarkCC } from './icons/caret-down-circle-dark.svg';
import { CustomTouchableOpacity } from '../CustomTouchableOpacity';
import { AccountSwitcherAopProps, useAccountSceneVisible } from './hooks';
import {
  useSceneAccountInfo,
  useSwitchSceneCurrentAccount,
  usePreFetchBeforeEnterScene,
} from '@/hooks/accountsSwitcher';
import { ellipsisAddress } from '@/utils/address';
import { useTranslation } from 'react-i18next';
import useMount from 'react-use/lib/useMount';
import { AddressItem } from '@/components2024/AddressItem/AddressItem';
import { useRendererDetect } from '../Perf/PerfDetector';
import { Text } from '@/components/Typography';
import type { KeyringAccountWithAlias } from '@/hooks/account';

function HeaderAccountRow({
  account,
  trailing,
}: {
  account: KeyringAccountWithAlias;
  trailing?: React.ReactNode;
}) {
  const { styles } = useThemeTurbo({ getStyle });

  return (
    <AddressItem style={styles.addressItem} account={account}>
      {({ WalletIcon }) => {
        return (
          <View style={styles.addressRow}>
            <WalletIcon style={styles.walletIcon} />
            <View style={styles.nameBox}>
              <Text
                numberOfLines={1}
                ellipsizeMode="tail"
                style={styles.address}>
                {account.aliasName || ellipsisAddress(account.address)}
              </Text>
            </View>
            {trailing}
          </View>
        );
      }}
    </AddressItem>
  );
}

/**
 * Display-only variant of {@link ScreenHeaderAccountSwitcher}: the caller
 * decides which account is shown, nothing is read from or written to a scene.
 */
export function ScreenHeaderAccountTitle({
  titleText,
  account,
}: {
  titleText: React.ReactNode;
  account?: KeyringAccountWithAlias | null;
}) {
  const { styles } = useThemeTurbo({ getStyle });
  const { width: windowWidth } = useWindowDimensions();

  return (
    <View style={styles.container}>
      {typeof titleText === 'string' ? (
        <Text style={styles.titleText}>{titleText}</Text>
      ) : (
        titleText
      )}
      {account ? (
        <View
          style={[
            styles.wrapperAddressRow,
            { width: getAddressRowWidth(windowWidth) },
          ]}>
          <HeaderAccountRow account={account} />
        </View>
      ) : null}
    </View>
  );
}

export function ScreenHeaderAccountSwitcher({
  titleText = '',
  forScene,
  disableSwitch = false,
}: RNViewProps &
  AccountSwitcherAopProps<{
    titleText?: React.ReactNode;
    disableSwitch?: boolean;
  }>) {
  const { colorsTurbo, styles, isLight } = useThemeTurbo({ getStyle });
  const { width: windowWidth } = useWindowDimensions();
  const { t } = useTranslation();

  const { isVisible: isOpen, toggleSceneVisible } =
    useAccountSceneVisible(forScene);
  const { switchSceneCurrentAccount, toggleUseAllAccountsOnScene } =
    useSwitchSceneCurrentAccount();
  const {
    isSceneSupportAllAccounts,
    isSceneUsingAllAccounts,
    finalSceneCurrentAccount,
    myAddresses,
  } = useSceneAccountInfo({
    forScene,
  });

  useRendererDetect({ name: 'ScreenHeaderAccountSwitcher' });

  const { preFetchData } = usePreFetchBeforeEnterScene();

  const titleTextNode = useMemo(() => {
    return typeof titleText === 'string' ? (
      <Text style={styles.titleText}>{titleText}</Text>
    ) : (
      titleText
    );
  }, [titleText, styles]);

  useMount(() => {
    if (!isSceneUsingAllAccounts) {
      switchSceneCurrentAccount(forScene, finalSceneCurrentAccount, {
        maybeReEntrant: true,
      });
    }

    if (isSceneSupportAllAccounts) {
      toggleUseAllAccountsOnScene(forScene, true);
    }
  });

  const len = useMemo(() => {
    return myAddresses.length > 10 ? 10 : myAddresses.length;
  }, [myAddresses]);

  const IconCom = isLight ? RcCaretDownCircleCC : RcCaretDownCircleDarkCC;

  return (
    <CustomTouchableOpacity
      as="RNGHTouchableOpacity"
      style={styles.container}
      disabled={disableSwitch}
      activeOpacity={1}
      hitSlop={8}
      onPress={() => {
        const nextOpen = !isOpen;
        toggleSceneVisible(forScene, nextOpen);
        if (nextOpen) {
          preFetchData();
        }
      }}>
      {titleTextNode}
      <View
        style={[
          styles.wrapperAddressRow,
          { width: getAddressRowWidth(windowWidth) },
        ]}>
        {!isSceneUsingAllAccounts ? (
          !!finalSceneCurrentAccount && (
            <HeaderAccountRow
              account={finalSceneCurrentAccount}
              trailing={
                !disableSwitch && (
                  <IconCom
                    style={[
                      styles.addressCaretIcon,
                      isOpen && styles.reverseCaret,
                    ]}
                    width={18}
                    height={18}
                    color={colorsTurbo['neutral-bg-4']}
                  />
                )
              }
            />
          )
        ) : (
          <>
            <Text style={styles.multipleAddress}>
              {t('component.accountSwitcher.all')}{' '}
              {t('component.accountSwitcher.screenHeaderSubTitle', {
                count: len,
              })}
            </Text>
            {!disableSwitch && (
              <IconCom
                style={[styles.addressCaretIcon, isOpen && styles.reverseCaret]}
                width={18}
                height={18}
                color={colorsTurbo['neutral-bg-4']}
              />
            )}
          </>
        )}
      </View>
    </CustomTouchableOpacity>
  );
}

// The address row keeps a fixed side allowance so the caret never clips, but the
// width is resolved per render: foldable windows (and the safe-area-adjusted
// width published by SafeWindowFrame) can change while the app is mounted.
const ADDRESS_ROW_SIDE_ALLOWANCE = 140;
const getAddressRowWidth = (windowWidth: number) =>
  Math.max(0, windowWidth - ADDRESS_ROW_SIDE_ALLOWANCE);
const getStyle = createGetStylesTurbo(ctx => {
  return {
    container: {
      // ...makeDebugBorder('blue'),
      flexDirection: 'column',
      alignItems: 'center',
      justifyContent: 'center',
      zIndex: 199,
      marginTop: -4,
    },
    titleText: {
      // Resolved Heavy (800) to match the baseline header weight.
      ...RoundedFontStyles.heavy,
      lineHeight: 24,
      fontSize: 20,
      // Fabric/Android keeps the platform font padding on the title, which
      // pushed the account row below it; normalize the text box so the alias
      // sits right under the title on both architectures (QA 1141).
      includeFontPadding: false,
      textAlignVertical: 'center',
      color: ctx.colorsTurbo['neutral-title-1'],
    },
    wrapperAddressRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      marginTop: -2,
    },
    addressRow: {
      flexDirection: 'row',
      justifyContent: 'center',
      alignItems: 'center',
      width: '100%',
    },
    addressItem: {
      maxWidth: '100%',
      overflow: 'hidden',
    },
    walletIcon: {
      borderRadius: 4,
      borderCurve: 'continuous',
      width: 18,
      height: 18,
      marginRight: 4,
      flexShrink: 0,
    },
    nameBox: {
      flexShrink: 1,
      minWidth: 0,
      marginHorizontal: 4,
    },
    address: {
      fontFamily: 'SF Pro Rounded',
      fontWeight: '500',
      lineHeight: 20,
      fontSize: 16,
      width: '100%',
      includeFontPadding: false,
      textAlignVertical: 'center',
      color: ctx.colorsTurbo['neutral-foot'],
    },
    multipleAddress: {
      flexShrink: 1,
      minWidth: 0,
      fontFamily: 'SF Pro Rounded',
      fontWeight: '500',
      lineHeight: 20,
      fontSize: 16,
      includeFontPadding: false,
      textAlignVertical: 'center',
      color: ctx.colorsTurbo['neutral-foot'],
    },
    addressCaretIcon: {
      marginLeft: 4,
      flexShrink: 0,
      width: 18,
    },
    reverseCaret: {
      transform: [{ rotate: '180deg' }],
    },
  };
});
