import { approveToken } from '@/core/apis/approvals';
import { getERC20Allowance } from '@/core/apis/provider';
import { abiCoder } from '@/core/apis/sendRequest';
import { validatePerpsDepositBridgeQuote } from '@/core/depositBridgeValidation';
import { openapi } from '@/core/request';
import type { Account } from '@/core/startupServices/preference';
import type { PerpBridgeHistory } from '@/hooks/perps/funding/types';
import {
  ARB_USDC_TOKEN_ITEM,
  HYPE_CORE_DEPOSIT_PERPS_DEX,
  HYPE_CORE_DEPOSIT_WALLET,
  HYPE_USDC_TOKEN_ID,
  HYPE_USDC_TOKEN_SERVER_CHAIN,
  PERPS_SEND_ARB_USDC_ADDRESS,
} from '@/constant/perps';
import { ETH_USDT_CONTRACT } from '@/constant/swap';
import type { ITokenItem } from '@/store/tokens';
import { CHAINS_ENUM } from '@/types/chain';
import { findChain } from '@/utils/chain';
import { toChecksumAddress } from '@ethereumjs/util';
import { isSameAddress } from '@rabby-wallet/base-utils/dist/isomorphic/address';
import type { PerpBridgeQuote, Tx } from '@rabby-wallet/rabby-api/dist/types';
import BigNumber from 'bignumber.js';
import {
  isPerpsArbDirectDepositToken,
  isPerpsHypeDepositToken,
  WALLET_DEPOSIT_MIN_USD,
} from './walletFundingMath';

export * from './walletFundingMath';

export type WalletDepositBuildResult = {
  txs: Tx[];
  quote?: PerpBridgeQuote;
  history?: PerpBridgeHistory;
};

export const buildArbDirectDepositTx = (
  accountAddress: string,
  amount: number | string,
): Tx => {
  const token = ARB_USDC_TOKEN_ITEM;
  const chain = findChain({ serverId: token.chain })!;
  const sendValue = new BigNumber(amount || 0)
    .multipliedBy(10 ** token.decimals)
    .decimalPlaces(0, BigNumber.ROUND_DOWN);
  const dataInput = [
    {
      name: 'transfer',
      type: 'function',
      inputs: [
        { type: 'address', name: 'to' },
        { type: 'uint256', name: 'value' },
      ] as any[],
    } as const,
    [
      toChecksumAddress(PERPS_SEND_ARB_USDC_ADDRESS),
      sendValue.toFixed(0),
    ] as any[],
  ] as const;

  return {
    chainId: chain.id,
    from: accountAddress,
    to: token.id,
    value: '0x0',
    data: abiCoder.encodeFunctionCall(dataInput[0], dataInput[1]),
    isSend: true,
  } as unknown as Tx;
};

export const buildHypeDirectDepositTxs = async ({
  account,
  token,
  amount,
}: {
  account: Account;
  token: ITokenItem;
  amount: number | string;
}): Promise<Tx[]> => {
  const chain = findChain({ serverId: HYPE_USDC_TOKEN_SERVER_CHAIN })!;
  const rawAmount = new BigNumber(amount || 0)
    .multipliedBy(10 ** token.decimals)
    .decimalPlaces(0, BigNumber.ROUND_DOWN)
    .toFixed(0);

  const targetTxs: Tx[] = [];
  const allowance = await getERC20Allowance(
    HYPE_USDC_TOKEN_SERVER_CHAIN,
    HYPE_USDC_TOKEN_ID,
    HYPE_CORE_DEPOSIT_WALLET,
    account.address,
    account,
  );

  const tokenApproved = new BigNumber(allowance).gte(new BigNumber(rawAmount));
  if (!tokenApproved) {
    const resp = await approveToken({
      chainServerId: HYPE_USDC_TOKEN_SERVER_CHAIN,
      id: HYPE_USDC_TOKEN_ID,
      spender: HYPE_CORE_DEPOSIT_WALLET,
      amount: rawAmount,
      account,
      isBuild: true,
    });
    targetTxs.push(resp.params[0]);
  }

  const depositData = abiCoder.encodeFunctionCall(
    {
      name: 'deposit',
      type: 'function',
      inputs: [
        { type: 'uint256', name: 'amount' },
        { type: 'uint32', name: 'destinationDex' },
      ] as any[],
    },
    [rawAmount, String(HYPE_CORE_DEPOSIT_PERPS_DEX)] as any[],
  );

  targetTxs.push({
    chainId: chain.id,
    from: account.address,
    to: HYPE_CORE_DEPOSIT_WALLET,
    value: '0x0',
    data: depositData,
  } as Tx);

  return targetTxs;
};

