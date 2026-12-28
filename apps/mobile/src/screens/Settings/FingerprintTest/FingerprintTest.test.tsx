import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react-native';

import FingerprintTest from './FingerprintTest';

const mockRunStep = jest.fn();
const mockSend = jest.fn();
let mockInfo: Record<string, unknown>;

jest.mock('@react-native-clipboard/clipboard', () => ({
  __esModule: true,
  default: { setString: jest.fn() },
}));
jest.mock('./native', () => ({
  getProbeInfo: async () => mockInfo,
  runProbeStep: (...args: unknown[]) => mockRunStep(...args),
}));
jest.mock('./report', () => ({
  createProbeCode: () => 'FP-ABC234',
  formatProbeReport: () => '{}',
  sendProbeReport: (...args: unknown[]) => mockSend(...args),
}));
jest.mock('@/components/Typography', () => ({
  Text: require('react-native').Text,
}));
jest.mock('@/components2024/Toast', () => ({ toast: { success: jest.fn() } }));
jest.mock('@/constant/layout', () => ({}));
jest.mock('@/hooks/theme', () => ({ useTheme2024: () => ({ styles: {} }) }));
jest.mock('@/utils/styles', () => ({ createGetStyles2024: () => () => ({}) }));
jest.mock('@/components2024/Button', () => ({
  Button: ({ title, ...props }: { title: string }) => {
    const { Pressable, Text } = require('react-native');
    return (
      <Pressable accessibilityRole="button" {...props}>
        <Text>{title}</Text>
      </Pressable>
    );
  },
}));
jest.mock(
  '@/components2024/ScreenContainer/FooterButtonScreenContainer',
  () => ({
    FooterButtonScreenContainer: ({
      children,
      buttonProps,
    }: {
      children: React.ReactNode;
      buttonProps: { title: string };
    }) => {
      const { Button } = require('@/components2024/Button');
      return (
        <>
          {children}
          <Button {...buttonProps} />
        </>
      );
    },
  }),
);

beforeEach(() => {
  jest.clearAllMocks();
  mockInfo = { strongBiometric: 0, hasStrongbox: false, passcodePrompt: true };
  mockRunStep.mockResolvedValue({ keys: {} });
  mockSend.mockResolvedValue(true);
});

it('runs every step in order, reports once and shows the code', async () => {
  render(<FingerprintTest />);
  await screen.findByText(/fingerprint 4 times, then once/);
  fireEvent.press(screen.getByText('Start'));

  await screen.findByText('FP-ABC234');
  expect(mockRunStep.mock.calls).toEqual([
    ['app', 'Step 1 of 4: use your fingerprint'],
    ['fp', 'Step 2 of 4: use your fingerprint'],
    ['each', 'Step 3 of 4: use your fingerprint'],
    ['pin', 'Step 4 of 4: use your screen lock'],
  ]);
  expect(mockSend).toHaveBeenCalledTimes(1);
  expect(mockSend.mock.calls[0][0]).toMatchObject({
    code: 'FP-ABC234',
    run: 1,
    plan: ['app', 'fp', 'each', 'pin'],
  });
  expect(screen.getByText('The result was sent to Rabby.')).toBeTruthy();

  fireEvent.press(screen.getByText('Run again'));
  await screen.findByText('FP-ABC234');
  expect(mockSend.mock.calls[1][0]).toMatchObject({
    code: 'FP-ABC234',
    run: 2,
  });
});

it('asks for the copied result when the report could not be sent', async () => {
  mockSend.mockResolvedValue(false);
  render(<FingerprintTest />);
  await screen.findByText(/fingerprint 4 times/);
  fireEvent.press(screen.getByText('Start'));
  await screen.findByText(/could not be sent/);
});

it('does not start without an enrolled fingerprint', async () => {
  mockInfo.strongBiometric = 11;
  render(<FingerprintTest />);
  await screen.findByText(/Add a fingerprint/);
  fireEvent.press(screen.getByText('Start'));
  expect(mockRunStep).not.toHaveBeenCalled();
});
