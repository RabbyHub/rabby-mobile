import React from 'react';
import { StyleSheet } from 'react-native';
import { act, fireEvent, render, screen } from '@testing-library/react-native';

import {
  reportEntryFreezeTiming,
  resetEntryFreezeSlowReportForTests,
  type EntryFreezeSlowReport,
} from '@/utils/entryFreezeDiagnostics';
import { toggleEntryFreezeSlowToast } from '@/store/entryFreezeSlowToast';

import { EntryFreezeSlowToastContent, EntryFreezeSlowToastHost } from './index';

let mockColumnInset = { left: 0, right: 0 };
jest.mock('@/components/SafeWindowFrame/backdrop', () => ({
  useSystemColumnInset: () => mockColumnInset,
}));

jest.mock('react-native-reanimated', () => {
  const { View } = require('react-native');

  return {
    __esModule: true,
    default: { View },
    useSharedValue: (initial: number) => ({ value: initial }),
    useAnimatedStyle: (fn: () => object) => fn(),
    withTiming: (value: number) => value,
    withSpring: (value: number) => value,
  };
});

jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));

jest.mock('@/hooks/theme', () => ({
  useTheme2024: ({ getStyle }: any) => {
    const colors2024 = {
      'neutral-black': '#000000',
      'neutral-title-2': '#ffffff',
      'orange-default': '#ff9f0a',
    };
    return { colors2024, styles: getStyle.getStyles({ colors2024 }) };
  },
}));

jest.mock('@/utils/styles', () => ({
  createGetStyles2024: (getStyles: any) => ({ getStyles }),
}));

jest.mock('@/components/Typography', () => ({
  Text: require('react-native').Text,
}));

jest.mock('@/assets2024/icons/common/close-bold-cc.svg', () => () => null);

const WARNING_COLOR = '#ff9f0a';
const NORMAL_COLOR = '#ffffff';

function makeReport(
  overrides: Partial<EntryFreezeSlowReport> = {},
): EntryFreezeSlowReport {
  return {
    id: 1,
    surface: 'screen',
    name: 'TokenDetail',
    key: 'token-1',
    totalMs: 120,
    entryMs: 80,
    loadMs: 40,
    postEntryMs: 40,
    loadThresholdMs: 500,
    postEntryThresholdMs: 200,
    loadExceeded: false,
    postEntryExceeded: false,
    ...overrides,
  };
}