export const buildPerpsWalletDepositTxs = async ({
  account,
  token,
  usdValue,
  signal,
}: {
  account: Account;
  token: ITokenItem;
  usdValue: number;
  signal: AbortSignal;
}): Promise<WalletDepositBuildResult> => {
  if (!usdValue || usdValue < WALLET_DEPOSIT_MIN_USD) {
    return { txs: [] };
  }

  if (isPerpsHypeDepositToken(token)) {
    const txs = await buildHypeDirectDepositTxs({
      account,
      token,
      amount: usdValue,
    });
    return signal.aborted ? { txs: [] } : { txs };
  }

  if (isPerpsArbDirectDepositToken(token)) {
    return { txs: [buildArbDirectDepositTx(account.address, usdValue)] };
  }

  const price = Number(token.price) || 0;
  if (price <= 0) {
    return { txs: [] };
  }

  const targetTxs: Tx[] = [];
  const tokenAmount = new BigNumber(usdValue).div(price);
  const maxTokenAmount = new BigNumber(token.amount || 0);
  const clampedTokenAmount = BigNumber.min(tokenAmount, maxTokenAmount);
  const fromTokenRawAmount = clampedTokenAmount
    .times(new BigNumber(10).pow(token.decimals))
    .decimalPlaces(0, BigNumber.ROUND_DOWN)
    .toFixed(0);

  if (new BigNumber(fromTokenRawAmount).lte(0)) {
    return { txs: [] };
  }

  const res = await openapi.getPerpBridgeQuote({
    user_addr: account.address,
    from_chain_id: token.chain,
    from_token_id: token.id,
    from_token_raw_amount: fromTokenRawAmount,
  });

  if (signal.aborted) {
    return { txs: [] };
  }

  validatePerpsDepositBridgeQuote(res, {
    userAddress: account.address,
    fromChainId: token.chain,
    fromTokenId: token.id,
    fromTokenRawAmount,
  });

  let tokenApproved = false;
  let allowance = '0';
  const fromChain = findChain({ serverId: token.chain });
  if (isSameAddress(token.id, fromChain?.nativeTokenAddress || '')) {
    tokenApproved = true;
  } else {
    allowance = await getERC20Allowance(
      token.chain,
      token.id,
      res.approve_contract_id,
      account.address,
      account,
    );
    tokenApproved = new BigNumber(allowance).gte(
      new BigNumber(fromTokenRawAmount),
    );
  }

  const shouldTwoStepApprove =
    fromChain?.enum === CHAINS_ENUM.ETH &&
    isSameAddress(token.id, ETH_USDT_CONTRACT) &&
    Number(allowance) !== 0 &&
    !tokenApproved;

  if (signal.aborted) {
    return { txs: [] };
  }

  if (!res.tx) {
    return { txs: [] };
  }

  if (!tokenApproved) {
    if (shouldTwoStepApprove) {
      const resetResp = await approveToken({
        chainServerId: token.chain,
        id: token.id,
        spender: res.approve_contract_id,
        amount: 0,
        account,
        isBuild: true,
      });
      targetTxs.push(resetResp.params[0]);
    }

    const approveResp = await approveToken({
      chainServerId: token.chain,
      id: token.id,
      spender: res.approve_contract_id,
      amount: fromTokenRawAmount,
      account,
      isBuild: true,
    });
    targetTxs.push(approveResp.params[0]);
  }

  const bridgeTx = {
    from: res.tx.from,
    to: res.tx.to,
    value: res.tx.value,
    data: res.tx.data,
    chainId: res.tx.chainId,
  } as Tx;
  targetTxs.push(bridgeTx);

  const historyTx = { ...res.tx };
  delete (historyTx as { order_data?: unknown }).order_data;

  return {
    txs: targetTxs,
    quote: res,
    history: {
      from_chain_id: token.chain,
      from_token_id: token.id,
      from_token_amount: clampedTokenAmount.toNumber(),
      to_token_amount: res.to_token_amount,
      tx: historyTx,
    },
  };
};
