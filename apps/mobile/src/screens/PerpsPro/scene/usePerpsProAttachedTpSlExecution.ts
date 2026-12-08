import { useCallback, useEffect, useRef } from 'react';

import { perpsServiceApi } from '@/core/serviceApi/perps';
import { isSamePerpsActionAccount } from '@/hooks/perps/actions/accountGuard';
import { isPerpsActionUserCancelled } from '@/hooks/perps/actions/actionError';
import { ensurePerpsActionApproval } from '@/hooks/perps/actions/perpsActionApproval';
import type { PerpsConfirmedOrder } from '@/hooks/perps/actions/confirmedOrder';
import { getPerpsRuntimeSnapshot } from '@/hooks/perps/runtime/perpsRuntimeState';
import {
  fetchClearinghouseStateHttp,
  fetchPositionOpenOrdersHttp,
  getPerpsAccountRuntimeContext,
  hasCurrentPerpPermission,
  perpsStore,
} from '@/hooks/perps/usePerpsStore';

import type { PerpsAttachedTpSlJournalEntry } from '@/core/services/perpsService';
import type { PerpsProMarket } from '../model/market';
import {
  executePerpsProAttachedTpSl,
  finalizePerpsProAttachedTpSlMarketCommand,
  getPerpsProAttachedTpSlBatchError,
  validatePerpsProAttachedTpSlCommand,
  type PerpsProAttachedTpSlCommand,
  type PerpsProAttachedTpSlGuardContext,
  type PerpsProAttachedTpSlGuardFailureReason,
  type PerpsProAttachedTpSlResult,
} from '../actions/openOrderWithAttachedTpSl';
import { reconcilePerpsProAttachedTpSl } from '../actions/reconcileAttachedTpSl';

export type PerpsProAttachedTpSlFinalOutcome = {
  confirmedChildren: readonly PerpsProConfirmedAttachedTpSlChild[];
  confirmedParent?: PerpsConfirmedOrder;
  error?: string;
  kind: PerpsProAttachedTpSlResult['kind'];
  leg?: 'sl' | 'tp';
  reconciliationErrors: string[];
  refreshErrors: string[];
  reason?: PerpsProAttachedTpSlGuardFailureReason | 'unresolvedSubmission';
};

export type PerpsProConfirmedAttachedTpSlChild = Readonly<{
  acceptance: 'filled' | 'resting';
  oid: number;
  role: 'stopLoss' | 'takeProfit';
}>;

export type EnsurePerpsProAttachedTpSlLeverage = (
  command: PerpsProAttachedTpSlCommand,
) => Promise<'failed' | 'staleContext' | 'success' | 'userCancelled'>;

const reconciliationOutcome = (
  entry: PerpsAttachedTpSlJournalEntry,
  kind: Awaited<ReturnType<typeof reconcilePerpsProAttachedTpSl>>['kind'],
  legs: PerpsAttachedTpSlJournalEntry['legs'],
): PerpsAttachedTpSlJournalEntry => ({
  ...entry,
  legs,
  outcome:
    kind === 'fullAccepted'
      ? 'fullAccepted'
      : kind === 'childRejected'
      ? 'childRejected'
      : kind === 'partialOutcome'
      ? 'partial'
      : 'unknown',
  updatedAt: Date.now(),
});

const PARENT_ROLE = new Set(['parent'] as const);
const CHILD_ROLES = new Set(['stopLoss', 'takeProfit'] as const);

const getResultServerError = (result: PerpsProAttachedTpSlResult) => {
  if (!('batch' in result)) {
    return undefined;
  }
  if (result.kind === 'parentRejected') {
    return getPerpsProAttachedTpSlBatchError(result.batch, PARENT_ROLE);
  }
  if (result.kind === 'childRejected') {
    return getPerpsProAttachedTpSlBatchError(result.batch, CHILD_ROLES);
  }
  return getPerpsProAttachedTpSlBatchError(result.batch);
};

