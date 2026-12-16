import React, { useCallback } from 'react';
import { Pressable, View } from 'react-native';
import { StackActions } from '@react-navigation/native';
import { KEYRING_TYPE } from '@rabby-wallet/keyring-utils';
import { useTranslation } from 'react-i18next';

import { Text } from '@/components/Typography';
import {
  HOME_TOP_HEADER_SIZES,
  SHOULD_SHOW_CUSTOM_INDICATOR_WHEN_LOADING,
} from '@/constant/home';
import { RootNames } from '@/constant/layout';
import type { KeyringAccountWithAlias } from '@/hooks/account';
import { useRabbyAppNavigation } from '@/hooks/navigation';
import { useTheme2024 } from '@/hooks/theme';
import { createGetStyles2024 } from '@/utils/styles';

const SAFE_QUEUE_HIT_SLOP = { top: 8, bottom: 8, left: 6, right: 6 } as const;
// iOS 下方列表的 RefreshPlaceholderIOS 静态已带 headerOffsetAfterTabItem(12)，且顶部
// scrollableListTopOffset 已含 headerTabItemPaddingBottom(4)，这里补足到距 All v 底边 13px；
// Android 上 scrollableListTopOffset 已直接落在距 All v 底边 13px，下方由 marginBottom 留 12px。
const IOS_TOP_GAP = Math.max(
  0,
  HOME_TOP_HEADER_SIZES.headerOffsetAfterTabItem -
    HOME_TOP_HEADER_SIZES.headerTabItemPaddingBottom,
);

const SafeAssetsQueueHeaderContent = React.memo(
  function SafeAssetsQueueHeaderContent({
    label,
    safeAccount,
  }: {
    label: string;
    safeAccount: KeyringAccountWithAlias;
  }) {
    const { styles } = useTheme2024({ getStyle: getStyles });
    const { t } = useTranslation();
    const navigation = useRabbyAppNavigation();

    const handlePress = useCallback(() => {
      navigation.dispatch(
        StackActions.push(RootNames.StackTransaction, {
          screen: RootNames.GnosisTransactionQueue,
          params: {
            account: safeAccount,
          },
        }),
      );
    }, [navigation, safeAccount]);

    return (
      <View testID="home-safe-queue-header" style={styles.container}>
        <Text style={styles.label}>{label}</Text>
        <Pressable
          testID="home-safe-queue-entry"
          accessibilityRole="button"
          hitSlop={SAFE_QUEUE_HIT_SLOP}
          style={({ pressed }) => [
            styles.queueButton,
            pressed && styles.queueButtonPressed,
          ]}
          onPress={handlePress}>
          <Text style={styles.queueText}>{t('page.home.services.queue')}</Text>
        </Pressable>
      </View>
    );
  },
);

export const SafeAssetsQueueHeader = React.memo(function SafeAssetsQueueHeader({
  label,
  isSingleMode,
  singleAccount,
}: {
  label: string;
  isSingleMode: boolean;
  singleAccount?: KeyringAccountWithAlias | null;
}) {
  if (
    !isSingleMode ||
    !singleAccount ||
    singleAccount.type !== KEYRING_TYPE.GnosisKeyring
  ) {
    return null;
  }

  return (
    <SafeAssetsQueueHeaderContent label={label} safeAccount={singleAccount} />
  );
});

const getStyles = createGetStyles2024(({ colors2024 }) => ({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 18,
    paddingTop: SHOULD_SHOW_CUSTOM_INDICATOR_WHEN_LOADING ? IOS_TOP_GAP : 0,
    marginBottom: SHOULD_SHOW_CUSTOM_INDICATOR_WHEN_LOADING
      ? 0
      : HOME_TOP_HEADER_SIZES.headerOffsetAfterTabItem,
  },
  label: {
    fontFamily: 'SF Pro Rounded',
    fontSize: 14,
    lineHeight: 18,
    fontWeight: '500',
    color: colors2024['neutral-secondary'],
  },
  queueButton: {
    paddingHorizontal: 6,
    paddingVertical: 4,
    borderRadius: 6,
    borderCurve: 'continuous',
    backgroundColor: colors2024['brand-light-1'],
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  queueButtonPressed: {
    opacity: 0.7,
  },
  queueText: {
    fontFamily: 'SF Pro Rounded',
    fontSize: 12,
    lineHeight: 16,
    fontWeight: '700',
    color: colors2024['brand-default'],
  },
}));
