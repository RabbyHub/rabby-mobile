import { nextGuideState } from './notificationGuideTiming';

it('allows one reminder after seven days and no earlier', () => {
  const first = Date.now();
  const retry = first + 7 * 24 * 60 * 60 * 1000;
  expect(nextGuideState(0, first)).toEqual({ guideRetryAt: retry });
  expect(nextGuideState(retry, retry - 1)).toBeNull();
  expect(nextGuideState(retry, retry)).toEqual({ firstHomePrompt: 'done' });
});
