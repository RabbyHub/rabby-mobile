import { AddressViewer } from '@/components/AddressViewer';
import { Tip } from '@/components/Tip';
import { TruncatedText } from '@/components/TruncatedText';
import type { Chain } from '@/constant/chains';
import { getContactAliasSnapshot } from '@/core/serviceApi/contact';
import type { Account } from '@/core/startupServices/preference';
import { useThemeTurbo } from '@/hooks/theme';
import useCurrentBalance from '@/hooks/useCurrentBalance';
import { splitNumberByStep } from '@/utils/number';
import { createGetStylesTurbo } from '@/utils/styles';
import { getWalletIcon2024 } from '@/utils/walletInfo2024';
import React from 'react';
import { useTranslation } from 'react-i18next';
import { Image, View } from 'react-native';
import { Text } from '@/components/Typography';

export interface Props {
  account: Account;
  isTestnet?: boolean;
  chain?: Chain;
}

export const AccountInfo: React.FC<Props> = ({
  account,
  chain,
  isTestnet = false,
}) => {
  const [nickname, setNickname] = React.useState<string>();
  const { balance } = useCurrentBalance({
    address: account?.address,
    AUTO_FETCH: true,
    fromScene: 'Unknown',
  });
  const displayBalance = splitNumberByStep((balance || 0).toFixed(2));
  const { t } = useTranslation();
  const { styles, isLight } = useThemeTurbo({ getStyle });

  const init = () => {
    const result = getContactAliasSnapshot(
      account?.address?.toLowerCase() || '',
    );
    if (result) {
      setNickname(result.alias);
    }
  };

  React.useEffect(() => {
    init();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [account]);

  const walletIcon = getWalletIcon2024(account?.brandName, isLight);
  const [enableNicknameTip, setEnableNicknameTip] = React.useState(false);

  return (
    <View style={styles.wrapper}>
      <Image
        source={walletIcon}
        style={{
          width: 20,
          height: 20,
          flexShrink: 0,
        }}
      />
      <View style={styles.ellipsis}>
        <Tip content={enableNicknameTip ? nickname : undefined}>
          <TruncatedText
            onTruncate={setEnableNicknameTip}
            text={nickname}
            numberOfLines={1}
            style={styles.nickname}
          />
        </Tip>
      </View>

      <AddressViewer
        addressStyle={[
          styles.addressStyle,
          {
            flexShrink: 0,
          },
        ]}
        disabledPress
        showArrow={false}
        address={account.address}
      />
      {isTestnet ? null : (
        <Text
          style={[
            styles.balance,
            {
              flexShrink: 0,
            },
          ]}>
          ${displayBalance}
        </Text>
      )}
    </View>
  );
};

const getStyle = createGetStylesTurbo(({ colorsTurbo }) => ({
  wrapper: {
    backgroundColor: colorsTurbo['neutral-bg-3'],
    borderRadius: 8,
    borderCurve: 'continuous',
    paddingVertical: 8,
    paddingHorizontal: 16,
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'nowrap',
    overflow: 'hidden',
    gap: 6,
  },
  addressContainer: {
    gap: 6,
    flexDirection: 'row',
    alignItems: 'center',
    overflow: 'hidden',
  },
  nickname: {
    overflow: 'hidden',
    maxWidth: 130,

    fontFamily: 'SF Pro Rounded',
    fontSize: 14,
    fontStyle: 'normal',
    fontWeight: '400',
    color: colorsTurbo['neutral-foot'],
    lineHeight: 18,
  },
  addressStyle: {
    fontSize: 13,
    lineHeight: 16,
    color: colorsTurbo['neutral-secondary'],
    fontFamily: 'SF Pro Rounded',
    fontWeight: '400',
  },
  balance: {
    fontFamily: 'SF Pro Rounded',
    fontSize: 13,
    fontStyle: 'normal',
    fontWeight: '400',
    color: colorsTurbo['neutral-foot'],
    lineHeight: 16,
    marginLeft: 'auto',
  },
  ellipsis: {
    flexShrink: 1,
    minWidth: 0,
    maxWidth: '100%',
  },
}));