const getConfirmedParent = (
  command: PerpsProAttachedTpSlCommand,
  result: PerpsProAttachedTpSlResult,
): PerpsConfirmedOrder | undefined => {
  if (!('batch' in result) || !result.batch || !('legs' in result.batch)) {
    return undefined;
  }
  const parent = result.batch.legs.find(leg => leg.role === 'parent');
  if (!parent || parent.kind !== 'accepted') {
    return undefined;
  }
  const rawStatus =
    typeof parent.rawStatus === 'object' && parent.rawStatus !== null
      ? (parent.rawStatus as {
          filled?: { avgPx?: unknown; totalSz?: unknown };
        })
      : null;
  const fallbackPrice =
    command.parent.execution.kind === 'market'
      ? command.parent.execution.slippageReferenceMidPrice
      : command.parent.execution.limitPrice;
  return Object.freeze({
    acceptance: parent.acceptance,
    oid: parent.oid,
    price:
      parent.acceptance === 'filled'
        ? typeof rawStatus?.filled?.avgPx === 'string'
          ? rawStatus.filled.avgPx
          : ''
        : fallbackPrice,
    size:
      parent.acceptance === 'filled'
        ? typeof rawStatus?.filled?.totalSz === 'string'
          ? rawStatus.filled.totalSz
          : ''
        : command.parent.baseSize,
  });
};

const getReconciledConfirmedParent = (
  command: PerpsProAttachedTpSlCommand,
  reconciliation: Awaited<ReturnType<typeof reconcilePerpsProAttachedTpSl>>,
): PerpsConfirmedOrder | undefined => {
  const parent = reconciliation.legs.find(leg => leg.role === 'parent');
  if (
    !parent ||
    parent.kind !== 'accepted' ||
    !parent.acceptance ||
    parent.oid === undefined
  ) {
    return undefined;
  }
  if (parent.acceptance === 'filled') {
    const fill = reconciliation.fills.find(
      item => item.oid === parent.oid && item.coin === command.parent.coin,
    );
    return fill
      ? Object.freeze({
          acceptance: 'filled' as const,
          oid: parent.oid,
          price: fill.px,
          size: fill.sz,
        })
      : undefined;
  }
  return Object.freeze({
    acceptance: 'resting' as const,
    oid: parent.oid,
    price:
      command.parent.execution.kind === 'market'
        ? command.parent.execution.slippageReferenceMidPrice
        : command.parent.execution.limitPrice,
    size: command.parent.baseSize,
  });
};

const getConfirmedChildren = (
  legs:
    | readonly {
        acceptance?: 'filled' | 'resting';
        kind: 'accepted' | 'rejected' | 'unresolved';
        oid?: number;
        role: 'parent' | 'stopLoss' | 'takeProfit';
      }[]
    | undefined,
): readonly PerpsProConfirmedAttachedTpSlChild[] =>
  Object.freeze(
    (legs ?? []).flatMap(leg =>
      leg.role !== 'parent' &&
      leg.kind === 'accepted' &&
      leg.acceptance &&
      typeof leg.oid === 'number' &&
      Number.isSafeInteger(leg.oid) &&
      leg.oid >= 0
        ? [
            Object.freeze({
              acceptance: leg.acceptance,
              oid: leg.oid,
              role: leg.role,
            }),
          ]
        : [],
    ),
  );

const mergeConfirmedChildren = (
  direct: readonly PerpsProConfirmedAttachedTpSlChild[],
  reconciled: readonly PerpsProConfirmedAttachedTpSlChild[],
) => {
  const byRole = new Map<
    PerpsProConfirmedAttachedTpSlChild['role'],
    PerpsProConfirmedAttachedTpSlChild
  >();
  [...direct, ...reconciled].forEach(child => {
    if (!byRole.has(child.role)) {
      byRole.set(child.role, child);
    }
  });
  return Object.freeze([...byRole.values()]);
};

