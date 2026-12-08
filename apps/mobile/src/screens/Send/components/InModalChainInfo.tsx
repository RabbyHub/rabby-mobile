import type { CHAINS_ENUM } from '@/constant/chains';
import { useThemeTurbo } from '@/hooks/theme';
import { createGetStylesTurbo } from '@/utils/styles';
import type { SelectSortedChainProps } from '@/components2024/SelectChainWithSummary';
import { useFindChain } from '@/hooks/useFindChain';
import React, { useCallback } from 'react';
import {
  createGlobalBottomSheetModalTurbo,
  removeGlobalBottomSheetModalTurbo,
} from '@/components/GlobalBottomSheetModal';
import type { MODAL_ID } from '@/components/GlobalBottomSheetModal/types';
import { MODAL_NAMES } from '@/components/GlobalBottomSheetModal/types';
import { useTranslation } from 'react-i18next';
import type { Account } from '@/core/startupServices/preference';
import { ChainSelector } from '@/screens/Home/components/AssetRenderItems/SectionHeaders';

const getStyle = createGetStylesTurbo(({ colorsTurbo }) => {
  return {
    chainSelector: {
      backgroundColor: colorsTurbo['brand-light-1'],
      borderColor: colorsTurbo['brand-disable'],
      borderRadius: 8,
      borderCurve: 'continuous',
      borderWidth: 1,
    },
  };
});

export function InnerModalChainInfo({
  chainEnum,
  onChange,
  top3Chains,
  disabledTips,
  account,
}: React.PropsWithChildren<
  RNViewProps & {
    top3Chains?: string[];
    chainEnum?: CHAINS_ENUM;
    onChange?: (chain?: CHAINS_ENUM) => void;
    disabledTips?: SelectSortedChainProps['disabledTips'];
    account?: Account | null;
  }
>) {
  const { styles } = useThemeTurbo({ getStyle });
  const { t } = useTranslation();
  const chainItem = useFindChain({
    enum: chainEnum,
  });

  const modalRef = React.useRef<MODAL_ID>(undefined);

  const removeChainModal = React.useCallback(() => {
    if (modalRef.current) {
      removeGlobalBottomSheetModalTurbo(modalRef.current);
    }
  }, []);

  const createChainModal = React.useCallback(() => {
    removeChainModal();
    if (!account) {
      return;
    }
    modalRef.current = createGlobalBottomSheetModalTurbo({
      name: MODAL_NAMES.SELECT_CHAIN_WITH_SUMMARY,
      account,
      value: chainEnum,
      onClose: removeChainModal,
      disabledTips,
      hideTestnetTab: true,
      titleText: t('page.swap.selectChainModalTitle'),
      bottomSheetModalProps: {
        enableContentPanningGesture: true,
        rootViewType: 'View',
      },
      onChange: chain => {
        removeChainModal();
        onChange?.(chain);
      },
    });
  }, [account, chainEnum, removeChainModal, disabledTips, t, onChange]);

  const onChainClick = useCallback(
    (clear: boolean) => {
      if (clear) {
        onChange?.(undefined);
      } else {
        createChainModal();
      }
    },
    [createChainModal, onChange],
  );

  return (
    <ChainSelector
      top3Chains={top3Chains}
      style={styles.chainSelector}
      onChainClick={onChainClick}
      chainServerId={chainItem?.serverId}
    />
  );
}
