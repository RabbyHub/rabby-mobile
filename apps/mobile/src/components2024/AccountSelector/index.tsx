import { useThemeTurbo } from '@/hooks/theme';
import { createGetStylesTurbo } from '@/utils/styles';
import { memo, useState } from 'react';
import type { StyleProp, ViewStyle } from 'react-native';
import { TouchableOpacity, View } from 'react-native';

import type { Account } from '@/core/startupServices/preference';
import { WalletIcon } from '../WalletIcon/WalletIcon';
import RcIconArrowRight from '@/assets/icons/approval/edit-arrow-right.svg';
import { useAlias } from '@/hooks/alias';
import { useMemoizedFn } from 'ahooks';
import { AccountSelectorPopup } from './AccountSelectorPopup';
import { ellipsisAddress } from '@/utils/address';
import { Text } from '@/components/Typography';

interface Props {
  style?: StyleProp<ViewStyle>;
  value?: Account | null;
  onChange?: (v: Account) => void;
}

export const AccountSelector: React.FC<Props> = memo(
  ({ style, value: account, onChange }) => {
    const { colorsTurbo, styles } = useThemeTurbo({ getStyle });

    const [alias] = useAlias(account?.address);
    const [isShowPopup, setIsShowPopup] = useState(false);

    const handleSelect = useMemoizedFn(() => {
      setIsShowPopup(true);
    });

    return (
      <>
        <TouchableOpacity
          style={[styles.wrapper, style]}
          onPress={handleSelect}>
          {account ? (
            <>
              <View>
                <WalletIcon
                  type={account.brandName}
                  address={account.address}
                  width={24}
                  height={24}
                />
              </View>
              <Text style={styles.text} numberOfLines={1} ellipsizeMode="tail">
                {alias || ellipsisAddress(account.address)}
              </Text>
            </>
          ) : (
            <Text style={styles.text}>{'Select Wallet'}</Text>
          )}

          <RcIconArrowRight style={styles.buttonIcon} />
        </TouchableOpacity>
        <AccountSelectorPopup
          visible={isShowPopup}
          onClose={() => {
            setIsShowPopup(false);
          }}
          value={account}
          onChange={v => {
            setIsShowPopup(false);
            onChange?.(v);
          }}
        />
      </>
    );
  },
);

const getStyle = createGetStylesTurbo(ctx => {
  return {
    walletIcon: {
      borderRadius: 7,
      borderCurve: 'continuous',
      width: 24,
      height: 24,
      marginRight: 8,
    },
    addressCaretIcon: {
      marginLeft: 'auto',
    },
    reverseCaret: {
      transform: [{ rotate: '180deg' }],
    },

    icon: {
      width: 24,
      height: 24,
      borderRadius: 24,
      borderCurve: 'continuous',
    },
    wrapper: {
      flexDirection: 'row',
      alignItems: 'center',
      paddingHorizontal: 6,
      paddingVertical: 4,
      borderRadius: 8,
      borderCurve: 'continuous',
      backgroundColor: ctx.colorsTurbo['neutral-bg-5'],
      gap: 6,
      height: 32,
      minWidth: 0,
    },
    text: {
      fontSize: 16,
      lineHeight: 20,
      fontWeight: '500',
      color: ctx.colorsTurbo['neutral-title-1'],
      fontFamily: 'SF Pro Rounded',
      flexShrink: 1,
      minWidth: 30,
    },
    buttonIcon: {
      transform: [{ rotate: '90deg' }],
    },
  };
});
