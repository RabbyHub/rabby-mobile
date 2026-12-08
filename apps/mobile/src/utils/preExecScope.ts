/**
 * The internal feature a transaction belongs to. Pre-exec only replays the
 * local pending transactions of the same feature: a Swap pre-exec replays the
 * pending Swap approval in front of it, but never a pending Send. Dapp
 * transactions replay nothing.
 *
 * Entry points whose analytics tags (`ga.category` / `ga.source`) cannot tell
 * the feature apart pass it explicitly as `ga.preExecScope`.
 */
export const PRE_EXEC_SCOPE = {
  Swap: 'swap',
  Bridge: 'bridge',
  SendToken: 'sendToken',
  SendNFT: 'sendNFT',
  Perps: 'perps',
  Lending: 'lending',
  GasAccount: 'gasAccount',
  Revoke: 'revoke',
  ConvertDust: 'convertDust',
  MemeCoin: 'memeCoin',
  DappActions: 'dappActions',
} as const;

export type PreExecScope = (typeof PRE_EXEC_SCOPE)[keyof typeof PRE_EXEC_SCOPE];

const SCOPES = new Set<string>(Object.values(PRE_EXEC_SCOPE));

// `ga.source`, or its flow prefix for multi-step sources such as
// `approvalAndSwap|tokenApproval`.
const SCOPE_BY_SOURCE = new Map<string, PreExecScope>([
  ['swap', PRE_EXEC_SCOPE.Swap],
  ['approvalAndSwap', PRE_EXEC_SCOPE.Swap],
  ['bridge', PRE_EXEC_SCOPE.Bridge],
  ['approvalAndBridge', PRE_EXEC_SCOPE.Bridge],
  ['sendToken', PRE_EXEC_SCOPE.SendToken],
  ['sendNFT', PRE_EXEC_SCOPE.SendNFT],
  ['Perps', PRE_EXEC_SCOPE.Perps],
  ['tokenApproval', PRE_EXEC_SCOPE.Revoke],
]);

// Fallback for sources shared across features, such as `memecoin` (the
// MemeCoin signer itself declares `ga.preExecScope`).
const SCOPE_BY_CATEGORY = new Map<string, PreExecScope>([
  ['Swap', PRE_EXEC_SCOPE.Swap],
  ['Bridge', PRE_EXEC_SCOPE.Bridge],
  ['Perps', PRE_EXEC_SCOPE.Perps],
]);

const readString = (value: unknown) => (typeof value === 'string' ? value : '');

export function resolvePreExecScope(
  ga?: Record<string, unknown> | null,
): PreExecScope | null {
  if (!ga) {
    return null;
  }

  const explicit = readString(ga.preExecScope);
  if (SCOPES.has(explicit)) {
    return explicit as PreExecScope;
  }

  const source = readString(ga.source);
  const bySource =
    SCOPE_BY_SOURCE.get(source) ?? SCOPE_BY_SOURCE.get(source.split('|')[0]);
  if (bySource) {
    return bySource;
  }

  return SCOPE_BY_CATEGORY.get(readString(ga.category)) ?? null;
}
