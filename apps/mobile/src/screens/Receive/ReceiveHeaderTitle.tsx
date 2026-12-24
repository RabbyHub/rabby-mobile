import React from 'react';
import { View } from 'react-native';

import { useTheme2024 } from '@/hooks/theme';
import { WalletIcon } from '@/components2024/WalletIcon/WalletIcon';
import { CustomTouchableOpacity } from '@/components/CustomTouchableOpacity';
import { ellipsisAddress } from '@/utils/address';
import { KEYRING_TYPE } from '@rabby-wallet/keyring-utils';
import { Text } from '@/components/Typography';
import { default as RcIconEyeCC } from '@/assets/icons/receive/eye-cc.svg';
import { default as RcIconEyeCloseCC } from '@/assets/icons/receive/eye-close-cc.svg';
import { createGetStyles2024 } from '@/utils/styles';

/**
 * Route-level header content for the receive page.
 *
 * The row used to compensate for the native title slot (width - 100 and a 65pt
 * trailing pad). The JS header owns its own slots, so it renders the row at its
 * natural width and the eye toggle publishes `showName` through route params.
 */
export function ReceiveHeaderTitle({
  account,
  showName,
  onToggleShowName,
}: {
  account?: {
    type?: string;
    address?: string;
    aliasName?: string;
  } | null;
  showName: boolean;
  onToggleShowName: () => void;
}) {
  const { styles, colors2024 } = useTheme2024({ getStyle });

  return (
    <View style={styles.headerTitle}>
      {showName ? (
        <>
          <WalletIcon
            type={account?.type as KEYRING_TYPE}
            address={account?.address}
            width={styles.walletIcon.width}
            height={styles.walletIcon.height}
            style={styles.walletIcon}
          />
          <Text numberOfLines={1} ellipsizeMode="tail" style={styles.titleText}>
            {account?.aliasName || ellipsisAddress(account?.address || '')}
          </Text>
        </>
      ) : (
        <Text style={styles.titleText}>******</Text>
      )}
      <CustomTouchableOpacity
        as="RNGHTouchableOpacity"
        style={styles.eyeButton}
        hitSlop={{ left: 14, right: 14 }}
        onPress={onToggleShowName}>
        {showName ? (
          <RcIconEyeCC
            width={16}
            height={16}
            color={colors2024['neutral-title-1']}
          />
        ) : (
          <RcIconEyeCloseCC
            width={16}
            height={16}
            color={colors2024['neutral-title-1']}
          />
        )}
      </CustomTouchableOpacity>
    </View>
  );
}

const getStyle = createGetStyles2024(({ colors2024 }) => ({
  headerTitle: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    // The width and the native back-item correction are applied per render
    // (see headerTitle) so they can follow the foldable posture.
  },
  titleText: {
    flexShrink: 1,
    color: colors2024['neutral-title-1'],
    fontFamily: 'SF Pro Rounded',
    fontSize: 18,
    lineHeight: 22,
    fontWeight: '700',
    flexWrap: 'nowrap',
  },
  walletIcon: {
    width: 24,
    height: 24,
    borderRadius: 7,
    borderCurve: 'continuous',
  },
  // Inline-header button target: fill the header row vertically, comfortable
  // width. The 16pt eye hugs the title text (left-aligned) and the extra width
  // becomes a ~44x56 tap area on its right, so no negative-margin compensation
  // is needed.
  eyeButton: {
    // The native stack bar content is 44pt; using the 56pt custom-header
    // height here made the whole title row overflow and sit ~6pt lower than
    // the back control (QA 1423, iOS 26).
    height: 44,
    // Keep the layout width at the 16pt glyph so the centred title row is not
    // pushed left (QA 1424); the extra ~44x44 tap area comes from hitSlop on
    // the touchable instead of a wider layout box.
    alignItems: 'center',
    justifyContent: 'center',
  },
}));
