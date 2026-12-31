const WEEK = 7 * 24 * 60 * 60 * 1000;

// Record impressions even if the app exits without a button press.
export function nextGuideState(retryAt: number, now: number) {
  if (now < retryAt) return null;
  return retryAt
    ? ({ firstHomePrompt: 'done' } as const)
    : { guideRetryAt: now + WEEK };
}
