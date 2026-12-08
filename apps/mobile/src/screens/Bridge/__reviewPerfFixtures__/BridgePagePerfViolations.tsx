/**
 * REVIEW FIXTURE — intentionally violates Rabby Mobile performance rules.
 * DO NOT MERGE: this file exists to test the reviewer bot's performance skills.
 *
 * Expected findings:
 * - pager/shared-value state mirrored into React state (JS round trip per frame);
 * - `runOnJS` inside an animated reaction (one JS hop per frame);
 * - `onScroll` writing React state on the JS thread;
 * - index keys and inline row callbacks.
 */
import React, { useState } from 'react';
import { FlatList, Text, View } from 'react-native';
import {
  runOnJS,
  useAnimatedReaction,
  useSharedValue,
} from 'react-native-reanimated';
import { useValueFromSharedValue } from '@/hooks/reanimated';

type RouteRow = { id: string; label: string };

export function BridgePagePerfViolations() {
  const pagerOffset = useSharedValue(0);

  // Violation 1: mirroring a continuous shared value into React state.
  const mirroredOffset = useValueFromSharedValue(pagerOffset);

  // Violation 2: one runOnJS per animation frame.
  const [frameOffset, setFrameOffset] = useState(0);
  useAnimatedReaction(
    () => pagerOffset.value,
    next => {
      runOnJS(setFrameOffset)(next);
    },
    [],
  );

  // Violation 3: JS-thread scroll handler writes page state per event.
  const [scrollY, setScrollY] = useState(0);

  const rows: RouteRow[] = [
    { id: '1', label: 'Bridge A' },
    { id: '2', label: 'Bridge B' },
  ];

  return (
    <View>
      <Text>{`${mirroredOffset}:${frameOffset}:${scrollY}`}</Text>
      <FlatList
        data={rows}
        keyExtractor={(_, index) => String(index)}
        onScroll={event => setScrollY(event.nativeEvent.contentOffset.y)}
        renderItem={({ item }) => (
          <Text onPress={() => setScrollY(0)}>{item.label}</Text>
        )}
      />
    </View>
  );
}
