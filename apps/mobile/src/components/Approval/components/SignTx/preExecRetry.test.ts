import {
  buildPreExecRetryParams,
  createPreExecRetry,
  PRE_EXEC_RETRY_INTERVAL,
} from './preExecRetry';

describe('buildPreExecRetryParams', () => {
  const tx = {
    chainId: 1,
    from: '0x1111111111111111111111111111111111111111',
    to: '0x2222222222222222222222222222222222222222',
    data: '0x1234',
    nonce: '0x2',
    gas: '0x12345',
    value: '',
  };
  const params = {
    tx,
    originalNonce: '0x2',
    realNonce: '0x2',
    isGnosisAccount: false,
    dappGasLimit: '0x5208',
    support1559: false,
    maxPriorityFee: 0,
    updateNonce: true,
  };

  it('keeps the edited EIP-1559 fees, nonce and limit', () => {
    const liveTx = { ...tx, maxFeePerGas: '0x64', value: '0x55' };
    expect(
      buildPreExecRetryParams({
        ...params,
        tx: liveTx,
        realNonce: '0x9',
        manualGasLimit: '0x9999',
        support1559: true,
        maxPriorityFee: 12.6,
        updateNonce: false,
      }),
    ).toEqual({
      tx: {
        ...liveTx,
        nonce: '0x9',
        gas: '0x9999',
        maxPriorityFeePerGas: '0xd',
      },
      updateNonce: false,
    });
  });

  it('uses the dapp gas bound and current legacy price when the limit is automatic', () => {
    const liveTx = { ...tx, gasPrice: '0x99' };
    expect(buildPreExecRetryParams({ ...params, tx: liveTx })).toEqual({
      tx: { ...liveTx, gas: '0x5208', value: '0x0' },
      updateNonce: true,
    });
    expect(
      buildPreExecRetryParams({ ...params, dappGasLimit: undefined }).tx.gas,
    ).toBe('');
  });

  it('uses the max fee when there is no separate EIP-1559 priority fee', () => {
    const { tx: retryTx } = buildPreExecRetryParams({
      ...params,
      tx: { ...tx, maxFeePerGas: '0xc8' },
      support1559: true,
      maxPriorityFee: -1,
    });
    expect(retryTx.maxPriorityFeePerGas).toBe('0xc8');
  });

  it('keeps the outer simulation nonce when the Safe has a different inner nonce', () => {
    const safe = buildPreExecRetryParams({
      ...params,
      realNonce: '0x9',
      isGnosisAccount: true,
    });
    expect(safe.tx.nonce).toBe('0x2');
    expect(safe.updateNonce).toBe(true);
  });

  it('pins the post-top-up EOA nonce even when nonce recommendation had been enabled', () => {
    const topUp = buildPreExecRetryParams({ ...params, realNonce: '0x3' });
    expect(topUp.tx.nonce).toBe('0x3');
    expect(topUp.updateNonce).toBe(false);
  });
});

const failed = { pre_exec: { success: false }, trace_id: 'first' };
const succeeded = { pre_exec: { success: true }, trace_id: 'latest' };

const setup = () => {
  const preExec = jest.fn<Promise<typeof succeeded>, [string]>();
  const onSuccess = jest
    .fn<Promise<boolean>, [typeof succeeded, string, () => boolean]>()
    .mockResolvedValue(true);
  const getRequest = jest
    .fn<Promise<string>, []>()
    .mockResolvedValue('request');
  const retry = createPreExecRetry(preExec);
  const options = { getRequest, isCurrent: () => true, onSuccess };
  return { preExec, onSuccess, retry, options };
};

const tick = (intervals = 1) =>
  jest.advanceTimersByTimeAsync(PRE_EXEC_RETRY_INTERVAL * intervals);
const delay = (intervals: number) =>
  new Promise<void>(resolve =>
    setTimeout(resolve, PRE_EXEC_RETRY_INTERVAL * intervals),
  );

