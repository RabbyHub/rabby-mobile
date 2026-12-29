import { Text } from '@/components/Typography';
import React, { useEffect, useState } from 'react';
import type { StyleProp, TextStyle } from 'react-native';
import {
  formatPerpsFundingCountdown,
  getPerpsFundingCountdownMs,
  PERPS_PRO_FUNDING_SCHEDULE,
  type PerpsServerClockSample,
} from '../../model/funding';
import { PERPS_PRO_NUMBER_STYLE } from '../common/perpsProNumberText';

export const FundingCountdown = React.memo(
  ({
    serverClock,
    style,
  }: {
    serverClock?: PerpsServerClockSample | null;
    style: StyleProp<TextStyle>;
  }) => {
    const [now, setNow] = useState(Date.now);

    useEffect(() => {
      const timer = setInterval(
        () => setNow(Date.now()),
        PERPS_PRO_FUNDING_SCHEDULE.countdownRefreshMs,
      );
      return () => clearInterval(timer);
    }, []);

    // Simple mode has no order book clock. Use device time as in the detail sheet.
    const clock = serverClock ?? { serverTime: now, receivedAt: now };
    return (
      <Text style={[style, PERPS_PRO_NUMBER_STYLE]}>
        {formatPerpsFundingCountdown(getPerpsFundingCountdownMs(clock, now))}
      </Text>
    );
  },
);

FundingCountdown.displayName = 'FundingCountdown';
