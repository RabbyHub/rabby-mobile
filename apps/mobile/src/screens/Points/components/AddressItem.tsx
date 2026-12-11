import React from 'react';
import { StyleSheet, View } from 'react-native';
import { useThemeTurbo } from '@/hooks/theme';
import { createGetStylesTurbo } from '@/utils/styles';
import { AddressItem as InnerAddressItem } from '@/components2024/AddressItem/AddressItem';
import { Card } from '@/components2024/Card';
import { useTranslation } from 'react-i18next';
import LinearGradient from 'react-native-linear-gradient';
import { Skeleton } from '@rneui/themed';
import { AccountPoints } from '../hooks';
import RcIconPointsCC from '@/assets2024/icons/home/IconPointsCC.svg';
import { formatTokenAmount } from '@/utils/number';
import { Text } from '@/components/Typography';

const getStyle = createGetStylesTurbo(({ colorsTurbo, isLight }) => ({
  card: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    flex: 1,
    flexGrow: 1,
    padding: 16,
    backgroundColor: isLight
      ? colorsTurbo['neutral-bg-1']
      : colorsTurbo['neutral-bg-2'],

    borderRadius: 20,
    borderCurve: 'continuous',
    borderWidth: 1,
    borderStyle: 'solid',
    borderColor: colorsTurbo['neutral-line'],
  },
  rootItem: {
    flexDirection: 'row',
    flex: 1,
    flexGrow: 1,
    marginRight: 20,
  },
  item: {
    flexDirection: 'row',
    gap: 11,
    alignItems: 'center',
  },
  itemInfo: {
    gap: 0,
    flexGrow: 1,
    flex: 1,
  },
  itemNameText: {
    fontSize: 16,
    lineHeight: 20,
    fontWeight: '500',
    color: colorsTurbo['neutral-foot'],
  },
  pointsBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    minHeight: 28,
  },
  points: {
    fontFamily: 'SF Pro Rounded',
    fontSize: 16,
    lineHeight: 20,
    color: colorsTurbo['neutral-title-1'],
    fontWeight: '700',
  },
  itemNameTextHasPinned: {
    paddingRight: 52,
  },
  itemNamePinned: {
    marginLeft: -52,
  },
  itemBalanceText: {
    fontSize: 17,
    lineHeight: 22,
    color: colorsTurbo['neutral-secondary'],
    fontWeight: '500',
  },
  badgeStyle: {
    width: 20,
    lineHeight: 20,
    height: 20,
  },
  itemName: {
    gap: 8,
    flexDirection: 'row',
    alignItems: 'center',
  },
  arrow: {
    width: 26,
    height: 26,
    borderRadius: 30,
    borderCurve: 'continuous',
    alignItems: 'center',
    justifyContent: 'center',
  },
  right: {
    display: 'flex',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  cardPressing: {
    backgroundColor: colorsTurbo['brand-light-1'],
  },
  arrowPressing: {
    backgroundColor: colorsTurbo['brand-light-1'],
  },
  walletIcon: {
    borderRadius: 12,
    borderCurve: 'continuous',
  },
  claimBox: {
    paddingHorizontal: 20,
    paddingVertical: 6,
    justifyContent: 'center',
    alignItems: 'center',
    borderRadius: 8,
    borderCurve: 'continuous',
    backgroundColor: colorsTurbo['brand-light-1'],
  },
  claimText: {
    color: colorsTurbo['brand-disable'],
    textAlign: 'center',
    fontFamily: 'SF Pro Rounded',
    fontSize: 16,
    fontStyle: 'normal',
    fontWeight: '700',
    lineHeight: 20,
  },
}));

interface AddressItemProps {
  account: AccountPoints;
}
export const AddressPointItem = (props: AddressItemProps) => {
  const { account } = props;
  const { styles, colorsTurbo } = useThemeTurbo({ getStyle });
  const { t } = useTranslation();

  const isLoading =
    account.claimed_points === undefined || !!account.pointLoading;

  return (
    <Card style={StyleSheet.flatten([styles.card])}>
      <InnerAddressItem style={styles.rootItem} account={account}>
        {({ WalletIcon, WalletName }) => (
          <View style={styles.item}>
            <WalletIcon
              style={styles.walletIcon}
              width={46}
              height={46}
              borderRadius={12}
            />
            <View style={styles.itemInfo}>
              <WalletName style={styles.itemNameText} />
              {!isLoading ? (
                <View style={styles.pointsBox}>
                  <RcIconPointsCC
                    width={20}
                    height={20}
                    color={colorsTurbo['brand-default-icon']}
                  />
                  <Text style={styles.points}>
                    {t('page.rabbyPoints.alreadyClaimedXPoints', {
                      point: formatTokenAmount(account.claimed_points || 0, 0),
                    })}
                  </Text>
                </View>
              ) : (
                <View style={styles.pointsBox}>
                  <Skeleton
                    circle
                    width={102}
                    height={20}
                    animation="wave"
                    LinearGradientComponent={LinearGradient}
                  />
                </View>
              )}
            </View>
          </View>
        )}
      </InnerAddressItem>

      <View style={styles.right}>
        {/* <View style={styles.claimBox}>
          <Text style={styles.claimText}>
            {t('page.rabbyPoints.claimItem.claim')}
          </Text>
        </View> */}
      </View>
    </Card>
  );
};