describe('EntryFreezeSlowToastContent', () => {
  it('shows all clocks and highlights only the exceeded load time', () => {
    render(
      <EntryFreezeSlowToastContent
        report={makeReport({
          totalMs: 820,
          loadMs: 740,
          loadExceeded: true,
        })}
      />,
    );

    expect(screen.getByText(/TokenDetail/)).toBeTruthy();
    expect(screen.getByText(/🧪 Entry Freeze: slow white screen/)).toBeTruthy();
    expect(
      screen.getByText('Non-production diagnostic only — hidden in production'),
    ).toBeTruthy();
    expect(screen.getByText('Total white')).toBeTruthy();
    expect(screen.getByText('Load (excl. transition)')).toBeTruthy();
    expect(screen.getByText('Transition')).toBeTruthy();
    expect(screen.getByText('Post-entry')).toBeTruthy();
    expect(screen.getByTestId('entry-freeze-slow-total')).toHaveTextContent(
      '820ms',
    );
    expect(screen.getByTestId('entry-freeze-slow-entry')).toHaveTextContent(
      '80ms',
    );
    expect(screen.getByTestId('entry-freeze-slow-load')).toHaveTextContent(
      '740ms',
    );
    expect(
      screen.getByTestId('entry-freeze-slow-post-entry'),
    ).toHaveTextContent('40ms');
    expect(
      StyleSheet.flatten(
        screen.getByTestId('entry-freeze-slow-load').props.style,
      ).color,
    ).toBe(WARNING_COLOR);
    expect(
      StyleSheet.flatten(
        screen.getByTestId('entry-freeze-slow-post-entry').props.style,
      ).color,
    ).toBe(NORMAL_COLOR);
    expect(
      StyleSheet.flatten(
        screen.getByTestId('entry-freeze-slow-total').props.style,
      ).color,
    ).toBe(NORMAL_COLOR);
  });

  it('labels bottom-sheet clocks with the reveal load and completed-open reference', () => {
    render(
      <EntryFreezeSlowToastContent
        report={makeReport({
          surface: 'bottom-sheet',
          name: 'urlWebviewContainerRef',
        })}
      />,
    );

    expect(screen.getByText('Load (from open)')).toBeTruthy();
    expect(screen.getByText('Sheet open')).toBeTruthy();
    expect(screen.queryByText('Load (excl. transition)')).toBeNull();
    expect(screen.queryByText('Transition')).toBeNull();
  });

  it('highlights only post-entry when only that clock exceeds', () => {
    render(
      <EntryFreezeSlowToastContent
        report={makeReport({
          loadMs: 300,
          postEntryMs: 320,
          postEntryExceeded: true,
        })}
      />,
    );

    expect(
      StyleSheet.flatten(
        screen.getByTestId('entry-freeze-slow-load').props.style,
      ).color,
    ).toBe(NORMAL_COLOR);
    expect(
      StyleSheet.flatten(
        screen.getByTestId('entry-freeze-slow-post-entry').props.style,
      ).color,
    ).toBe(WARNING_COLOR);
  });

  it('highlights both clocks when both exceed', () => {
    render(
      <EntryFreezeSlowToastContent
        report={makeReport({
          totalMs: 820,
          loadMs: 700,
          postEntryMs: 320,
          loadExceeded: true,
          postEntryExceeded: true,
        })}
      />,
    );

    expect(
      StyleSheet.flatten(
        screen.getByTestId('entry-freeze-slow-load').props.style,
      ).color,
    ).toBe(WARNING_COLOR);
    expect(
      StyleSheet.flatten(
        screen.getByTestId('entry-freeze-slow-post-entry').props.style,
      ).color,
    ).toBe(WARNING_COLOR);
  });

  it('renders a close button and invokes onClose', () => {
    const onClose = jest.fn();

    render(
      <EntryFreezeSlowToastContent report={makeReport()} onClose={onClose} />,
    );

    fireEvent.press(screen.getByTestId('entry-freeze-slow-close'));

    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('omits the close button when onClose is not provided', () => {
    render(<EntryFreezeSlowToastContent report={makeReport()} />);

    expect(screen.queryByTestId('entry-freeze-slow-close')).toBeNull();
  });
});

describe('EntryFreezeSlowToastHost', () => {
  beforeEach(() => {
    resetEntryFreezeSlowReportForTests();
    toggleEntryFreezeSlowToast(true);
    mockColumnInset = { left: 0, right: 0 };
  });

  it('renders a slow report as a toast', async () => {
    render(<EntryFreezeSlowToastHost />);

    act(() => {
      reportEntryFreezeTiming({
        surface: 'screen',
        name: 'TokenDetail',
        key: 'token-1',
        totalMs: 900,
        entryMs: 200,
        postEntryMs: 40,
      });
    });

    expect(await screen.findByTestId('entry-freeze-slow-toast')).toBeTruthy();
    expect(screen.getByTestId('entry-freeze-slow-total')).toHaveTextContent(
      '900ms',
    );
    expect(screen.getByTestId('entry-freeze-slow-entry')).toHaveTextContent(
      '200ms',
    );
    expect(screen.getByTestId('entry-freeze-slow-load')).toHaveTextContent(
      '700ms',
    );
    expect(
      screen.getByTestId('entry-freeze-slow-post-entry'),
    ).toHaveTextContent('40ms');
  });

  it('does not toast when the total is explained by the entry transition', () => {
    render(<EntryFreezeSlowToastHost />);

    act(() => {
      reportEntryFreezeTiming({
        surface: 'screen',
        name: 'TokenDetail',
        key: 'token-1',
        totalMs: 1500,
        entryMs: 1400,
        postEntryMs: 40,
      });
    });

    expect(screen.queryByTestId('entry-freeze-slow-toast')).toBeNull();
  });

  it('insets the overlay for the foldable system column and keeps 12pt content padding', async () => {
    mockColumnInset = { left: 10, right: 84 };
    render(<EntryFreezeSlowToastHost />);

    act(() => {
      reportEntryFreezeTiming({
        surface: 'screen',
        name: 'TokenDetail',
        key: 'token-1',
        totalMs: 900,
        entryMs: 200,
        postEntryMs: 40,
      });
    });

    const root = await screen.findByTestId('entry-freeze-slow-toast-root');
    const style = StyleSheet.flatten(root.props.style);
    expect(style.paddingLeft).toBe(12 + 10);
    expect(style.paddingRight).toBe(12 + 84);
  });

  it('dismisses when the close button is pressed', () => {
    jest.useFakeTimers();

    try {
      render(<EntryFreezeSlowToastHost />);

      act(() => {
        reportEntryFreezeTiming({
          surface: 'screen',
          name: 'TokenDetail',
          key: 'token-1',
          totalMs: 820,
          entryMs: 500,
          postEntryMs: 320,
        });
      });

      expect(screen.getByTestId('entry-freeze-slow-toast')).toBeTruthy();

      fireEvent.press(screen.getByTestId('entry-freeze-slow-close'));

      act(() => {
        jest.advanceTimersByTime(300);
      });

      expect(screen.queryByTestId('entry-freeze-slow-toast')).toBeNull();
    } finally {
      jest.useRealTimers();
    }
  });

  it('does not render when the slow toast switch is disabled', () => {
    toggleEntryFreezeSlowToast(false);

    render(<EntryFreezeSlowToastHost />);

    act(() => {
      reportEntryFreezeTiming({
        surface: 'screen',
        name: 'TokenDetail',
        key: 'token-1',
        totalMs: 820,
        entryMs: 500,
        postEntryMs: 320,
      });
    });

    expect(screen.queryByTestId('entry-freeze-slow-toast')).toBeNull();
  });
});
