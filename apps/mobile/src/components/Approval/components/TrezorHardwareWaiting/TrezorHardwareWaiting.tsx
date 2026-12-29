import * as Sentry from '@sentry/react-native';
import { toast } from '@/components2024/Toast';
import { notificationServiceApi } from '@/core/serviceApi/notification';
import { transactionHistoryServiceApi } from '@/core/serviceApi/transactionHistory';
import type { Account } from '@/core/startupServices/preference';
import { useApproval } from '@/hooks/useApproval';
import { APPROVAL_STATUS_MAP, eventBus, EVENTS } from '@/utils/events';
import { useUnmount } from 'ahooks';
import React from 'react';
import { useTranslation } from 'react-i18next';
import type { Props as ApprovalPopupContainerProps } from '../Popup/ApprovalPopupContainer';
import { ApprovalPopupContainer } from '../Popup/ApprovalPopupContainer';
import { useCommonPopupView } from '@/hooks/useCommonPopupView';
import { StyleSheet, View } from 'react-native';
import TrezorSVG from '@/assets/icons/wallet/trezor.svg';

import { useTheme2024 } from '@/hooks/theme';
import { adjustV } from '@/utils/gnosis';
import { apisSafe } from '@/core/apis/safe';
import {
  cancelSignComponentAmounted,
  emitSignComponentAmounted,
} from '@/core/utils/signEvent';
import { listenForSignFinished } from '@/core/utils/signingOperation';
import { Text } from '@/components/Typography';
import { useRetryMinPending } from '@/components/Approval/hooks/useRetryMinPending';
import type { AppColorsVariants } from '@/utils/styles';

interface ApprovalParams {
  address: string;
  signingOperationId: string;
  chainId?: number;
  isGnosis?: boolean;
  data?: string[];
  account?: Account;
  $ctx?: any;
  extra?: Record<string, any>;
  safeMessage?: {
    safeMessageHash: string;
    safeAddress: string;
    message: string | Record<string, any>;
    chainId: number;
    version: string;
    confirmations?: Array<{ owner: string; signature: string }>;
  };
}

const getStyles = (colors: AppColorsVariants) =>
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
      marginTop: 31,
    },
    title: {
      fontSize: 16,
      fontWeight: '500',
      color: colors['neutral-title-1'],
    },
    content: {
      fontSize: 20,
      fontWeight: '500',
      lineHeight: 24,
    },
    contentWrapper: {
      flexDirection: 'row',
    },
  });

