import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import Clipboard from '@react-native-clipboard/clipboard';

import { Text } from '@/components/Typography';
import { Button } from '@/components2024/Button';
import { FooterButtonScreenContainer } from '@/components2024/ScreenContainer/FooterButtonScreenContainer';
import { toast } from '@/components2024/Toast';
import {
  BOTTOM_BUTTON_SINGLE_HEIGHT,
  BOTTOM_BUTTON_TITLE_STYLE,
} from '@/constant/layout';
import { useTheme2024 } from '@/hooks/theme';
import { createGetStyles2024 } from '@/utils/styles';

import { getProbeInfo, runProbeStep } from './native';
import { getProbePlan, summarizeProbe } from './outcome';
import {
  createProbeCode,
  formatProbeReport,
  sendProbeReport,
  type ProbeReport,
} from './report';
import type { ProbeInfo, ProbeStepId, ProbeSteps } from './types';

// This page only exists in the standalone test app, so its copy is not
// translated. The users who were asked to run it wrote to support in English.
const STEP_COPY: Record<ProbeStepId, { label: string; prompts: number }> = {
  app: { label: 'Fingerprint, the way Rabby unlocks today', prompts: 1 },
  fp: { label: 'Fingerprint only', prompts: 1 },
  each: { label: 'Fingerprint, one use at a time', prompts: 2 },
  each_sb: { label: 'Fingerprint with the security chip', prompts: 2 },
  pin: { label: 'Screen lock (PIN, pattern or password)', prompts: 1 },
};

type RunState =
  | { status: 'idle' }
  | { status: 'running'; index: number }
  | { status: 'done'; report: ProbeReport; sent: boolean };

export default function FingerprintTest() {
  const { styles } = useTheme2024({ getStyle });
  const [info, setInfo] = useState<ProbeInfo>();
  const [infoError, setInfoError] = useState('');
  const [state, setState] = useState<RunState>({ status: 'idle' });
  // One code for the whole visit, so a repeated run lands on the same ticket.
  const codeRef = useRef('');
  const runRef = useRef(0);

  useEffect(() => {
    getProbeInfo().then(setInfo, error =>
      setInfoError(error instanceof Error ? error.message : String(error)),
    );
  }, []);

  const plan = useMemo(() => (info ? getProbePlan(info) : []), [info]);
  const isReady = info?.strongBiometric === 0;
  const running = state.status === 'running';

  const start = useCallback(async () => {
    if (!info) {
      return;
    }
    codeRef.current ||= createProbeCode();
    runRef.current += 1;
    const steps: ProbeSteps = {};
    for (const [index, step] of plan.entries()) {
      setState({ status: 'running', index });
      steps[step] = await runProbeStep(
        step,
        `Step ${index + 1} of ${plan.length}: use your ${
          step === 'pin' ? 'screen lock' : 'fingerprint'
        }`,
      );
    }
    const report: ProbeReport = {
      code: codeRef.current,
      run: runRef.current,
      info,
      plan,
      steps,
    };
    // Sent even if the user has left the page by now.
    const sent = await sendProbeReport(report);
    setState({ status: 'done', report, sent });
  }, [info, plan]);

  const copy = useCallback((text: string) => {
    Clipboard.setString(text);
    toast.success('Copied');
  }, []);

  const fingerprintPrompts = plan
    .filter(step => step !== 'pin')
    .reduce((count, step) => count + STEP_COPY[step].prompts, 0);

  return (
    <FooterButtonScreenContainer
      as="View"
      style={styles.page}
      footerContainerHeight={BOTTOM_BUTTON_SINGLE_HEIGHT}
      footerBottomOffset={36}
      buttonProps={{
        title: state.status === 'done' ? 'Run again' : 'Start',
        height: BOTTOM_BUTTON_SINGLE_HEIGHT,
        titleStyle: BOTTOM_BUTTON_TITLE_STYLE,
        loading: running,
        disabled: !isReady || running,
        onPress: start,
      }}>
      <ScrollView contentContainerStyle={styles.content}>
        {state.status === 'done' ? (
          <DoneView state={state} onCopy={copy} />
        ) : (
          <>
            <Text style={styles.title}>
              Help us find out why fingerprint unlock fails on some phones
            </Text>
            <View style={styles.card}>
              <Text style={styles.body}>
                The test uses temporary data only. It does not read or change
                your wallet, your password or your seed phrase.
              </Text>
              {!!info && (
                <Text style={styles.body}>
                  Your phone will ask for your fingerprint {fingerprintPrompts}{' '}
                  times
                  {plan.includes('pin')
                    ? ', then once for your screen lock'
                    : ''}
                  . It takes about a minute.
                </Text>
              )}
              <Text style={styles.body}>
                When it finishes, your phone model, Android version and the test
                result are sent to Rabby.
              </Text>
            </View>
            {!!info && !isReady && (
              <Text style={styles.warning}>
                Add a fingerprint in your phone&apos;s settings first, then come
                back to this page.
              </Text>
            )}
            {!!infoError && (
              <Text style={styles.warning}>
                The test cannot start on this phone: {infoError}
              </Text>
            )}
            {running && (
              <View style={styles.card}>
                {plan.map((step, index) => (
                  <Text
                    key={step}
                    style={index === state.index ? styles.strong : styles.body}>
                    {index < state.index ? '✓ ' : `${index + 1}. `}
                    {STEP_COPY[step].label}
                  </Text>
                ))}
                <Text style={styles.hint}>
                  Keep this page open. The next prompt can take a few seconds.
                </Text>
              </View>
            )}
          </>
        )}
      </ScrollView>
    </FooterButtonScreenContainer>
  );
}

