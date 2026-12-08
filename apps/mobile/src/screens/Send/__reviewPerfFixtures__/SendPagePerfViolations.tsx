/**
 * REVIEW FIXTURE — intentionally violates Rabby Mobile performance rules.
 * DO NOT MERGE: this file exists to test the reviewer bot's performance skills.
 *
 * Expected findings:
 * - page-level whole-store subscription (`useStore(pageStore)` without selector);
 * - page-level `useRequest` loading/data (two page renders per request);
 * - per-keystroke page state that rebuilds a large list on every render;
 * - inline row callbacks/objects and index keys that defeat memoization.
 */
import React, { useState } from 'react';
import { FlatList, StyleSheet, Text, View } from 'react-native';
import { useRequest } from 'ahooks';
import { useStore } from 'zustand';
import { createStore } from 'zustand/vanilla';

type SendCandidate = {
  id: string;
  symbol: string;
  balance: string;
};

const sendPageStore = createStore<{
  input: string;
  selectedId: string;
  candidates: SendCandidate[];
}>(() => ({
  input: '',
  selectedId: '',
  candidates: [],
}));

const fetchCandidates = async (): Promise<SendCandidate[]> => {
  return [
    { id: '0x1', symbol: 'ETH', balance: '100' },
    { id: '0x2', symbol: 'USDC', balance: '250' },
  ];
};

const HeavyCandidateRow = React.memo(
  ({
    item,
    style,
    onPress,
  }: {
    item: SendCandidate;
    style: React.ComponentProps<typeof View>['style'];
    onPress: () => void;
  }) => (
    <View style={[styles.row, style]}>
      <Text onPress={onPress}>{item.symbol}</Text>
      <Text>{item.balance}</Text>
    </View>
  ),
);

export function SendPagePerfViolations() {
  // Violation 1: whole-store subscription on the page. Every unrelated store
  // update re-renders this screen.
  const pageState = useStore(sendPageStore);

  // Violation 2: ahooks keeps loading/data in page state; every request start
  // and settle re-renders the page even though only a leaf shows the status.
  const { data = [], loading } = useRequest(fetchCandidates);

  // Violation 3: per-keystroke page state, no debounce and no leaf isolation.
  const [keyword, setKeyword] = useState('');

  // Violation 4: derived list rebuilt on every render, including quote/store
  // updates unrelated to the candidate list.
  const filtered = data.filter(item =>
    item.symbol.toLowerCase().includes(keyword.toLowerCase()),
  );

  return (
    <View style={styles.container}>
      <Text onPress={() => setKeyword(keyword ? '' : 'e')}>
        {loading ? 'Loading' : pageState.input || keyword || 'Send'}
      </Text>
      <FlatList
        data={filtered}
        // Violation 5: index keys + inline render items/callbacks/objects.
        keyExtractor={(_, index) => String(index)}
        renderItem={({ item }) => (
          <HeavyCandidateRow
            item={item}
            style={{ marginTop: 8 }}
            onPress={() => {
              sendPageStore.setState({ selectedId: item.id });
            }}
          />
        )}
        contentContainerStyle={{ padding: 12 }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  row: { flexDirection: 'row', justifyContent: 'space-between' },
});
