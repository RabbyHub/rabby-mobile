import { getActionTypeText } from '@/components/Approval/components/TextActions/utils';
import { getActionTypeText as getActionTypedDataTypeText } from '@/components/Approval/components/TypedDataActions/utils';
import { Button } from '@/components/Button';
import { INTERNAL_REQUEST_ORIGIN } from '@/constant';
import { openapi } from '@/core/request';
import { useTheme2024 } from '@/hooks/theme';
import { RcIconUnknown } from '@/screens/Approvals/icons';
import { createGetStyles2024 } from '@/utils/styles';
import type { SafeMessage } from '@rabby-wallet/gnosis-sdk';
import { parseAction } from '@rabby-wallet/rabby-action';
import { Skeleton } from '@rneui/themed';
import { useRequest } from 'ahooks';
import { isString } from 'lodash';
import React, { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';
import { Text } from '@/components/Typography';

interface Props {
  data: SafeMessage;
  onView(): void;
  isViewLoading?: boolean;
}

export const GnosisMessageExplain: React.FC<Props> = ({
  onView,
  data,
  isViewLoading,
}) => {
  const { t } = useTranslation();
  const {
    styles,
    colors2024,
    classicalColors: themeColors,
  } = useTheme2024({ getStyle: getStyles });

  const { data: content, loading } = useRequest(
    async () => {
      if (isString(data.message)) {
        const res = await openapi.parseText({
          text: data.message,
          origin: INTERNAL_REQUEST_ORIGIN,
          address: data.safe,
        });

        const parsed = parseAction({
          type: 'text',
          data: res.action,
          text: data.message,
          sender: data.safe,
        });

        return getActionTypeText(parsed);
      }
      const res = await openapi.parseTypedData({
        typedData: data.message,
        origin: INTERNAL_REQUEST_ORIGIN,
        address: data.safe,
      });

      const parsed = parseAction({
        type: 'typed_data',
        data: res.action as any,
        typedData: data.message,
        sender: data.safe,
      });

      return getActionTypedDataTypeText(parsed);
    },
    {
      refreshDeps: [data.message, data.safe],
      cacheKey: `getActionTypeText-${data.message}-${data.safe}`,
      staleTime: 30 * 1000,
    },
  );

  if (loading) {
    return <Skeleton width={'100%'} height={25} />;
  }

  return (
    <View style={styles.container}>
      <RcIconUnknown style={styles.icon} />
      <View style={styles.content}>
        <Text style={styles.explainText}>
          {content || t('page.safeQueue.unknownTx')}
        </Text>
      </View>
      <Button
        title={t('page.safeQueue.viewBtn')}
        loading={isViewLoading}
        onPress={onView}
        containerStyle={styles.buttonContainer}
        buttonStyle={[styles.button, styles.buttonCanExec]}
        titleStyle={[styles.buttonTitle, styles.buttonTitleCanExec]}
      />
    </View>
  );
};

const getStyles = createGetStyles2024(
  ({ colors2024, classicalColors: colors }) => ({
    container: {
      flexDirection: 'row',
      alignItems: 'center',
    },
    icon: {
      width: 24,
      height: 24,
    },
    content: {
      marginLeft: 8,
      flex: 1,
    },
    buttonContainer: {
      marginLeft: 'auto',
    },
    button: {
      borderRadius: 2,
      borderCurve: 'continuous',
      width: 60,
      height: 26,
    },
    buttonCanExec: {
      backgroundColor: 'rgba(134, 151, 255, 0.2)',
    },
    buttonTitle: {
      fontSize: 18,
      lineHeight: 22,
      fontWeight: '500',
    },
    buttonTitleCanExec: {
      color: colors['blue-default'],
    },
    explainText: {
      fontSize: 15,
      fontWeight: '500',
      lineHeight: 18,
      color: colors2024['neutral-title-1'],
    },
  }),
);
