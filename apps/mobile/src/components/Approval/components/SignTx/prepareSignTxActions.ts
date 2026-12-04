import {
  fetchActionRequiredData,
  formatSecurityEngineContext,
  parseAction,
  type ParsedTransactionActionData,
} from '@rabby-wallet/rabby-action';
import type {
  ExplainTxResponse,
  ParseTxResponse,
  Tx,
} from '@rabby-wallet/rabby-api/dist/types';
import { isEqual } from 'lodash';
import { ALIAS_ADDRESS } from '@/constant/gas';
import { hasPrivateKeyInWallet } from '@/core/apis/keyring';
import { requestETHRpc } from '@/core/apis/provider';
import { openapi, testOpenapi } from '@/core/request';
import { keyringServiceApi } from '@/core/serviceApi/keyring';
import { transactionHistoryServiceApi } from '@/core/serviceApi/transactionHistory';
import { whitelistServiceApi } from '@/core/serviceApi/whitelist';
import { getCexInfo } from '@/hooks/useCexSupportList';
import { findChain, isTestnet } from '@/utils/chain';
import { getTimeSpan } from '@/utils/time';
import type { PreparedSecurityActions } from '../../hooks/useActionSecurity';

type PreparedActions = PreparedSecurityActions<ParsedTransactionActionData>;

/** The previous actions must belong to the same parsed transaction and nonce. */
export async function prepareSignTxActions({
  parsedTx,
  simulation,
  tx,
  address,
  chainServerId,
  previous,
}: {
  parsedTx: ParseTxResponse;
  simulation: ExplainTxResponse;
  tx: Tx;
  address: string;
  chainServerId: string;
  previous?: PreparedActions | null;
}): Promise<PreparedActions> {
  const type = parsedTx.action?.type === 'multi_actions' ? 'multi' : 'single';
  const rawActions =
    type === 'multi' ? parsedTx.action.data : [parsedTx.action];
  if (!Array.isArray(rawActions) || !rawActions.length) {
    throw new Error('Empty transaction action batch');
  }

  const testnet = isTestnet(chainServerId);
  const actions = await Promise.all(
    rawActions.map(async (action, index) => {
      const data = parseAction({
        type: 'transaction',
        data: action,
        balanceChange: simulation.balance_change,
        tx,
        preExecVersion: simulation.pre_exec_version,
        gasUsed: simulation.gas.gas_used,
        sender: tx.from,
      });
      const prior = previous?.type === type ? previous.actions[index] : null;
      if (prior && isEqual(prior.data, data)) {
        return prior;
      }

      const requireData = await fetchActionRequiredData({
        type: 'transaction',
        actionData: data,
        contractCall: parsedTx.contract_call,
        chainId: chainServerId,
        sender: address,
        walletProvider: {
          ethRpc: requestETHRpc,
          hasPrivateKeyInWallet,
          hasAddress: addr => keyringServiceApi.hasAddress(addr),
          getWhitelist: async () => whitelistServiceApi.getWhitelist(),
          isWhitelistEnabled: async () =>
            whitelistServiceApi.isWhitelistEnabled(),
          getPendingTxsByNonce: async (...args) =>
            transactionHistoryServiceApi.getPendingTxsByNonce(...args),
          findChain,
          ALIAS_ADDRESS,
        },
        cex: getCexInfo(data.send?.to || ''),
        tx,
        apiProvider: testnet ? testOpenapi : openapi,
      });
      const ctx = await formatSecurityEngineContext({
        type: 'transaction',
        actionData: data,
        requireData,
        chainId: chainServerId,
        isTestnet: testnet,
        provider: {
          getTimeSpan,
          hasAddress: addr => keyringServiceApi.hasAddress(addr),
        },
      });
      return { data, requireData, ctx };
    }),
  );

  if (
    previous &&
    actions.length === previous.actions.length &&
    actions.every((action, index) => action === previous.actions[index])
  ) {
    return previous;
  }
  return { type, actions };
}
