import React, { useCallback, useEffect, useRef, useState } from 'react';
import { StyleSheet, TouchableOpacity, View } from 'react-native';

import { Text } from '@/components/Typography';
import { isNonPublicProductionEnv } from '@/constant';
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

const toggleShowGestureResiduePanel = (nextEnabled?: boolean) => {
  if (!isNonPublicProductionEnv) {
    return false;
  }
  let finalValue = false;
  floatingGestureResiduePanelStore.setState(prev => {
    finalValue = typeof nextEnabled === 'boolean' ? nextEnabled : !prev.enabled;
    return { ...prev, enabled: finalValue };
  });
  RNHelpers.setGestureResidueProbeEnabled(finalValue);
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
  const tag = record.reactTag ? `#${record.reactTag}` : '';
  const stale = record.staleHandlerTags?.length
    ? ` stale=#${record.staleHandlerTags.join(',#')}`
    : '';
  const leaked = record.leakedHandlerTags?.length
    ? ` leaked=#${record.leakedHandlerTags.join(',#')}`
    : '';
  const newTag = record.newHandlerTag ? ` new=#${record.newHandlerTag}` : '';
  return `${record.event} ${
    record.viewClass || 'view'
  }${tag}${stale}${leaked}${newTag}`;
}

export function FloatingGestureResiduePanel() {
  const enabled = floatingGestureResiduePanelStore(
    state => isNonPublicProductionEnv && state.enabled,
  );
  const [residues, setResidues] = useState<GestureResidueRecord[]>([]);
  const [dismissedId, setDismissedId] = useState(0);
  const pollingRef = useRef(false);

  useEffect(() => {
    if (!enabled) {
      RNHelpers.setGestureResidueProbeEnabled(false);
      setResidues([]);
      return;
    }
    RNHelpers.setGestureResidueProbeEnabled(true);
    let cancelled = false;
    const poll = async () => {
      if (pollingRef.current) {
        return;
      }
      pollingRef.current = true;
      try {
        const snapshot: GestureResidueSnapshot =
          await RNHelpers.getGestureResidueSnapshot();
        if (!cancelled) {
          setResidues(snapshot?.residues || []);
        }
      } catch {
        // Probe unavailable (e.g. native module not rebuilt yet).
      } finally {
        pollingRef.current = false;
      }
    };
    void poll();
    const timer = setInterval(poll, POLL_INTERVAL_MS);
    return () => {
      cancelled = true;
      clearInterval(timer);
      RNHelpers.setGestureResidueProbeEnabled(false);
    };
  }, [enabled]);

  const latest = residues.length ? residues[residues.length - 1] : null;
  const visible = !!latest && latest.id > dismissedId;
  const dismiss = useCallback(() => {
    setDismissedId(latest?.id ?? 0);
  }, [latest]);

  if (!enabled || !visible || !latest) {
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
