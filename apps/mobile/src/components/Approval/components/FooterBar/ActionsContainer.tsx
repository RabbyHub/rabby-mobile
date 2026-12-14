import React, { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import type { Chain } from '@/constant/chains';
import type { Account } from '@/core/startupServices/preference';
import { useCommonPopupView } from '@/hooks/useCommonPopupView';
import {
  getShouldDisplayBlockedRequestApprovalSnapshot,
  getShouldDisplayCancelAllApprovalSnapshot,
} from '@/core/serviceApi/notification';
import { View } from 'react-native';
import ArrowDownCC from '@/assets/icons/common/arrow-down-cc.svg';
import { useThemeTurbo } from '@/hooks/theme';
import { createGetStylesTurbo } from '@/utils/styles';
import { Button } from '@/components2024/Button';
import {
  BOTTOM_BUTTON_DOUBLE_HEIGHT,
  BOTTOM_BUTTON_GAP,
  BOTTOM_BUTTON_TOP_OFFSET,
} from '@/constant/layout';

const getStylesTurbo = createGetStylesTurbo(({ colorsTurbo }) => ({
  button: {
    height: BOTTOM_BUTTON_DOUBLE_HEIGHT,
    borderRadius: 12,
    borderCurve: 'continuous',
  },
  wrapper: {
    position: 'relative',
    flexDirection: 'row',
    marginTop: BOTTOM_BUTTON_TOP_OFFSET,
    justifyContent: 'space-between',
    gap: BOTTOM_BUTTON_GAP,
  },
  cancelIcon: {
    color: colorsTurbo['neutral-title-1'],
  },
}));

export interface Props {
  isSwap?: boolean;
  onSubmit(): void;
  onCancel(): void;
  account: Account;
  disabledProcess: boolean;
  enableTooltip?: boolean;
  tooltipContent?: React.ReactNode;
  children?: React.ReactNode;
  chain?: Chain;
  submitText?: string;
  gasLess?: boolean;
  isPrimary?: boolean;
  gasLessThemeColor?: string;
  isGasNotEnough?: boolean;
  buttonIcon?: React.ReactNode;
  isMiniSignTx?: boolean;
  directSubmit?: boolean;
  miniSignType?: 'tx' | 'typedData';
  loading?: boolean;
}

export interface PropsWithAuthSession extends Props {
  USE_LAST_UNLOCKED_AUTH?: boolean;
}

export const ActionsContainer: React.FC<
  Pick<Props, 'onCancel' | 'children' | 'isMiniSignTx'>
> = ({ children, onCancel, isMiniSignTx }) => {
  const { t } = useTranslation();
  const [displayBlockedRequestApproval, setDisplayBlockedRequestApproval] =
    React.useState(false);
  const [displayCancelAllApproval, setDisplayCancelAllApproval] =
    React.useState(false);
  const { activePopup, setData } = useCommonPopupView();

  React.useEffect(() => {
    setDisplayBlockedRequestApproval(
      getShouldDisplayBlockedRequestApprovalSnapshot(),
    );
    setDisplayCancelAllApproval(getShouldDisplayCancelAllApprovalSnapshot());
  }, []);

  const displayPopup =
    displayBlockedRequestApproval || displayCancelAllApproval;

  const activeCancelPopup = () => {
    setData({
      onCancel,
      displayBlockedRequestApproval,
      displayCancelAllApproval,
    });
    activePopup('CANCEL_APPROVAL');
  };

  const { styles } = useThemeTurbo({ getStyle: getStylesTurbo });

  return (
    <View style={styles.wrapper}>
      {isMiniSignTx ? null : (
        <Button
          type="plain"
          height={BOTTOM_BUTTON_DOUBLE_HEIGHT}
          containerStyle={{
            flex: 1,
          }}
          buttonStyle={styles.button}
          onPress={displayPopup ? activeCancelPopup : onCancel}
          title={t('global.cancelButton')}
          iconRight={
            displayPopup ? (
              //@ts-expect-error
              <ArrowDownCC style={styles.cancelIcon} width={12} />
            ) : null
          }
        />
      )}

      {children}
    </View>
  );
};