function DoneView({
  state,
  onCopy,
}: {
  state: Extract<RunState, { status: 'done' }>;
  onCopy: (text: string) => void;
}) {
  const { styles } = useTheme2024({ getStyle });
  const { report, sent } = state;
  const { unfinished } = summarizeProbe(report.plan, report.steps);

  return (
    <>
      <Text style={styles.title}>Thank you, the test is finished</Text>
      <View style={styles.card}>
        <Text style={styles.body}>Send this code to Rabby support:</Text>
        <Text style={styles.code}>{report.code}</Text>
        <Button
          type="ghost"
          title="Copy code"
          onPress={() => onCopy(report.code)}
        />
      </View>
      {unfinished && (
        <Text style={styles.warning}>
          Some prompts were not answered, or were answered with the screen lock
          instead of your fingerprint. Please tap Run again.
        </Text>
      )}
      <View style={styles.card}>
        <Text style={styles.body}>
          {sent
            ? 'The result was sent to Rabby.'
            : 'The result could not be sent. Please copy it and paste it into your support message.'}
        </Text>
        <Button
          type={sent ? 'ghost' : 'primary'}
          title="Copy result"
          onPress={() => onCopy(formatProbeReport(report))}
        />
      </View>
      <Text style={styles.hint}>
        After you send it to support, you can delete this test app.
      </Text>
    </>
  );
}

const getStyle = createGetStyles2024(({ colors2024 }) =>
  StyleSheet.create({
    page: { backgroundColor: colors2024['neutral-bg-1'] },
    content: { paddingHorizontal: 20, paddingVertical: 20, gap: 16 },
    title: {
      fontFamily: 'SF Pro Rounded',
      fontSize: 22,
      lineHeight: 28,
      fontWeight: '700',
      color: colors2024['neutral-title-1'],
    },
    card: {
      padding: 16,
      gap: 12,
      borderRadius: 16,
      backgroundColor: colors2024['neutral-bg-2'],
    },
    body: {
      fontFamily: 'SF Pro Rounded',
      fontSize: 16,
      lineHeight: 22,
      fontWeight: '400',
      color: colors2024['neutral-body'],
    },
    strong: {
      fontFamily: 'SF Pro Rounded',
      fontSize: 16,
      lineHeight: 22,
      fontWeight: '700',
      color: colors2024['neutral-title-1'],
    },
    hint: {
      fontFamily: 'SF Pro Rounded',
      fontSize: 14,
      lineHeight: 18,
      fontWeight: '400',
      color: colors2024['neutral-secondary'],
    },
    warning: {
      fontFamily: 'SF Pro Rounded',
      fontSize: 16,
      lineHeight: 22,
      fontWeight: '500',
      color: colors2024['red-default'],
    },
    code: {
      fontFamily: 'SF Pro Rounded',
      fontSize: 32,
      lineHeight: 40,
      fontWeight: '700',
      textAlign: 'center',
      color: colors2024['neutral-title-1'],
    },
  }),
);
