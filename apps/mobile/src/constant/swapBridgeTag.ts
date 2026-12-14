/**
 * The scenario that started a swap or bridge. It is sent as `tag` with
 * `POST /v1/wallet/swap_trade` and `POST /v1/bridge/history` after the tx is
 * broadcast, so trades can be counted per scenario.
 *
 * Keep the values in sync with the extension
 * (Rabby `src/constant/swapBridgeTag.ts`).
 */
export const SWAP_BRIDGE_TAG = {
  /** The Swap tab of the Swap & Bridge screen. */
  Swap: 'swap',
  /** The Bridge tab of the Swap & Bridge screen. */
  Bridge: 'bridge',
  /** Buying or selling on the Meme Coin screen, by swap or by bridge. */
  MemeCoin: 'meme_coin',
  /** Batch-swapping small balances on the Convert Dust screen. */
  ConvertDust: 'convert_dust',
} as const;

export type SwapBridgeTag =
  (typeof SWAP_BRIDGE_TAG)[keyof typeof SWAP_BRIDGE_TAG];
