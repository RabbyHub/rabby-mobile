import React, { useMemo } from 'react';
import { useMemoizedFn } from 'ahooks';
import { useTranslation } from 'react-i18next';
import {
  createGlobalBottomSheetModal2024,
  removeGlobalBottomSheetModal2024,
} from '@/components2024/GlobalBottomSheetModal';
import { MODAL_NAMES } from '@/components2024/GlobalBottomSheetModal/types';
import type { SelectSortedChainProps } from '@/components2024/SelectChainWithSummary';
import type { CHAINS_ENUM, Chain } from '@/constant/chains';
import { useWindowDimensions } from '@/core/dimensions';
import { useTheme2024 } from '@/hooks/theme';
import { ChainSelector } from '@/screens/Home/components/AssetRenderItems/SectionHeaders';
import { findChainByEnum, findChainByServerID } from '@/utils/chain';
import { createGetStyles2024 } from '@/utils/styles';

// SelectChainWithSummary without balances: handle 36, top padding 10,
// title 24 + 34, list footer 32, and 68 + 8 per chain row
const SHEET_FRAME_HEIGHT = 36 + 10 + 24 + 34 + 32;
const SHEET_ROW_HEIGHT = 68 + 8;
const SHEET_MAX_RATIO = 0.8;

export const MemeChainFilter = ({
  chainIds,
  value,
  onChange,
  account,
}: {
  /** chain server ids offered by the filter */
  chainIds: string[];
  /** selected chain server id; null = every chain */
  value: string | null;
  onChange: (chainId: string | null) => void;
  account?: SelectSortedChainProps['account'];
}) => {
  const { t } = useTranslation();
  const { styles } = useTheme2024({ getStyle });
  const { height: windowHeight } = useWindowDimensions();
  const chains = useMemo(
    () =>
      chainIds
        .map(id => findChainByServerID(id))
        .filter((chain): chain is Chain => !!chain),
    [chainIds],
  );
  const chainServerIds = useMemo(
    () => chains.map(chain => chain.serverId),
    [chains],
  );

  // the Swap chain selector, narrowed to the meme chains in the backend's order
  const openSelector = useMemoizedFn(() => {
    let picked: CHAINS_ENUM | undefined;
    const modalId = createGlobalBottomSheetModal2024({
      name: MODAL_NAMES.SELECT_CHAIN_WITH_SUMMARY,
      account,
      value: value ? findChainByServerID(value)?.enum : undefined,
      supportChains: chains.map(chain => chain.enum),
      unsupportedChainMode: 'hidden',
      hideBalance: true,
      hideTestnetTab: true,
      titleText: t('page.swap.selectChainModalTitle'),
      onClose: () => removeGlobalBottomSheetModal2024(modalId),
      onChange: chain => {
        if (picked) {
          return;
        }
        picked = chain;
        // the list is replaced on a switch: let the sheet finish closing first
        removeGlobalBottomSheetModal2024(modalId, { waitForDismiss: true });
      },
      bottomSheetModalProps: {
        // fit the few meme chains instead of the default 80%
        snapPoints: [
          Math.min(
            SHEET_FRAME_HEIGHT + chains.length * SHEET_ROW_HEIGHT,
            windowHeight * SHEET_MAX_RATIO,
          ),
        ],
        enableContentPanningGesture: true,
        rootViewType: 'View',
        onDismiss: () => {
          const chain = picked && findChainByEnum(picked);
          if (chain) {
            onChange(chain.serverId);
          }
        },
      },
    });
  });

  const handleChainClick = useMemoizedFn((clear: boolean) => {
    if (clear) {
      onChange(null);
    } else {
      openSelector();
    }
  });

  if (!chains.length) {
    return null;
  }

  // the Home asset chain filter, shorter to fit the section title row
  return (
    <ChainSelector
      top3Chains={chainServerIds}
      chainServerId={value ?? undefined}
      onChainClick={handleChainClick}
      style={styles.selector}
    />
  );
};

const getStyle = createGetStyles2024(() => ({
  selector: {
    height: 26,
    paddingVertical: 4,
  },
}));
