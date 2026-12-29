import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AppState,
  type AppStateStatus,
  StyleSheet,
  TouchableOpacity,
  View,
} from 'react-native';

import { Text } from '@/components/Typography';
import { isNonPublicProductionEnv } from '@/constant';
import {
  getSharedGestureResidueRecords,
  mergeGestureResidueRecords,
} from '@/devtools/gestureResidueStore';
import RNHelpers from '@/core/native/RNHelpers';
import type {
  GestureResidueRecord,
  GestureResidueSnapshot,
} from '@/core/native/specs/NativeRNHelpers';
import { zustandByMMKV } from '@/core/storage/mmkv';

const POLL_INTERVAL_MS = 700;
const MAX_ROWS = 3;

const floatingGestureResiduePanelStore = zustandByMMKV<{
  enabled: boolean;
}>('@FloatingGestureResiduePanel', {
  enabled: isNonPublicProductionEnv,
});

export const toggleShowGestureResiduePanel = (nextEnabled?: boolean) => {
  if (!isNonPublicProductionEnv) {
    return false;
  }
  let finalValue = false;
  floatingGestureResiduePanelStore.setState(prev => {
    finalValue = typeof nextEnabled === 'boolean' ? nextEnabled : !prev.enabled;
    return { ...prev, enabled: finalValue };
  });
  RNHelpers.setGestureResidueProbeEnabled(
    finalValue && isAppActive(AppState.currentState),
  );
  return finalValue;
};

export function useToggleShowGestureResiduePanel() {
  const showGestureResiduePanel = floatingGestureResiduePanelStore(
    state => isNonPublicProductionEnv && state.enabled,
  );

  return {
    showGestureResiduePanel,
    toggleShowGestureResiduePanel,
  };
}

function formatResidue(record: GestureResidueRecord) {
  const tag =
    record.reactTag && record.reactTag > 0 ? `#${record.reactTag}` : '';
  const stale = record.staleHandlerTags?.length
    ? ` stale=#${record.staleHandlerTags.join(',#')}`
    : '';
  const leaked = record.leakedHandlerTags?.length
    ? ` leaked=#${record.leakedHandlerTags.join(',#')}`
    : '';
  const newTag =
    record.newHandlerTag && record.newHandlerTag > 0
      ? ` new=#${record.newHandlerTag}`
      : '';
  return `${record.event} ${
    record.viewClass || 'view'
  }${tag}${stale}${leaked}${newTag}`;
}

function isAppActive(state?: AppStateStatus) {
  return state !== 'background' && state !== 'inactive';
}

function residuesSignature(records: GestureResidueRecord[]) {
  return records
    .map(record =>
      [
        record.id,
        record.event,
        record.viewClass ?? '',
        record.reactTag ?? 0,
        record.newHandlerTag ?? 0,
        record.at ?? 0,
        record.message ?? '',
        record.staleHandlerTags.join(','),
        record.leakedHandlerTags.join(','),
      ].join('|'),
    )
    .join(';');
}

export function FloatingGestureResiduePanel() {
  const enabled = floatingGestureResiduePanelStore(
    state => isNonPublicProductionEnv && state.enabled,
  );
  const [residues, setResidues] = useState<GestureResidueRecord[]>([]);
  const [appActive, setAppActive] = useState(() =>
    isAppActive(AppState.currentState),
  );
  const lastSignatureRef = useRef('');

  useEffect(() => {
    const subscription = AppState.addEventListener('change', nextState => {
      setAppActive(isAppActive(nextState));
    });
    return () => subscription.remove();
  }, []);

  useEffect(() => {
    if (!enabled || !appActive) {
      // Native probes default to enabled, even on a background launch.
      RNHelpers.setGestureResidueProbeEnabled(false);
      if (!enabled) {
        lastSignatureRef.current = '';
        setResidues([]);
      }
      return;
    }
    RNHelpers.setGestureResidueProbeEnabled(true);
    let cancelled = false;
    // A request from a previous foreground session must not block resume.
    let polling = false;
    const poll = async () => {
      if (cancelled || polling) {
        return;
      }
      polling = true;
      try {
        let nativeResidues: readonly GestureResidueRecord[] | undefined;
        try {
          const snapshot: GestureResidueSnapshot =
            await RNHelpers.getGestureResidueSnapshot();
          nativeResidues = snapshot?.residues;
        } catch {
          // Probe unavailable (e.g. native module not rebuilt yet). Guard
          // records are still available from the JS store.
        }
        if (cancelled) {
          return;
        }
        const nextResidues = mergeGestureResidueRecords(
          nativeResidues,
          getSharedGestureResidueRecords(),
        );
        const signature = residuesSignature(nextResidues);
        if (signature !== lastSignatureRef.current) {
          lastSignatureRef.current = signature;
          setResidues(nextResidues);
        }
      } finally {
        polling = false;
      }
    };
    void poll();
    const timer = setInterval(poll, POLL_INTERVAL_MS);
    return () => {
      cancelled = true;
      clearInterval(timer);
      RNHelpers.setGestureResidueProbeEnabled(false);
    };
  }, [appActive, enabled]);

  const latest = residues.length ? residues[residues.length - 1] : null;
  const dismiss = useCallback(() => {
    toggleShowGestureResiduePanel(false);
  }, []);

  if (!enabled || !latest) {
    return null;
  }

  const rows = residues.slice(-MAX_ROWS).reverse();
  return (
    <View pointerEvents="box-none" style={styles.wrapper}>
      <View style={styles.card}>
        <View style={styles.header}>
          <Text style={styles.title}>Gesture residue</Text>
          <TouchableOpacity
            accessibilityRole="button"
            accessibilityLabel="Close gesture residue panel"
            onPress={dismiss}
            style={styles.closeButton}>
            <Text style={styles.closeText}>×</Text>
          </TouchableOpacity>
        </View>
        {rows.map(record => (
          <View key={record.id} style={styles.row}>
            <Text style={styles.rowText}>{formatResidue(record)}</Text>
          </View>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    position: 'absolute',
    top: 96,
    right: 8,
    zIndex: 9999,
  },
  card: {
    maxWidth: 360,
    borderRadius: 10,
    paddingHorizontal: 8,
    paddingVertical: 6,
    backgroundColor: 'rgba(20, 20, 20, 0.92)',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(255, 120, 120, 0.7)',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  title: {
    color: '#ff8a8a',
    fontSize: 11,
    fontWeight: '600',
  },
  closeButton: {
    paddingHorizontal: 6,
    paddingVertical: 1,
  },
  closeText: {
    color: '#ffffff',
    fontSize: 15,
    lineHeight: 17,
  },
  row: {
    marginTop: 3,
  },
  rowText: {
    color: '#e8e8e8',
    fontSize: 10,
    lineHeight: 13,
  },
});