describe('createPreExecRetry', () => {
  beforeEach(() => {
    jest.useFakeTimers();
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it('reads the latest request on every attempt and delivers the successful payload once', async () => {
    const { preExec, onSuccess, retry, options } = setup();
    let nonce = '0x1';
    options.getRequest.mockImplementation(async () => nonce);
    preExec.mockResolvedValueOnce(failed).mockResolvedValue(succeeded);

    retry.schedule(options);
    await tick(0.5);
    expect(preExec).not.toHaveBeenCalled();
    await tick(0.5);
    expect(onSuccess).not.toHaveBeenCalled();

    nonce = '0x2';
    await tick(4);
    expect(preExec.mock.calls).toEqual([['0x1'], ['0x2']]);
    expect(onSuccess).toHaveBeenCalledTimes(1);
    expect(onSuccess.mock.calls[0][0]).toBe(succeeded);
    expect(onSuccess.mock.calls[0][1]).toBe('0x2');
  });

  it('retries request preparation, transport errors, and unsuccessful result processing', async () => {
    const { preExec, onSuccess, retry, options } = setup();
    options.getRequest.mockRejectedValueOnce(new Error('request preparation'));
    preExec
      .mockRejectedValueOnce(new Error('transport'))
      .mockResolvedValue(succeeded);
    onSuccess
      .mockRejectedValueOnce(new Error('gas estimation'))
      .mockResolvedValueOnce(false);

    retry.schedule(options);
    await tick(7);
    expect(options.getRequest).toHaveBeenCalledTimes(5);
    expect(preExec).toHaveBeenCalledTimes(4);
    expect(onSuccess).toHaveBeenCalledTimes(3);
  });

  it('replaces a pending schedule and drops an obsolete request after async preparation', async () => {
    const { preExec, onSuccess, retry, options } = setup();
    preExec.mockResolvedValue(succeeded);
    const oldGetRequest = jest.fn(async () => {
      await delay(3);
      return 'old';
    });
    retry.schedule({ ...options, getRequest: oldGetRequest });
    await tick();
    expect(oldGetRequest).toHaveBeenCalledTimes(1);

    retry.schedule(options);
    await tick(0.5);
    retry.schedule({ ...options, getRequest: async () => 'new' });
    await tick(4);
    expect(options.getRequest).not.toHaveBeenCalled();
    expect(preExec.mock.calls).toEqual([['new']]);
    expect(onSuccess).toHaveBeenCalledTimes(1);
  });

  it('cancels a retry before the timer fires', async () => {
    const { retry, options, preExec } = setup();
    retry.schedule(options);
    retry.cancel();
    await tick(2);
    expect(options.getRequest).not.toHaveBeenCalled();
    expect(preExec).not.toHaveBeenCalled();
  });

  it('drops a network response after the transaction changes', async () => {
    const { preExec, onSuccess, retry, options } = setup();
    let current = true;
    preExec.mockImplementation(async () => {
      await delay(3);
      return succeeded;
    });
    retry.schedule({ ...options, isCurrent: () => current });
    await tick(2);
    expect(preExec).toHaveBeenCalledTimes(1);
    current = false;
    await tick(4);
    expect(onSuccess).not.toHaveBeenCalled();
    expect(preExec).toHaveBeenCalledTimes(1);
  });

  it.each(['unmount', 'transaction change', 'reschedule'])(
    'invalidates async result preparation on %s',
    async reason => {
      const { preExec, onSuccess, retry, options } = setup();
      let current = true;
      const commit = jest.fn();
      preExec.mockResolvedValue(succeeded);
      onSuccess.mockImplementationOnce(async (result, _request, isActive) => {
        await delay(3);
        if (isActive()) {
          commit(result);
        }
        return false;
      });
      retry.schedule({ ...options, isCurrent: () => current });
      await tick();
      expect(onSuccess).toHaveBeenCalledTimes(1);

      if (reason === 'unmount') {
        retry.cancel();
      } else if (reason === 'transaction change') {
        current = false;
      } else {
        retry.schedule({ ...options, getRequest: async () => 'new' });
      }

      await tick(5);
      expect(commit).not.toHaveBeenCalled();
      expect(preExec.mock.calls).toEqual(
        reason === 'reschedule' ? [['request'], ['new']] : [['request']],
      );
    },
  );
});
