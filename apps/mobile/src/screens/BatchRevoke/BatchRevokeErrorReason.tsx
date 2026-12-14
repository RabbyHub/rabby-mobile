import { FailedCode } from '@/utils/sendTransaction';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';
import FailedSVG from '@/assets/icons/batchRevoke/failed.svg';
import { createGetStylesTurbo } from '@/utils/styles';
import { useThemeTurbo } from '@/hooks/theme';
import {
  FooterButtonContainer2024Props,
  FooterButtonScreenContainer,
} from '@/components2024/ScreenContainer/FooterButtonScreenContainer';
import { BOTTOM_BUTTON_BOTTOM_OFFSET } from '@/constant/layout';
import BigNumber from 'bignumber.js';
import React from 'react';
import { FailReason } from './useBatchRevokeTask';
import { formatGasCostUsd } from '@/utils/number';
import { Text } from '@/components/Typography';

export const BatchRevokeErrorReason: React.FC<{
  onStillRevoke: () => void;
  failedCode?: FailedCode;
  gasCostUsd?: BigNumber;
  onCancel?: () => void;
}> = ({ failedCode, gasCostUsd, onCancel, onStillRevoke }) => {
  const { t } = useTranslation();
  const { styles } = useThemeTurbo({
    getStyle: getStyle,
  });
  const canStillRevoke = React.useMemo(() => {
    return failedCode === FailedCode.GasTooHigh && gasCostUsd;
  }, [failedCode, gasCostUsd]);

  const footerButtonProps = React.useMemo(() => {
    if (canStillRevoke) {
      return {
        buttonGroupProps: {
          onCancel,
          onConfirm: onStillRevoke,
          cancelText: t('global.Cancel'),
          confirmText: t('page.approvals.revokeModal.stillRevoke'),
          confirmType: 'primary',
        },
      } as FooterButtonContainer2024Props;
    } else {
      return {
        buttonProps: {
          onPress: onCancel,
          title: t('page.approvals.revokeModal.iGotIt'),
        },
      } as FooterButtonContainer2024Props;
    }
  }, [canStillRevoke, onCancel, onStillRevoke, t]);

  return (
    <FooterButtonScreenContainer
      {...footerButtonProps}
      noHeader
      footerBottomOffset={BOTTOM_BUTTON_BOTTOM_OFFSET}
      style={styles.root}>
      <View style={styles.title}>
        <FailedSVG />
        <Text style={styles.titleText}>
          {t('page.approvals.errorReason.title')}
        </Text>
      </View>
      <View style={styles.content}>
        <Text style={styles.contentText}>
          {FailReason[failedCode ?? FailedCode.DefaultFailed]}
          {canStillRevoke &&
            gasCostUsd &&
            `(Est. Gas ≈$ ${formatGasCostUsd(gasCostUsd)})`}
        </Text>
      </View>
    </FooterButtonScreenContainer>
  );
};

const getStyle = createGetStylesTurbo(({ colorsTurbo }) => ({
  root: {
    height: 200,
    justifyContent: 'flex-start',
  },
  title: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    marginBottom: 12,
  },
  titleText: {
    fontSize: 20,
    fontWeight: '700',
    color: colorsTurbo['red-default'],
    lineHeight: 24,
    fontFamily: 'SF Pro Rounded',
  },
  content: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  contentText: {
    fontSize: 16,
    fontWeight: '400',
    color: colorsTurbo['red-default'],
    lineHeight: 20,
    fontFamily: 'SF Pro Rounded',
  },
}));
