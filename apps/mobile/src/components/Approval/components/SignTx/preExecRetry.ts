/** How long SignTx waits before retrying a failed pre-exec. */
export const PRE_EXEC_RETRY_INTERVAL = 1000;

type PreExecResult = { pre_exec: { success: boolean } };

export type PreExecRetry<Request> = {
  /**
   * Retry `request` every interval until it succeeds, then hand it to
   * `onSuccess` once. Failed attempts and request errors wait for the next
   * one. The loop ends as soon as `isCurrent` returns false. Replaces any
   * retry already scheduled.
   */
  schedule: (request: Request, isCurrent: () => boolean) => void;
  /** Stop the retry, including an attempt that is still in flight. */
  cancel: () => void;
};

export const createPreExecRetry = <Request>({
  preExec,
  onSuccess,
  interval = PRE_EXEC_RETRY_INTERVAL,
}: {
  preExec: (request: Request) => Promise<PreExecResult>;
  onSuccess: (request: Request) => void;
  interval?: number;
}): PreExecRetry<Request> => {
  let timer: ReturnType<typeof setTimeout> | null = null;
  let generation = 0;

  const cancel = () => {
    generation += 1;
    if (timer) {
      clearTimeout(timer);
      timer = null;
    }
  };

  const schedule = (request: Request, isCurrent: () => boolean) => {
    cancel();
    const current = generation;
    const isActive = () => current === generation && isCurrent();
    timer = setTimeout(async () => {
      timer = null;
      if (!isActive()) {
        return;
      }
      const success = await preExec(request).then(
        res => !!res?.pre_exec?.success,
        () => false,
      );
      if (!isActive()) {
        return;
      }
      if (success) {
        onSuccess(request);
      } else {
        schedule(request, isCurrent);
      }
    }, interval);
  };

  return { schedule, cancel };
};
