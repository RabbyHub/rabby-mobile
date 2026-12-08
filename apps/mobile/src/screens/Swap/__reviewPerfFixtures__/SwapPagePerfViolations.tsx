/**
 * REVIEW FIXTURE — intentionally violates Rabby Mobile performance rules.
 * DO NOT MERGE: this file exists to test the reviewer bot's performance skills.
 *
 * Expected findings:
 * - full quote-store snapshot subscription on the page (every quote batch,
 *   loading flip and countdown tick re-renders the screen);
 * - page state mirroring the quote list on every batch;
 * - an uncleaned interval;
 * - inline style objects on an animated ticker.
 */
import React, { useEffect, useState } from 'react';
import { Text, View } from 'react-native';
import { useStore } from 'zustand';
import { createStore } from 'zustand/vanilla';

type QuoteState = {
  quoteList: Array<{ name: string }>;
  quoteLoading: boolean;
  latestQuoteBtnText: string;
};

const quoteStore = createStore<QuoteState>(() => ({
  quoteList: [],
  quoteLoading: false,
  latestQuoteBtnText: '',
}));

export function SwapPagePerfViolations() {
  // Violation 1: full snapshot subscription instead of a narrow leaf selector.
  const quoteState = useStore(quoteStore);

  // Violation 2: page state re-published on every quote batch.
  const [rows, setRows] = useState(quoteState.quoteList);
  useEffect(() => {
    setRows(quoteState.quoteList);
  }, [quoteState.quoteList]);

  // Violation 3: polling timer without cleanup.
  useEffect(() => {
    setInterval(() => {
      quoteStore.setState({ quoteLoading: true });
      quoteStore.setState({ quoteLoading: false });
    }, 1000);
  }, []);

  return (
    <View>
      {/* Violation 4: inline style object on every render. */}
      <Text style={{ fontSize: 24 }}>
        {quoteState.latestQuoteBtnText || `rows: ${rows.length}`}
      </Text>
    </View>
  );
}
