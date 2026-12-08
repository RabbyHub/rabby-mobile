import OneKeySVG from '@/assets/icons/wallet/onekey.svg';
import { toast } from '@/components2024/Toast';
import { useThemeTurbo } from '@/hooks/theme';
import { MiniApprovalTaskType } from '@/hooks/useMiniApprovalTask';
import { createGetStylesTurbo } from '@/utils/styles';
import React from 'react';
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
      fontWeight: '700',
      lineHeight: 24,
      color: colorsTurbo['red-default'],
    },
    contentWrapper: {
      flexDirection: 'row',
    },
  }),
);

export const MiniOneKeyHardwareWaiting = ({
  onCancel,
  onDone,
  onRetry,
  error,
}: Props) => {
  const { styles, colorsTurbo } = useThemeTurbo({
    getStyle,
  });
  const { t } = useTranslation();

  const handleRetry = async () => {
    // toast.success(t('page.signFooterBar.ledger.resent'));
    setRetryTxType(retryUpdateType);
    onRetry?.();
  };

  const [currentDescription, retryUpdateType] = React.useMemo(() => {
    const description = getTxFailedResult(error.description || '');
    return description;
  }, [error.description]);

  const renderContent = React.useCallback(
    ({ contentColor }) => (
      <View style={styles.contentWrapper}>
        <Text
          style={StyleSheet.flatten([
            styles.content,
            {
              color: colorsTurbo[contentColor],
            },
          ])}>
          {error.content}
        </Text>
      </View>
    ),
    [colorsTurbo, error.content, styles.content, styles.contentWrapper],
  );

  return (
    <View>
      {/* <View style={styles.titleWrapper}>
        <OneKeySVG width={20} height={20} style={styles.brandIcon} />
        <Text style={styles.title}>
          {t('page.signFooterBar.qrcode.signWith', { brand: 'OneKey' })}
        </Text>
      </View> */}

      <MiniApprovalPopupContainer
        showAnimation
        hdType="onekey"
        status={error.status}
        onRetry={() => handleRetry()}
        onDone={onDone}
        onCancel={onCancel}
        description={currentDescription}
        content={renderContent}
        BrandIcon={OneKeySVG}
        hasMoreDescription={
          error.status === 'REJECTED' || error.status === 'FAILED'
        }
        retryUpdateType={retryUpdateType}
      />
    </View>
  );
};
