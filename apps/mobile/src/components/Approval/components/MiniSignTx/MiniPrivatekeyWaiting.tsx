import { toast } from '@/components2024/Toast';
import { useThemeTurbo } from '@/hooks/theme';
import { MiniApprovalTaskType } from '@/hooks/useMiniApprovalTask';
import { createGetStylesTurbo } from '@/utils/styles';
import { useMemoizedFn } from 'ahooks';
import React, { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import { MiniApprovalPopupContainer } from '../Popup/MiniApprovalPopupContainer';
import { getTxFailedResult, setRetryTxType } from '@/utils/errorTxRetry';
import { Text } from '@/components/Typography';

interface Props {
  onCancel?: () => void;
  onRetry?: () => void;
  onDone?: () => void;
  error: NonNullable<MiniApprovalTaskType['error']>;
}

const getStyle = createGetStylesTurbo(({ colorsTurbo }) =>
  StyleSheet.create({
    brandIcon: {
      width: 20,
      height: 20,
      marginRight: 6,
    },
    titleWrapper: {
      flexDirection: 'row',
      alignItems: 'center',
      marginBottom: 12,
      justifyContent: 'center',
      marginTop: 15,
    },
    title: {
      fontSize: 16,
      fontWeight: '500',
      color: colorsTurbo['neutral-title-1'],
    },
    content: {
      fontSize: 20,
      textAlign: 'center',
      fontFamily: 'SF Pro Rounded',
      fontWeight: '800',
      lineHeight: 24,
      color: colorsTurbo['red-default'],
    },
    contentWrapper: {
      flexDirection: 'row',
    },
  }),
);

export const MiniPrivatekeyWaiting = ({
  onCancel,
  onDone,
  onRetry,
  error,
}: Props) => {
  const { styles, colorsTurbo } = useThemeTurbo({
    getStyle,
  });
  const { t } = useTranslation();

  const [description, retryUpdateType] = useMemo(
    () => getTxFailedResult(error?.description || ''),
    [error?.description],
  );

  const handleRetry = async () => {
    // toast.success(t('page.signFooterBar.ledger.resent'));
    setRetryTxType(retryUpdateType);
    onRetry?.();
  };

  const renderContent = useMemoizedFn(({ contentColor }) => (
    <View style={styles.contentWrapper}>
      <Text
        style={StyleSheet.flatten([
          styles.content,
          {
            color: colorsTurbo[contentColor],
          },
        ])}>
        {error?.content}
        {retryUpdateType ? ': Please Retry' : ''}
      </Text>
    </View>
  ));

  return (
    <View>
      <MiniApprovalPopupContainer
        showAnimation
        hdType={'privatekey'}
        status={error?.status}
        onRetry={handleRetry}
        content={renderContent}
        description={description}
        onDone={onDone}
        onCancel={onCancel}
        hasMoreDescription={!!description}
        retryUpdateType={retryUpdateType}
      />
    </View>
  );
};
