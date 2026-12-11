import { Tip } from '@/components';
import { Text } from '@/components/Typography';
import { Button } from '@/components2024/Button';
import {
  BOTTOM_BUTTON_SINGLE_HEIGHT,
  BOTTOM_BUTTON_TITLE_STYLE,
  getBottomButtonBottomOffset,
} from '@/constant/layout';
import { useThemeTurbo } from '@/hooks/theme';
import { createGetStylesTurbo } from '@/utils/styles';
import { makeHistoryDetailColors } from '../../detailColors';
import { Skeleton } from '@rneui/themed';
import React, { useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleProp, View, ViewStyle } from 'react-native';

type Props = {
  value: React.ReactNode;
  disabled: boolean;
  onPress: () => void;
  loading?: boolean;
  style?: StyleProp<ViewStyle>;
};

export const RevokeApprovalCard = ({
  value,
  disabled,
  onPress,
  loading,
  style,
}: Props) => {
  const { t } = useTranslation();
  const { styles } = useThemeTurbo({ getStyle });
  const timerRef = useRef<ReturnType<typeof setTimeout>>(undefined);

  return (
    <View style={[styles.card, style]}>
      <View style={styles.cardHeader}>
        <Text style={styles.label}>
          {t('page.transactions.detail.totalApprovedAmount')}
        </Text>
        {loading ? (
          <Skeleton width={80} height={16} />
        ) : (
          <Text style={styles.value} numberOfLines={1}>
            {value}
          </Text>
        )}
      </View>
      <View style={styles.buttonContainer}>
        <Tip
          placement="top"
          pressableProps={{
            onPress(ctx) {
              ctx.turnOn();
              if (timerRef.current) {
                clearTimeout(timerRef.current);
              }
              timerRef.current = setTimeout(() => {
                ctx.turnOff();
              }, 3000);
            },
          }}
          content={
            disabled ? t('page.transactions.detail.NoApproveNeed') : undefined
          }>
          <Button
            loading={loading}
            disabled={disabled}
            onPress={onPress}
            type="primary"
            title={t('page.transactions.detail.Revoke')}
            height={BOTTOM_BUTTON_SINGLE_HEIGHT}
            titleStyle={BOTTOM_BUTTON_TITLE_STYLE}
          />
        </Tip>
      </View>
    </View>
  );
};

const getStyle = createGetStylesTurbo(
  ({ colorsTurbo, isLight, safeAreaInsets }) => ({
    card: {
      paddingTop: 16,
      paddingHorizontal: 20,
      paddingBottom: getBottomButtonBottomOffset(safeAreaInsets.bottom),
      backgroundColor: makeHistoryDetailColors({ isLight, colorsTurbo }).card,
    },
    cardHeader: {
      display: 'flex',
      flexDirection: 'row',
      alignItems: 'center',
      gap: 12,
      marginBottom: 16,
    },
    label: {
      color: colorsTurbo['neutral-secondary'],
      fontFamily: 'SF Pro Rounded',
      fontSize: 14,
      lineHeight: 18,
      fontWeight: '500',
      marginRight: 'auto',
    },
    value: {
      color: colorsTurbo['neutral-body'],
      fontFamily: 'SF Pro Rounded',
      fontSize: 14,
      lineHeight: 18,
      fontWeight: '700',
    },
    buttonContainer: {},
  }),
);
