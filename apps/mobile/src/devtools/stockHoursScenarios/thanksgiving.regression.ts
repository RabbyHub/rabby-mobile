import type { Sessions } from '@/screens/Stocks/types';

// 2026-11-29-sessions_api-原始响应.json (server_time 1796003942).
// Intervals for the Thanksgiving week; replay projects current/notices at the chosen instant.
export const thanksgivingSegments: Sessions['segments'] = [
  { session: 'overnight', start_at: 1795395600, end_at: 1795424400 },
  { session: 'pre', start_at: 1795424400, end_at: 1795444200 },
  { session: 'regular', start_at: 1795444200, end_at: 1795467600 },
  { session: 'post', start_at: 1795467600, end_at: 1795482000 },
  { session: 'overnight', start_at: 1795482000, end_at: 1795510800 },
  { session: 'pre', start_at: 1795510800, end_at: 1795530600 },
  { session: 'regular', start_at: 1795530600, end_at: 1795554000 },
  { session: 'post', start_at: 1795554000, end_at: 1795568400 },
  { session: 'overnight', start_at: 1795568400, end_at: 1795597200 },
  { session: 'pre', start_at: 1795597200, end_at: 1795617000 },
  { session: 'regular', start_at: 1795617000, end_at: 1795640400 },
  { session: 'post', start_at: 1795640400, end_at: 1795654800 },
  { session: 'overnight', start_at: 1795741200, end_at: 1795770000 },
  { session: 'pre', start_at: 1795770000, end_at: 1795789800 },
  { session: 'regular', start_at: 1795789800, end_at: 1795802400 },
  { session: 'post', start_at: 1795802400, end_at: 1795816800 },
];
export const thanksgivingDays: Sessions['special_days'] = [
  {
    date: '2026-11-26',
    type: 'holiday',
    name: 'Thanksgiving',
    start_at: 1795654800,
    end_at: 1795741200,
    reopen_at: 1795789800,
  },
  {
    date: '2026-11-27',
    type: 'early_close',
    name: 'Early close',
    start_at: 1795802400,
    end_at: null,
    reopen_at: 1796049000,
  },
];
export const earlyCloseNotice: Sessions['notices'][number] = {
  type: 'early_close',
  name: 'Early close',
  event_date: '2026-11-27',
  event_at: 1795802400,
  reopen_at: 1796049000,
  dst_shift: null,
};
