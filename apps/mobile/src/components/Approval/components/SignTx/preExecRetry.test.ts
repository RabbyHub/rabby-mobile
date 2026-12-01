import { createPreExecRetry, PRE_EXEC_RETRY_INTERVAL } from './preExecRetry';

const failed = { pre_exec: { success: false } };
const succeeded = { pre_exec: { success: true } };

const setup = () => {
  const preExec = jest.fn<Promise<typeof failed>, [string]>();
  const onSuccess = jest.fn<void, [string]>();
  const retry = createPreExecRetry<string>({ preExec, onSuccess });
  return { preExec, onSuccess, retry };
};

describe('createPreExecRetry', () => {
  beforeEach(() => {
    jest.useFakeTimers();
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it('retries the same request every second until it succeeds', async () => {
    const { preExec, onSuccess, retry } = setup();
    preExec
      .mockResolvedValueOnce(failed)
      .mockRejectedValueOnce(new Error('network'))
      .mockResolvedValueOnce(succeeded);

    retry.schedule('request', () => true);

    await jest.advanceTimersByTimeAsync(PRE_EXEC_RETRY_INTERVAL - 1);
    expect(preExec).not.toHaveBeenCalled();

    await jest.advanceTimersByTimeAsync(1);
    expect(preExec).toHaveBeenCalledTimes(1);
    expect(onSuccess).not.toHaveBeenCalled();

    await jest.advanceTimersByTimeAsync(PRE_EXEC_RETRY_INTERVAL);
    expect(preExec).toHaveBeenCalledTimes(2);
    expect(onSuccess).not.toHaveBeenCalled();

    await jest.advanceTimersByTimeAsync(PRE_EXEC_RETRY_INTERVAL);
    expect(preExec).toHaveBeenCalledTimes(3);
    expect(preExec.mock.calls.every(([request]) => request === 'request')).toBe(
      true,
    );
    expect(onSuccess).toHaveBeenCalledTimes(1);
    expect(onSuccess).toHaveBeenCalledWith('request');

    await jest.advanceTimersByTimeAsync(PRE_EXEC_RETRY_INTERVAL * 3);
    expect(preExec).toHaveBeenCalledTimes(3);
  });

  it('stops once the caller is no longer current', async () => {
    const { preExec, onSuccess, retry } = setup();
    preExec.mockResolvedValue(failed);
    let current = true;

    retry.schedule('request', () => current);
    await jest.advanceTimersByTimeAsync(PRE_EXEC_RETRY_INTERVAL);
    expect(preExec).toHaveBeenCalledTimes(1);

    current = false;
    await jest.advanceTimersByTimeAsync(PRE_EXEC_RETRY_INTERVAL * 3);
    expect(preExec).toHaveBeenCalledTimes(1);
    expect(onSuccess).not.toHaveBeenCalled();
  });

  it('drops a success that lands after the caller moved on', async () => {
    const { preExec, onSuccess, retry } = setup();
    let resolve: (value: typeof succeeded) => void = () => {};
    preExec.mockReturnValue(
      new Promise(r => {
        resolve = r;
      }),
    );
    let current = true;

    retry.schedule('request', () => current);
    await jest.advanceTimersByTimeAsync(PRE_EXEC_RETRY_INTERVAL);
    current = false;
    resolve(succeeded);
    await jest.advanceTimersByTimeAsync(PRE_EXEC_RETRY_INTERVAL * 2);

    expect(onSuccess).not.toHaveBeenCalled();
    expect(preExec).toHaveBeenCalledTimes(1);
  });

  it('cancel stops a pending retry and an attempt in flight', async () => {
    const { preExec, onSuccess, retry } = setup();
    retry.schedule('request', () => true);
    retry.cancel();
    await jest.advanceTimersByTimeAsync(PRE_EXEC_RETRY_INTERVAL * 2);
    expect(preExec).not.toHaveBeenCalled();

    let resolve: (value: typeof succeeded) => void = () => {};
    preExec.mockReturnValue(
      new Promise(r => {
        resolve = r;
      }),
    );
    retry.schedule('request', () => true);
    await jest.advanceTimersByTimeAsync(PRE_EXEC_RETRY_INTERVAL);
    expect(preExec).toHaveBeenCalledTimes(1);
    retry.cancel();
    resolve(succeeded);
    await jest.advanceTimersByTimeAsync(PRE_EXEC_RETRY_INTERVAL * 2);

    expect(onSuccess).not.toHaveBeenCalled();
    expect(preExec).toHaveBeenCalledTimes(1);
  });

  it('a new schedule replaces the pending one', async () => {
    const { preExec, onSuccess, retry } = setup();
    preExec.mockResolvedValue(succeeded);

    retry.schedule('old', () => true);
    await jest.advanceTimersByTimeAsync(PRE_EXEC_RETRY_INTERVAL / 2);
    retry.schedule('new', () => true);
    await jest.advanceTimersByTimeAsync(PRE_EXEC_RETRY_INTERVAL);

    expect(preExec).toHaveBeenCalledTimes(1);
    expect(preExec).toHaveBeenCalledWith('new');
    expect(onSuccess).toHaveBeenCalledTimes(1);
    expect(onSuccess).toHaveBeenCalledWith('new');
  });
});
