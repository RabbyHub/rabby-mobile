import type { SignatureAction, SignatureFlowState } from './types';
import { normalizeMiniSignGasState } from './gasPaymentState';

export const signatureReducer = (
  state: SignatureFlowState,
  action: SignatureAction,
): SignatureFlowState => {
  const next = reduceSignatureState(state, action);
  // Direct mode exists only to block input while work is in flight. Any
  // terminal state must leave it, otherwise the (now hidden) overlay state and
  // the flow state disagree and the next render can bring the blocker back.
  //
  // A send failure ('error') is not terminal for a direct signing: the error
  // sheet offers Retry, which must sign again in place instead of opening the
  // signing sheet with the gas selector. The overlay stays hidden while in
  // 'error' because getDirectOverlayPhase only shows it for prefetching and
  // signing; Cancel resets the flow, and a rejected caller goes through
  // END_DIRECT.
  if (
    next.ctx?.mode === 'direct' &&
    (next.status === 'idle' ||
      next.status === 'prefetch_failure' ||
      next.status === 'completed')
  ) {
    return { ...next, ctx: { ...next.ctx, mode: 'ui' } };
  }
  return next;
};

const reduceSignatureState = (
  state: SignatureFlowState,
  action: SignatureAction,
): SignatureFlowState => {
  switch (action.type) {
    case 'RESET':
      return { status: 'idle' };

    case 'SET_CONFIG': {
      const config = { ...state.config, ...action.payload } as NonNullable<
        SignatureFlowState['config']
      >;
      return {
        ...state,
        config,
        ctx:
          state.ctx && config.inlineDeposit
            ? normalizeMiniSignGasState(state.ctx, config)
            : state.ctx,
      };
    }
    case 'PREFETCH_START':
      return {
        status: 'prefetching',
        fingerprint: action.fingerprint,
        config: action.config,
        ctx: normalizeMiniSignGasState(action.ctx, action.config),
      };

    case 'PREFETCH_SUCCESS':
      if (state.fingerprint !== action.fingerprint) {
        return state;
      }
      return {
        ...state,
        status: state.status === 'ui-open' ? state.status : 'ready',
        ctx: normalizeMiniSignGasState(
          {
            ...state.ctx,
            ...action.ctx,
            open: !!state?.ctx?.open,
          },
          state.config,
        ),
        error: undefined,
      };

    case 'PREFETCH_FAILURE':
      if (state.fingerprint !== action.fingerprint) {
        return state;
      }
      return {
        ...state,
        status: 'prefetch_failure',
        error: action.error,
      };

    case 'OPEN_UI_SKELETON':
      if (state.fingerprint !== action.fingerprint) {
        return state;
      }
      return {
        ...state,
        status: 'ui-open',
        ctx: normalizeMiniSignGasState(action.ctx, state.config),
        error: undefined,
      };

    case 'OPEN_UI_SUCCESS':
      if (state.fingerprint !== action.fingerprint) {
        return state;
      }
      return {
        ...state,
        status: 'ui-open',
        ctx: normalizeMiniSignGasState(action.ctx, state.config),
        error: undefined,
      };

    case 'OPEN_UI_FAILURE':
      if (state.fingerprint !== action.fingerprint) {
        return state;
      }
      return {
        ...state,
        status: 'error',
        error: action.error,
      };

    case 'UPDATE_CTX':
      if (state.fingerprint !== action.fingerprint) {
        return state;
      }
      return {
        ...state,
        ctx: normalizeMiniSignGasState(action.ctx, state.config),
      };

    case 'END_DIRECT':
      // A direct signing ended without a result. Leave direct mode, so the
      // transparent touch-blocking overlay cannot outlive it.
      if (state.ctx?.mode !== 'direct') {
        return state;
      }
      return {
        ...state,
        status: state.status === 'signing' ? 'ready' : state.status,
        ctx: { ...state.ctx, mode: 'ui' },
      };

    case 'SEND_START': {
      if (state.fingerprint !== action.fingerprint) {
        return state;
      }
      const nextCtx = state.ctx
        ? ({
            ...state.ctx,
            signInfo: {
              currentTxIndex: 0,
              totalTxs: state.ctx.txs.length,
              status: 'signing',
            },
          } as typeof state.ctx)
        : state.ctx;
      return {
        ...state,
        status: 'signing',
        error: undefined,
        hashes: undefined,
        ctx: nextCtx,
      };
    }

    case 'SEND_PROGRESS':
      if (state.fingerprint !== action.fingerprint) {
        return state;
      }
      return {
        ...state,
        status: 'signing',
        ctx: normalizeMiniSignGasState(action.ctx, state.config),
      };

    case 'SEND_SUCCESS':
      if (state.fingerprint !== action.fingerprint) {
        return state;
      }
      return {
        ...state,
        status: 'completed',
        hashes: action.hashes,
      };

    case 'SEND_FAILURE':
      if (state.fingerprint !== action.fingerprint) {
        return state;
      }
      return {
        ...state,
        status: 'error',
        error: action.error,
      };

    default:
      return state;
  }
};