export const usePerpsProAttachedTpSlExecution = ({
  active,
  market,
  refreshActiveAssetData,
}: {
  active: boolean;
  market: PerpsProMarket | null;
  refreshActiveAssetData: () => Promise<unknown>;
}) => {
  const latestRef = useRef({
    active,
    market,
  });
  latestRef.current = {
    active,
    market,
  };
  const recoveryInFlightRef = useRef<Promise<void> | null>(null);

  const getGuardContext = useCallback((): PerpsProAttachedTpSlGuardContext => {
    const latest = latestRef.current;
    const state = perpsStore.getState();
    return {
      accountRuntime: getPerpsAccountRuntimeContext(),
      active: latest.active,
      coin: latest.market?.canonicalCoin ?? '',
      dexId: latest.market?.marketData.dexId ?? '',
      hasPermission: hasCurrentPerpPermission(state),
      marketKey: latest.market?.marketKey ?? null,
      runtime: getPerpsRuntimeSnapshot(),
    };
  }, []);

  const refreshCurrentAccount = useCallback(
    async (entry: PerpsAttachedTpSlJournalEntry) => {
      const account = perpsStore.getState().currentPerpsAccount;
      if (
        !account ||
        account.address.toLowerCase() !== entry.accountAddress.toLowerCase() ||
        String(account.type) !== entry.accountType
      ) {
        return [];
      }
      const errors: string[] = [];
      const results = await Promise.allSettled([
        fetchPositionOpenOrdersHttp(entry.dexId),
        fetchClearinghouseStateHttp(entry.dexId),
        latestRef.current.market?.canonicalCoin === entry.coin
          ? refreshActiveAssetData()
          : Promise.resolve(),
      ]);
      results.forEach(result => {
        if (result.status === 'rejected') {
          errors.push(String(result.reason));
        }
      });
      return errors;
    },
    [refreshActiveAssetData],
  );

  const reconcileEntry = useCallback(
    async (
      entry: PerpsAttachedTpSlJournalEntry,
      authoritativeKind?: PerpsProAttachedTpSlResult['kind'],
    ) => {
      const reconciliation = await reconcilePerpsProAttachedTpSl(entry);
      const finalKind =
        authoritativeKind === 'fullAccepted' ||
        authoritativeKind === 'childRejected'
          ? authoritativeKind
          : reconciliation.kind;
      if (finalKind === 'fullAccepted' || finalKind === 'parentRejected') {
        await perpsServiceApi.removePerpsAttachedTpSlJournalEntry(
          entry.commandId,
        );
      } else {
        await perpsServiceApi.upsertPerpsAttachedTpSlJournalEntry(
          reconciliationOutcome(entry, finalKind, reconciliation.legs),
        );
      }
      const refreshErrors = await refreshCurrentAccount(entry);
      return {
        finalKind,
        reconciliation,
        refreshErrors,
      };
    },
    [refreshCurrentAccount],
  );

  const recoverJournal = useCallback(async () => {
    if (recoveryInFlightRef.current) {
      return recoveryInFlightRef.current;
    }
    const recovery = (async () => {
      let entries: PerpsAttachedTpSlJournalEntry[];
      try {
        entries = await perpsServiceApi.getPerpsAttachedTpSlJournal();
      } catch {
        return;
      }
      for (const entry of entries) {
        await reconcileEntry(
          entry,
          entry.outcome === 'fullAccepted'
            ? 'fullAccepted'
            : entry.outcome === 'childRejected'
            ? 'childRejected'
            : undefined,
        ).catch(() => undefined);
      }
    })().finally(() => {
      if (recoveryInFlightRef.current === recovery) {
        recoveryInFlightRef.current = null;
      }
    });
    recoveryInFlightRef.current = recovery;
    return recovery;
  }, [reconcileEntry]);

  useEffect(() => {
    if (active) {
      void recoverJournal();
    }
  }, [active, recoverJournal]);

  const execute = useCallback(
    async (
      command: PerpsProAttachedTpSlCommand,
      ensureLeverage: EnsurePerpsProAttachedTpSlLeverage,
    ): Promise<PerpsProAttachedTpSlFinalOutcome> => {
      const empty = {
        confirmedChildren: [] as readonly PerpsProConfirmedAttachedTpSlChild[],
        reconciliationErrors: [],
        refreshErrors: [],
      };
      let confirmedParent: PerpsConfirmedOrder | undefined;
      let confirmedChildren: readonly PerpsProConfirmedAttachedTpSlChild[] = [];
      const guardFailure = (candidate: PerpsProAttachedTpSlCommand) => {
        const result = validatePerpsProAttachedTpSlCommand(
          candidate,
          getGuardContext(),
        );
        return result.ok
          ? null
          : {
              ...empty,
              kind: 'staleContext' as const,
              leg: result.leg,
              reason: result.reason,
            };
      };
      const initialGuardFailure = guardFailure(command);
      if (initialGuardFailure) {
        return initialGuardFailure;
      }
      try {
        const account = getPerpsAccountRuntimeContext().account;
        if (
          !account ||
          !isSamePerpsActionAccount(account, command.parent.account)
        ) {
          return { ...empty, kind: 'staleContext' };
        }
        await ensurePerpsActionApproval(account);
        const postApprovalGuardFailure = guardFailure(command);
        if (postApprovalGuardFailure) {
          return postApprovalGuardFailure;
        }
        const leverageResult = await ensureLeverage(command);
        if (leverageResult !== 'success') {
          return {
            ...empty,
            kind:
              leverageResult === 'userCancelled'
                ? 'userCancelled'
                : leverageResult === 'staleContext'
                ? 'staleContext'
                : 'requestFailed',
          };
        }
        const postLeverageGuardFailure = guardFailure(command);
        if (postLeverageGuardFailure) {
          return postLeverageGuardFailure;
        }
        let executableCommand = command;
        if (command.parent.execution.kind === 'market') {
          const liveMarket =
            perpsStore.getState().marketDataMap[command.parent.coin];
          if (!liveMarket || liveMarket.dexId !== command.parent.dexId) {
            return {
              ...empty,
              kind: 'staleContext',
              reason: 'marketIdentity',
            };
          }
          try {
            executableCommand = finalizePerpsProAttachedTpSlMarketCommand(
              command,
              liveMarket.midPx,
            );
          } catch {
            return {
              ...empty,
              kind: 'staleContext',
              reason: 'marketIdentity',
            };
          }
        }
        const postFinalizationGuardFailure = guardFailure(executableCommand);
        if (postFinalizationGuardFailure) {
          return postFinalizationGuardFailure;
        }
        const result = await executePerpsProAttachedTpSl(
          executableCommand,
          getGuardContext,
        );
        confirmedParent = getConfirmedParent(executableCommand, result);
        confirmedChildren = getConfirmedChildren(
          'batch' in result && result.batch && 'legs' in result.batch
            ? result.batch.legs
            : undefined,
        );
        const serverError = getResultServerError(result);
        if (
          result.kind !== 'fullAccepted' &&
          result.kind !== 'childRejected' &&
          result.kind !== 'partialOutcome' &&
          result.kind !== 'unknownOutcome'
        ) {
          return {
            ...empty,
            confirmedChildren,
            confirmedParent,
            error:
              ('error' in result ? result.error : undefined) ?? serverError,
            kind: result.kind,
            leg: result.kind === 'staleContext' ? result.leg : undefined,
            reason:
              result.kind === 'requestFailed' || result.kind === 'staleContext'
                ? result.reason
                : undefined,
          };
        }
        const entry = (
          await perpsServiceApi.getPerpsAttachedTpSlJournal()
        ).find(item => item.commandId === executableCommand.commandId);
        if (!entry) {
          return {
            ...empty,
            confirmedChildren,
            confirmedParent,
            error: serverError,
            kind: result.kind,
          };
        }
        const reconciled = await reconcileEntry(entry, result.kind);
        confirmedParent ??= getReconciledConfirmedParent(
          executableCommand,
          reconciled.reconciliation,
        );
        confirmedChildren = mergeConfirmedChildren(
          confirmedChildren,
          getConfirmedChildren(reconciled.reconciliation.legs),
        );
        return {
          confirmedChildren,
          confirmedParent,
          error: ('error' in result ? result.error : undefined) ?? serverError,
          kind: reconciled.finalKind,
          reconciliationErrors: reconciled.reconciliation.errors,
          refreshErrors: reconciled.refreshErrors,
        } as PerpsProAttachedTpSlFinalOutcome;
      } catch (error) {
        if (isPerpsActionUserCancelled(error)) {
          return { ...empty, kind: 'userCancelled' };
        }
        return {
          ...empty,
          confirmedChildren,
          confirmedParent,
          error: error instanceof Error ? error.message : String(error),
          kind: 'requestFailed',
        };
      }
    },
    [getGuardContext, reconcileEntry],
  );

  return { execute, recoverJournal };
};
