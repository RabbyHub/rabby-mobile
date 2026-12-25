import type { Chain } from '@/constant/chains';
import { CHAINS_ENUM } from '@/constant/chains';
import type { ExplainTxResponse } from '@rabby-wallet/rabby-api/dist/types';
import type { Result } from '@rabby-wallet/rabby-security-engine';
import React from 'react';
import Actions from '../Actions';
import Loading from '../TxComponents/Loading';
import { findChain } from '@/utils/chain';
import type {
  ActionRequireData,
  ParsedActionData,
} from '@rabby-wallet/rabby-action';
import type { Account } from '@/core/startupServices/preference';
import type { MultiActionProps } from '../TypedDataActions';

export const TxTypeComponent = ({
  actionRequireData,
  actionData,
  chain,
  isReady,
  raw,
  onChange,
  isSpeedUp,
  engineResults,
  txDetail,
  origin,
  originLogo,
  account,
  multiAction,
  inDappAction,
}: {
  actionRequireData: ActionRequireData;
  actionData: ParsedActionData;
  chain: Chain;
  isReady: boolean;
  txDetail: ExplainTxResponse;
  raw: Record<string, string | number>;
  onChange?(data: Record<string, any>): void;
  isSpeedUp: boolean;
  engineResults: Result[];
  origin?: string;
  originLogo?: string;
  account: Account;
  multiAction?: MultiActionProps;
  inDappAction?: boolean;
}) => {
  const hasActionContent = !!multiAction || !!(actionData && actionRequireData);

  // Keep the previous action body mounted while the same approval is
  // re-explaining in place. Only the first, content-less load falls back to
  // the skeleton cards.
  if (!isReady && !hasActionContent) {
    return <Loading origin={origin} originLogo={originLogo} chain={chain} />;
  }

  if (hasActionContent) {
    return (
      <Actions
        account={account}
        data={actionData}
        requireData={actionRequireData}
        chain={
          chain ||
          findChain({
            enum: CHAINS_ENUM.ETH,
          })
        }
        engineResults={engineResults}
        txDetail={txDetail}
        raw={raw}
        onChange={onChange}
        isSpeedUp={isSpeedUp}
        origin={origin}
        originLogo={originLogo}
        multiAction={multiAction}
        inDappAction={inDappAction}
      />
    );
  }
  return <></>;
};