export const TrezorHardwareWaiting = ({
  params,
  account: $account,
}: {
  params: ApprovalParams;
  account: Account;
}) => {
  const { classicalColors: colors } = useTheme2024();
  const styles = React.useMemo(() => getStyles(colors), [colors]);
  const { setVisible, visible, closePopup } = useCommonPopupView();
  const [statusProp, setStatusProp] =
    React.useState<ApprovalPopupContainerProps['status']>('SENDING');
  const [content, setContent] = React.useState('');
  const [description, setDescription] = React.useState('');

  const [connectStatus, setConnectStatus] = React.useState(
    APPROVAL_STATUS_MAP.WAITING,
  );
  const [getApproval, resolveApproval, rejectApproval] = useApproval();
  const { t } = useTranslation();
  const [isSignText, setIsSignText] = React.useState(false);
  const [result, setResult] = React.useState('');
  const [errorMessage, setErrorMessage] = React.useState('');
  const [isClickDone, setIsClickDone] = React.useState(false);
  const [signFinishedData, setSignFinishedData] = React.useState<{
    data: any;
    approvalId: string;
  }>();
  const firstConnectRef = React.useRef<boolean>(false);
  const mountedRef = React.useRef(false);
  const showDueToStatusChangeRef = React.useRef(false);

  const cancelRef = React.useRef(false);
  const operationActiveRef = React.useRef(true);
  const signFinishedSubscriptionRef = React.useRef<(() => void) | undefined>(
    undefined,
  );

  const handleCancel = () => {
    operationActiveRef.current = false;
    cancelRef.current = true;
    rejectApproval('user cancel');
  };

  // Waiting offers no Cancel, so the popup can only be swiped away; that must
  // not leave the approval pending behind it.
  useUnmount(() => {
    if (!cancelRef.current) {
      rejectApproval('user cancel');
    }
  });

  const { markRetryStarted, afterMinPending } = useRetryMinPending();

  const handleRetry = async (showToast = true) => {
    if (connectStatus === APPROVAL_STATUS_MAP.SUBMITTING) {
      toast.success(t('page.signFooterBar.ledger.resubmited'));
      return;
    }
    setConnectStatus(APPROVAL_STATUS_MAP.WAITING);
    markRetryStarted();
    // Fire and forget: this resolves only when signing ends, and a failed
    // attempt is reported through SIGN_FINISHED instead.
    void notificationServiceApi
      .callCurrentRequestDeferFn(false, params.signingOperationId)
      .catch(console.error);
    if (showToast) {
      toast.success(t('page.signFooterBar.ledger.resent'));
    }
  };

  const init = async () => {
    const account = params.isGnosis ? params.account! : $account;
    const approval = await getApproval();
    if (!approval || !operationActiveRef.current) return;

    const isSignText = params.isGnosis
      ? true
      : approval?.data.approvalType !== 'SignTx';
    setIsSignText(isSignText);
    if (!isSignText) {
      const signingTxId = approval.data.params.signingTxId;
      if (signingTxId) {
        const signingTx = await transactionHistoryServiceApi.getSigningTx(
          signingTxId,
        );

        if (!signingTx?.explain) {
          setErrorMessage(t('page.signFooterBar.qrcode.failedToGetExplain'));
          return;
        }
      }
    }
    if (!operationActiveRef.current) return;

    eventBus.addListener(EVENTS.COMMON_HARDWARE.REJECTED, async data => {
      setErrorMessage(data);
      setConnectStatus(APPROVAL_STATUS_MAP.REJECTED);
    });
    eventBus.addListener(EVENTS.TX_SUBMITTING, async () => {
      setConnectStatus(APPROVAL_STATUS_MAP.SUBMITTING);
    });
    signFinishedSubscriptionRef.current = listenForSignFinished(
      params.signingOperationId,
      () => operationActiveRef.current,
      async data => {
        if (data.success) {
          let sig = data.data;
          setResult(sig);
          setConnectStatus(APPROVAL_STATUS_MAP.SUBMITTED);
          try {
            if (params.isGnosis) {
              sig = adjustV('eth_signTypedData', sig);
              const safeMessage = params.safeMessage;
              if (safeMessage) {
                await apisSafe.handleGnosisMessage({
                  signature: data.data,
                  signerAddress: params.account!.address!,
                  safeMessage,
                  account: params.account!,
                });
              } else {
                const sigs = await apisSafe.getGnosisTransactionSignatures();
                if (sigs.length > 0) {
                  await apisSafe.gnosisAddConfirmation(
                    account.address,
                    data.data,
                  );
                } else {
                  await apisSafe.gnosisAddSignature(account.address, data.data);
                  await apisSafe.postGnosisTransaction();
                }
              }
            }
          } catch (e: any) {
            setConnectStatus(APPROVAL_STATUS_MAP.FAILED);
            setErrorMessage(e.message);
            return;
          }

          operationActiveRef.current = false;
          cancelRef.current = true;
          setSignFinishedData({
            data: sig,
            approvalId: approval.id,
          });
        } else {
          Sentry.captureException(
            new Error('Trezor sign error: ' + JSON.stringify(data)),
          );
          afterMinPending(() => {
            setConnectStatus(APPROVAL_STATUS_MAP.FAILED);
            setErrorMessage(data.errorMsg || '');
          });
        }
      },
    );

    emitSignComponentAmounted(params.signingOperationId);
  };

  React.useEffect(() => {
    firstConnectRef.current = true;
  }, []);

  React.useEffect(() => {
    init();

    mountedRef.current = true;

    return () => {
      operationActiveRef.current = false;
      signFinishedSubscriptionRef.current?.();
      signFinishedSubscriptionRef.current = undefined;
      cancelSignComponentAmounted(params.signingOperationId);
      eventBus.removeAllListeners(EVENTS.COMMON_HARDWARE.REJECTED);
      eventBus.removeAllListeners(EVENTS.TX_SUBMITTING);
    };

    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  React.useEffect(() => {
    if (signFinishedData && isClickDone) {
      closePopup();
      resolveApproval(
        signFinishedData.data,
        false,
        false,
        signFinishedData.approvalId,
      );
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [signFinishedData, isClickDone]);

  React.useEffect(() => {
    setVisible(true);
    showDueToStatusChangeRef.current = true;
    switch (connectStatus) {
      case APPROVAL_STATUS_MAP.WAITING:
        setStatusProp('SENDING');
        setContent(t('page.signFooterBar.ledger.siging'));
        setDescription('');
        break;
      case APPROVAL_STATUS_MAP.SUBMITTING:
        setStatusProp('SENDING');
        setContent(t('page.signFooterBar.ledger.submitting'));
        setDescription('');
        break;
      case APPROVAL_STATUS_MAP.REJECTED:
        setStatusProp('REJECTED');
        setContent(t('page.signFooterBar.ledger.txRejected'));
        setDescription(errorMessage);
        break;
      case APPROVAL_STATUS_MAP.FAILED:
        setStatusProp('FAILED');
        setContent(t('page.signFooterBar.qrcode.txFailed'));
        setDescription(errorMessage);
        break;
      case APPROVAL_STATUS_MAP.SUBMITTED:
        setStatusProp('RESOLVED');
        setContent(t('page.signFooterBar.qrcode.sigCompleted'));
        setDescription('');
        break;
      default:
        break;
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [connectStatus, errorMessage]);

  const currentDescription = React.useMemo(() => {
    return description;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [description]);

  const renderContent = React.useCallback(
    ({ contentColor }) => (
      <View style={styles.contentWrapper}>
        <Text
          style={StyleSheet.flatten([
            styles.content,
            {
              color: colors[contentColor],
            },
          ])}>
          {content}
        </Text>
      </View>
    ),
    [colors, content, styles.content, styles.contentWrapper],
  );

  return (
    <View>
      <View style={styles.titleWrapper}>
        <TrezorSVG width={20} height={20} style={styles.brandIcon} />
        <Text style={styles.title}>
          {t('page.signFooterBar.qrcode.signWith', { brand: 'Trezor' })}
        </Text>
      </View>

      <ApprovalPopupContainer
        showAnimation
        hdType="trezor"
        status={statusProp}
        onRetry={() => handleRetry()}
        onDone={() => setIsClickDone(true)}
        onCancel={handleCancel}
        description={currentDescription}
        content={renderContent}
        hasMoreDescription={
          statusProp === 'REJECTED' || statusProp === 'FAILED'
        }
      />
    </View>
  );
};
