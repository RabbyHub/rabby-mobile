import { useThemeTurbo } from '@/hooks/theme';
import { createGetStylesTurbo } from '@/utils/styles';
import { StyleProp, TextStyle } from 'react-native';
import { formatUsdValue } from '@rabby-wallet/biz-utils/dist/isomorphic/biz-number';
import { GasAccountInfo } from '@rabby-wallet/rabby-api/dist/types';
import { Text } from '@/components/Typography';

export interface GasAccountBalanceProps {
  style?: StyleProp<TextStyle>;
  account?: GasAccountInfo;
}

export const GasAccountBalance: React.FC<GasAccountBalanceProps> = ({
  style,
  account,
}) => {
  const { styles } = useThemeTurbo({
    getStyle,
  });

  if (!account || account.no_register) {
    return null;
  }

  return (
    <Text style={[styles.text, style]}>
      {account.balance ? formatUsdValue(account.balance) : '$0'}
    </Text>
  );
};

const getStyle = createGetStylesTurbo(({ colorsTurbo }) => {
  return {
    text: {
      fontFamily: 'SF Pro Rounded',
      text: 17,
      lineHeight: 22,
      fontWeight: '700',
      color: colorsTurbo['neutral-body'],
    },
  };
});
